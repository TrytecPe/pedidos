/* =========================================================
   Trytec Pedidos
   Cliente:   #mesa/5   (link que se graba en el sticker NFC de cada mesa)
   Personal:  #cocina · #barra · #caja · #carta
   Por ahora los datos viven en este navegador (localStorage) y se
   sincronizan entre pestañas. Restaurante ficticio de ejemplo.
   ========================================================= */

const KEY = "trytec-pedidos-v3";
const COLORES = ["#0B1530", "#2E5BFF", "#0E5E6F", "#7A1F2B", "#1F2937", "#14532D"];
const ESTADOS = ["nuevo", "prep", "listo", "entregado"];
const ETIQ = { nuevo: "Recibido", prep: "Preparando", listo: "Listo", entregado: "En tu mesa" };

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
});

/* ---------- datos ---------- */
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.carta) return d; } catch (e) {}
  const d = INICIAL(); localStorage.setItem(KEY, JSON.stringify(d)); return d;
}
function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); render(); }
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
  return `<div class="${oscuro ? "s-nav" : "a-nav"}">${b("cocina", "cocina", "Cocina", enCola("cocina"))}${b("barra", "barra", "Barra", enCola("barra"))}${b("caja", "caja", "Caja", llamadas)}${b("carta", "carta", "Carta")}</div>`;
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

    ${db.llamadas.length ? `<div class="calls">${db.llamadas.map((l, k) => `
      <div class="call"><div><b>Mesa ${esc(l.mesa)} ${l.tipo === "cuenta" ? "pide la cuenta" : "llama al mozo"}</b><small>${hace(l.t)}${l.tipo === "cuenta" ? " · Total " + soles((mesas[l.mesa] || []).reduce((a, p) => a + totalPedido(p), 0)) : ""}</small></div>
      <button class="btn primary sm" onclick="atender(${k})">Atendido</button></div>`).join("")}</div>` : ""}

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
  const base = location.origin + location.pathname;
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

function enviar() {
  const db = load();
  const mesa = ruta().mesa;
  const nombre = document.getElementById("nombre").value.trim();
  sessionStorage.setItem(KEY + "-nombre", nombre);
  const items = Object.entries(carrito).map(([id, q]) => { const i = plato(db, id); return { id, n: i.n, p: i.p, dest: i.dest, q }; });
  const est = {}; items.forEach(i => { est[i.dest] = "nuevo"; });
  db.pedidos.push({ id: "p" + Date.now(), num: db.pedidos.length + 1, mesa, nombre, t: Date.now(), obs: document.getElementById("obs").value.trim(), items, est, cobrado: false });
  carrito = {}; window._obs = "";
  document.getElementById("sheet").innerHTML = "";
  save(db);
  aviso("Pedido enviado. Ya lo están viendo en cocina");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function llamar(mesa, tipo) {
  const db = load();
  if (db.llamadas.some(l => l.mesa === mesa && l.tipo === tipo)) return;
  db.llamadas.push({ mesa, tipo, t: Date.now() });
  save(db);
  aviso(tipo === "cuenta" ? "Listo, te traen la cuenta" : "Listo, el mozo ya viene");
}

function mover(pid, dest) {
  const db = load();
  const p = db.pedidos.find(x => x.id === pid); if (!p) return;
  const k = ESTADOS.indexOf(p.est[dest]);
  if (k < 3) p.est[dest] = ESTADOS[k + 1];
  save(db);
}

function atender(k) { const db = load(); db.llamadas.splice(k, 1); save(db); }

function cobrar(mesa) {
  const db = load();
  let tot = 0;
  db.pedidos.forEach(p => {
    if (p.mesa === mesa && !p.cobrado) {
      p.cobrado = true; tot += totalPedido(p);
      p.items.forEach(i => { db.vendidos[i.n] = (db.vendidos[i.n] || 0) + i.q; });
    }
  });
  db.llamadas = db.llamadas.filter(l => l.mesa !== mesa);
  db.cobrado += tot; db.mesasCobradas += 1;
  save(db);
  aviso(`Mesa ${mesa} cobrada (${soles(tot)}) y libre`);
}

function editar(id, campo, valor) { const db = load(); const i = db.carta.find(x => x.id === id); if (!i) return; i[campo] = valor; save(db); }
function borrar(id) {
  const db = load(); const i = db.carta.find(x => x.id === id);
  if (!i || !confirm(`¿Borrar «${i.n}» de la carta?`)) return;
  db.carta = db.carta.filter(x => x.id !== id); save(db);
}
function agregar() {
  const v = id => document.getElementById(id).value.trim();
  const n = v("nn"), p = parseFloat(v("np")), c = v("nc") || "Otros";
  if (!n || !(p >= 0)) { aviso("Pon al menos nombre y precio"); return; }
  const db = load();
  db.carta.push({ id: "x" + Date.now(), cat: c, n, d: v("nd"), p, dest: document.getElementById("ns").value });
  save(db); aviso(`«${n}» agregado a la carta`);
}
function editarLocal(campo, valor) {
  const db = load(); db.local[campo] = valor;
  if (campo === "nombre") db.local.iniciales = valor.replace(/^(la|el|los|las)\s+/i, "").split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "R";
  save(db);
}
function editarMesas(n) { const db = load(); db.mesas = Math.min(60, Math.max(1, n || 1)); save(db); }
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
  const db = load();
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

window.addEventListener("hashchange", () => { carrito = {}; window._obs = ""; window.scrollTo(0, 0); render(); });
window.addEventListener("storage", e => { if (e.key === KEY || e.key === null) { revisarNuevos(); render(true); } });
setInterval(() => { if (["cocina", "barra", "caja"].includes(ruta().vista)) render(true); }, 15000);
revisarNuevos(true);
render();
