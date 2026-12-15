/* Trytec Pedidos — servidor
   Un "Durable Object" por restaurante: guarda su carta, mesas y pedidos
   (base de datos SQLite de Cloudflare) y avisa al instante a todas las
   pantallas conectadas (celulares de las mesas, cocina, barra, caja).

   GET  /r/:id/estado   → estado completo
   POST /r/:id/accion   → { tipo, ... } aplica un cambio y lo reparte
   GET  /r/:id/ws       → WebSocket: recibe el estado cada vez que cambia
   POST /r/:id/auth     → contraseña del personal (crear, entrar, salir, cambiar)
   El cliente (sin contraseña) solo ve la carta y los pedidos de su mesa,
   y solo puede enviar pedidos y llamar al mozo o pedir la cuenta.
*/
import { DurableObject } from "cloudflare:workers";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...CORS } });

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/r\/([a-z0-9-]{2,40})\/(estado|accion|ws|auth)$/);
    if (!m) return json({ ok: true, servicio: "Trytec Pedidos" });
    const stub = env.RESTAURANTE.get(env.RESTAURANTE.idFromName(m[1]));
    return stub.fetch(req);
  },
};

const ESTADOS = ["nuevo", "prep", "listo", "entregado"];

const INICIAL = () => ({
  local: { nombre: "La Ola Cevichería", sub: "Cocina marina · Miraflores", iniciales: "LO", color: "#0B1530" },
  mesas: 12,
  carta: [
    { id: "e1", cat: "Entradas", n: "Leche de tigre", d: "Clásica, con chicharrón de pota", p: 18, dest: "cocina" },
    { id: "e2", cat: "Entradas", n: "Causa limeña", d: "Rellena de pollo y palta", p: 22, dest: "cocina" },
    { id: "e3", cat: "Entradas", n: "Choritos a la chalaca", d: "Media docena", p: 24, dest: "cocina" },
    { id: "e4", cat: "Entradas", n: "Tiradito al ají amarillo", d: "Láminas de pescado en crema de ají", p: 32, dest: "cocina" },
    { id: "f1", cat: "Fondos", n: "Ceviche clásico", d: "Pescado del día, camote y choclo", p: 38, dest: "cocina" },
    { id: "f2", cat: "Fondos", n: "Arroz con mariscos", d: "Con salsa criolla", p: 42, dest: "cocina" },
    { id: "f3", cat: "Fondos", n: "Jalea mixta", d: "Para compartir", p: 48, dest: "cocina" },
    { id: "f4", cat: "Fondos", n: "Chicharrón de pescado", d: "Con yuca frita y sarsa", p: 36, dest: "cocina" },
    { id: "f5", cat: "Fondos", n: "Lomo saltado", d: "Con papas fritas y arroz", p: 39, dest: "cocina", agotado: true },
    { id: "b1", cat: "Bebidas", n: "Chicha morada", d: "Jarra de 1 litro", p: 16, dest: "barra" },
    { id: "b2", cat: "Bebidas", n: "Limonada frozen", d: "Vaso grande", p: 12, dest: "barra" },
    { id: "b3", cat: "Bebidas", n: "Inca Kola 500 ml", d: "Helada", p: 7, dest: "barra" },
    { id: "b4", cat: "Bebidas", n: "Agua mineral", d: "Sin gas, 625 ml", p: 5, dest: "barra" },
    { id: "t1", cat: "Tragos", n: "Pisco sour", d: "Clásico, con pisco quebranta", p: 22, dest: "barra" },
    { id: "t2", cat: "Tragos", n: "Chilcano de maracuyá", d: "Pisco, ginger ale y maracuyá", p: 20, dest: "barra" },
    { id: "t3", cat: "Tragos", n: "Cerveza Cusqueña", d: "Botella de 620 ml", p: 14, dest: "barra" },
    { id: "p1", cat: "Postres", n: "Suspiro limeño", d: "Receta de la casa", p: 14, dest: "cocina" },
    { id: "p2", cat: "Postres", n: "Picarones", d: "Con miel de chancaca", p: 15, dest: "cocina" },
  ],
  pedidos: [],
  llamadas: [],
  cobrado: 0,
  mesasCobradas: 0,
  vendidos: {},
  dia: hoy(),
});

function hoy() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); } // hora de Perú
const txt = (s, max) => String(s ?? "").trim().slice(0, max);
const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));

/* ---------- contraseña del personal ---------- */
const PUBLICAS = ["enviar", "llamar"];          // lo único que puede hacer un cliente sin contraseña
const DIAS_SESION = 30;
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const aleatorio = n => b64(crypto.getRandomValues(new Uint8Array(n)).buffer).replace(/[+/=]/g, "");
async function hashClave(clave, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return b64(bits);
}
function iguales(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

/* lo que ve un cliente: la carta y solo los pedidos de su mesa */
function vistaMesa(db, mesa) {
  return {
    local: db.local, mesas: db.mesas, carta: db.carta, v: db.v,
    pedidos: db.pedidos.filter(p => p.mesa === mesa && !p.cobrado),
    llamadas: db.llamadas.filter(l => l.mesa === mesa),
  };
}

export class Restaurante extends DurableObject {
  async estado() {
    let db = await this.ctx.storage.get("db");
    if (!db) db = INICIAL();
    if (db.dia !== hoy()) { // nuevo día: se limpian pedidos ya cobrados y las cifras del día
      db.pedidos = db.pedidos.filter(p => !p.cobrado);
      db.cobrado = 0; db.mesasCobradas = 0; db.vendidos = {}; db.dia = hoy();
    }
    return db;
  }
  async auth() { return (await this.ctx.storage.get("auth")) || { sesiones: {} }; }

  async esPersonal(token) {
    if (!token) return false;
    const au = await this.auth();
    const exp = au.sesiones?.[token];
    return !!exp && exp > Date.now();
  }

  vista(db, quien) { return quien.staff ? db : vistaMesa(db, quien.mesa); }

  async fetch(req) {
    const url = new URL(req.url);
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
    const staff = await this.esPersonal(token);
    const mesa = String(parseInt(url.searchParams.get("mesa")) || 0);

    if (url.pathname.endsWith("/ws")) {
      if (req.headers.get("Upgrade") !== "websocket") return json({ error: "Se espera WebSocket" }, 426);
      if (token && !staff) return json({ error: "Sesión vencida" }, 401);
      const [cliente, servidor] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(servidor);
      servidor.serializeAttachment({ staff, token: staff ? token : "", mesa });
      servidor.send(JSON.stringify({ db: this.vista(await this.estado(), { staff, mesa }) }));
      return new Response(null, { status: 101, webSocket: cliente });
    }
    if (url.pathname.endsWith("/estado")) {
      if (token && !staff) return json({ error: "Sesión vencida" }, 401);
      return json({ db: this.vista(await this.estado(), { staff, mesa }) });
    }
    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

    let a;
    try { a = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
    if (url.pathname.endsWith("/auth")) return this.cuenta(a, token, staff);

    if (!PUBLICAS.includes(a.tipo) && !staff) return json({ error: "Necesitas la contraseña del personal" }, 401);
    const db = await this.estado();
    const r = aplicar(db, a);
    if (r.error) return json(r, 400);
    db.v = (db.v || 0) + 1;
    await this.ctx.storage.put("db", db);
    this.repartir(db);
    return json({ ok: true, ...r, db: this.vista(db, { staff, mesa: String(a.mesa ?? "") }) });
  }

  repartir(db) {
    for (const ws of this.ctx.getWebSockets()) {
      try { const q = ws.deserializeAttachment() || {}; ws.send(JSON.stringify({ db: this.vista(db, q) })); } catch {}
    }
  }

  async cuenta(a, token, staff) {
    const au = await this.auth();
    const ahora = Date.now();
    for (const [t, exp] of Object.entries(au.sesiones || {})) if (exp < ahora) delete au.sesiones[t];

    if (a.tipo === "estado") return json({ tieneClave: !!au.hash, personal: staff });

    if (a.tipo === "crear") {
      if (au.hash) return json({ error: "Este restaurante ya tiene contraseña" }, 403);
      const clave = String(a.clave || "");
      if (clave.length < 6) return json({ error: "Usa al menos 6 caracteres" }, 400);
      au.salt = aleatorio(16); au.hash = await hashClave(clave, au.salt);
      const t = aleatorio(24); au.sesiones = { [t]: ahora + DIAS_SESION * 864e5 };
      await this.ctx.storage.put("auth", au);
      return json({ ok: true, token: t });
    }

    if (a.tipo === "entrar") {
      if (!au.hash) return json({ error: "Aún no hay contraseña" }, 400);
      if (au.bloqueo && au.bloqueo > ahora) return json({ error: `Demasiados intentos. Prueba en ${Math.ceil((au.bloqueo - ahora) / 60000)} min` }, 429);
      const ok = iguales(await hashClave(String(a.clave || ""), au.salt), au.hash);
      if (!ok) {
        au.fallos = (au.fallos || 0) + 1;
        if (au.fallos >= 5) { au.bloqueo = ahora + 5 * 60000; au.fallos = 0; }
        await this.ctx.storage.put("auth", au);
        return json({ error: "Contraseña incorrecta" }, 401);
      }
      au.fallos = 0; au.bloqueo = 0;
      const t = aleatorio(24); au.sesiones[t] = ahora + DIAS_SESION * 864e5;
      await this.ctx.storage.put("auth", au);
      return json({ ok: true, token: t });
    }

    if (a.tipo === "salir") {
      if (token) delete au.sesiones[token];
      await this.ctx.storage.put("auth", au);
      return json({ ok: true });
    }

    if (a.tipo === "cambiar") {
      if (!staff) return json({ error: "Necesitas la contraseña del personal" }, 401);
      if (!iguales(await hashClave(String(a.actual || ""), au.salt), au.hash)) return json({ error: "La contraseña actual no es correcta" }, 401);
      const nueva = String(a.nueva || "");
      if (nueva.length < 6) return json({ error: "Usa al menos 6 caracteres" }, 400);
      au.salt = aleatorio(16); au.hash = await hashClave(nueva, au.salt);
      au.sesiones = { [token]: ahora + DIAS_SESION * 864e5 }; // cierra la sesión en los demás equipos
      await this.ctx.storage.put("auth", au);
      for (const ws of this.ctx.getWebSockets()) { const q = ws.deserializeAttachment() || {}; if (q.staff && q.token !== token) try { ws.close(4001, "Contraseña cambiada"); } catch {} }
      return json({ ok: true });
    }
    return json({ error: "Acción desconocida" }, 400);
  }

  webSocketMessage(ws, m) { if (m === "ping") ws.send("pong"); }
  webSocketClose(ws, code) { try { ws.close(code, "fin"); } catch {} }
}

/* ---------- cambios permitidos ---------- */
function aplicar(db, a) {
  const plato = id => db.carta.find(i => i.id === id);
  switch (a.tipo) {
    case "enviar": {
      const mesa = String(num(a.mesa, 1, db.mesas));
      const items = (Array.isArray(a.items) ? a.items : []).slice(0, 40).map(x => {
        const i = plato(x.id); const q = num(x.q, 0, 50);
        return i && !i.agotado && q ? { id: i.id, n: i.n, p: i.p, dest: i.dest, q } : null;
      }).filter(Boolean);
      if (!items.length) return { error: "El pedido está vacío" };
      const est = {}; items.forEach(i => { est[i.dest] = "nuevo"; });
      const id = "p" + Date.now() + Math.random().toString(36).slice(2, 6);
      db.pedidos.push({ id, num: db.pedidos.length + 1, mesa, nombre: txt(a.nombre, 30), t: Date.now(), obs: txt(a.obs, 200), items, est, cobrado: false });
      return { id };
    }
    case "llamar": {
      const mesa = String(num(a.mesa, 1, db.mesas));
      const tipo = a.llamada === "cuenta" ? "cuenta" : "mozo";
      if (!db.llamadas.some(l => l.mesa === mesa && l.tipo === tipo)) db.llamadas.push({ mesa, tipo, t: Date.now() });
      return {};
    }
    case "mover": {
      const p = db.pedidos.find(x => x.id === a.id);
      const dest = a.dest === "barra" ? "barra" : "cocina";
      if (!p || !p.est[dest]) return { error: "Pedido no encontrado" };
      const k = ESTADOS.indexOf(p.est[dest]);
      if (k < 3) p.est[dest] = ESTADOS[k + 1];
      return {};
    }
    case "atender": {
      db.llamadas = db.llamadas.filter(l => !(l.mesa === String(a.mesa) && l.tipo === a.llamada));
      return {};
    }
    case "cobrar": {
      const mesa = String(a.mesa); let tot = 0;
      db.pedidos.forEach(p => {
        if (p.mesa === mesa && !p.cobrado) {
          p.cobrado = true; tot += p.items.reduce((s, i) => s + i.p * i.q, 0);
          p.items.forEach(i => { db.vendidos[i.n] = (db.vendidos[i.n] || 0) + i.q; });
        }
      });
      if (!tot) return { error: "La mesa no tiene pedidos" };
      db.llamadas = db.llamadas.filter(l => l.mesa !== mesa);
      db.cobrado += tot; db.mesasCobradas += 1;
      db.pedidos = db.pedidos.filter(p => !p.cobrado || Date.now() - p.t < 864e5).slice(-500);
      return { total: tot };
    }
    case "editar": {
      const i = plato(a.id); if (!i) return { error: "Plato no encontrado" };
      if (a.campo === "p") i.p = num(a.valor, 0, 9999);
      else if (a.campo === "dest") i.dest = a.valor === "barra" ? "barra" : "cocina";
      else if (a.campo === "agotado") i.agotado = !!a.valor;
      else return { error: "Campo no válido" };
      return {};
    }
    case "borrar": { db.carta = db.carta.filter(i => i.id !== a.id); return {}; }
    case "agregar": {
      const n = txt(a.n, 60); if (!n) return { error: "Falta el nombre" };
      if (db.carta.length >= 200) return { error: "La carta está llena" };
      db.carta.push({ id: "x" + Date.now(), cat: txt(a.cat, 30) || "Otros", n, d: txt(a.d, 120), p: num(a.p, 0, 9999), dest: a.dest === "barra" ? "barra" : "cocina" });
      return {};
    }
    case "local": {
      if (a.campo === "nombre") {
        db.local.nombre = txt(a.valor, 50) || db.local.nombre;
        db.local.iniciales = db.local.nombre.replace(/^(la|el|los|las)\s+/i, "").split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "R";
      } else if (a.campo === "sub") db.local.sub = txt(a.valor, 80);
      else if (a.campo === "color" && /^#[0-9a-fA-F]{6}$/.test(a.valor)) db.local.color = a.valor;
      else if (a.campo === "mesas") db.mesas = num(a.valor, 1, 60);
      else return { error: "Campo no válido" };
      return {};
    }
    default: return { error: "Acción desconocida" };
  }
}
