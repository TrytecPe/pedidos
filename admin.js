/* =========================================================
   Trytec Pedidos — panel del administrador (dueño de Trytec)
   Solo aquí se crean restaurantes, se cambia su contraseña y se pausan.
   ========================================================= */

const SERVIDOR = location.hostname === "localhost" ? "http://localhost:8787" : "https://trytec-pedidos-api.bahiadecuba.workers.dev";
const BASE = location.href.split("#")[0].split("?")[0].replace(/admin\.html$/, "");
const TK = "trytec-pedidos-admin";
let token = sessionStorage.getItem(TK) || "";
let lista = null;
let abierto = null;   // restaurante con links desplegados
let creado = null;    // datos del último creado (para copiar el mensaje)

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const soles = n => "S/ " + (n || 0).toFixed(2);
const SIMBOLO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="17" fill="#2E5BFF"/><path d="M20 31 A13 13 0 0 1 33 44" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M20 20 A24 24 0 0 1 44 44" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><circle cx="21" cy="43" r="5.5" fill="#C5F23D"/></svg>`;
const logo = sub => `<span class="tt-logo">${SIMBOLO}trytec${sub ? `<small>${sub}</small>` : ""}</span>`;
const ojo = '<svg class="i" viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const slug = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const linkMesa = (id, n) => `${BASE}?r=${id}#mesa/${n}`;
const linkPersonal = id => `${BASE}?r=${id}#cocina`;

async function api(que, datos = {}) {
  try {
    const r = await fetch(`${SERVIDOR}/admin/${que}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: JSON.stringify(datos) });
    const j = await r.json();
    if (r.status === 401 && que !== "entrar") { token = ""; sessionStorage.removeItem(TK); render(); aviso("Vuelve a ingresar"); return null; }
    if (!r.ok) { aviso(j.error || "No se pudo"); return null; }
    return j;
  } catch (e) { aviso("Sin conexión. Revisa tu internet"); return null; }
}

/* ---------- vistas ---------- */
function vIngreso() {
  return `<div class="night login-wrap">
    <form class="login-card" onsubmit="event.preventDefault();entrar()">
      <div class="login-ic">${SIMBOLO}</div>
      <span class="eyebrow">Solo para Trytec</span>
      <h2>Panel de administrador</h2>
      <p>Aquí creas y administras los restaurantes que contratan Trytec Pedidos.</p>
      <label class="fld"><span>Clave de administrador</span><div class="fld-in">
        <input id="clave" type="password" autocomplete="current-password" placeholder="••••••" required>
        <button type="button" class="eye" aria-label="Mostrar clave" onclick="const i=this.previousElementSibling;i.type=i.type==='password'?'text':'password';this.classList.toggle('on')">${ojo}</button>
      </div></label>
      <p id="err" class="login-err" role="alert"></p>
      <button class="btn primary big" type="submit">Entrar</button>
    </form>
    <div class="login-foot">${logo()}<span>Pedidos con un toque</span></div>
  </div>`;
}

function vPanel() {
  const rs = lista || [];
  const activos = rs.filter(r => r.activo).length;
  const pedidos = rs.reduce((a, r) => a + (r.pedidosHoy || 0), 0);
  const cobrado = rs.reduce((a, r) => a + (r.cobrado || 0), 0);
  return `<div class="admin">
    <div class="a-top">${logo("Admin")}<div class="a-nav"><button class="on">Restaurantes</button><button onclick="cargar()">Actualizar</button><button onclick="salir()">Salir</button></div></div>
    <div class="a-body">
      <div class="a-head"><div><h1>Restaurantes</h1><p>Crea la cuenta de cada cliente, pásale sus links y su contraseña, y páusala si deja de pagar.</p></div></div>
      <div class="stats">
        <div class="stat"><small>Restaurantes</small><b>${rs.length}</b></div>
        <div class="stat"><small>Activos</small><b>${activos}</b></div>
        <div class="stat"><small>Pedidos hoy</small><b>${pedidos}</b></div>
        <div class="stat dark"><small>Cobrado hoy (todos)</small><b>${soles(cobrado)}</b></div>
      </div>

      <div class="panel-grid">
        <div style="display:grid;gap:14px;align-content:start">
          ${creado ? vCreado() : ""}
          ${lista === null ? `<div class="empty-a">Cargando…</div>` : rs.length ? rs.map(vResto).join("") : `<div class="empty-a">Aún no hay restaurantes. Crea el primero con el formulario.</div>`}
        </div>
        ${vNuevo()}
      </div>
    </div>
  </div>`;
}

function vResto(r) {
  const ab = abierto === r.id;
  return `<div class="card" style="${r.activo ? "" : "background:#F7F8FB"}">
    <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
      <div><h3 style="margin:0">${esc(r.nombre)}</h3><small style="color:var(--grafito)">Código: <b>${esc(r.id)}</b>${r.contacto ? " · " + esc(r.contacto) : ""}</small></div>
      <span class="badge ${r.error ? "gray" : r.activo ? "ok" : "wait"}">${r.error ? "Sin respuesta" : r.activo ? "Activo" : "Pausado"}</span>
    </div>
    <div class="top-items" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0 4px;font-size:13px;color:var(--grafito)">
      <div><b style="display:block;font-family:var(--display);font-size:20px;color:var(--noche)">${r.mesas ?? "–"}</b>mesas</div>
      <div><b style="display:block;font-family:var(--display);font-size:20px;color:var(--noche)">${r.platos ?? "–"}</b>platos</div>
      <div><b style="display:block;font-family:var(--display);font-size:20px;color:var(--noche)">${r.pedidosHoy ?? "–"}</b>pedidos hoy</div>
      <div><b style="display:block;font-family:var(--display);font-size:20px;color:var(--noche)">${soles(r.cobrado)}</b>cobrado hoy</div>
    </div>
    <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn line sm" onclick="abierto=${ab ? "null" : `'${r.id}'`};render()">${ab ? "Ocultar links" : "Ver links"}</button>
      <button class="btn line sm" onclick="cambiarClave('${r.id}')">Cambiar contraseña</button>
      <button class="btn ${r.activo ? "line" : "primary"} sm" onclick="activar('${r.id}',${!r.activo})">${r.activo ? "Pausar" : "Reactivar"}</button>
      <button class="btn ghost sm" style="color:#B42318" onclick="borrar('${r.id}')">Borrar</button>
    </div>
    ${ab ? `<ul class="links" style="margin-top:12px">
      <li><b>Personal</b><code>${esc(linkPersonal(r.id))}</code><button class="del" aria-label="Copiar" onclick="copiar('${esc(linkPersonal(r.id))}')">⧉</button></li>
      ${Array.from({ length: r.mesas || 0 }, (_, k) => `<li><b>Mesa ${k + 1}</b><code>${esc(linkMesa(r.id, k + 1))}</code><button class="del" aria-label="Copiar" onclick="copiar('${esc(linkMesa(r.id, k + 1))}')">⧉</button></li>`).join("")}
    </ul>` : ""}
  </div>`;
}

function vNuevo() {
  return `<form class="card form" onsubmit="event.preventDefault();crear()" style="position:sticky;top:16px">
    <h3>Nuevo restaurante</h3>
    <p>Creas su cuenta y le pasas su contraseña. Él después arma su carta desde «Carta».</p>
    <label>Nombre del restaurante<input id="nnombre" required maxlength="50" placeholder="Ej.: Cevichería El Muelle" oninput="const c=document.getElementById('nid');if(!c.dataset.tocado)c.value=slug(this.value)"></label>
    <label>Código (va en sus links)<input id="nid" required pattern="[a-z0-9-]{3,40}" maxlength="40" placeholder="cevicheria-el-muelle" oninput="this.dataset.tocado=1;this.value=slug(this.value)"></label>
    <label>Frase corta (opcional)<input id="nsub" maxlength="80" placeholder="Ej.: Comida marina · Chorrillos"></label>
    <div class="two">
      <label>Mesas<input id="nmesas" type="number" min="1" max="60" value="10" required></label>
      <label>Contacto (opcional)<input id="ncontacto" maxlength="80" placeholder="Nombre o teléfono"></label>
    </div>
    <label>Contraseña del personal<div style="display:flex;gap:8px;margin-top:5px">
      <input id="nclave" required minlength="6" maxlength="40" style="margin:0" placeholder="Mínimo 6 caracteres" autocomplete="off">
      <button type="button" class="btn line sm" onclick="document.getElementById('nclave').value=generar()">Generar</button></div></label>
    <label class="check" style="display:flex;gap:10px;align-items:center;font-weight:500"><input id="nejemplo" type="checkbox" style="width:18px;height:18px;margin:0;accent-color:var(--azul)">Cargar una carta de ejemplo (cevichería)</label>
    <button class="btn primary big" type="submit" style="margin-top:6px">Crear restaurante</button>
  </form>`;
}

function vCreado() {
  return `<div class="card" style="border-color:#DDF19A;box-shadow:0 0 0 4px #F3FBDD">
    <h3>Listo: ${esc(creado.nombre)} ya está creado</h3>
    <p>Copia este mensaje y envíaselo al cliente (trae sus links y su contraseña). Por seguridad, la contraseña no se vuelve a mostrar.</p>
    <textarea class="obs" id="msj" rows="9" readonly style="font-size:13px">${esc(mensaje(creado))}</textarea>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary sm" onclick="copiar(document.getElementById('msj').value,'Mensaje copiado')">Copiar mensaje</button><button class="btn ghost sm" onclick="creado=null;render()">Cerrar</button></div>
  </div>`;
}

function mensaje(c) {
  return `¡Hola! Tu sistema de pedidos Trytec para ${c.nombre} ya está listo.

Pantallas del personal (cocina, barra, caja y carta):
${linkPersonal(c.id)}
Contraseña: ${c.clave}

Link de la mesa 1 (cada mesa tiene el suyo; van grabados en los stickers):
${linkMesa(c.id, 1)}

Primero entra a «Carta» para cargar tus platos y precios. Cualquier duda, escríbeme.`;
}

/* ---------- acciones ---------- */
async function entrar() {
  const err = document.getElementById("err");
  err.textContent = "Revisando…";
  const j = await api("entrar", { clave: document.getElementById("clave").value });
  if (!j) { err.textContent = ""; return; }
  token = j.token; sessionStorage.setItem(TK, token); render(); cargar();
}
async function salir() { await api("salir"); token = ""; sessionStorage.removeItem(TK); lista = null; creado = null; render(); }
async function cargar() { const j = await api("lista"); if (j) { lista = j.restaurantes; render(); } }

async function crear() {
  const v = id => document.getElementById(id).value.trim();
  const datos = { nombre: v("nnombre"), id: v("nid"), sub: v("nsub"), mesas: +v("nmesas"), contacto: v("ncontacto"), clave: v("nclave"), ejemplo: document.getElementById("nejemplo").checked };
  const j = await api("crear", datos);
  if (!j) return;
  creado = { id: datos.id, nombre: datos.nombre, clave: datos.clave };
  aviso("Restaurante creado");
  await cargar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
async function cambiarClave(id) {
  const clave = prompt("Nueva contraseña para el personal de este restaurante (mínimo 6 caracteres).\nSe cerrará la sesión en todos sus equipos.", generar());
  if (clave === null) return;
  if (await api("clave", { id, clave })) { copiar(clave, "Contraseña cambiada y copiada"); }
}
async function activar(id, activo) {
  if (!activo && !confirm("¿Pausar este restaurante? Sus mesas y pantallas dejarán de funcionar hasta que lo reactives.")) return;
  if (await api("activo", { id, activo })) { aviso(activo ? "Restaurante reactivado" : "Restaurante pausado"); cargar(); }
}
async function borrar(id) {
  const c = prompt(`Esto borra para siempre el restaurante, su carta y sus pedidos.\nNo se puede deshacer. Para confirmar, escribe su código: ${id}`);
  if (c === null) return;
  if (await api("borrar", { id, confirmar: c.trim() })) { aviso("Restaurante borrado"); cargar(); }
}

function generar() {
  const p = ["mesa", "toque", "sabor", "cocina", "barra", "plato", "chicha", "limon", "ceviche", "salsa"];
  const r = crypto.getRandomValues(new Uint32Array(3));
  return p[r[0] % p.length] + "-" + p[r[1] % p.length] + "-" + (1000 + r[2] % 9000);
}
function copiar(t, msg = "Copiado") { navigator.clipboard?.writeText(t).then(() => aviso(msg), () => aviso("No se pudo copiar")); }
function aviso(t) {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const d = document.createElement("div"); d.className = "toast"; d.innerHTML = `<i></i>${esc(t)}`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 2800);
}

function render() {
  document.getElementById("app").innerHTML = token ? vPanel() : vIngreso();
  document.body.style.background = token ? "" : "#070D1F";
}
render();
if (token) cargar();
