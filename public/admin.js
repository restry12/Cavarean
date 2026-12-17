// SABERES · Panel del equipo: una bandeja con lo pendiente (alarmas, guías y lecciones en revisión)
// y las guías publicadas; a la derecha, el detalle de lo que se elige, con sus acciones.
// Habla con /api/admin y /api/admin-accion (backend/src/rutas/admin.js).
// La llave queda solo en esta pestaña (sessionStorage) y nunca se escribe en la página.

const LLAVE = "saberes-admin";
const $ = (s) => document.querySelector(s);

// ---------- Íconos (trazos fijos, nunca datos de personas) ----------
const ICONOS = {
  actualizar: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  alarma: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  guia: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  leccion: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  video: '<path d="m22 8-6 4 6 4V8z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  audio: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  ok: '<path d="M20 6 9 17l-5-5"/>',
  cruz: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  ocultar: '<path d="M17.9 17.9A10 10 0 0 1 12 20c-7 0-10-8-10-8a18 18 0 0 1 5.1-5.9"/><path d="M9.9 4.2A9 9 0 0 1 12 4c7 0 10 8 10 8a18 18 0 0 1-2.2 3.2"/><path d="m2 2 20 20"/>',
  abrir: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>',
  buscar: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  listo: '<circle cx="12" cy="12" r="10"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  duda: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  atras: '<path d="m15 18-6-6 6-6"/>',
  persona: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  lugar: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  telefono: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  reloj: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
};
function icono(nombre, clase = "ico") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "2");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("class", clase);
  s.innerHTML = ICONOS[nombre];
  return s;
}
const LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4C12.4 4 4 11.6 4 21.5c0 5.3 2.5 10 6.6 13.2L9 43l9.2-4.9c1.8.4 3.8.7 5.8.7 11.6 0 20-7.6 20-17.3S35.6 4 24 4z" fill="#C4552D"/><path d="M24 32V21" stroke="#FFF8EE" stroke-width="3" stroke-linecap="round"/><path d="M24 22c0-4.5-3-7.5-8-7.5 0 4.5 3 7.5 8 7.5zM24 25c0-4 2.6-7 7.5-7 0 4-2.6 7-7.5 7z" fill="#FFF8EE"/></svg>';
document.querySelectorAll("[data-logo]").forEach((e) => e.insertAdjacentHTML("afterbegin", LOGO));
document.querySelectorAll("[data-ico]").forEach((b) => b.prepend(icono(b.dataset.ico)));
$("#caja-buscar").prepend(icono("buscar"));

// Crea elementos sin innerHTML: todo lo que escribió una persona va como texto
function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const h of hijos.flat(Infinity)) if (h != null && h !== false && h !== "" && h !== 0) e.append(h instanceof Node ? h : String(h));
  return e;
}

// ---------- Textos ----------
const fecha = (f) => (f ? new Date(f).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const hace = (f) => {
  const min = Math.round((Date.now() - new Date(f)) / 60000);
  if (min < 60) return `${Math.max(1, min)} min`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} d`;
};
const ORIGEN = { whatsapp: "WhatsApp", subida: "Archivo subido", web: "Web" };
const MOTIVOS = {
  delicado: "Tema delicado", detector: "El detector lo marcó", observada: "Intentó algo prohibido hace poco",
  video: "Video: hay que mirarlo", largo: "Relato cortado: escucharlo entero", senales: "Señales en la guía armada",
  sin_ia: "No se ordenó con IA", duda: "El revisor tiene una duda", sin_revisor: "El revisor no respondió",
  error_de_la_guia: "El revisor vio un error",
};
const ROJOS = new Set(["delicado", "detector", "observada", "senales"]);
const motivo = (m) => MOTIVOS[m] || String(m).replace(/_/g, " ");
const NIVEL = { "persona en riesgo": "Persona en riesgo", prohibido: "Intento prohibido", sospecha: "Sospecha" };

let horaToast;
function avisar(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.hidden = false;
  clearTimeout(horaToast);
  horaToast = setTimeout(() => { t.hidden = true; }, 3000);
}

// ---------- API ----------
async function api(ruta, { metodo = "GET", body } = {}) {
  const r = await fetch(`/api/${ruta}`, {
    method: metodo,
    headers: { Authorization: `Admin ${sessionStorage.getItem(LLAVE) || ""}`, ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401) { salir(datos.error || "La llave no sirve."); throw new Error(datos.error); }
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

// ---------- Entrar / salir ----------
function salir(mensaje = "") {
  sessionStorage.removeItem(LLAVE);
  $("#vista-panel").hidden = true;
  $("#vista-entrar").hidden = false;
  $("#error-entrar").textContent = mensaje;
  $("#clave").value = "";
  $("#clave").focus();
}
$("#form-entrar").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const boton = ev.submitter || ev.currentTarget.querySelector("button[type=submit]");
  sessionStorage.setItem(LLAVE, $("#clave").value.trim());
  boton.disabled = true;
  try { await cargar(); } catch { /* cargar ya muestra el error */ } finally { boton.disabled = false; }
});
$("#salir").addEventListener("click", () => salir());
$("#actualizar").addEventListener("click", () => cargar().then(() => avisar("Actualizado")).catch(() => {}));

// ---------- Estado ----------
let datos = null;
let filtro = "pendiente";
let elegido = null; // "guia:g-123"
let acciones = {}; // { principal, peligro }: botones del detalle, para el teclado

function itemsDe(d) {
  const alarmas = d.alarmas.map((a) => ({
    clave: `alarma:${a.id}`, tipo: "alarma", d: a,
    titulo: NIVEL[a.nivel] || a.nivel, sub: `${a.categoria} · en ${a.donde}`, cuando: a.creado_en,
    icono: "alarma", color: a.nivel === "sospecha" ? "naranjo" : "rojo",
  }));
  const guias = d.guias.map((g) => ({
    clave: `guia:${g.id}`, tipo: "guia", d: g,
    titulo: g.titulo, sub: `${g.autor} · ${ORIGEN[g.origen] || "Web"}`, cuando: g.creado_en,
    icono: g.media?.tipo === "video" ? "video" : g.media?.url ? "audio" : "guia",
    color: g.riesgo === "alto" || (g.revision?.motivos || []).some((m) => ROJOS.has(m)) ? "rojo" : "naranjo",
  }));
  const lecciones = d.lecciones.map((l) => ({
    clave: `leccion:${l.id}`, tipo: "leccion", d: l,
    titulo: l.titulo, sub: `Lección de vida · ${l.autor}`, cuando: l.creado_en, icono: "leccion", color: "azul",
  }));
  const publicadas = d.publicadas.map((g) => ({
    clave: `publicada:${g.id}`, tipo: "publicada", d: g,
    titulo: g.titulo, sub: `${g.autor} · ${g.aprendieron} aprendieron`, cuando: g.publicada_en || g.creado_en, icono: "guia", color: "verde",
  }));
  return { pendiente: [...alarmas, ...guias, ...lecciones], alarmas, publicadas };
}

function visibles() {
  if (!datos) return [];
  const q = $("#buscar").value.trim().toLowerCase();
  const lista = itemsDe(datos)[filtro];
  return q ? lista.filter((i) => `${i.titulo} ${i.sub}`.toLowerCase().includes(q)) : lista;
}

// ---------- Cifras ----------
function pintarCifras(c) {
  const kpi = (titulo, valor, clase = "") => el("div", { class: `kpi ${clase}` },
    el("div", { class: "kpi-titulo" }, clase && el("span", { class: "punto" }), titulo),
    el("div", { class: "kpi-valor" }, String(valor ?? 0)));
  const porRevisar = c.guias_en_revision + c.lecciones_en_revision;
  $("#kpis").replaceChildren(
    kpi("Personas en riesgo", c.personas_en_riesgo, c.personas_en_riesgo ? "alerta" : ""),
    kpi("Por revisar", porRevisar, porRevisar ? "pendiente" : ""),
    kpi("Alarmas sin atender", c.alarmas_pendientes, c.alarmas_pendientes ? "alerta" : ""),
    kpi("Guías publicadas", c.guias_publicadas),
    kpi("Nuevas en 7 días", c.guias_semana),
    kpi("Personas registradas", c.usuarios),
  );
}

// ---------- Lista ----------
function pintarLista() {
  const lista = visibles();
  const ul = $("#items");
  if (!lista.length) {
    const textos = { pendiente: ["Todo al día", "No hay nada esperando revisión."], alarmas: ["Sin alarmas", "No hay alarmas sin atender."], publicadas: ["Nada por aquí", "No hay guías que coincidan."] };
    const [t, s] = $("#buscar").value.trim() ? ["Sin resultados", "Pruebe con otra palabra."] : textos[filtro];
    ul.replaceChildren(el("li", { class: "lista-vacia" }, icono("listo", "ico-lg"), el("div", { style: "font-weight:600;color:var(--texto)" }, t), el("div", {}, s)));
    return;
  }
  ul.replaceChildren(...lista.map((i) => el("li", {},
    el("button", { class: "item", type: "button", "aria-current": String(i.clave === elegido), "data-clave": i.clave, onclick: () => elegir(i.clave, true) },
      el("span", { class: `item-ico ${i.color}` }, icono(i.icono)),
      el("span", { style: "min-width:0" }, el("div", { class: "item-titulo" }, i.titulo), el("div", { class: "item-sub" }, i.sub)),
      el("span", { class: "item-lado" }, hace(i.cuando))))));
}

function elegir(clave, abrir = false) {
  elegido = clave;
  for (const b of document.querySelectorAll(".item")) b.setAttribute("aria-current", String(b.dataset.clave === clave));
  if (clave) document.querySelector(`.item[data-clave="${CSS.escape(clave)}"]`)?.scrollIntoView({ block: "nearest" });
  pintarDetalle();
  if (abrir) $("#bandeja").classList.add("viendo");
}

// ---------- Detalle ----------
function botonConfirmar(texto, confirmar, nombreIcono, alHacer) {
  let armado = false, hora;
  const etiqueta = el("span", {}, texto);
  const b = el("button", { class: "btn btn-peligro", type: "button" }, icono(nombreIcono), etiqueta, el("kbd", {}, "R"));
  b.addEventListener("click", () => {
    if (!armado) {
      armado = true;
      etiqueta.textContent = confirmar;
      b.classList.add("confirmar");
      hora = setTimeout(() => { armado = false; etiqueta.textContent = texto; b.classList.remove("confirmar"); }, 8000);
      return;
    }
    clearTimeout(hora);
    alHacer(b);
  });
  return b;
}
const botonPrincipal = (texto, nombreIcono, alHacer) =>
  el("button", { class: "btn btn-p", type: "button", onclick: (ev) => alHacer(ev.currentTarget) }, icono(nombreIcono), texto, el("kbd", {}, "A"));

async function hacer(_boton, cuerpo, exito) {
  const lista = visibles();
  const i = lista.findIndex((x) => x.clave === elegido);
  document.querySelectorAll(".acciones button").forEach((x) => { x.disabled = true; });
  try {
    await api("admin-accion", { metodo: "POST", body: cuerpo });
    avisar(exito);
    // Se pasa solo a lo siguiente de la lista
    const siguiente = lista[i + 1]?.clave || lista[i - 1]?.clave || null;
    elegido = siguiente;
    await cargar();
  } catch (e) {
    avisar(e.message);
    document.querySelectorAll(".acciones button").forEach((x) => { x.disabled = false; });
  }
}

const metaPersona = (o) => el("div", { class: "meta" },
  o.autor && el("span", {}, icono("persona"), [o.autor, o.edad && `${o.edad} años`].filter(Boolean).join(", ")),
  o.comuna && el("span", {}, icono("lugar"), o.comuna),
  o.telefono && el("span", {}, icono("telefono"), o.telefono),
  o.creado_en && el("span", {}, icono("reloj"), fecha(o.creado_en)));

function porQue(revision, riesgo) {
  const motivos = [...(revision?.motivos || [])];
  if (riesgo === "alto" && !motivos.includes("delicado")) motivos.unshift("delicado");
  if (!motivos.length) return null;
  const rojo = motivos.some((m) => ROJOS.has(m));
  const detalle = (revision?.detalle || []).filter(Boolean);
  return el("div", { class: `callout ${rojo ? "rojo" : "naranjo"}` },
    el("h4", {}, icono("alarma"), "Por qué está en revisión"),
    el("div", { class: "chips" }, motivos.map((m) => el("span", { class: `chip${ROJOS.has(m) ? " rojo" : ""}` }, motivo(m))),
      revision?.categoria && revision.categoria !== "otro" && el("span", { class: "chip" }, revision.categoria)),
    detalle.length && el("ul", {}, detalle.map((d) => el("li", {}, d))));
}

function medio(m) {
  const url = m?.url || "";
  if (!(url.startsWith("https://") || url.startsWith("/media/"))) return null;
  return m.tipo === "video"
    ? el("video", { class: "media", src: url, controls: true, preload: "metadata", playsInline: true })
    : el("audio", { class: "media", src: url, controls: true, preload: "metadata" });
}
const listaSimple = (titulo, items) => (items || []).filter(Boolean).length
  ? [el("div", { class: "bloque-titulo" }, titulo), el("ul", { class: "lista-simple" }, items.filter(Boolean).map((x) => el("li", {}, x)))] : null;
const plegable = (titulo, texto) => texto && el("details", { class: "plegable" }, el("summary", {}, titulo), el("p", { class: "texto-largo" }, texto));

function detalleGuia(g) {
  return [
    el("div", { class: "detalle-cuerpo" },
      el("div", { class: "sobretitulo" }, `Guía · ${g.categoria} · ${ORIGEN[g.origen] || "Web"}`),
      el("h2", {}, g.titulo),
      metaPersona(g),
      porQue(g.revision, g.riesgo),
      (g.dudas || []).length && el("div", { class: "callout azul" }, el("h4", {}, icono("duda"), "Duda del revisor"), g.dudas.map((d) => el("p", {}, d))),
      medio(g.media),
      el("div", { class: "columnas" },
        el("div", {}, el("div", { class: "bloque-titulo" }, `Pasos (${(g.pasos || []).length})`), el("ol", { class: "pasos" }, (g.pasos || []).map((p) => el("li", {}, p)))),
        el("div", {}, listaSimple("Materiales", g.materiales), listaSimple("Advertencias", g.advertencias), listaSimple("Consejos", g.consejos))),
      plegable(g.transcripcion ? "Lo que dijo (transcripción)" : "Lo que contó (relato)", g.transcripcion || g.relato)),
    el("div", { class: "acciones" },
      g.aprendieron
        ? el("span", { class: "nota" }, "Alguien ya aprendió con ella: no se puede borrar.")
        : botonConfirmar("Rechazar", "¿Borrar para siempre?", "cruz", (b) => hacer(b, { accion: "rechazar", tipo: "guia", id: g.id }, `Rechazada: «${g.titulo}»`)),
      el("span", { class: "espacio" }),
      botonPrincipal("Aprobar y publicar", "ok", (b) => hacer(b, { accion: "aprobar", tipo: "guia", id: g.id }, `Publicada: «${g.titulo}»`))),
  ];
}

function detalleLeccion(l) {
  const parte = (t, x) => x && [el("div", { class: "bloque-titulo" }, t), el("p", { class: "texto-largo", style: "margin-bottom:18px" }, x)];
  return [
    el("div", { class: "detalle-cuerpo" },
      el("div", { class: "sobretitulo" }, "Lección de vida"),
      el("h2", {}, l.titulo),
      metaPersona(l),
      porQue(l.revision),
      el("div", { class: "columnas" },
        el("div", {}, parte("La situación", l.situacion), parte("Qué hizo", l.hice)),
        el("div", {}, parte("Qué aprendió", l.aprendi), parte("Su consejo", l.consejo))),
      plegable("Lo que contó (relato)", l.relato)),
    el("div", { class: "acciones" },
      botonConfirmar("Rechazar", "¿Borrar para siempre?", "cruz", (b) => hacer(b, { accion: "rechazar", tipo: "leccion", id: l.id }, "Lección rechazada")),
      el("span", { class: "espacio" }),
      botonPrincipal("Aprobar y publicar", "ok", (b) => hacer(b, { accion: "aprobar", tipo: "leccion", id: l.id }, "Lección publicada"))),
  ];
}

function detalleAlarma(a) {
  const riesgo = a.nivel === "persona en riesgo";
  return [
    el("div", { class: "detalle-cuerpo" },
      el("div", { class: "sobretitulo" }, `Alarma · ${a.categoria}`),
      el("h2", {}, NIVEL[a.nivel] || a.nivel),
      metaPersona({ telefono: a.telefono, creado_en: a.creado_en }),
      el("div", { class: `callout ${a.nivel === "sospecha" ? "naranjo" : "rojo"}` },
        el("h4", {}, icono("alarma"), riesgo ? "Alguien podría estar en peligro: revisar de inmediato" : "Qué pasó"),
        el("p", {}, a.motivo || "Sin detalle.")),
      el("dl", { class: "datos" }, el("dt", {}, "Dónde"), el("dd", {}, a.donde), el("dt", {}, "Categoría"), el("dd", {}, a.categoria)),
      plegable("Lo que escribió o dijo la persona", a.contenido)),
    el("div", { class: "acciones" },
      el("span", { class: "nota" }, "Se borra sola a los 90 días."),
      el("span", { class: "espacio" }),
      botonPrincipal("Marcar como atendida", "ok", (b) => hacer(b, { accion: "atender", id: a.id }, "Alarma atendida"))),
  ];
}

function detallePublicada(g) {
  return [
    el("div", { class: "detalle-cuerpo" },
      el("div", { class: "sobretitulo" }, `Guía publicada · ${g.categoria}`),
      el("h2", {}, g.titulo),
      el("dl", { class: "datos" },
        el("dt", {}, "Autor"), el("dd", {}, g.autor),
        el("dt", {}, "Origen"), el("dd", {}, ORIGEN[g.origen] || "Web"),
        el("dt", {}, "Aprendieron"), el("dd", {}, String(g.aprendieron)),
        el("dt", {}, "Publicada"), el("dd", {}, fecha(g.publicada_en || g.creado_en))),
      el("p", { style: "margin-top:20px" }, el("a", { class: "btn btn-s", href: `/?guia=${encodeURIComponent(g.id)}`, target: "_blank", rel: "noopener", style: "text-decoration:none" }, icono("abrir"), "Ver en la página"))),
    el("div", { class: "acciones" },
      el("span", { class: "nota" }, "Ocultarla la saca de la página y vuelve a «Pendiente»."),
      el("span", { class: "espacio" }),
      botonConfirmar("Ocultar", "¿Ocultar de la página?", "ocultar", (b) => hacer(b, { accion: "ocultar", tipo: "guia", id: g.id }, `Oculta: «${g.titulo}»`))),
  ];
}

function pintarDetalle() {
  const det = $("#detalle");
  const item = visibles().find((i) => i.clave === elegido);
  acciones = {};
  if (!item) {
    det.replaceChildren(el("div", { class: "detalle-vacio" }, el("div", {},
      icono("listo", "ico-lg"),
      el("h3", {}, filtro === "publicadas" ? "Elija una guía" : visibles().length ? "Nada seleccionado" : "Todo al día"),
      el("p", {}, filtro === "publicadas" ? "Para verla u ocultarla." : visibles().length ? "Elija algo de la lista para revisarlo." : "No queda nada por revisar. 🎉"))));
    return;
  }
  const volver = el("button", { class: "btn btn-s volver", type: "button", onclick: () => $("#bandeja").classList.remove("viendo") }, icono("atras"), "Volver");
  const partes = { guia: detalleGuia, leccion: detalleLeccion, alarma: detalleAlarma, publicada: detallePublicada }[item.tipo](item.d);
  partes[0].prepend(volver);
  det.replaceChildren(...partes);
  acciones = { principal: det.querySelector(".acciones .btn-p"), peligro: det.querySelector(".acciones .btn-peligro") };
}

// ---------- Filtros, búsqueda y teclado ----------
for (const b of document.querySelectorAll("[data-filtro]")) {
  b.addEventListener("click", () => {
    filtro = b.dataset.filtro;
    document.querySelectorAll("[data-filtro]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    pintarLista();
    elegir(visibles()[0]?.clave ?? null);
  });
}
$("#buscar").addEventListener("input", () => {
  pintarLista();
  if (!visibles().some((i) => i.clave === elegido)) elegir(visibles()[0]?.clave ?? null);
});

document.addEventListener("keydown", (ev) => {
  if ($("#vista-panel").hidden || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.target.closest?.("input, textarea, select, video, audio")) return;
  const lista = visibles();
  const i = lista.findIndex((x) => x.clave === elegido);
  const tecla = ev.key.toLowerCase();
  if (tecla === "arrowdown" || tecla === "j") { ev.preventDefault(); elegir(lista[Math.min(lista.length - 1, i + 1)]?.clave ?? null); }
  else if (tecla === "arrowup" || tecla === "k") { ev.preventDefault(); elegir(lista[Math.max(0, i - 1)]?.clave ?? null); }
  else if (tecla === "a" && acciones.principal && !acciones.principal.disabled) acciones.principal.click();
  else if (tecla === "r" && acciones.peligro && !acciones.peligro.disabled) acciones.peligro.click();
  else if (tecla === "u") $("#actualizar").click();
  else if (tecla === "/") { ev.preventDefault(); $("#buscar").focus(); }
});

// ---------- Cargar todo ----------
let primeraCarga = true;
async function cargar() {
  let d;
  try {
    d = await api("admin");
  } catch (e) {
    if (!$("#vista-panel").hidden) { $("#error-panel").textContent = e.message; $("#error-panel").hidden = false; }
    else $("#error-entrar").textContent = e.message;
    throw e;
  }
  datos = d;
  $("#error-panel").hidden = true;
  $("#vista-entrar").hidden = true;
  $("#vista-panel").hidden = false;
  $("#hora").textContent = `Actualizado ${new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}`;

  const pendientes = d.alarmas.length + d.guias.length + d.lecciones.length;
  const enRiesgo = d.alarmas.some((a) => a.nivel === "persona en riesgo");
  $("#n-pendiente").textContent = pendientes;
  $("#n-pendiente").className = `num${pendientes ? " naranjo" : ""}`;
  $("#n-alarmas").textContent = d.alarmas.length;
  $("#n-alarmas").className = `num${enRiesgo ? " rojo" : d.alarmas.length ? " naranjo" : ""}`;
  document.title = `${pendientes ? `(${pendientes}) ` : ""}SABERES · Panel del equipo`;
  pintarCifras(d.cifras);
  pintarLista();
  if (primeraCarga || !visibles().some((i) => i.clave === elegido)) elegir(visibles()[0]?.clave ?? null);
  else elegir(elegido);
  primeraCarga = false;
}

// Al abrir: si ya entró en esta pestaña, directo al panel
if (sessionStorage.getItem(LLAVE)) cargar().catch((e) => salir(e.message));
else salir();
