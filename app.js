/* =========================================================
   Trytec Pedidos — demo
   Vistas: inicio · cliente (por mesa) · cocina · barra · caja · panel · todo junto
   Los datos se guardan en este navegador (localStorage) y se
   sincronizan entre pestañas. La versión real usará una base de datos.
   ========================================================= */

const KEY = "trytec-pedidos-v2";

const COLORES = ["#0B1530", "#2E5BFF", "#0E5E6F", "#7A1F2B", "#1F2937", "#14532D"];

const DEMO = () => ({
  local: { nombre: "La Ola Cevichería", sub: "Cocina marina · Miraflores", iniciales: "LO", color: "#0B1530" },
  mesas: 8,
  carta: [
    { id: "e1", cat: "Entradas", n: "Leche de tigre", d: "Clásica, con chicharrón de pota", p: 18, dest: "cocina" },
    { id: "e2", cat: "Entradas", n: "Causa limeña", d: "Rellena de pollo y palta", p: 22, dest: "cocina" },
    { id: "e3", cat: "Entradas", n: "Choritos a la chalaca", d: "Media docena", p: 24, dest: "cocina" },
    { id: "f1", cat: "Fondos", n: "Ceviche clásico", d: "Pescado del día, camote y choclo", p: 38, dest: "cocina" },
    { id: "f2", cat: "Fondos", n: "Arroz con mariscos", d: "Con salsa criolla", p: 42, dest: "cocina" },
    { id: "f3", cat: "Fondos", n: "Jalea mixta", d: "Para compartir", p: 48, dest: "cocina" },
    { id: "f4", cat: "Fondos", n: "Lomo saltado", d: "Con papas fritas y arroz", p: 39, dest: "cocina", agotado: true },
    { id: "b1", cat: "Bebidas", n: "Chicha morada", d: "Jarra de 1 litro", p: 16, dest: "barra" },
    { id: "b2", cat: "Bebidas", n: "Limonada frozen", d: "Vaso grande", p: 12, dest: "barra" },
    { id: "b3", cat: "Bebidas", n: "Inca Kola 500 ml", d: "Helada", p: 7, dest: "barra" },
    { id: "b4", cat: "Bebidas", n: "Pisco sour", d: "Clásico, con pisco quebranta", p: 22, dest: "barra" },
    { id: "b5", cat: "Bebidas", n: "Cerveza Cusqueña", d: "Botella de 620 ml", p: 14, dest: "barra" },
    { id: "p1", cat: "Postres", n: "Suspiro limeño", d: "Receta de la casa", p: 14, dest: "cocina" },
    { id: "p2", cat: "Postres", n: "Picarones", d: "Con miel de chancaca", p: 15, dest: "cocina" },
  ],
  pedidos: [],
  cobrado: 0,
  mesasCobradas: 0,
  vendidos: {},
});

/* ---------- datos ---------- */
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.carta) return d; } catch (e) {}
  const d = DEMO(); localStorage.setItem(KEY, JSON.stringify(d)); return d;
}
function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); render(); }
const soles = n => "S/ " + n.toFixed(2);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const minutos = t => Math.floor((Date.now() - t) / 60000);
const hace = t => { const m = minutos(t); return m < 1 ? "Ahora" : m + " min"; };
const plato = (db, id) => db.carta.find(i => i.id === id) || { n: "(plato borrado)", p: 0, dest: "cocina" };
const cats = db => [...new Set(db.carta.map(i => i.cat))];
const totalPedido = (db, p) => p.items.reduce((a, i) => a + i.p * i.q, 0);

/* ---------- íconos ---------- */
const I = {
  cocina: '<path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-2 1-3 1.5-4 .5 1.5 1.5 2 2 2 0-2.5-.5-4.5.5-6.5z"/><path d="M6 21h12"/>',
  barra: '<path d="M6 3h12l-1.5 8a4.5 4.5 0 0 1-9 0z"/><path d="M12 15.5V21M8 21h8M7 7h10"/>',
  caja: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  panel: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  todo: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  bellOff: '<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8"/><path d="M10 20a2 2 0 0 0 4 0M3 3l18 18"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
};
const ic = (n, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24">${I[n]}</svg>`;
const SIMBOLO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="17" fill="#2E5BFF"/><path d="M20 31 A13 13 0 0 1 33 44" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M20 20 A24 24 0 0 1 44 44" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><circle cx="21" cy="43" r="5.5" fill="#C5F23D"/></svg>`;
const logo = (sub = "") => `<span class="tt-logo">${SIMBOLO}trytec${sub ? `<small>${sub}</small>` : ""}</span>`;

/* ---------- estado de la pantalla ---------- */
let carrito = {};
let catActiva = null;
let sonido = localStorage.getItem(KEY + "-sonido") === "1";
let vistos = new Set();

function ruta() {
  const h = location.hash.slice(1) || "inicio";
  const [vista, q] = h.split("?");
  return { vista, mesa: new URLSearchParams(q || "").get("mesa") || "1" };
}
function go(h) { location.hash = h; }

/* =========================================================
   INICIO
   ========================================================= */
function vInicio(db) {
  const ocupadas = new Set(db.pedidos.filter(p => !p.cobrado).map(p => p.mesa));
  const mesas = Array.from({ length: db.mesas }, (_, i) => String(i + 1));
  const scr = (v, icn, t, s, hl) => `<button class="scr ${hl ? "hl" : ""}" onclick="go('${v}')"><span class="ic">${ic(icn)}</span><b>${t}</b><small>${s}</small></button>`;
  return `
  <div class="night"><div class="home">
    <nav>${logo("Pedidos")}<span class="tag">Demo · ${esc(db.local.nombre)}</span></nav>

    <div class="home-grid">
      <div>
        <span class="eyebrow">Nuevo servicio de Trytec</span>
        <h1>Un toque en la mesa.<br>El pedido, <em>en cocina.</em></h1>
        <p class="lead">Tu cliente acerca el celular al sticker NFC de su mesa, ve la carta y pide. Cada plato llega solo a la pantalla de cocina o de barra. Menos espera, menos errores, menos mozos corriendo.</p>
        <div class="steps">
          <div><b>1</b>Toca el sticker</div>
          <div><b>2</b>Elige y envía</div>
          <div><b>3</b>Llega a cocina y barra</div>
        </div>
      </div>

      <div class="tap">
        <h3>Prueba como cliente</h3>
        <p>Cada mesa tiene su sticker con su propio link. Elige una.</p>
        <div class="mesas">${mesas.map(m => `<button class="mesa-btn ${ocupadas.has(m) ? "busy" : ""}" onclick="go('cliente?mesa=${m}')"><small>Mesa</small><span>${m}</span></button>`).join("")}</div>
        <div class="hint"><span class="ripple"></span>El punto lima indica una mesa con pedido abierto.</div>
      </div>
    </div>

    <section class="screens">
      <h2>Lo que ve el restaurante</h2>
      <p>Ábrelas en otra pestaña o en otro equipo del mismo navegador para verlas al mismo tiempo.</p>
      <div class="scr-grid">
        ${scr("cocina", "cocina", "Cocina", "Platos y postres, con sonido")}
        ${scr("barra", "barra", "Barra", "Bebidas y tragos")}
        ${scr("caja", "caja", "Caja", "Confirma y cobra cada mesa")}
        ${scr("panel", "panel", "Panel del dueño", "Carta, precios, agotados y links")}
        ${scr("todo", "todo", "Todo junto", "Para presentar en laptop", true)}
      </div>
    </section>

    <div class="foot"><span>Trytec · Un toque. Clientes que vuelven.</span><button onclick="reiniciar()">Reiniciar demo</button></div>
  </div></div>`;
}

/* =========================================================
   CLIENTE
   ========================================================= */
function vCliente(db, mesa) {
  const misPedidos = db.pedidos.filter(p => p.mesa === mesa && !p.cobrado);
  const n = Object.values(carrito).reduce((a, b) => a + b, 0);
  const total = Object.entries(carrito).reduce((a, [id, q]) => a + plato(db, id).p * q, 0);
  const categorias = cats(db);
  if (!categorias.includes(catActiva)) catActiva = categorias[0];
  const dark = isDark(db.local.color);

  return `
  <div class="client" style="--brand:${esc(db.local.color)};--brand-text:${dark ? "#fff" : "#0B1530"}">
    <div class="c-hero">
      <div class="c-top">
        <button class="c-back" onclick="go('inicio')">${ic("back")}Demo</button>
        <span class="c-mesa"><i></i>Mesa ${esc(mesa)}</span>
      </div>
      <div class="c-name">
        <div class="c-logo">${esc(db.local.iniciales)}</div>
        <div><h1>${esc(db.local.nombre)}</h1><p>${esc(db.local.sub)}</p></div>
      </div>
    </div>

    ${misPedidos.length ? `<div class="c-status"><h4>Tus pedidos</h4>${misPedidos.map(p => tarjetaCliente(db, p)).join("")}</div>` : ""}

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

function estadoPedido(p) {
  if (!p.confirmado) return { t: "Por confirmar", c: "wait", paso: 0 };
  if (p.items.every(i => i.listo)) return { t: "Listo, ya va a tu mesa", c: "ok", paso: 3 };
  if (p.items.some(i => i.listo || i.prep)) return { t: "Preparando", c: "blue", paso: 2 };
  return { t: "Recibido", c: "blue", paso: 1 };
}

function tarjetaCliente(db, p) {
  const e = estadoPedido(p);
  return `<div class="ord">
    <div class="ord-h"><span>Pedido #${p.num}</span><span class="badge ${e.c}">${e.t}</span></div>
    <div class="prog ${e.paso === 3 ? "done" : ""}">${[1, 2, 3].map(k => `<span class="${e.paso >= k ? "on" : ""}"></span>`).join("")}</div>
    <ul>${p.items.map(i => `<li class="${i.listo ? "ok" : ""}"><span>${i.q} × ${esc(i.n)}</span></li>`).join("")}</ul>
  </div>`;
}

function verCarrito() {
  const db = load();
  const lines = Object.entries(carrito);
  const total = lines.reduce((a, [id, q]) => a + plato(db, id).p * q, 0);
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
      <div class="s-total"><span>Total</span><span>${soles(total)}</span></div>
      <button class="btn primary big" onclick="enviar()">Enviar pedido</button>
      <button class="btn ghost big" onclick="cerrar()">Seguir viendo la carta</button>
      <p class="s-note">Pagas al final, en caja o con el mozo.</p>
    </div>
  </div>`;
}

/* =========================================================
   COCINA / BARRA
   ========================================================= */
function vPantalla(db, dest) {
  const tickets = [];
  db.pedidos.forEach(p => {
    if (!p.confirmado || p.cobrado) return;
    const its = p.items.filter(i => i.dest === dest && !i.listo);
    if (its.length) tickets.push({ p, its, prep: its.some(i => i.prep) });
  });
  const listosHoy = db.pedidos.reduce((a, p) => a + p.items.filter(i => i.dest === dest && i.listo).length, 0);
  const t = dest === "cocina" ? "Cocina" : "Barra";
  return `
  <div class="kds">
    <div class="kds-h">
      <div class="kds-t"><span class="ic">${ic(dest)}</span><div><h1>${t}</h1><p>${tickets.length} en cola · ${listosHoy} listos hoy</p></div></div>
      <div class="kds-a">
        <button class="pillbtn ${sonido ? "on" : ""}" onclick="activarSonido()">${ic(sonido ? "bell" : "bellOff")}${sonido ? "Sonido activo" : "Activar sonido"}</button>
        <button class="pillbtn" onclick="go('inicio')">${ic("home")}Salir</button>
      </div>
    </div>
    ${tickets.length ? `<div class="board">${tickets.map(({ p, its, prep }) => {
      const m = minutos(p.tConf || p.t);
      return `
      <div class="tk ${!prep && m < 1 ? "new" : ""}">
        <div class="tk-h"><div><b>Mesa ${esc(p.mesa)}</b><small>Pedido #${p.num}</small></div><span class="tk-time ${m >= 15 ? "late" : ""}">${hace(p.tConf || p.t)}</span></div>
        <ul>${its.map(i => `<li><b>${i.q}×</b>${esc(i.n)}</li>`).join("")}</ul>
        ${p.obs ? `<div class="ob">Nota: ${esc(p.obs)}</div>` : ""}
        <div class="st"><i class="${prep ? "prep" : ""}"></i>${prep ? "Preparando" : "Por empezar"}</div>
        <div class="act">${prep
          ? `<button class="btn lima" onclick="avanzar('${p.id}','${dest}')">Listo para servir</button>`
          : `<button class="btn primary" onclick="avanzar('${p.id}','${dest}')">Empezar</button>`}</div>
      </div>`; }).join("")}</div>`
    : `<div class="empty-k"><span class="ripple"></span><b>Sin pedidos por ahora</b>Cuando una mesa pida, aparecerá aquí${sonido ? " con sonido" : ""}.</div>`}
  </div>`;
}

/* =========================================================
   ADMIN: CAJA y PANEL
   ========================================================= */
function adminTop(activo) {
  const b = (v, icn, t) => `<button class="${activo === v ? "on" : ""}" onclick="go('${v}')">${ic(icn)}${t}</button>`;
  return `<div class="a-top">${logo("Pedidos")}<div class="a-nav">${b("caja", "caja", "Caja")}${b("panel", "panel", "Panel")}${b("inicio", "home", "Inicio")}</div></div>`;
}

function vCaja(db) {
  const abiertos = db.pedidos.filter(p => !p.cobrado);
  const mesas = {};
  abiertos.forEach(p => { (mesas[p.mesa] ||= []).push(p); });
  const porConfirmar = abiertos.filter(p => !p.confirmado).length;
  const promedio = db.mesasCobradas ? db.cobrado / db.mesasCobradas : 0;

  return `<div class="admin">${adminTop("caja")}
  <div class="a-body">
    <div class="a-head"><div><h1>Caja</h1><p>El primer pedido de cada mesa se confirma aquí. Los siguientes pasan directo a cocina y barra.</p></div></div>
    <div class="stats">
      <div class="stat"><small>Mesas abiertas</small><b>${Object.keys(mesas).length}</b></div>
      <div class="stat"><small>Por confirmar</small><b>${porConfirmar}</b></div>
      <div class="stat"><small>Ticket promedio</small><b>${soles(promedio)}</b></div>
      <div class="stat dark"><small>Cobrado hoy</small><b>${soles(db.cobrado)}</b></div>
    </div>
    ${Object.keys(mesas).length ? `<div class="tables">${Object.entries(mesas).sort((a, b) => a[0] - b[0]).map(([m, ps]) => {
      const pend = ps.some(p => !p.confirmado);
      const lines = {};
      ps.forEach(p => p.items.forEach(i => { lines[i.n] ||= { q: 0, p: i.p }; lines[i.n].q += i.q; }));
      const tot = ps.reduce((a, p) => a + totalPedido(db, p), 0);
      const todoListo = ps.every(p => p.confirmado && p.items.every(i => i.listo));
      return `<div class="tcard ${pend ? "pend" : ""}">
        <div class="tcard-h"><b>Mesa ${esc(m)}</b><span class="badge ${pend ? "wait" : todoListo ? "ok" : "blue"}">${pend ? "Por confirmar" : todoListo ? "Servida" : "En preparación"}</span></div>
        <ul>${Object.entries(lines).map(([n, l]) => `<li><span>${l.q} × ${esc(n)}</span><span>${soles(l.p * l.q)}</span></li>`).join("")}</ul>
        <div class="sum"><span>Total</span><span>${soles(tot)}</span></div>
        ${pend ? `<button class="btn primary" onclick="confirmar('${esc(m)}')">Confirmar pedido</button>`
               : `<button class="btn lima" onclick="cobrar('${esc(m)}')">Cobrar y liberar mesa</button>`}
      </div>`; }).join("")}</div>`
    : `<div class="empty-a">No hay mesas con pedidos. Haz un pedido desde una mesa para verlo aquí.</div>`}
  </div></div>`;
}

function vPanel(db) {
  const base = location.origin + location.pathname;
  const top = Object.entries(db.vendidos).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const disp = db.carta.filter(i => !i.agotado).length;

  return `<div class="admin">${adminTop("panel")}
  <div class="a-body">
    <div class="a-head"><div><h1>Panel del dueño</h1><p>Lo que cambies aquí se ve al instante en la carta de las mesas.</p></div>
      <button class="btn line sm" onclick="go('cliente?mesa=1')">Ver carta como cliente</button></div>

    <div class="stats">
      <div class="stat"><small>Platos en la carta</small><b>${db.carta.length}</b></div>
      <div class="stat"><small>Disponibles</small><b>${disp}</b></div>
      <div class="stat"><small>Mesas con sticker</small><b>${db.mesas}</b></div>
      <div class="stat dark"><small>Vendido hoy</small><b>${soles(db.cobrado)}</b></div>
    </div>

    <div class="panel-grid">
      <div class="card">
        <h3>Carta</h3>
        <p>Cambia precios, a qué pantalla va cada plato y si está disponible.</p>
        <div class="mrow head"><span>Plato</span><span>Precio</span><span class="dst">Va a</span><span>Disponible</span><span></span></div>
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
          <label>Nombre<input id="nn" placeholder="Ej.: Tiradito de pescado"></label>
          <label>Descripción<input id="nd" placeholder="Ej.: En crema de ají amarillo"></label>
          <div class="two">
            <label>Precio (S/)<input id="np" type="number" min="0" step="0.5" placeholder="35"></label>
            <label>Categoría<input id="nc" list="cats" placeholder="Fondos"><datalist id="cats">${cats(db).map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
          </div>
          <label>Va a la pantalla de<select id="ns"><option value="cocina">Cocina</option><option value="barra">Barra</option></select></label>
          <button class="btn primary big" onclick="agregar()">Guardar plato</button>
        </div>

        <div class="card form">
          <h3>Tu restaurante</h3>
          <p>Nombre y color que ve el cliente al tocar el sticker.</p>
          <label>Nombre<input value="${esc(db.local.nombre)}" onchange="editarLocal('nombre',this.value)"></label>
          <label>Frase corta<input value="${esc(db.local.sub)}" onchange="editarLocal('sub',this.value)"></label>
          <label>Color principal<div class="color-row">${COLORES.map(c => `<button style="background:${c}" class="${db.local.color === c ? "on" : ""}" aria-label="Color ${c}" onclick="editarLocal('color','${c}')"></button>`).join("")}</div></label>
          <label>Número de mesas<input type="number" min="1" max="40" value="${db.mesas}" onchange="editarMesas(+this.value)"></label>
        </div>

        <div class="card">
          <h3>Links para los stickers NFC</h3>
          <p>Cada link se graba en el sticker de su mesa (y en su QR de respaldo).</p>
          <ul class="links">${Array.from({ length: db.mesas }, (_, k) => { const u = `${base}#cliente?mesa=${k + 1}`; return `<li><b>Mesa ${k + 1}</b><code>${esc(u)}</code><button class="del" aria-label="Copiar link de la mesa ${k + 1}" onclick="copiar('${esc(u)}')">${ic("copy")}</button></li>`; }).join("")}</ul>
        </div>

        <div class="card">
          <h3>Lo más pedido hoy</h3>
          ${top.length ? `<ul class="top-items">${top.map(([n, q]) => `<li><span>${esc(n)}</span><b>${q}</b></li>`).join("")}</ul>` : `<p style="margin:0">Aún no hay ventas cobradas.</p>`}
        </div>
      </div>
    </div>
  </div></div>`;
}

/* =========================================================
   TODO JUNTO
   ========================================================= */
function vTodo() {
  return `<div class="show">
    <iframe src="#cliente?mesa=5" title="Celular del cliente"></iframe>
    <iframe src="#cocina" title="Cocina"></iframe>
    <iframe src="#barra" title="Barra"></iframe>
  </div>
  <div class="show-bar"><button class="btn lima sm" onclick="go('caja')">${ic("caja")}Caja</button><button class="btn primary sm" onclick="go('inicio')">${ic("home")}Inicio</button></div>`;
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
  const yaConfirmada = db.pedidos.some(p => p.mesa === mesa && !p.cobrado && p.confirmado);
  db.pedidos.push({
    id: "p" + Date.now(), num: db.pedidos.length + 1, mesa, t: Date.now(), tConf: yaConfirmada ? Date.now() : null,
    obs: document.getElementById("obs").value.trim(),
    confirmado: yaConfirmada,
    items: Object.entries(carrito).map(([id, q]) => { const i = plato(db, id); return { id, n: i.n, p: i.p, dest: i.dest, q, prep: false, listo: false }; }),
  });
  carrito = {}; window._obs = "";
  document.getElementById("sheet").innerHTML = "";
  save(db);
  aviso(yaConfirmada ? "Pedido enviado a cocina y barra" : "Pedido enviado. La caja lo confirma en un momento");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function avanzar(pid, dest) {
  const db = load();
  const p = db.pedidos.find(x => x.id === pid); if (!p) return;
  const its = p.items.filter(i => i.dest === dest && !i.listo);
  const yaPrep = its.some(i => i.prep);
  its.forEach(i => { if (yaPrep) i.listo = true; else i.prep = true; });
  save(db);
}

function confirmar(mesa) {
  const db = load();
  db.pedidos.forEach(p => { if (p.mesa === mesa && !p.cobrado && !p.confirmado) { p.confirmado = true; p.tConf = Date.now(); } });
  save(db);
  aviso(`Mesa ${mesa} confirmada: ya está en cocina y barra`);
}

function cobrar(mesa) {
  const db = load();
  let tot = 0;
  db.pedidos.forEach(p => {
    if (p.mesa === mesa && !p.cobrado) {
      p.cobrado = true; tot += totalPedido(db, p);
      p.items.forEach(i => { db.vendidos[i.n] = (db.vendidos[i.n] || 0) + i.q; });
    }
  });
  db.cobrado += tot; db.mesasCobradas += 1;
  save(db);
  aviso(`Mesa ${mesa} cobrada (${soles(tot)}) y libre`);
}

function editar(id, campo, valor) {
  const db = load();
  const i = db.carta.find(x => x.id === id); if (!i) return;
  i[campo] = valor; save(db);
}
function borrar(id) {
  const db = load();
  const i = db.carta.find(x => x.id === id);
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
  const db = load();
  db.local[campo] = valor;
  if (campo === "nombre") db.local.iniciales = valor.replace(/^(la|el|los|las)\s+/i, "").split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "R";
  save(db);
}
function editarMesas(n) { const db = load(); db.mesas = Math.min(40, Math.max(1, n || 1)); save(db); }
function copiar(t) { navigator.clipboard?.writeText(t).then(() => aviso("Link copiado"), () => aviso(t)); }

function reiniciar() {
  if (!confirm("¿Reiniciar la demo? Se borran pedidos y cambios de la carta.")) return;
  localStorage.removeItem(KEY); vistos = new Set(); carrito = {}; render(); aviso("Demo reiniciada");
}

function aviso(t) {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const d = document.createElement("div"); d.className = "toast"; d.innerHTML = `<i></i>${esc(t)}`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 2800);
}

function isDark(hex) {
  const h = (hex || "#000").replace("#", ""); const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  const r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 < 150;
}

/* ---------- sonido ---------- */
let audio;
function activarSonido() {
  sonido = !sonido; localStorage.setItem(KEY + "-sonido", sonido ? "1" : "0");
  if (sonido) { audio ||= new (window.AudioContext || window.webkitAudioContext)(); beep(); }
  render();
}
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
  const nuevos = db.pedidos.filter(p => p.confirmado && !vistos.has(p.id));
  if (!primeraVez && sonido && (vista === "cocina" || vista === "barra") && nuevos.some(p => p.items.some(i => i.dest === vista))) beep();
  nuevos.forEach(p => vistos.add(p.id));
}

/* ---------- pintar ---------- */
function render(desdeOtraPestana) {
  const { vista, mesa } = ruta();
  const app = document.getElementById("app");
  if (document.querySelector(".sheet-bg")) return;                       // no pisar el carrito abierto
  if (vista === "todo" && app.querySelector(".show")) return;            // no recargar las pantallas
  if (desdeOtraPestana && document.activeElement?.matches("input,textarea,select")) return; // no cortar lo que escribes
  const db = load();
  const y = window.scrollY;
  app.innerHTML =
    vista === "cliente" ? vCliente(db, mesa) :
    vista === "cocina" ? vPantalla(db, "cocina") :
    vista === "barra" ? vPantalla(db, "barra") :
    vista === "caja" ? vCaja(db) :
    vista === "panel" ? vPanel(db) :
    vista === "todo" ? vTodo() : vInicio(db);
  document.body.style.background = (vista === "cocina" || vista === "barra" || vista === "inicio" || vista === "todo") ? "#070D1F" : "";
  window.scrollTo(0, y);
}

window.addEventListener("hashchange", () => { carrito = {}; window._obs = ""; window.scrollTo(0, 0); render(); });
window.addEventListener("storage", e => { if (e.key === KEY || e.key === null) { revisarNuevos(); render(true); } });
setInterval(() => { const v = ruta().vista; if (v === "cocina" || v === "barra" || v === "caja") render(true); }, 20000);
revisarNuevos(true);
render();
