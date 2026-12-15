/* =========================================================
   Trytec Pedidos
   Cliente:   #mesa/5   (link que se graba en el sticker NFC de cada mesa)
   Personal:  #cocina · #barra · #caja · #carta
   Los datos viven en un servidor de Cloudflare y llegan en tiempo real
   a todas las pantallas. Restaurante ficticio de ejemplo.
   ========================================================= */

const KEY = "trytec-pedidos-v3";
const COLORES = ["#0B1530", "#2E5BFF", "#0E5E6F", "#7A1F2B", "#1F2937", "#14532D"];
const ESTADOS = ["nuevo", "prep", "listo", "entregado"];
const ETIQ = { nuevo: "Recibido", prep: "Preparando", listo: "Listo", entregado: "En tu mesa" };

/* ---------- servidor (Cloudflare) ---------- */
const RESTAURANTE = (new URLSearchParams(location.search).get("r") || "").toLowerCase();
const SERVIDOR = location.hostname === "localhost" ? "http://localhost:8787" : "https://trytec-pedidos-api.bahiadecuba.workers.dev";
const API = SERVIDOR + "/r/" + RESTAURANTE;
let DB = null;
let conectado = false;
let FALLO = null; // { codigo: "no-existe" | "pausado", error }
function load() { return DB; }

const TOKEN_KEY = KEY + "-sesion-" + API.split("/r/")[1];
let token = localStorage.getItem(TOKEN_KEY) || "";
const PERSONAL = ["cocina", "barra", "caja", "carta"];
const esPersonal = () => PERSONAL.includes(ruta().vista);
function modo() { const r = ruta(); return esPersonal() ? "personal" : "mesa:" + (r.mesa || 0); }
function params() { return esPersonal() ? "?token=" + encodeURIComponent(token) : "?mesa=" + (ruta().mesa || 0); }
function cabeceras() { const h = { "Content-Type": "application/json" }; if (esPersonal() && token) h.Authorization = "Bearer " + token; return h; }
function sesionVencida() { token = ""; localStorage.removeItem(TOKEN_KEY); DB = null; try { ws?.close(); } catch (e) {} render(); }

async function accion(tipo, datos = {}) {
  try {
    const r = await fetch(API + "/accion", { method: "POST", headers: cabeceras(), body: JSON.stringify({ tipo, ...datos }) });
    const j = await r.json();
    if (r.status === 401 && esPersonal()) { aviso("Vuelve a ingresar la contraseña"); sesionVencida(); return null; }
    if (j.db) { DB = j.db; revisarNuevos(); render(); }
    if (!r.ok) { aviso(j.error || "No se pudo guardar"); return null; }
    return j;
  } catch (e) { aviso("Sin conexión. Revisa tu internet"); return null; }
}

let ws, espera = 1000, modoWs = "";
function conectar() {
  if (!RESTAURANTE || (esPersonal() && !token)) return;           // sin contraseña no se conecta al personal
  modoWs = modo();
  try { ws = new WebSocket(API.replace(/^http/, "ws") + "/ws" + params()); } catch (e) { return reintentar(); }
  const este = ws;
  ws.onopen = () => { conectado = true; espera = 1000; };
  ws.onmessage = e => {
    if (e.data === "pong" || este !== ws) return;
    const m = JSON.parse(e.data);
    if (m.db && (!DB || (m.db.v || 0) >= (DB.v || 0))) { const primera = !DB; DB = m.db; revisarNuevos(primera); render(true); }
  };
  ws.onclose = ev => {
    if (este !== ws) return;
    conectado = false;
    if (ev.code === 4001) { aviso("La contraseña cambió. Ingresa de nuevo"); return sesionVencida(); }
    if (ev.code === 4003 || ev.code === 4004) traer();
    reintentar();
  };
  ws.onerror = () => { try { este.close(); } catch (e) {} };
}
function reintentar() { setTimeout(() => { if (!conectado && !FALLO) conectar(); else if (FALLO) traer(); }, espera); espera = Math.min(espera * 2, 15000); }
function reconectar() { DB = null; vistos = {}; conectado = false; const viejo = ws; ws = null; try { viejo?.close(); } catch (e) {} traer(); conectar(); }
async function traer() {
  if (!RESTAURANTE || (esPersonal() && !token)) return;
  try {
    const r = await fetch(API + "/estado" + params(), { headers: cabeceras() });
    if (r.status === 401 && esPersonal()) return sesionVencida();
    const j = await r.json();
    if (r.status === 404 || r.status === 403) { FALLO = j; DB = null; return render(); }
    if (FALLO) { FALLO = null; render(); }
    if (j.db && (!DB || (j.db.v || 0) >= (DB.v || 0))) { const primera = !DB; DB = j.db; revisarNuevos(primera); render(true); }
  } catch (e) {}
}
setInterval(() => { if (!conectado) traer(); else try { ws.send("ping"); } catch (e) {} }, 20000);

/* ---------- ingreso del personal ---------- */
let authInfo = null;
async function pedirAuth(datos) {
  try { const r = await fetch(API + "/auth", { method: "POST", headers: cabeceras(), body: JSON.stringify(datos) }); return { ok: r.ok, ...(await r.json()) }; }
  catch (e) { return { ok: false, error: "Sin conexión. Revisa tu internet" }; }
}
async function revisarAuth() { authInfo = await pedirAuth({ tipo: "estado" }); render(); }

function vIngreso() {
  if (!authInfo) { revisarAuth(); return `<div class="night" style="display:grid;place-items:center"><div style="text-align:center;color:#A9B3CC"><span class="ripple" style="display:block;margin:0 auto 22px"></span>Conectando…</div></div>`; }
  if (authInfo.codigo) { FALLO = authInfo; return vFallo(); }
  if (authInfo.tieneClave === false) return vAviso("Aún no hay acceso", "Este restaurante todavía no tiene contraseña. Pídela a Trytec.");
  if (authInfo.tieneClave === undefined) return `<div class="night" style="display:grid;place-items:center"><div style="text-align:center;color:#A9B3CC">${esc(authInfo.error || "No se pudo conectar")}<br><button class="btn primary" style="margin-top:16px" onclick="authInfo=null;render()">Reintentar</button></div></div>`;
  const nueva = false;
  const campo = (id, ph, ac) => `<label class="fld"><span>${ph}</span><div class="fld-in">
      <input id="${id}" type="password" autocomplete="${ac}" placeholder="••••••" required ${nueva ? 'minlength="6"' : ""}>
      <button type="button" class="eye" aria-label="Mostrar contraseña" onclick="const i=this.previousElementSibling;i.type=i.type==='password'?'text':'password';this.classList.toggle('on')">${ic("ojo")}</button>
    </div></label>`;
  return `<div class="night login-wrap">
    <form class="login-card" onsubmit="event.preventDefault();ingresar(${nueva})">
      <div class="login-ic">${SIMBOLO}</div>
      <span class="eyebrow">${esc(DB?.local?.nombre || "Personal del restaurante")}</span>
      <h2>${nueva ? "Crea la contraseña del personal" : "Ingreso del personal"}</h2>
      <p>${nueva ? "La usarán cocina, barra y caja para entrar. Mínimo 6 caracteres." : "Cocina, barra, caja y carta."}</p>
      ${campo("clave", "Contraseña", nueva ? "new-password" : "current-password")}
      ${nueva ? campo("clave2", "Repite la contraseña", "new-password") : ""}
      <p id="err" class="login-err" role="alert"></p>
      <button class="btn primary big" type="submit">${nueva ? "Guardar y entrar" : "Entrar"}</button>
      <button class="btn ghost big login-back" type="button" onclick="go('')">Volver</button>
    </form>
    <div class="login-foot">${logo()}<span>Pedidos con un toque</span></div>
  </div>`;
}
function vAviso(titulo, texto, extra = "") {
  return `<div class="night login-wrap"><div class="login-card" style="text-align:center">
    <div class="login-ic" style="margin:0 auto 18px">${SIMBOLO}</div>
    <h2>${titulo}</h2><p style="margin-bottom:${extra ? "18px" : "0"}">${texto}</p>${extra}
  </div><div class="login-foot">${logo()}<span>Pedidos con un toque</span></div></div>`;
}
function vFallo() {
  return FALLO.codigo === "pausado"
    ? vAviso("Servicio pausado", "Por ahora este restaurante no está recibiendo pedidos por aquí. Pide la carta al mozo.")
    : vAviso("Restaurante no encontrado", "Este link no corresponde a ningún restaurante. Revisa el sticker o pide ayuda al mozo.");
}
async function ingresar(nueva) {
  const clave = document.getElementById("clave").value;
  const err = document.getElementById("err");
  if (nueva && clave !== document.getElementById("clave2").value) { err.textContent = "Las contraseñas no coinciden"; return; }
  err.textContent = "Revisando…";
  const r = await pedirAuth({ tipo: "entrar", clave });
  if (!r.ok || !r.token) { err.textContent = r.error || "No se pudo entrar"; return; }
  token = r.token; localStorage.setItem(TOKEN_KEY, token); authInfo = null;
  reconectar(); render();
}
async function salir() {
  if (!confirm("¿Cerrar sesión en este equipo?")) return;
  await pedirAuth({ tipo: "salir" });
  sesionVencida(); go("");
}
async function cambiarClave() {
  const actual = document.getElementById("ca").value, nueva = document.getElementById("cn").value;
  if (nueva.length < 6) { aviso("La nueva contraseña debe tener al menos 6 caracteres"); return; }
  if (nueva !== document.getElementById("cn2").value) { aviso("Las contraseñas nuevas no coinciden"); return; }
  const r = await pedirAuth({ tipo: "cambiar", actual, nueva });
  if (!r.ok) { aviso(r.error || "No se pudo cambiar"); return; }
  ["ca", "cn", "cn2"].forEach(id => document.getElementById(id).value = "");
  aviso("Contraseña cambiada. Los demás equipos deben ingresar de nuevo");
}

/* ---------- datos ---------- */
const soles = n => "S/ " + n.toFixed(2);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const minutos = t => Math.floor((Date.now() - t) / 60000);
const hace = t => { const m = minutos(t); return m < 1 ? "Ahora" : m + " min"; };
const hora = t => new Date(t).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
const plato = (db, id) => db.carta.find(i => i.id === id) || { n: "(plato borrado)", p: 0, dest: "cocina" };
const cats = db => [...new Set(db.carta.map(i => i.cat))];
const totalPedido = p => p.items.reduce((a, i) => a + i.p * i.q, 0);
const estaciones = p => Object.keys(p.est);
function estadoGeneral(p) { // el más atrasado de sus estaciones
  return estaciones(p).map(s => p.est[s]).sort((a, b) => ESTADOS.indexOf(a) - ESTADOS.indexOf(b))[0];
}

/* ---------- íconos ---------- */
const I = {
  cocina: '<path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-2 1-3 1.5-4 .5 1.5 1.5 2 2 2 0-2.5-.5-4.5.5-6.5z"/><path d="M6 21h12"/>',
  barra: '<path d="M6 3h12l-1.5 8a4.5 4.5 0 0 1-9 0z"/><path d="M12 15.5V21M8 21h8M7 7h10"/>',
  caja: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  carta: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  bellOff: '<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8"/><path d="M10 20a2 2 0 0 0 4 0M3 3l18 18"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L2.8 15a1.5 1.5 0 0 1 2.4-1.8L8 16"/>',
  bill: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  salir: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
};
const ic = (n, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24">${I[n]}</svg>`;
const SIMBOLO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="17" fill="#2E5BFF"/><path d="M20 31 A13 13 0 0 1 33 44" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M20 20 A24 24 0 0 1 44 44" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><circle cx="21" cy="43" r="5.5" fill="#C5F23D"/></svg>`;
const logo = (sub = "") => `<span class="tt-logo">${SIMBOLO}trytec${sub ? `<small>${sub}</small>` : ""}</span>`;
const isDark = hex => { const n = parseInt((hex || "#000").slice(1), 16); return ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 < 150; };

/* ---------- estado de esta pantalla ---------- */
let carrito = {};
let catActiva = null;
let turno = sessionStorage.getItem(KEY + "-turno") === "1";
let sonido = turno;
let vistos = {};

function ruta() {
  const h = location.hash.slice(1);
  const m = h.match(/^mesa\/(\d+)/);
  if (m) return { vista: "mesa", mesa: m[1] };
  return { vista: h || "bienvenida" };
}
function go(h) { location.hash = h; }

/* =========================================================
   CLIENTE
   ========================================================= */
function vBienvenida(db) {
  return `<div class="welcome" style="--brand:${esc(db.local.color)};--brand-text:${isDark(db.local.color) ? "#fff" : "#0B1530"}">
    <div class="c-logo">${esc(db.local.iniciales)}</div>
    <h1>${esc(db.local.nombre)}</h1>
    <p>Acerca tu celular al sticker de tu mesa para ver la carta y pedir.</p>
    <span class="ripple"></span>
    <div class="powered">${SIMBOLO}Pedidos con un toque · Trytec</div>
    <button class="staff-link" onclick="go('cocina')">Acceso del personal</button>
  </div>`;
}

function vMesa(db, mesa) {
  if (+mesa < 1 || +mesa > db.mesas) return vBienvenida(db);
  const mios = db.pedidos.filter(p => p.mesa === mesa && !p.cobrado);
  const cuenta = mios.reduce((a, p) => a + totalPedido(p), 0);
  const llamo = tipo => db.llamadas.some(l => l.mesa === mesa && l.tipo === tipo);
  const n = Object.values(carrito).reduce((a, b) => a + b, 0);
  const total = Object.entries(carrito).reduce((a, [id, q]) => a + plato(db, id).p * q, 0);
  const categorias = cats(db);
  if (!categorias.includes(catActiva)) catActiva = categorias[0];

  return `
  <div class="client" style="--brand:${esc(db.local.color)};--brand-text:${isDark(db.local.color) ? "#fff" : "#0B1530"}">
    <div class="c-hero">
      <div class="c-top">
        <span class="c-back">${SIMBOLO.replace("<svg", '<svg style="width:18px;height:18px"')}Pedido en mesa</span>
        <span class="c-mesa"><i></i>Mesa ${esc(mesa)}</span>
      </div>
      <div class="c-name">
        <div class="c-logo">${esc(db.local.iniciales)}</div>
        <div><h1>${esc(db.local.nombre)}</h1><p>${esc(db.local.sub)}</p></div>
      </div>
    </div>

    <div class="c-actions">
      <button class="c-act ${llamo("mozo") ? "sent" : ""}" onclick="llamar('${mesa}','mozo')"><span class="ic">${ic("hand")}</span><span>${llamo("mozo") ? "Mozo en camino" : "Llamar al mozo"}<small>${llamo("mozo") ? "Ya le avisamos" : "Te atiende en tu mesa"}</small></span></button>
      <button class="c-act ${llamo("cuenta") ? "sent" : ""}" onclick="llamar('${mesa}','cuenta')" ${mios.length ? "" : "disabled style='opacity:.5'"}><span class="ic">${ic("bill")}</span><span>${llamo("cuenta") ? "Cuenta pedida" : "Pedir la cuenta"}<small>${llamo("cuenta") ? "Te la traen ahora" : "Pagas en tu mesa"}</small></span></button>
    </div>

    ${mios.length ? `<div class="c-status"><h4>Tus pedidos</h4>${mios.map(tarjetaCliente).join("")}</div>
      <div class="c-total"><span>Tu cuenta hasta ahora</span><b>${soles(cuenta)}</b></div>` : ""}

    ${categorias.length ? "" : `<div class="c-status"><div class="ord" style="text-align:center;color:var(--grafito)">La carta se está preparando. Pide al mozo por ahora.</div></div>`}
    <div class="c-tabs">${categorias.map(c => `<button class="${c === catActiva ? "on" : ""}" onclick="irCat('${esc(c)}')">${esc(c)}</button>`).join("")}</div>

    ${categorias.map(c => `
      <section class="c-cat" id="cat-${esc(c)}">
        <h2>${esc(c)}</h2>
        <div class="c-list">
        ${db.carta.filter(i => i.cat === c).map(i => {
          const q = carrito[i.id] || 0;
          return `<div class="dish ${i.agotado ? "out" : ""}">
            <div class="info"><b>${esc(i.n)}</b><small>${esc(i.d)}</small><span class="price">${soles(i.p)}</span></div>
            ${i.agotado ? `<span class="soldout">Agotado</span>`
              : q ? `<div class="qty"><button class="sub" onclick="cambiar('${i.id}',-1)" aria-label="Quitar">−</button><span>${q}</span><button class="add" onclick="cambiar('${i.id}',1)" aria-label="Agregar">+</button></div>`
              : `<button class="add-only" onclick="cambiar('${i.id}',1)" aria-label="Agregar ${esc(i.n)}">+</button>`}
          </div>`;
        }).join("")}
        </div>
      </section>`).join("")}

    <div class="powered">${SIMBOLO}Pedidos con un toque · Trytec</div>

    ${n ? `<button class="cartbar" onclick="verCarrito()"><span>Ver mi pedido</span><span class="tot"><span class="n">${n}</span>${soles(total)}</span></button>` : ""}
  </div>
  <div id="sheet"></div>`;
}

function tarjetaCliente(p) {
  const e = estadoGeneral(p);
  const k = ESTADOS.indexOf(e);
  const badge = { nuevo: "wait", prep: "blue", listo: "ok", entregado: "gray" }[e];
  return `<div class="ord">
    <div class="ord-h"><span>Pedido #${p.num} · ${hora(p.t)}</span><span class="badge ${badge}">${ETIQ[e]}</span></div>
    <div class="prog prog4 ${k === 3 ? "done" : ""}">${ESTADOS.map((s, j) => `<span class="${k >= j ? "on" : ""}"></span>`).join("")}</div>
    <div class="steps-l">${ESTADOS.map((s, j) => `<span class="${k === j ? "on" : ""}">${ETIQ[s]}</span>`).join("")}</div>
    <ul>${p.items.map(i => `<li class="${["listo", "entregado"].includes(p.est[i.dest]) ? "ok" : ""}"><span>${i.q} × ${esc(i.n)}</span></li>`).join("")}</ul>
  </div>`;
}

function verCarrito() {
  const db = load();
  const lines = Object.entries(carrito);
  const total = lines.reduce((a, [id, q]) => a + plato(db, id).p * q, 0);
  const nombre = sessionStorage.getItem(KEY + "-nombre") || "";
  document.getElementById("sheet").innerHTML = `
  <div class="sheet-bg" onclick="if(event.target===this)cerrar()">
    <div class="sheet" role="dialog" aria-label="Tu pedido">
      <div class="grab"></div>
      <h3>Tu pedido · Mesa ${esc(ruta().mesa)}</h3>
      <div class="s-list">${lines.map(([id, q]) => { const i = plato(db, id); return `
        <div class="s-line"><div><div class="nm">${esc(i.n)}</div><div class="pr">${soles(i.p)} c/u</div></div>
          <div class="qty"><button class="sub" onclick="cambiar('${id}',-1,true)">−</button><span>${q}</span><button class="add" onclick="cambiar('${id}',1,true)">+</button></div>
        </div>`; }).join("")}</div>
      <textarea class="obs" id="obs" rows="2" placeholder="¿Algo especial? Ej.: sin ají, bien helada">${esc(window._obs || "")}</textarea>
      <input class="name-in" id="nombre" placeholder="Tu nombre (opcional)" value="${esc(nombre)}" style="margin-top:10px">
      <div class="s-total"><span>Total</span><span>${soles(total)}</span></div>
      <button class="btn primary big" onclick="enviar()">Enviar a cocina</button>
      <button class="btn ghost big" onclick="cerrar()">Seguir viendo la carta</button>
      <p class="s-note">Pagas al final, cuando pidas la cuenta.</p>
    </div>
  </div>`;
}

/* =========================================================
   PERSONAL
   ========================================================= */
function navPersonal(db, activo, oscuro) {
  const enCola = dest => db.pedidos.filter(p => !p.cobrado && p.est[dest] === "nuevo").length;
  const llamadas = db.llamadas.length;
  const b = (v, icn, t, n) => `<button class="${activo === v ? "on" : ""}" onclick="go('${v}')">${ic(icn)}${t}${n ? `<span class="dotn">${n}</span>` : ""}</button>`;
  return `<div class="${oscuro ? "s-nav" : "a-nav"}">${b("cocina", "cocina", "Cocina", enCola("cocina"))}${b("barra", "barra", "Barra", enCola("barra"))}${b("caja", "caja", "Caja", llamadas)}${b("carta", "carta", "Carta")}<button onclick="salir()" title="Cerrar sesión">${ic("salir")}Salir</button></div>`;
}

function vEstacion(db, dest) {
  const t = dest === "cocina" ? "Cocina" : "Barra";
  const top = `<div class="staff-top">${logo(esc(db.local.nombre))}${navPersonal(db, dest, true)}</div>`;

  if (!turno) return `<div class="kds">${top}
    <div class="shift"><div>
      <span class="ic">${ic(dest)}</span>
      <h2>Pantalla de ${t.toLowerCase()}</h2>
      <p>Inicia el turno para recibir los pedidos con sonido.</p>
      <button class="btn lima" onclick="iniciarTurno()">${ic("play")}Iniciar turno</button>
    </div></div></div>`;

  const tickets = db.pedidos.filter(p => !p.cobrado && p.est[dest] && p.est[dest] !== "entregado");
  const col = (estado, titulo, color, boton, clase) => {
    const ts = tickets.filter(p => p.est[dest] === estado);
    return `<div class="col"><div class="col-h"><div><i style="background:${color}"></i>${titulo}</div><span>${ts.length}</span></div>
      ${ts.length ? ts.map(p => ticket(p, dest, boton, clase)).join("") : `<div class="col-empty">Nada por aquí</div>`}</div>`;
  };
  const hechosHoy = db.pedidos.filter(p => p.est[dest] === "entregado").length;

  return `<div class="kds">${top}
    <div class="kds-bar">
      <div class="kds-t"><span class="ic">${ic(dest)}</span><div><h1>${t}</h1><p>${tickets.length} pedidos activos · ${hechosHoy} entregados hoy</p></div></div>
      <div class="kds-a"><span class="clock">${hora(Date.now())}</span>
        <button class="pillbtn ${sonido ? "on" : ""}" onclick="alternarSonido()">${ic(sonido ? "bell" : "bellOff")}${sonido ? "Sonido" : "Sin sonido"}</button></div>
    </div>
    <div class="cols">
      ${col("nuevo", "Nuevos", "#C5F23D", `<button class="btn primary" onclick="mover('ID','${dest}')">Empezar</button>`, "new")}
      ${col("prep", "Preparando", "#7E9BFF", `<button class="btn lima" onclick="mover('ID','${dest}')">Listo</button>`, "")}
      ${col("listo", "Listos para llevar", "#A9B3CC", `<button class="btn line" style="background:transparent;color:#fff;border-color:rgba(160,180,255,.3)" onclick="mover('ID','${dest}')">Entregado a la mesa</button>`, "listo")}
    </div>
  </div>`;
}

function ticket(p, dest, boton, clase) {
  const its = p.items.filter(i => i.dest === dest);
  const m = minutos(p.t);
  return `<div class="tk ${clase}">
    <div class="tk-h"><div><b>Mesa ${esc(p.mesa)}</b><small>#${p.num} · ${hora(p.t)}${p.nombre ? ` · <span class="who">${esc(p.nombre)}</span>` : ""}</small></div><span class="tk-time ${m >= 15 ? "late" : ""}">${hace(p.t)}</span></div>
    <ul>${its.map(i => `<li><b>${i.q}×</b>${esc(i.n)}</li>`).join("")}</ul>
    ${p.obs ? `<div class="ob">Nota: ${esc(p.obs)}</div>` : ""}
    <div class="act">${boton.replace("ID", p.id)}</div>
  </div>`;
}

function vCaja(db) {
  const abiertos = db.pedidos.filter(p => !p.cobrado);
  const mesas = {};
  abiertos.forEach(p => { (mesas[p.mesa] ||= []).push(p); });
  const promedio = db.mesasCobradas ? db.cobrado / db.mesasCobradas : 0;
  const enCocina = abiertos.filter(p => estadoGeneral(p) === "nuevo" || estadoGeneral(p) === "prep").length;

  return `<div class="admin"><div class="a-top">${logo(esc(db.local.nombre))}${navPersonal(db, "caja")}</div>
  <div class="a-body">
    <div class="a-head"><div><h1>Caja y salón</h1><p>Mesas abiertas, avisos de las mesas y cobro.</p></div><span class="badge gray">${hora(Date.now())}</span></div>

    ${db.llamadas.length ? `<div class="calls">${db.llamadas.map(l => `
      <div class="call"><div><b>Mesa ${esc(l.mesa)} ${l.tipo === "cuenta" ? "pide la cuenta" : "llama al mozo"}</b><small>${hace(l.t)}${l.tipo === "cuenta" ? " · Total " + soles((mesas[l.mesa] || []).reduce((a, p) => a + totalPedido(p), 0)) : ""}</small></div>
      <button class="btn primary sm" onclick="atender('${esc(l.mesa)}','${l.tipo}')">Atendido</button></div>`).join("")}</div>` : ""}

    <div class="stats">
      <div class="stat"><small>Mesas abiertas</small><b>${Object.keys(mesas).length}</b></div>
      <div class="stat"><small>Pedidos en preparación</small><b>${enCocina}</b></div>
      <div class="stat"><small>Ticket promedio</small><b>${soles(promedio)}</b></div>
      <div class="stat dark"><small>Cobrado hoy</small><b>${soles(db.cobrado)}</b></div>
    </div>

    ${Object.keys(mesas).length ? `<div class="tables">${Object.entries(mesas).sort((a, b) => a[0] - b[0]).map(([m, ps]) => {
      const lines = {};
      ps.forEach(p => p.items.forEach(i => { lines[i.n] ||= { q: 0, p: i.p }; lines[i.n].q += i.q; }));
      const tot = ps.reduce((a, p) => a + totalPedido(p), 0);
      const servida = ps.every(p => estadoGeneral(p) === "entregado");
      const porLlevar = !servida && ps.every(p => ["listo", "entregado"].includes(estadoGeneral(p)));
      const pide = db.llamadas.some(l => l.mesa === m && l.tipo === "cuenta");
      return `<div class="tcard ${pide ? "pend" : ""}">
        <div class="tcard-h"><b>Mesa ${esc(m)}</b><span class="badge ${pide ? "wait" : servida || porLlevar ? "ok" : "blue"}">${pide ? "Pide la cuenta" : servida ? "Servida" : porLlevar ? "Por llevar a la mesa" : "En preparación"}</span></div>
        <ul>${Object.entries(lines).map(([n, l]) => `<li><span>${l.q} × ${esc(n)}</span><span>${soles(l.p * l.q)}</span></li>`).join("")}</ul>
        <div class="sum"><span>Total</span><span>${soles(tot)}</span></div>
        <button class="btn lima" onclick="cobrar('${esc(m)}')">Cobrar y liberar mesa</button>
      </div>`; }).join("")}</div>`
    : `<div class="empty-a">No hay mesas con pedidos.</div>`}
  </div></div>`;
}

function vCarta(db) {
  const base = location.href.split("#")[0];
  const top = Object.entries(db.vendidos).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<div class="admin"><div class="a-top">${logo(esc(db.local.nombre))}${navPersonal(db, "carta")}</div>
  <div class="a-body">
    <div class="a-head"><div><h1>Carta y mesas</h1><p>Lo que cambies aquí se ve al instante en el celular de las mesas.</p></div></div>
    <div class="panel-grid">
      <div class="card">
        <h3>Carta</h3>
        <p>Precio, a qué pantalla va cada plato y si hay o no.</p>
        <div class="mrow head"><span>Plato</span><span>Precio</span><span class="dst">Va a</span><span>Hay</span><span></span></div>
        ${cats(db).map(c => `<div class="cat-t">${esc(c)}</div>` + db.carta.filter(i => i.cat === c).map(i => `
          <div class="mrow">
            <div class="nm"><b>${esc(i.n)}</b><small>${esc(i.d)}</small></div>
            <input type="number" min="0" step="0.5" value="${i.p}" aria-label="Precio de ${esc(i.n)}" onchange="editar('${i.id}','p',+this.value)">
            <select class="dst" aria-label="Pantalla de ${esc(i.n)}" onchange="editar('${i.id}','dest',this.value)">
              <option value="cocina" ${i.dest === "cocina" ? "selected" : ""}>Cocina</option>
              <option value="barra" ${i.dest === "barra" ? "selected" : ""}>Barra</option>
            </select>
            <button class="switch ${i.agotado ? "" : "on"}" role="switch" aria-checked="${!i.agotado}" aria-label="Disponible" onclick="editar('${i.id}','agotado',${!i.agotado})"></button>
            <button class="del" aria-label="Borrar ${esc(i.n)}" onclick="borrar('${i.id}')">${ic("trash")}</button>
          </div>`).join("")).join("")}
      </div>

      <div style="display:grid;gap:18px">
        <div class="card form">
          <h3>Agregar plato</h3>
          <p>Aparece en la carta apenas lo guardas.</p>
          <label>Nombre<input id="nn" placeholder="Ej.: Parihuela"></label>
          <label>Descripción<input id="nd" placeholder="Ej.: Sopa de mariscos"></label>
          <div class="two">
            <label>Precio (S/)<input id="np" type="number" min="0" step="0.5" placeholder="35"></label>
            <label>Categoría<input id="nc" list="cats" placeholder="Fondos"><datalist id="cats">${cats(db).map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
          </div>
          <label>Va a la pantalla de<select id="ns"><option value="cocina">Cocina</option><option value="barra">Barra</option></select></label>
          <button class="btn primary big" onclick="agregar()">Guardar plato</button>
        </div>

        <div class="card form">
          <h3>Restaurante</h3>
          <p>Lo que ve el cliente al tocar el sticker.</p>
          <label>Nombre<input value="${esc(db.local.nombre)}" onchange="editarLocal('nombre',this.value)"></label>
          <label>Frase corta<input value="${esc(db.local.sub)}" onchange="editarLocal('sub',this.value)"></label>
          <label>Color<div class="color-row">${COLORES.map(c => `<button style="background:${c}" class="${db.local.color === c ? "on" : ""}" aria-label="Color ${c}" onclick="editarLocal('color','${c}')"></button>`).join("")}</div></label>
          <label>Número de mesas<input type="number" min="1" max="60" value="${db.mesas}" onchange="editarMesas(+this.value)"></label>
        </div>

        <div class="card">
          <h3>Links de los stickers</h3>
          <p>Cada link va grabado en el sticker NFC de su mesa y en su QR.</p>
          <ul class="links">${Array.from({ length: db.mesas }, (_, k) => { const u = `${base}#mesa/${k + 1}`; return `<li><b>Mesa ${k + 1}</b><code>${esc(u)}</code><button class="del" aria-label="Copiar link de la mesa ${k + 1}" onclick="copiar('${esc(u)}')">${ic("copy")}</button></li>`; }).join("")}</ul>
        </div>

        <div class="card form">
          <h3>Contraseña del personal</h3>
          <p>Al cambiarla, los demás equipos tendrán que ingresar de nuevo.</p>
          <label>Contraseña actual<input id="ca" type="password" autocomplete="current-password"></label>
          <label>Nueva contraseña<input id="cn" type="password" autocomplete="new-password" minlength="6"></label>
          <label>Repite la nueva<input id="cn2" type="password" autocomplete="new-password" minlength="6"></label>
          <button class="btn line big" onclick="cambiarClave()">Cambiar contraseña</button>
        </div>

        <div class="card">
          <h3>Lo más pedido hoy</h3>
          ${top.length ? `<ul class="top-items">${top.map(([n, q]) => `<li><span>${esc(n)}</span><b>${q}</b></li>`).join("")}</ul>` : `<p style="margin:0">Aún no hay mesas cobradas.</p>`}
        </div>
      </div>
    </div>
  </div></div>`;
}

/* =========================================================
   ACCIONES
   ========================================================= */
function irCat(c) { catActiva = c; render(); document.getElementById("cat-" + c)?.scrollIntoView({ behavior: "smooth" }); }

function cambiar(id, d, enHoja) {
  if (enHoja) window._obs = document.getElementById("obs")?.value || "";
  carrito[id] = Math.max(0, (carrito[id] || 0) + d);
  if (!carrito[id]) delete carrito[id];
  if (enHoja) { if (Object.keys(carrito).length) verCarrito(); else cerrar(); }
  render();
}
function cerrar() { const s = document.getElementById("sheet"); if (s) s.innerHTML = ""; render(); }

async function enviar() {
  const mesa = ruta().mesa;
  const nombre = document.getElementById("nombre").value.trim();
  sessionStorage.setItem(KEY + "-nombre", nombre);
  const datos = { mesa, nombre, obs: document.getElementById("obs").value.trim(), items: Object.entries(carrito).map(([id, q]) => ({ id, q })) };
  const btn = document.querySelector(".sheet .btn.primary"); if (btn) { btn.disabled = true; btn.textContent = "Enviando…"; }
  const r = await accion("enviar", datos);
  if (!r) { if (btn) { btn.disabled = false; btn.textContent = "Enviar a cocina"; } return; }
  carrito = {}; window._obs = "";
  document.getElementById("sheet").innerHTML = "";
  render();
  aviso("Pedido enviado. Ya lo están viendo en cocina");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function llamar(mesa, tipo) {
  if (DB.llamadas.some(l => l.mesa === mesa && l.tipo === tipo)) return;
  if (await accion("llamar", { mesa, llamada: tipo })) aviso(tipo === "cuenta" ? "Listo, te traen la cuenta" : "Listo, el mozo ya viene");
}
function mover(id, dest) { accion("mover", { id, dest }); }
function atender(mesa, tipo) { accion("atender", { mesa, llamada: tipo }); }
async function cobrar(mesa) { const r = await accion("cobrar", { mesa }); if (r) aviso(`Mesa ${mesa} cobrada (${soles(r.total)}) y libre`); }
function editar(id, campo, valor) { accion("editar", { id, campo, valor }); }
function borrar(id) { const i = DB.carta.find(x => x.id === id); if (i && confirm(`¿Borrar «${i.n}» de la carta?`)) accion("borrar", { id }); }
async function agregar() {
  const v = id => document.getElementById(id).value.trim();
  const n = v("nn"), p = parseFloat(v("np"));
  if (!n || !(p >= 0)) { aviso("Pon al menos nombre y precio"); return; }
  if (await accion("agregar", { n, d: v("nd"), p, cat: v("nc") || "Otros", dest: document.getElementById("ns").value })) aviso(`«${n}» agregado a la carta`);
}
function editarLocal(campo, valor) { accion("local", { campo, valor }); }
function editarMesas(n) { accion("local", { campo: "mesas", valor: n }); }
function copiar(t) { navigator.clipboard?.writeText(t).then(() => aviso("Link copiado"), () => aviso(t)); }

function aviso(t) {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const d = document.createElement("div"); d.className = "toast"; d.innerHTML = `<i></i>${esc(t)}`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 2800);
}

/* ---------- sonido ---------- */
let audio;
function iniciarTurno() {
  turno = true; sonido = true; sessionStorage.setItem(KEY + "-turno", "1");
  audio ||= new (window.AudioContext || window.webkitAudioContext)(); beep(); render();
}
function alternarSonido() { sonido = !sonido; if (sonido) { audio ||= new (window.AudioContext || window.webkitAudioContext)(); beep(); } render(); }
function beep() {
  if (!audio) return;
  [0, .16].forEach((d, k) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = k ? 1175 : 880; o.connect(g); g.connect(audio.destination);
    const t = audio.currentTime + d;
    g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .14);
    o.start(t); o.stop(t + .15);
  });
}
function revisarNuevos(primeraVez) {
  const { vista } = ruta();
  const db = load();
  let suena = false;
  db.pedidos.forEach(p => Object.keys(p.est).forEach(s => {
    const k = p.id + s;
    if (!vistos[k]) { vistos[k] = 1; if (!primeraVez && s === vista) suena = true; }
  }));
  if (vista === "caja" && !primeraVez && db.llamadas.length > (window._nLlam || 0)) suena = true;
  window._nLlam = db.llamadas.length;
  if (suena && sonido) beep();
}

/* ---------- pintar ---------- */
function render(desdeOtraPestana) {
  const r = ruta();
  const app = document.getElementById("app");
  if (document.querySelector(".sheet-bg")) return;
  if (desdeOtraPestana && document.activeElement?.matches("input,textarea,select")) return;
  if (!RESTAURANTE) { app.innerHTML = vAviso("Trytec Pedidos", "Acerca tu celular al sticker de tu mesa para ver la carta y pedir."); document.body.style.background = "#070D1F"; document.title = "Trytec Pedidos"; return; }
  if (FALLO) { app.innerHTML = vFallo(); document.body.style.background = "#070D1F"; return; }
  if (esPersonal() && !token) { app.innerHTML = vIngreso(); document.body.style.background = "#070D1F"; document.title = "Ingreso del personal"; return; }
  const db = load();
  if (!db) { app.innerHTML = `<div class="night" style="display:grid;place-items:center"><div style="text-align:center;color:#A9B3CC"><span class="ripple" style="display:block;margin:0 auto 22px"></span>Conectando…</div></div>`; return; }
  const y = window.scrollY;
  app.innerHTML =
    r.vista === "mesa" ? vMesa(db, r.mesa) :
    r.vista === "cocina" ? vEstacion(db, "cocina") :
    r.vista === "barra" ? vEstacion(db, "barra") :
    r.vista === "caja" ? vCaja(db) :
    r.vista === "carta" ? vCarta(db) : vBienvenida(db);
  document.body.style.background = ["cocina", "barra"].includes(r.vista) ? "#070D1F" : "";
  document.title = r.vista === "mesa" ? `${db.local.nombre} · Mesa ${r.mesa}` : ["cocina", "barra", "caja", "carta"].includes(r.vista) ? `${r.vista[0].toUpperCase() + r.vista.slice(1)} · ${db.local.nombre}` : db.local.nombre;
  window.scrollTo(0, y);
}

window.addEventListener("hashchange", () => { carrito = {}; window._obs = ""; window.scrollTo(0, 0); authInfo = null; if (modo() !== modoWs) reconectar(); render(); });
setInterval(() => { if (["cocina", "barra", "caja"].includes(ruta().vista)) render(true); }, 15000);
render();
traer();
conectar();
