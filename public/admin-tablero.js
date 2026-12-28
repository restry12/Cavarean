// SABERES · Indicadores del equipo: cuánto se usa y cuánto se aprende (dentro de admin.html).
// Pide las cifras ya resumidas a /api/admin-indicadores (backend/src/indicadores.js) y las dibuja. No recibe
// nombres ni datos de una persona. Lo que escribió alguien (títulos) pasa siempre por esc() o textContent.

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hay = (x) => x != null;
const TC = "#A9461F", AZ = "#2F6DB0", DIA = 864e5;
const NADA = "Sin datos";

// ---------- Cómo se escribe cada cifra ----------
const num = (x) => (hay(x) ? Math.round(x).toLocaleString("es-CL") : NADA);
const dec = (x) => (hay(x) ? x.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : NADA);
const por = (x) => (hay(x) ? `${Math.round(x)}%` : NADA);
const tiempo = (ms) => {
  if (!hay(ms)) return NADA;
  const s = Math.round(ms / 1000);
  if (s >= 600 && s < 3570) return `${Math.round(s / 60)} min`;
  if (s < 600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
  return s < 360000 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${num(s / 3600)} h`;
};
const minutos = (ms) => (hay(ms) ? `${dec(ms / 60000)} min` : NADA);
const pesos = (x) => `$${num(x)}`;
const usd = (x, d = 2) => (hay(x) ? `US$${x.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d })}` : NADA);
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const plural = (n, una, varias) => `${num(n)} ${n === 1 ? una : varias}`;
const fecha = (t, o = { day: "numeric", month: "short" }) => new Date(t).toLocaleDateString("es-CL", o);
const mes = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("es-CL", { month: "short", year: "2-digit" });
// «8 de cada 10» se entiende sin saber de porcentajes. En los extremos no alcanza: se dice el porcentaje
const de10 = (p) => (p < 5 || p >= 95 ? por(p) : `${Math.round(p / 10)} de cada 10`);
const espera = (ms) => (!hay(ms) ? NADA : ms < 60000 ? `${dec(ms / 1000)} s` : ms < 3600e3 ? `${num(ms / 60000)} min` : ms < 2 * DIA ? `${dec(ms / 3600e3)} h` : plural(Math.round(ms / DIA), "día", "días"));
const haceDias = (d) => fecha(Date.now() - d * DIA);

const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const TEMAS = { cocina: "Cocina", oficios: "Oficios", huerto: "Huerto", hogar: "Hogar", digital: "Tecnología", historias: "Historias" };
const APARATOS = { celular: "Celular", tablet: "Tablet", computador: "Computador" };
const EDADES = ["Menos de 60", "60 a 69", "70 a 79", "80 o más", "Sin dato"];
const PERIODOS = { 7: "Últimos 7 días", 30: "Últimos 30 días", 90: "Últimos 90 días", 365: "Últimos 12 meses" };
const ANTES = { 7: "los 7 días anteriores", 30: "los 30 días anteriores", 90: "los 90 días anteriores", 365: "el año anterior" };
const ORIGENES = { directo: "Directo", buscador: "Buscador", redes: "Redes sociales", whatsapp: "WhatsApp", convenio: "Invitación de un convenio", compartido: "Enlace compartido", campana: "Campaña", otro: "Otra página", sin_dato: "Sin dato" };
const EN_QUE = { guia: "Quedó como guía", historia: "Quedó como historia", no_se_entendio: "No se entendió el audio", limite: "Llegó al límite gratis", sin_cuenta: "No tenía cuenta", condiciones: "Faltaba aceptar las condiciones", no_permitido: "Iba contra las normas", error: "Falló SABERES", saludo: "Se le respondió" };
const MANDAN = { texto: "Texto", audio: "Audio", video: "Video", otro: "Otra cosa" };
const REVISAR = { terminan: "Pocas la terminan", comprension: "Cuesta entenderla", practica: "Pocas la hacen en su casa" };
const SERVICIOS = { texto: "Ordenar y responder", voz: "Leer en voz alta", transcripcion: "Pasar audios a texto" };
const TROPIEZOS = { microfono: "Falló el micrófono", conexion: "Se quedó sin conexión", limite: "Llegó al límite del plan gratis" };
const REGIONES = globalThis.COMUNAS_CHILE?.porRegion || {};
// Cada sección: su nombre, la pregunta que responde y el grupo del menú
const VISTAS = {
  resumen: ["Resumen", "¿Cómo va SABERES?", ""],
  llegada: ["Cómo llegan", "¿Por dónde llega la gente y cuántas personas se quedan?", "Personas"],
  personas: ["Quiénes son", "¿Quiénes usan SABERES y siguen viniendo?", "Personas"],
  territorio: ["Territorio", "¿En qué regiones y comunas se usa?", "Personas"],
  tiempo: ["Tiempo", "¿Cuánto rato están, en qué y a qué hora?", "Uso"],
  guias: ["Guías", "¿Cuáles funcionan y cuáles hay que mejorar?", "Uso"],
  historias: ["Historias", "¿Qué se escucha y hasta dónde?", "Uso"],
  whatsapp: ["WhatsApp", "¿Sirve enseñar y contar historias por WhatsApp?", "Uso"],
  aprendizaje: ["Aprendizaje", "¿La gente aprende de verdad?", "Resultados"],
  impacto: ["Impacto", "¿Cuántas personas enseñan a otras, y se sienten más acompañadas?", "Resultados"],
  negocio: ["Negocio", "¿Cuánto entra, quiénes pagan y quiénes dejan de pagar?", "Gestión"],
  convenios: ["Convenios", "¿Cómo le va a cada organización?", "Gestión"],
  operacion: ["Operación", "¿Funciona todo y se atiende a tiempo?", "Gestión"],
};
const FILTROS = { dias: "Período", region: "Región", comuna: "Comuna", edad: "Edad", tema: "Tema de la guía", aparato: "Aparato", plan: "Plan", convenio: "Convenio" };
const INICIAL = { dias: 30, region: "", comuna: "", edad: "", tema: "", aparato: "", plan: "", convenio: "" };

// Qué significa cada cifra y cómo se calcula, en palabras de todos los días
const QUE_ES = {
  todas: [
    ["Comparación con antes", "Con los días anteriores, en igual cantidad. Solo aparece cuando ese período se midió completo."],
    ["Reservado", "Son 1 a 4 personas, o se podría deducir cuántas son restando. No se muestra para que no se pueda reconocer a nadie."],
    ["Sin datos", "No se puede saber todavía. No es lo mismo que cero."],
  ],
  resumen: [
    ["Personas activas", "Personas distintas, con cuenta, que entraron al menos una vez en el período. Quien solo usa WhatsApp no suma aquí."],
    ["Siguen viniendo la cuarta semana", "De quienes crearon su cuenta hace 30 días o más, las que volvieron entre los días 24 y 30."],
    ["Terminan la guía que abren", "Por persona y guía. Si la termina al segundo intento, cuenta como terminada."],
    ["Índice de aprendizaje", "De 0 a 100: comprensión 40%, práctica 30%, recuerdo 20% y avance 10%. Es una propuesta por validar."],
    ["Ingresos", "Todos los pagos registrados en el período, también los de cuentas que después se borraron."],
  ],
  llegada: [
    ["Por dónde llegan", "Se sabe por el enlace que tocaron o por la página de donde vienen. Se guarda el tipo de origen, nunca la dirección. Directo: escribieron la dirección o la tenían guardada."],
    ["Medir una campaña", "Agregue al enlace ?utm_source=facebook&utm_campaign=nombre-de-la-campana."],
    ["Terminan de crear su cuenta", "Visitas en que alguien terminó, sobre las visitas en que empezó."],
    ["Terminan una guía en su primera semana", "De quienes crearon su cuenta hace 7 días o más, las que terminaron una guía en sus primeros 7 días."],
    ["Sin dato", "Visitas de antes de que se empezara a medir el origen."],
  ],
  personas: [
    ["Días que entra cada persona", "Días distintos en que entró, en promedio. Entrar tres veces el mismo día cuenta uno."],
    ["Vuelven la primera semana", "De quienes crearon su cuenta en el período, las que volvieron entre los días 1 y 7."],
    ["Mes a mes", "El mes 1 son los días 1 a 30 después de crear la cuenta. Solo cuentas creadas desde que se mide."],
  ],
  territorio: [["Comuna y región", "La que cada persona escribió al crear su cuenta."], ["Terminan la guía", "Por persona y guía, de las que abrieron en el período."], ["Índice", "Índice de aprendizaje de 0 a 100. Necesita respuestas de 5 personas o más."]],
  tiempo: [
    ["Tiempo", "Cuenta cuando la persona toca, habla o escucha. Una página olvidada abierta no suma."],
    ["Una visita típica", "La mitad de las visitas dura más y la mitad menos. Se usa en vez del promedio porque unas pocas visitas muy largas lo inflan."],
    ["Entre todas las personas", "La suma de todas las visitas del período, con y sin cuenta."],
  ],
  guias: [
    ["Por revisar", "Con 10 aperturas o más: la terminan menos de 60%, o acierta menos de 50% en las preguntas, o la hace en su casa menos de 50%."],
    ["Tiempo típico", "La mitad de las veces toma más y la mitad menos."],
    ["Ayudas", "Veces que se pide ayuda cada vez que se abre la guía, en promedio."],
    ["La hicieron", "De quienes respondieron la pregunta tres días después, cuántas dicen que la hicieron."],
  ],
  historias: [["Se escuchan completas", "Llegaron a 95% o más de la historia."], ["Tiempo escuchado", "Lo que de verdad sonó. Adelantar la barra no suma."]],
  whatsapp: [
    ["Audios y videos que sirven", "Terminaron en una guía o en una historia."],
    ["Demora típica en responder", "Desde que llega el audio hasta que SABERES manda la respuesta. La mitad demora más y la mitad menos."],
    ["Qué se guarda", "Solo el tipo de mensaje, en qué terminó y cuánto demoró. Nunca lo que dice ni el número."],
  ],
  aprendizaje: [
    ["Índice de aprendizaje", "Comprensión 40%, práctica 30%, recuerdo 20% y avance 10%. Si falta una parte, las demás se reparten su peso. Con menos de la mitad del peso no hay índice."],
    ["Responden bien", "De quienes responden al terminar una guía, cuántas veces acertaron todo. Son una o dos preguntas sobre el orden de los pasos."],
    ["Cuánto recuerdan", "Compara a las mismas personas y las mismas guías: al terminar, y a los 7 o 30 días."],
    ["Lo hicieron en su casa", "Lo dice la persona tres días después. No hay forma de comprobarlo."],
    ["Responden las preguntas", "Respuestas sobre el total de veces que se preguntó. Si es bajo, el resto de las cifras representa a menos gente."],
  ],
  impacto: [["Personas que aprendieron", "Obtuvieron al menos un certificado en el período."], ["Compañía y soledad", "Tres preguntas validadas (UCLA), con permiso aparte. Solo grupos de 10 personas o más."]],
  negocio: [
    ["Ingreso mensual", "Lo que se recibe al mes con los pagos vigentes hoy. Un pago de tres meses cuenta un tercio en cada mes."],
    ["Vuelven a pagar", "De las personas a quienes se les venció lo pagado, las que pagaron otra vez. Se esperan 3 días, que es lo que se reintenta el cobro."],
    ["Pagan hoy", "Cuentas del plan Persona al día. Quien entra con el código de su organización no suma aquí."],
    ["Empezaron un pago, quitaron su tarjeta, borraron su cuenta", "Se anotan desde diciembre de 2026. Antes no se guardaban."],
    ["Costo de la IA", "Lo que informa cada servicio. No se anota por persona, así que no cambia con los filtros."],
  ],
  convenios: [["Cupos ocupados", "Personas que entraron con el código de la organización, desde que empezó el convenio."], ["Personas activas", "De esas personas, las que entraron a la página en el período."], ["Con un filtro puesto", "Los cupos y la fecha no cambian. Lo demás, sí."]],
  operacion: [["Demora típica en atender", "Desde que llega la alarma hasta que alguien la marca atendida. La mitad demora más y la mitad menos."], ["Fallas de la IA", "Veces que un servicio no respondió. Casi siempre hay un respaldo y la persona no lo nota."], ["Tropiezos", "Visitas en que pasó al menos una vez."]],
};

export function crearTablero(raiz, api) {
  const $ = (s) => raiz.querySelector(s);
  let vista = "resumen", ejemplo = false, f = { ...INICIAL }, orden = "abiertas", D = null, soledad = null, vez = 0, lineas = [], armado = false, organizaciones = [];

  // ---------- Piezas ----------
  // Cuánto cambió. alza: si subir es bueno (null: ni bueno ni malo)
  const comparar = (a, b, tipo = "%", alza = true) => {
    if (!hay(a) || !hay(b) || (tipo === "%" && !b)) return "";
    const x = Math.round(tipo === "%" ? (a / b - 1) * 100 : a - b), n = num(Math.abs(x));
    // Un cambio muy chico no es una buena ni una mala noticia
    const igual = Math.abs(x) < (tipo === "%" ? 3 : 2), clase = igual || alza === null ? "" : x > 0 === alza ? "si" : "no";
    return `<span class="${clase}">${igual ? (x ? "Casi igual que antes" : "Igual que antes") : `${x > 0 ? "▲" : "▼"} ${tipo === "%" ? `${n}%` : n === "1" ? "1 punto" : `${n} puntos`} ${x > 0 ? "más" : "menos"} que antes`}</span>`;
  };
  const cambio = (clave, tipo, alza) => (D.antes ? comparar(D.ahora[clave], D.antes[clave], tipo, alza) : "");
  // v: ya en texto. pie: texto, o lo que devuelve cambio()
  const k = (titulo, v, pie = "", clase = "", unidad = "") => `<div class="tb-k ${clase}"><p>${titulo}</p><b${v === NADA ? ' class="nada"' : ""}>${esc(v)}${v !== NADA && unidad ? ` <small>${unidad}</small>` : ""}</b>${pie.startsWith("<") ? pie : pie && `<span>${esc(pie)}</span>`}</div>`;
  const ks = (...a) => `<div class="tb-ks" style="--n:${a.length}">${a.join("")}</div>`;
  const c = (ancho, titulo, nota, cuerpo) => `<article class="tb-c c${ancho}"><h2>${esc(titulo)}</h2><p class="tb-n">${esc(nota)}</p>${cuerpo}</article>`;
  const nadaAun = (t = "Todavía no hay datos para esto en el período elegido.") => `<p>${esc(t)}</p>`;
  // filas: { n: nombre, v: valor, t: texto del globo, a: atributos ya seguros, pocas }
  const barras = (filas, fmt = num, max = 0) => {
    if (!filas.some((x) => x.v || x.pocas)) return nadaAun();
    const m = max || Math.max(...filas.map((x) => x.v || 0), 1e-9);
    return filas.map((x) => {
      const T = x.a ? "button" : "div", valor = x.pocas ? "Reservado" : fmt(x.v);
      return `<${T} class="tb-b ${x.pocas ? "pocas" : ""}" ${x.a || ""} data-t="${esc(`${x.n}\n${x.pocas ? `Son menos de ${D.minimo} personas, o se podría deducir cuántas son` : x.t || valor}`)}"><span>${esc(x.n)}</span><span>${x.pocas || !x.v ? "" : `<i style="width:${(x.v / m) * 100}%"></i>`}</span><em>${esc(valor)}</em></${T}>`;
    }).join("");
  };
  const grupos = (gs, clave = "personas", fmt = num, max = 0, a) => barras(gs.filter((g) => g.personas !== 0).map((g) => ({ n: g.nombre, v: g[clave], pocas: g.personas === null, a: a?.(g) })), fmt, max);
  // Con sus números debajo, para quien no lee el gráfico
  const linea = (nombre, valores, etiquetas, fmt = num, o = {}) => {
    if (!valores.some(hay)) return nadaAun();
    lineas.push({ nombre, valores, etiquetas, fmt, o });
    const con = valores.filter(hay);
    return `<svg class="tb-l" height="${o.alto || 220}" data-li="${lineas.length - 1}" role="img" aria-label="${esc(`${nombre}: de ${fmt(con[0])} a ${fmt(con.at(-1))}`)}"></svg><details class="tb-ver"><summary>Ver los números</summary><table><tbody>${valores.map((v, i) => `<tr><td>${esc(etiquetas[i])}</td><td class="r">${esc(fmt(v))}</td></tr>`).join("")}</tbody></table></details>`;
  };
  const dias = () => D.series.dias.map(haceDias);
  // cab: [título, ¿a la derecha?, botón, ¿solo en pantalla ancha?]; las celdas llegan ya seguras
  const tabla = (cab, filas) => (filas.length ? `<div class="tb-scroll"><table class="apila"><thead><tr>${cab.map(([t, r, boton, ancha]) => `<th class="${r ? "r" : ""} ${ancha ? "ancha" : ""}">${boton || esc(t)}</th>`).join("")}</tr></thead><tbody>${
    filas.map((x) => `<tr>${x.map((v, i) => `<td class="${cab[i][1] ? "r" : ""} ${cab[i][3] ? "ancha" : ""}" data-l="${esc(cab[i][0])}">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : nadaAun());
  const tono = (z) => `rgb(${[251, 237, 230].map((a, i) => Math.round(a + ([142, 55, 23][i] - a) * z)).join()})`;
  // Una barra dentro de una tabla, con la cifra siempre a la vista
  const mini = (v, max, texto) => (hay(v) ? `<span class="tb-mini"><i style="width:${Math.min(100, (v / max) * 100) || 0}%"></i></span><b>${esc(texto)}</b>` : `<small>${esc(texto)}</small>`);
  const mayor = (lista, clave) => Math.max(1e-9, ...lista.map((x) => x[clave] || 0));
  // De cuánto a cuánto, en una misma escala. filas: [nombre, antes, después, respuestas]
  const pesas = (filas, [min, max], fmt, [uno, dos]) => {
    const z = (v) => ((v - min) / (max - min)) * 100;
    return !filas.length ? nadaAun() : `<div class="tb-ley"><span><i style="background:${AZ}"></i>${uno}</span><span><i style="background:${TC}"></i>${dos}</span></div>${filas.map(([nombre, a, b, n]) => `<div class="tb-ad" data-t="${esc(`${nombre}\n${uno}: ${fmt(a)}\n${dos}: ${fmt(b)}\n${plural(n, "respuesta", "respuestas")}`)}"><span>${esc(nombre)}</span><div class="tb-tr"><u style="left:${Math.min(z(a), z(b))}%;width:${Math.abs(z(b) - z(a))}%"></u><i style="left:${z(a)}%;background:${AZ}"></i><i style="left:${z(b)}%;background:${TC}"></i></div><em>${fmt(a)} → ${fmt(b)}</em></div>`).join("")}`;
  };
  // Etapas: cuántas quedan, y qué parte son de la primera
  const embudo = (etapas) => barras(etapas.map(([n, v]) => ({ n, v, pocas: v === null })), (v) => `${num(v)}${etapas[0][1] ? ` (${por((v / etapas[0][1]) * 100)})` : ""}`);
  const lista = (xs, vacio) => (xs.length ? `<ul class="tb-ins">${xs.map((x) => `<li>${x}</li>`).join("")}</ul>` : nadaAun(vacio));
  const irA = (v, texto) => ` <button type="button" class="tb-ir" data-ver="${v}">${texto}</button>`;
  const enPeriodo = () => `en los ${PERIODOS[f.dias].toLowerCase()}`;
  const contra = (clave) => { const b = D.antes?.[clave], x = b ? Math.round((D.ahora[clave] / b - 1) * 100) : null; return !hay(x) ? "" : Math.abs(x) < 3 ? `, casi igual que en ${ANTES[f.dias]}` : `, ${num(Math.abs(x))}% ${x > 0 ? "más" : "menos"} que en ${ANTES[f.dias]}`; };
  const nReservado = (n, fmt = num) => (hay(n) ? fmt(n) : "Reservado");
  const temas = (clave, fmt, max) => barras(D.temas.filter((t) => hay(t[clave])).map((t) => ({ n: TEMAS[t.tema], v: t[clave], t: `${fmt(t[clave])}, ${plural(t.abiertas, "vez abierta", "veces abiertas")}` })), fmt, max);
  function calor() {
    const max = Math.max(1, ...D.calor.flat());
    return `<div class="tb-cal"><span></span>${D.calor[0].map((_, h) => `<span>${h * 2} h</span>`).join("")}${DIAS_CORTOS.map((d, i) => `<span class="d">${d}</span>${
      D.calor[i].map((n, h) => `<i style="background:${tono(n / max)}" data-t="${d}, de ${h * 2} a ${h * 2 + 2} h\n${plural(n, "visita", "visitas")}"></i>`).join("")}`).join("")}</div>`;
  }
  function masUsado() {
    const dias = D.calor.map((x) => x.reduce((t, n) => t + n, 0)), horas = D.calor[0].map((_, h) => D.calor.reduce((t, x) => t + x[h], 0)), h = horas.indexOf(Math.max(...horas));
    return dias.some(Boolean) ? `La hora de más uso es de ${h * 2} a ${h * 2 + 2} h, y el día, el ${["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"][dias.indexOf(Math.max(...dias))]}.` : "";
  }
  const gente = (n) => (hay(n) ? num(n) : `Menos de ${D.minimo}`);
  const kIndice = () => k("Índice de aprendizaje", num(D.ahora.indice), hay(D.ahora.indice) ? cambio("indice", "pts") : "Faltan respuestas", "h", "de 100");

  // ---------- Lo principal de cada sección, en una frase ----------
  const FRASES = new Map(Object.entries({
    resumen() {
      const a = D.ahora;
      return `<b>${plural(a.activas, "persona usó", "personas usaron")} SABERES</b> ${enPeriodo()}${contra("activas")}.${hay(a.terminan) ? ` De quienes abren una guía, <b>${de10(a.terminan)}</b> la terminan` : ""}${hay(a.terminan) && hay(a.practica) ? `, y <b>${de10(a.practica)}</b> cuentan que la hicieron en su casa.` : hay(a.terminan) ? "." : ""}`;
    },
    llegada() {
      const a = D.ahora, o = D.llegada.origenes.find((x) => !["directo", "sin_dato"].includes(x.nombre));
      return `<b>${plural(a.nuevas, "persona creó", "personas crearon")} su cuenta</b> ${enPeriodo()}${contra("nuevas")}.${o ? ` Fuera de quienes entran directo, lo que más trae visitas es: <b>${ORIGENES[o.nombre].toLowerCase()}</b>.` : ""}${hay(a.activacion) ? ` En su primera semana, <b>${de10(a.activacion)}</b> terminan una guía.` : ""}`;
    },
    personas() {
      const a = D.ahora, g = [...D.porEdad].filter((x) => x.personas && x.nombre !== "Sin dato").sort((x, y) => y.personas - x.personas)[0];
      return `${g ? `El grupo más grande tiene <b>${g.nombre.toLowerCase()} años</b>. ` : ""}${hay(a.semana1) ? `Después de crear su cuenta, <b>${de10(a.semana1)}</b> vuelven la primera semana` : "Todavía no hay suficientes cuentas nuevas para saber si vuelven"}${hay(a.semana4) ? ` y <b>${de10(a.semana4)}</b> siguen viniendo la cuarta.` : "."}`;
    },
    territorio() {
      const con = D.porRegion.filter((x) => x.nombre !== "Sin dato"), g = con.find((x) => x.personas), total = D.ahora.activas;
      return `Hay personas usando SABERES en <b>${plural(con.length, "región", "regiones")}</b> y <b>${plural(D.porComuna.total, "comuna", "comunas")}</b>.${g ? ` En ${esc(g.nombre)} está el <b>${por((g.personas / total) * 100)}</b>.` : ""}`;
    },
    tiempo: () => `Una visita típica dura <b>${tiempo(D.ahora.msVisita)}</b>${contra("msVisita")}. ${masUsado()}`,
    guias() {
      const n = D.guias.filter((g) => g.revisar).length;
      return `Las guías se abrieron <b>${plural(D.ahora.abiertas, "vez", "veces")}</b>${contra("abiertas")}.${hay(D.ahora.terminan) ? ` <b>${mayus(de10(D.ahora.terminan))}</b> se terminan.` : ""} ${n ? `Conviene revisar <b>${plural(n, "guía", "guías")}</b>.` : ""}`;
    },
    historias: () => `Las historias se escucharon <b>${plural(D.ahora.escuchas, "vez", "veces")}</b>${contra("escuchas")}.${hay(D.ahora.completas) ? ` <b>${mayus(de10(D.ahora.completas))}</b> se escuchan completas.` : ""}`,
    whatsapp: () => (!D.ahora.mensajes ? "" : `Llegaron <b>${plural(D.ahora.mensajes, "mensaje", "mensajes")}</b> por WhatsApp${contra("mensajes")}.${hay(D.ahora.wspSirven) ? ` De los audios y videos, <b>${de10(D.ahora.wspSirven)}</b> terminan en una guía o una historia.` : ""}`),
    aprendizaje() {
      const x = D.aprendizaje.cambio;
      return `${x.n ? `Antes de una guía dicen saber <b>${dec(x.antes)} de 5</b>; después, <b>${dec(x.despues)}</b>. ` : "Todavía hay muy pocas respuestas para saber cuánto cambia lo que saben. "}${hay(D.ahora.practica) ? `<b>${mayus(de10(D.ahora.practica))}</b> cuentan que lo hicieron en su casa.` : ""}`;
    },
    impacto: () => `<b>${gente(D.impacto.aprendieron)}</b> personas aprendieron una guía completa y <b>${gente(D.impacto.ensenaron).toLowerCase()}</b> publicaron una ${enPeriodo()}.`,
    negocio() {
      const n = D.negocio;
      return `${hay(n.ingresos) ? `Entraron <b>${pesos(n.ingresos)}</b> ${enPeriodo()}. ` : ""}${hay(n.pagan) ? `Hoy pagan <b>${plural(n.pagan, "persona", "personas")}</b>, ${por(n.cuentas ? (n.pagan / n.cuentas) * 100 : 0)} de las cuentas. ` : ""}${hay(n.renuevan) ? `Cuando se vence el mes, <b>${de10(n.renuevan)}</b> vuelven a pagar.` : ""}`;
    },
    convenios() {
      const v = D.convenios.filter((c) => c.vigente), usados = v.reduce((t, c) => t + c.usados, 0), cupos = v.reduce((t, c) => t + c.cupos, 0);
      return v.length ? `Hay <b>${plural(v.length, "convenio vigente", "convenios vigentes")}</b>. Se ocuparon <b>${num(usados)} de ${num(cupos)}</b> cupos.` : "Todavía no hay convenios vigentes.";
    },
    operacion() {
      const o = D.operacion, p = [o.sinAtender && `<b>${plural(o.sinAtender, "alarma", "alarmas")}</b> sin atender`, o.enRevision && `<b>${plural(o.enRevision, "guía", "guías")}</b> por aprobar`].filter(Boolean);
      return p.length ? `Hay ${p.join(" y ")}. Se resuelve en la Bandeja.` : "No hay alarmas ni guías esperando.";
    },
  }));

  // ---------- Vistas ----------
  const DIBUJOS = new Map(Object.entries({
    resumen() {
      const a = D.ahora, n = D.negocio, buenas = D.guias.filter((g) => g.abiertas >= 10 && !g.pocas), vence = D.convenios.filter((x) => x.vigente && x.hasta < Date.now() + 60 * DIA);
      const mejor = buenas.filter((g) => hay(g.indice)).sort((x, y) => y.indice - x.indice)[0], revisar = D.guias.filter((g) => g.revisar);
      const senales = [
        revisar.length && `<b>${plural(revisar.length, "guía", "guías")}</b> por revisar: ${esc(revisar[0].titulo)}${revisar.length > 1 ? ` y ${num(revisar.length - 1)} más` : ""}.${irA("guias", "Ver guías")}`,
        D.dormidas && `<b>${plural(D.dormidas, "persona venía", "personas venían")}</b> seguido y llevan 3 semanas o más sin entrar.`,
        D.recorrido.sinResultado && `<b>${plural(D.recorrido.sinResultado, "búsqueda", "búsquedas")}</b> sin nada que mostrar: faltan guías.`,
        vence.length && `<b>${esc(vence[0].nombre)}</b> termina su convenio el ${fecha(vence[0].hasta, { day: "numeric", month: "long" })}.${irA("convenios", "Ver convenios")}`,
        D.operacion.sinAtender && `<b>${plural(D.operacion.sinAtender, "alarma", "alarmas")}</b> sin atender.${irA("operacion", "Ver operación")}`,
        mejor && `La guía con más aprendizaje: <b>${esc(mejor.titulo)}</b>, índice ${num(mejor.indice)}.`,
      ].filter(Boolean).slice(0, 5);
      return ks(k("Personas activas", num(a.activas), cambio("activas")), k("Siguen viniendo la cuarta semana", por(a.semana4), hay(a.semana4) ? cambio("semana4", "pts") : "Se sabe 30 días después"), k("Terminan la guía que abren", por(a.terminan), cambio("terminan", "pts")),
        kIndice(), k("Ingresos", nReservado(n.ingresos, pesos), D.antes ? comparar(n.ingresos, n.ingresosAntes) : ""))
        + c(8, "Personas activas", "Personas distintas con cuenta que entraron en cada tramo del período.", linea("Personas activas", D.series.activas, dias()))
        + c(4, "Qué mirar hoy", "Lo que conviene atender primero.", lista(senales, "Con más uso, aquí aparecen las señales importantes."))
        + c(6, "De entrar a hacerlo de verdad", "Personas que llegan a cada etapa, y qué parte son de quienes entraron. Quien no respondió las preguntas no suma en las dos últimas.", embudo(D.embudo.map((e) => [e.nombre, e.personas])))
        + c(6, "Regiones con más personas", "Toque una región para ver todo solo con ella.", grupos(D.porRegion.slice(0, 6), "personas", num, 0, regionAttr));
    },
    llegada() {
      const a = D.ahora, R = D.recorrido, o = D.llegada.origenes, m = mayor(o, "visitas"), busca = R.conResultado + R.sinResultado;
      const filas = (lista, nombre, max) => lista.map((x) => [esc(nombre(x)), mini(x.visitas, max, num(x.visitas)), num(x.cuentas), por((x.cuentas / x.visitas) * 100)]);
      return ks(k("Visitas", num(a.visitas), cambio("visitas")), k("Cuentas nuevas", num(a.nuevas), cambio("nuevas")), k("Terminan de crear su cuenta", por(R.registroEmpezado ? Math.min(100, (R.registroTerminado / R.registroEmpezado) * 100) : null), "de quienes empiezan"), k("Terminan una guía en su primera semana", por(a.activacion), cambio("activacion", "pts")))
        + c(12, "Por dónde llegan", "«Cuentas» son las que se crearon en esas visitas.", tabla([["Llegan por"], ["Visitas"], ["Cuentas", 1], ["Visitas que crean cuenta", 1]], filas(o, (x) => ORIGENES[x.nombre] || x.nombre, m)))
        + c(6, "Al crear la cuenta", "Visitas en que alguien empezó, y en que terminó.", embudo([["Empezaron", R.registroEmpezado], ["Terminaron", R.registroTerminado]]))
        + c(6, "Al buscar", "Búsquedas que encontraron algo y las que no. Nunca se guarda qué buscaron.", busca ? embudo([["Todas las búsquedas", busca], ["Encontraron algo", R.conResultado], ["No encontraron nada", R.sinResultado]]) : nadaAun())
        + (!D.llegada.campanas.length ? "" : c(12, "Campañas", `Enlaces con utm_campaign, desde ${D.minimo} visitas.`, tabla([["Campaña"], ["Visitas"], ["Cuentas", 1], ["Visitas que crean cuenta", 1]], filas(D.llegada.campanas, (x) => x.nombre, mayor(D.llegada.campanas, "visitas")))))
        + c(12, "Cuentas nuevas", "Creadas en cada tramo del período.", linea("Cuentas nuevas", D.series.nuevas, dias()));
    },
    personas() {
      const a = D.ahora;
      const filas = D.cohortes.map((x) => `<tr><td>${haceDias(x.deDias)} a ${haceDias(x.aDias)}</td><td>${x.personas === null ? `Menos de ${D.minimo}` : num(x.personas)}</td>${x.meses.map((m) => (hay(m) ? `<td class="x" style="background:${tono(m / 100)};color:${m > 70 ? "#FFF8EE" : "#2B1D14"}">${por(m)}</td>` : "<td></td>")).join("")}</tr>`).join("");
      return ks(k("Personas activas", num(a.activas), cambio("activas")), k("Días que entra cada persona", dec(a.diasPersona), cambio("diasPersona")), k("Vuelven la primera semana", por(a.semana1), cambio("semana1", "pts")), k("Siguen viniendo la cuarta semana", por(a.semana4), cambio("semana4", "pts")))
        + c(6, "Edad", "Personas activas.", grupos(D.porEdad)) + c(6, "Cuántos días entraron", "Personas activas, según los días distintos que entraron en el período.", grupos(D.frecuencia))
        + c(4, "Nuevas y de antes", "Personas activas.", grupos(D.nuevasYa)) + c(4, "Aparato que usan", "Personas. Quien usa dos cuenta en ambos.", barras(D.aparatos.map((x) => ({ n: APARATOS[x.nombre], v: x.personas, pocas: x.personas === null }))))
        + c(4, "Cómo les acomoda", "Porcentaje de personas activas.", barras([{ n: "Usan la voz", v: D.usan.voz }, { n: "Agrandan la letra", v: D.usan.letra }], por, 100))
        + c(12, "Quiénes siguen viniendo mes a mes", "De cada grupo que creó su cuenta en las mismas fechas, qué parte volvió en cada mes siguiente. No depende del período.", `<div class="tb-scroll"><table class="coh"><thead><tr><th>Crearon su cuenta</th><th>Personas</th>${[1, 2, 3, 4, 5].map((n) => `<th>Mes ${n}</th>`).join("")}</tr></thead><tbody>${filas}</tbody></table></div>`);
    },
    territorio() {
      const con = D.porRegion.filter((r) => r.nombre !== "Sin dato"), cab = (x) => [[x], ["Personas"], ["Tiempo por persona", 1, 0, 1], ["Terminan la guía", 1], ["Índice", 1]];
      const fila = (x, boton, m) => x.personas === null ? [boton, "<small>Reservado</small>", "", "", ""] : [boton, mini(x.personas, m, num(x.personas)), tiempo(x.msPersona), por(x.terminan), num(x.indice)];
      return ks(k("Regiones con uso", num(con.length), "", "", "de 16"), k("Comunas con uso", num(D.porComuna.total), "", "", "de 346"), k("Personas activas", num(D.ahora.activas), cambio("activas")))
        + c(12, "Por región", "Toque una para ver todo solo con ella.", tabla(cab("Región"), D.porRegion.filter((x) => x.personas !== 0).map((x) => fila(x, regionAttr(x) ? `<button type="button" ${regionAttr(x)}>${esc(x.nombre)}</button>` : esc(x.nombre), mayor(D.porRegion, "personas")))))
        + c(12, "Por comuna", `Solo comunas con ${D.minimo} personas o más, para que no se pueda reconocer a nadie.`, tabla(cab("Comuna"), D.porComuna.visibles.map((x) => fila(x, `<button type="button" data-comuna="${esc(x.nombre)}" data-region="${esc(x.region)}">${esc(x.nombre)}</button>`, mayor(D.porComuna.visibles, "personas")))));
    },
    tiempo() {
      const a = D.ahora, total = D.secciones.reduce((s, x) => s + x.ms, 0);
      return ks(k("Una visita típica dura", tiempo(a.msVisita), cambio("msVisita")), k("Cada persona, en el período", tiempo(a.msPersona), cambio("msPersona")), k("Visitas por persona", dec(a.visitasPersona), cambio("visitasPersona")), k("Entre todas las personas", tiempo(a.msTotal), cambio("msTotal")))
        + c(6, "En qué se va el tiempo", "Parte del tiempo total.", barras(D.secciones.map((s) => ({ n: s.nombre, v: total ? (s.ms / total) * 100 : null, t: tiempo(s.ms) })), por))
        + c(6, "Cuánto duran las visitas", "Cantidad de visitas.", barras(D.duracion.map((x) => ({ n: x.nombre, v: x.visitas }))))
        + c(12, "¿Ven su hogar?", "La casa que se llena sola con lo que enseñan, aprenden y cuentan. Personas distintas.", barras([["Abrieron su casa", D.hogar.abrieron], ["Volvieron en otra visita", D.hogar.volvieron], ["Miraron algo de cerca", D.hogar.miraron], ["Vieron su barrio", D.hogar.barrio]].map(([n, v]) => ({ n, v, pocas: v === null }))))
        + c(12, "Cuándo entran", `${masUsado()} Hora de Chile. Más oscuro es más visitas.`, calor())
        + c(6, "Visita típica, en minutos", "En cada tramo del período.", linea("Visita típica", D.series.msVisita.map((x) => (hay(x) ? x / 60000 : null)), dias(), (x) => (hay(x) ? `${dec(x)} min` : NADA), { eje: dec }))
        + c(6, "Visita típica según edad", "Minutos.", grupos(D.porEdad, "msVisita", minutos));
    },
    guias() {
      const a = D.ahora, P = D.publicado, col = (t, i, r = 1, ancha = 0) => [t, r, `<button type="button" data-orden="${i}">${t}${orden === i ? " ▼" : ""}</button>`, ancha], m = mayor(D.guias, "abiertas"), mt = mayor(D.temas, "abiertas");
      const ordenadas = [...D.guias].sort((x, y) => (y[orden] ?? -1) - (x[orden] ?? -1)), revisar = D.guias.filter((g) => g.revisar);
      return ks(k("Guías publicadas", num(D.guiasPublicadas), "hoy, en total"), k("Veces que se abrieron", num(a.abiertas), cambio("abiertas")), k("Se terminan", por(a.terminan), cambio("terminan", "pts")), k("Tiempo típico en una guía", tiempo(a.msGuia), cambio("msGuia", "%", null)))
        + c(6, "Guías por revisar", "Se abrieron 10 veces o más y algo no resulta. Toque una para ver en qué paso.", lista(revisar.slice(0, 6).map((g) => `<button type="button" class="tb-ir" data-guia="${esc(g.id)}">${esc(g.titulo)}</button> <span class="tb-marca">${REVISAR[g.revisar]}: ${por(g[g.revisar])}</span>`), "Ninguna: las más usadas se terminan, se entienden y se hacen."))
        + c(6, "Temas: lo que hay y lo que se usa", "Pocas guías y muchas aperturas: ahí conviene pedir más.", tabla([["Tema"], ["Veces abiertas"], ["Publicadas", 1], ["Se terminan", 1]], D.temas.map((t) => [TEMAS[t.tema], mini(t.abiertas, mt, num(t.abiertas)), num(t.publicadas), por(t.terminan)])))
        + c(12, "Todas las guías con uso", "Toque una guía para ver cada paso. Los títulos de las columnas ordenan la tabla.", tabla([["Guía"], ["Tema", 0, 0, 1], col("Veces abierta", "abiertas", 0), col("Se termina", "terminan"), col("Tiempo típico", "ms", 1, 1), col("La hicieron", "practica"), col("Ayudas", "ayudas", 1, 1), col("Índice", "indice")],
          ordenadas.map((g) => [`<button type="button" data-guia="${esc(g.id)}">${esc(g.titulo)}</button>${g.revisar ? ' <span class="tb-marca">Revisar</span>' : ""}`, TEMAS[g.tema] || "", mini(g.abiertas, m, num(g.abiertas)), por(g.terminan), tiempo(g.ms), por(g.practica), dec(g.ayudas), num(g.indice)])))
        + c(6, "Guías nuevas", "Publicadas en el período, según cómo las enseñaron.", barras([{ n: "En la página", v: P.guias.web }, { n: "Por WhatsApp", v: P.guias.whatsapp }]))
        + c(6, "Quieren enseñar en la página", "Visitas en que alguien empezó, y en que publicó.", embudo([["Empezaron", D.recorrido.ensenarEmpezado], ["Publicaron", D.recorrido.ensenarPublicado]]));
    },
    historias() {
      const a = D.ahora, m = mayor(D.historias, "escuchas");
      return ks(k("Veces que se escucharon", num(a.escuchas), cambio("escuchas")), k("Se escuchan completas", por(a.completas), cambio("completas", "pts")), k("Tiempo escuchado", tiempo(a.msEscuchado), cambio("msEscuchado")), k("Me gusta", num(D.meGusta), "en el período"))
        + c(6, "Hasta dónde escuchan", "Porcentaje que sigue escuchando en cada parte de la historia.", linea("Siguen escuchando", D.oyen, D.oyen.map((_, i) => `${i * 10}%`), por, { max: 100 }))
        + c(6, "Historias nuevas", "Publicadas en el período, según cómo las contaron.", barras([{ n: "En la página", v: D.publicado.historias.web }, { n: "Por WhatsApp", v: D.publicado.historias.whatsapp }]))
        + c(12, "Todas las historias con uso", f.tema ? "Las escuchadas en visitas donde también se abrió una guía del tema elegido." : `Con menos de ${D.minimo} personas solo se ve cuántas veces se escuchó.`, tabla([["Historia"], ["Veces escuchada"], ["Dura", 1], ["Parte que escuchan", 1], ["Me gusta", 1]],
          D.historias.map((h) => [esc(h.titulo), mini(h.escuchas, m, num(h.escuchas)), tiempo(h.ms), h.pocas ? "Reservado" : por(h.parte), h.pocas ? "Reservado" : num(h.meGusta)])));
    },
    whatsapp() {
      const a = D.ahora, w = D.whatsapp;
      if (w.reservado) return `<div class="tb-vacio"><h2>Muy pocas personas para mostrar</h2><p>Con estos filtros escribieron menos de ${D.minimo} personas.</p></div>`;
      return ks(k("Mensajes recibidos", num(a.mensajes), cambio("mensajes")), k("Personas que escriben", gente(w.personas), "con cuenta"), k("Audios y videos que sirven", por(a.wspSirven), cambio("wspSirven", "pts") || "terminan en guía o historia"), k("Demora típica en responder", espera(a.wspMs), cambio("wspMs", "%", false)))
        + c(6, "En qué terminan los audios y videos", "Cantidad de mensajes.", barras(w.resultados.map((x) => ({ n: EN_QUE[x.nombre] || "Otra respuesta", v: x.n }))))
        + c(6, "Qué mandan", "Cantidad de mensajes.", barras(w.tipos.map((x) => ({ n: MANDAN[x.nombre], v: x.n }))))
        + c(6, "Quién usa solo WhatsApp", "Personas con cuenta que escribieron, y las que además no entraron a la página en el período.", barras([{ n: "Escribieron", v: w.personas, pocas: w.personas === null }, { n: "No entraron a la página", v: w.soloWhatsapp, pocas: w.soloWhatsapp === null }]))
        + c(6, "Escriben sin tener cuenta", "Se les explica cómo crearla. No se guarda su número.", `<div class="tb-for uno"><div><b>${num(w.sinCuenta)}</b><p>mensajes en el período</p></div></div>`);
    },
    aprendizaje() {
      const a = D.ahora, L = D.aprendizaje, P = L.pesos, sube = L.cambio.n ? L.cambio.despues - L.cambio.antes : null;
      const partes = [["Comprensión", a.comprension, P.comprension, "Respuestas correctas al terminar"], ["Práctica", a.practica, P.practica, "Dicen que lo hicieron en su casa"], ["Recuerdo", a.recuerdo, P.recuerdo, "Respuestas correctas a los 7 y 30 días"], ["Avance", a.terminan, P.avance, "Guías abiertas que se terminan"]];
      const t = D.temas.filter((x) => x.abiertas);
      return ks(kIndice(), k("Sienten que saben más", hay(sube) ? `${sube >= 0 ? "+" : "−"}${dec(Math.abs(sube))}` : NADA, "puntos, en una escala de 1 a 5"), k("Responden bien", por(L.entendieron), "acertaron todo al terminar la guía"), k("Lo hicieron en su casa", por(a.practica), cambio("practica", "pts")), k("Responden las preguntas", por(a.responden), "el resto las salta"))
        + c(12, "De qué está hecho el índice", "Cuatro partes con distinto peso. Los pesos son una propuesta por validar.", `<div class="tb-for">${partes.map(([n, v, p, x]) => `<div><b>${num(v)}</b><div class="tb-m"><i style="width:${v || 0}%"></i></div><p><strong>${n}, pesa ${p}%.</strong> ${x}</p></div>`).join("")}</div>`)
        + c(6, "Cuánto creen saber, antes y después", "«¿Cuánto sabe de esto?», de 1 a 5. Solo quienes respondieron las dos veces.", pesas(D.temas.filter((x) => x.cambio.n).map((x) => [TEMAS[x.tema], x.cambio.antes, x.cambio.despues, x.cambio.n]), [1, 5], dec, ["Antes", "Después"]))
        + c(6, "Cuánto recuerdan", "Respuestas correctas de las mismas personas, en las mismas guías. Al azar se acierta cerca de 33%.", pesas(L.recuerdo.filter((x) => x.n).map((x) => [x.nombre, x.antes, x.despues, x.n]), [0, 100], por, ["Al terminar", "Después"]))
        + c(6, "Por tema", "El índice va de 0 a 100.", tabla([["Tema"], ["Índice"], ["La hicieron", 1]], t.map((x) => [TEMAS[x.tema], mini(x.indice, 100, num(x.indice)), por(x.practica)])))
        + c(6, "Por edad", "Índice de 0 a 100.", grupos(D.porEdad, "indice", num, 100))
        + c(6, "Cómo ha cambiado el índice", "En cada tramo del período.", linea("Índice", D.series.indice, dias(), num, { max: 100 }))
        + c(6, "Cómo se reparten las personas", "Personas según su índice.", L.reparto ? barras(L.reparto.map((x) => ({ n: x.nombre, v: x.personas, pocas: x.personas === null }))) : nadaAun(`Se muestra desde ${D.minimo} personas con respuestas.`));
    },
    impacto() {
      const i = D.impacto, r = D.recorrido;
      return ks(k("Personas que aprendieron", gente(i.aprendieron), "obtuvieron un certificado"), k("Personas que enseñaron", gente(i.ensenaron), "publicaron una guía"), k("Aprendieron y enseñaron", gente(i.ambos), "en el mismo período"), k("Mensajes de gracias", num(i.gracias), "a quienes enseñan"))
        + c(8, "Guías que enseñaron a más personas", "Personas distintas que obtuvieron el certificado.", barras([...D.guias].sort((x, y) => y.aprendieron - x.aprendieron).slice(0, 7).filter((g) => g.aprendieron).map((g) => ({ n: g.titulo, v: g.aprendieron, a: `data-guia="${esc(g.id)}"` }))))
        + c(4, "Certificados", "Una persona puede tener varios.", barras([{ n: "Obtenidos", v: D.ahora.certificados }, { n: "Descargas", v: r.descargas }]))
        + compania();
    },
    negocio() {
      const n = D.negocio, a = D.ahora, M = n.movimientos, vivos = n.ingresosMes, reserva = (nombre, v) => ({ n: nombre, v, pocas: v === null }), filtrado = hayFiltro();
      return ks(k("Ingresos", nReservado(n.ingresos, pesos), (D.antes && comparar(n.ingresos, n.ingresosAntes)) || (hay(n.pagos) ? plural(n.pagos, "pago", "pagos") : "")), k("Ingreso mensual", nReservado(n.mensual, pesos), "con lo pagado que sigue vigente"), k("Pagan hoy", nReservado(n.pagan), `de ${plural(n.cuentas, "cuenta", "cuentas")}`),
        k("Vuelven a pagar", por(n.renuevan), hay(n.renuevan) ? `de ${num(n.vencieron)} a quienes se les venció` : `desde ${D.minimo} vencimientos`), k("Costo de la IA", usd(n.iaUsd), n.sinPrecio.length ? "sin contar la voz" : "toda la plataforma"))
        + c(12, "Ingresos por mes", "Últimos 12 meses. El mes en curso va con línea cortada: todavía no termina.", vivos.length ? linea("Ingresos", vivos.map((x) => x.monto), vivos.map((x) => mes(x.mes)), (x) => (hay(x) ? pesos(x) : "Reservado"), { enCurso: true, eje: (x) => (x >= 1e6 ? `${dec(x / 1e6)} mill.` : x >= 1000 ? `${num(x / 1000)} mil` : num(x)) }) : nadaAun("Todavía no hay pagos."))
        + c(6, "Quiénes empiezan y quiénes dejan de pagar", "Personas, en el período.", barras([reserva("Pagaron por primera vez", n.empezaron), reserva("No volvieron a pagar", n.noRenovaron), reserva("Quitaron su tarjeta", M.tarjeta_quitada), ...(filtrado ? [] : [reserva("Borraron su cuenta", M.cuenta_borrada)])]))
        + c(6, "Al pagar con tarjeta", "Veces. Muestra dónde se pierde un pago.", barras([reserva("Empezaron un pago", M.pago_empezado), reserva("Inscribieron su tarjeta", M.tarjeta_inscrita), reserva("Se arrepintieron", M.pago_anulado), reserva("Tarjeta rechazada al inscribir", M.pago_rechazado), reserva("Cobro del mes rechazado", n.cobros.rechazados)]))
        + c(6, "Cuentas por plan", "Todas las cuentas, hoy.", barras(D.porPlan.map((p) => reserva(p.nombre, p.cuentas)))) + c(6, "Uso según plan", "Tiempo de cada persona activa.", grupos(D.porPlan, "msPersona", minutos))
        + (filtrado ? "" : c(12, "Qué cuesta la IA", n.sinPrecio.length ? "La voz y los audios los cobra ElevenLabs aparte y no informa cuánto: aquí falta ese costo." : "La voz y los audios son una estimación con el precio configurado.", tablaIA()
          + (a.activas ? `<p class="tb-pie-nota">Por persona activa: <b>${usd(n.iaUsd / a.activas, 3)}</b> en el período.</p>` : "")));
    },
    convenios() {
      const v = D.convenios.filter((x) => x.vigente), cupos = v.reduce((t, x) => t + x.cupos, 0), usados = v.reduce((t, x) => t + x.usados, 0), pronto = v.filter((x) => x.hasta < Date.now() + 60 * DIA).length;
      return ks(k("Convenios vigentes", num(v.length)), k("Cupos ocupados", por(cupos ? (usados / cupos) * 100 : null), `${num(usados)} de ${num(cupos)}`), k("Terminan en 60 días", num(pronto), "conviene renovarlos"), k("Personas que se sumaron", nReservado(D.negocio.movimientos.convenio), "en el período"))
        + c(12, "Cada organización", "Toque una para ver todos los indicadores solo con sus personas. Sirve para armarle su informe.", tabla([["Organización"], ["Cupos ocupados"], ["Personas activas", 1], ["Tiempo por persona", 1], ["Terminan la guía", 1], ["Índice", 1], ["Termina", 1]],
          D.convenios.map((x) => [`<button type="button" data-convenio="${esc(x.nombre)}">${esc(x.nombre)}</button>`, mini(x.usados, x.cupos, `${num(x.usados)} de ${num(x.cupos)}`), nReservado(x.personas), tiempo(x.msPersona), por(x.terminan), num(x.indice),
            `${fecha(x.hasta, { day: "numeric", month: "short", year: "numeric" })}${!x.vigente ? ' <span class="tb-marca">Terminado</span>' : x.hasta < Date.now() + 60 * DIA ? ' <span class="tb-marca">Pronto</span>' : ""}`])));
    },
    operacion() {
      const o = D.operacion, n = D.negocio, ia = o.servicios.reduce((t, s) => t + s.n, 0), malas = o.servicios.reduce((t, s) => t + s.fallas, 0), v = D.ahora.visitas;
      return ks(k("Alarmas sin atender", num(o.sinAtender), `${num(o.alarmas)} llegaron en el período`), k("Demora típica en atender una alarma", espera(o.msAtender)), k("Guías por aprobar", num(o.enRevision), hay(o.masAntigua) ? `la más antigua espera hace ${espera(o.masAntigua)}` : ""), k("Demora típica en aprobar una guía", espera(o.msRevisar)), k("Fallas de la IA", ia ? `${dec((malas / ia) * 100)}%` : NADA, `${num(malas)} de ${num(ia)}`))
        + c(6, "Tropiezos de la gente", "Visitas en que pasó, y qué parte son de todas.", barras(o.tropiezos.map((x) => ({ n: TROPIEZOS[x.clave], v: x.visitas })), (x) => `${num(x)} (${v ? dec((x / v) * 100) : 0}%)`))
        + c(6, "Cobros con tarjeta", "Del cobro automático de cada mes.", barras([{ n: "Pagados", v: n.cobros.pagados, pocas: n.cobros.pagados === null }, { n: "Rechazados", v: n.cobros.rechazados, pocas: n.cobros.rechazados === null }]))
        + c(12, "La IA por dentro", "«Lento»: 1 de cada 10 veces demora eso o más. No cambia con los filtros.", tablaIA(true));
    },
  }));
  function tablaIA(tiempos) {
    const S = D.operacion.servicios.filter((s) => s.n), cuanto = (s) => (s.servicio === "voz" ? `${num(s.unidades / 1000)} mil letras` : s.servicio === "transcripcion" ? tiempo(s.unidades * 1000) : "");
    return tabla([["Para qué"], ["Veces"], ["Cuánto", 1], ...(tiempos ? [["Fallas", 1], ["Demora típica", 1], ["Lento", 1]] : [["Costo", 1]])],
      S.map((s) => [SERVICIOS[s.servicio], mini(s.n, mayor(S, "n"), num(s.n)), cuanto(s), ...(tiempos ? [num(s.fallas), espera(s.tipico), espera(s.lento)] : [hay(s.usd) ? usd(s.usd) : "Se cobra aparte"])]));
  }
  const regionAttr = (g) => (g.nombre !== "Sin dato" && `data-region="${esc(g.nombre)}"`);

  // Soledad: viene de otra ruta, en grupos de 10 o más, y no cambia con los filtros
  function compania() {
    const s = soledad, nota = "Tres preguntas, con permiso aparte. No cambia con los filtros. Un cambio no prueba que SABERES lo produjo: no hay grupo de comparación.";
    if (!s) return c(12, "Compañía y soledad", nota, nadaAun("No pude traer estas cifras. Toque Actualizar."));
    if (!hay(s.participantes)) return c(12, "Compañía y soledad", nota, nadaAun(`Se muestra desde ${s.minimo} personas que hayan respondido, para cuidar su privacidad.`));
    const grupo = (g) => ({ n: g.grupo, v: g.conSoledad, t: `${por(g.conSoledad)}, ${plural(g.personas, "persona", "personas")}` });
    const C = s.cambio, A = s.acompana;
    return c(12, "Compañía y soledad", nota, `<div class="tb-for"><div><b>${num(s.participantes)}</b><p>personas respondieron</p></div><div><b>${por(s.conSoledad)}</b><p>se sienten solas (6 o más, de 3 a 9)</p></div><div><b>${hay(C.personas) ? `${dec(C.promedioPrimera)} → ${dec(C.promedioUltima)}` : NADA}</b><p>puntaje de la primera a la última vez${hay(C.personas) ? `, en ${num(C.personas)} personas. Menos es mejor` : ""}</p></div><div><b>${hay(A.personas) ? por(A.unPoco + A.mucho) : NADA}</b><p>dice que SABERES le ha ayudado a sentir más compañía</p></div></div>`)
      + c(6, "Se sienten solas, por edad", `Porcentaje. Solo grupos de ${s.minimo} o más.`, barras(s.porEdad.filter((g) => hay(g.personas)).map(grupo), por, 100))
      + c(6, "Se sienten solas, por región", `Porcentaje. Solo grupos de ${s.minimo} o más.`, barras(s.porRegion.filter((g) => hay(g.personas)).map(grupo), por, 100));
  }

  function fichaGuia(g) {
    const d = $("dialog.ficha"), peor = [...g.pasos].sort((x, y) => y.dejaron - x.dejaron)[0], total = g.pasos.reduce((t, p) => t + p.dejaron, 0);
    const frase = !peor?.dejaron ? "Casi nadie la deja a medias." : `Donde más se quedan es en el <b>paso ${peor.paso}</b>: ${num(peor.dejaron)} de ${plural(total, "persona que no la terminó", "personas que no la terminaron")}.`;
    d.innerHTML = `<div class="tb-dt"><div><h2>${esc(g.titulo)}</h2><p>${esc(TEMAS[g.tema] || "")}${g.pocas ? "" : `, ${plural(g.pasos.length, "paso", "pasos")}`}. Con los filtros actuales.</p></div><button type="button" class="tb-pil" data-cerrar>Cerrar</button></div><div class="tb-g">${g.pocas ? `<div class="tb-vacio"><h2>Muy pocas personas para mostrar</h2><p>La abrieron menos de ${D.minimo}. El detalle aparece desde ${D.minimo}, para que no se pueda reconocer a nadie.</p></div>` :
      ks(k("Índice de aprendizaje", num(g.indice), "", "h"), k("Veces abierta", num(g.abiertas)), k("Se termina", por(g.terminan)), k("La hicieron en su casa", por(g.practica)))
      + `<article class="tb-c c12"><h2>Paso a paso</h2><p class="tb-n">${frase}</p>${tabla([["Paso"], ["Llegan"], ["Se quedan ahí", 1], ["Tiempo típico", 1], ["Pidieron ayuda", 1]], g.pasos.map((p) => [`Paso ${p.paso}${p === peor && p.dejaron ? ' <span class="tb-marca">Revisar</span>' : ""}`, mini(p.llegan, 100, por(p.llegan)), num(p.dejaron), tiempo(p.ms), num(p.ayudas)]))}</article>`}</div>`;
    d.showModal();
  }

  // ---------- Líneas (SVG a la medida del espacio) ----------
  // Al imprimir, el ancho de la hoja es otro, y lo que está cerrado va abierto
  addEventListener("beforeprint", () => { if (!raiz.hidden && armado) { raiz.querySelectorAll(".tb-que").forEach((d) => { d.open = true; }); dibujar(); } });
  const NS = "http://www.w3.org/2000/svg";
  const nodo = (tag, atr, texto) => { const e = document.createElementNS(NS, tag); for (const a in atr) e.setAttribute(a, atr[a]); if (texto != null) e.textContent = texto; return e; };
  function dibujar() {
    for (const sv of raiz.querySelectorAll("svg[data-li]")) {
      const { nombre, valores, etiquetas, fmt, o } = lineas[sv.dataset.li], W = sv.clientWidth, H = o.alto || 220, L = 46, R = 16, T = 10, B = 26;
      if (!W) continue;
      const mayor = Math.max(...valores.filter(hay)) * 1.08 || 1, e = 10 ** Math.floor(Math.log10(mayor / 4));
      const paso = o.max ? o.max / 4 : Math.max(o.eje ? 0 : 1, [1, 2, 2.5, 3, 4, 5, 10].map((x) => x * e).find((x) => x * 4 >= mayor)), max = paso * 4;
      const x = (i) => L + (W - L - R) * (valores.length < 2 ? 0.5 : i / (valores.length - 1)), y = (v) => T + (H - T - B) * (1 - v / max);
      const hijos = [];
      for (let i = 0; i < 5; i++) hijos.push(nodo("line", { x1: L, x2: W - R, y1: y(paso * i), y2: y(paso * i), stroke: "#E7E0D8" }), nodo("text", { x: L - 8, y: y(paso * i) + 4, "text-anchor": "end" }, (o.eje || fmt)(paso * i)));
      const cada = Math.ceil(etiquetas.length / Math.max(2, Math.floor((W - L) / 84)));
      etiquetas.forEach((t, i) => { if (i % cada === 0) hijos.push(nodo("text", { x: x(i), y: H - 4, "text-anchor": i === 0 ? "start" : i === etiquetas.length - 1 ? "end" : "middle" }, t)); });
      let d = "", sigue = false;
      valores.forEach((v, i) => { if (!hay(v)) { sigue = false; return; } d += `${sigue ? "L" : "M"}${x(i)} ${y(v)}`; sigue = true; });
      if (valores.every(hay) && valores.length > 1) hijos.push(nodo("path", { d: `${d}L${x(valores.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: TC, opacity: 0.1 }));
      // El último tramo todavía no termina: va cortado, para que no parezca una caída
      if (o.enCurso && valores.length > 1 && hay(valores.at(-2)) && hay(valores.at(-1))) {
        const n = valores.length - 1;
        hijos.push(nodo("path", { d: `M${x(n - 1)} ${y(valores[n - 1])}L${x(n)} ${y(valores[n])}`, fill: "none", stroke: TC, "stroke-width": 2, "stroke-dasharray": "3 6", "stroke-linecap": "round" }));
        d = d.slice(0, d.lastIndexOf("L"));
      }
      hijos.push(nodo("path", { d, fill: "none", stroke: TC, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      // Un punto en el último valor, y en los que quedaron solos (sin línea que los muestre)
      valores.forEach((v, i) => { if (hay(v) && (!valores.slice(i + 1).some(hay) || (!hay(valores[i - 1]) && !hay(valores[i + 1])))) hijos.push(nodo("circle", { cx: x(i), cy: y(v), r: 5, fill: TC, stroke: "#FFFDFA", "stroke-width": 2 })); });
      const cruz = nodo("line", { y1: T, y2: H - B, stroke: "#5A4636", visibility: "hidden" });
      sv.setAttribute("viewBox", `0 0 ${W} ${H}`); // al imprimir se estira al ancho de la hoja
      sv.replaceChildren(...hijos, cruz);
      sv.onpointermove = (ev) => {
        const i = Math.max(0, Math.min(valores.length - 1, Math.round(((ev.clientX - sv.getBoundingClientRect().left - L) / (W - L - R)) * (valores.length - 1))));
        cruz.setAttribute("x1", x(i)); cruz.setAttribute("x2", x(i)); cruz.setAttribute("visibility", "visible");
        globo(ev, `${etiquetas[i]}\n${nombre}: ${fmt(valores[i])}`);
      };
      sv.onpointerleave = () => { cruz.setAttribute("visibility", "hidden"); $(".tb-tip").hidden = true; };
    }
  }
  function globo(ev, texto) {
    const e = $(".tb-tip");
    (raiz.querySelector("dialog[open]") || raiz).append(e);
    e.textContent = texto;
    e.hidden = false;
    e.style.left = `${Math.max(8, Math.min(innerWidth - e.offsetWidth - 8, ev.clientX + 14))}px`;
    e.style.top = `${ev.clientY - e.offsetHeight - 12 < 8 ? ev.clientY + 18 : ev.clientY - e.offsetHeight - 12}px`;
  }

  // ---------- Filtros ----------
  const opciones = () => ({
    dias: Object.entries(PERIODOS), region: [["", "Todas las regiones"], ...[...Object.keys(REGIONES), "Sin dato"].map((x) => [x, x])],
    comuna: [["", f.region ? "Todas las comunas" : "Elija antes la región"], ...[...(REGIONES[f.region] || [])].sort((a, b) => a.localeCompare(b, "es")).map((x) => [x, x])],
    edad: [["", "Todas las edades"], ...EDADES.map((x) => [x, x])], tema: [["", "Todos los temas"], ...Object.entries(TEMAS)],
    aparato: [["", "Todos los aparatos"], ...Object.entries(APARATOS)], plan: [["", "Todos los planes"], ...["Gratis", "Convenio", "Persona"].map((x) => [x, `Plan ${x}`])],
    convenio: [["", organizaciones.length ? "Todas las personas" : "Todavía no hay convenios"], ...organizaciones.map((x) => [x, x])],
  });
  const rotulo = (i) => opciones()[i].find(([v]) => v === String(f[i]))?.[1] || String(f[i]);
  const hayFiltro = () => Object.keys(INICIAL).some((i) => i !== "dias" && f[i]);
  const cuantas = () => (!D ? "" : D.pocas ? `Menos de ${D.minimo} personas` : plural(D.ahora.activas, "persona activa", "personas activas"));
  function filtrar(cambios) {
    if ("region" in cambios && !("comuna" in cambios)) cambios.comuna = "";
    f = { ...f, ...cambios };
    pintarFiltros();
    return traer();
  }
  function pintarFiltros() {
    const op = opciones();
    $(".tb-fg").innerHTML = Object.entries(FILTROS).map(([i, t]) => `<label>${t}<select data-f="${i}" class="${f[i] !== INICIAL[i] ? "on" : ""}" ${i === "comuna" && !REGIONES[f.region] ? "disabled" : ""}>${op[i].map(([v, n]) => `<option value="${esc(v)}" ${String(f[i]) === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`).join("");
    $(".tb-chips").innerHTML = `<button type="button" class="tb-fil suave" data-lupa="dias">${esc(rotulo("dias"))}</button> ${Object.keys(FILTROS).filter((i) => i !== "dias" && f[i]).map((i) => `<button type="button" class="tb-fil" data-quitar="${i}" aria-label="Quitar filtro ${FILTROS[i]}: ${esc(rotulo(i))}">${esc(rotulo(i))} <span aria-hidden="true">✕</span></button>`).join(" ")}`;
    $("[data-limpiar]").hidden = !hayFiltro();
  }

  const conFiltros = () => Object.keys(FILTROS).filter((i) => i === "dias" || f[i]).map(rotulo).join(" · ");

  // ---------- Descargar: lo mismo que se ve, en una planilla ----------
  function bajar() {
    const filas = [["SABERES", VISTAS[vista][0]], ["Filtros", conFiltros()], ["Descargado", new Date().toLocaleString("es-CL")]], t = (e) => (e?.innerText || e?.textContent || "").replace(/\s+/g, " ").trim();
    if (ejemplo) filas.push(["DATOS DE EJEMPLO", "Personas inventadas: no son resultados de SABERES"]);
    filas.push([]);
    for (const x of raiz.querySelectorAll("#tb-vista .tb-k")) filas.push([t(x.querySelector("p")), t(x.querySelector("b")), t(x.querySelector("span"))]);
    for (const c of raiz.querySelectorAll("#tb-vista .tb-c")) {
      filas.push([], [t(c.querySelector("h2"))]);
      for (const x of c.querySelectorAll(".tb-b, .tb-ad")) filas.push([t(x.firstElementChild), t(x.querySelector("em"))]);
      for (const x of c.querySelectorAll(".tb-for > div")) filas.push([t(x.querySelector("p")), t(x.querySelector("b"))]);
      if (c.querySelector(".tb-cal")) D.calor.forEach((n, i) => { if (!i) filas.push(["Visitas", ...n.map((_, h) => `${h * 2} a ${h * 2 + 2} h`)]); filas.push([DIAS_CORTOS[i], ...n]); });
      for (const x of c.querySelectorAll("tr")) filas.push([...x.cells].map((y) => (y.querySelector("details, .tb-ver") ? "" : y.textContent.replace(/\s+/g, " ").trim())));
    }
    // Un título que empieza con = o + sería una fórmula al abrirlo en Excel
    const celda = (x) => { const v = String(x ?? ""), s = /^[=+\-@\t]/.test(v) && !/^[+-]?[\d.,]+%?$/.test(v) ? `'${v}` : v; return `"${s.replace(/"/g, '""')}"`; };
    const url = URL.createObjectURL(new Blob([`\uFEFF${filas.map((x) => x.map(celda).join(";")).join("\r\n")}`], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
    a.href = url;
    a.download = `saberes-${vista}${ejemplo ? "-ejemplo" : ""}-${new Date().toLocaleDateString("en-CA")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ---------- Buscar ----------
  const llano = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function buscar() {
    const q = llano($(".tb-busca").value.trim()), res = $(".tb-res");
    res.hidden = !q;
    $(".tb-panel-filtros").hidden = !!q;
    const todo = [];
    if (q) {
      for (const [i, x] of Object.entries(VISTAS)) todo.push([x[0], "Sección", `data-ver="${i}"`]);
      for (const [r, cs] of Object.entries(REGIONES)) { todo.push([r, "Región", `data-region="${esc(r)}"`]); for (const x of cs) todo.push([x, `Comuna, ${r}`, `data-comuna="${esc(x)}" data-region="${esc(r)}"`]); }
      for (const i of ["edad", "tema", "aparato", "plan", "convenio", "dias"]) for (const [v, n] of opciones()[i]) if (v) todo.push([n, FILTROS[i], `data-pon="${i}" data-valor="${esc(v)}"`]);
      for (const g of D?.guias || []) todo.push([g.titulo, "Guía", `data-guia="${esc(g.id)}"`]);
      for (const h of D?.historias || []) todo.push([h.titulo, "Historia", 'data-ver="historias"']);
    }
    const r = todo.map((x) => [...x, llano(x[0])]).filter((x) => x[3].includes(q)).sort((a, b) => b[3].startsWith(q) - a[3].startsWith(q)).slice(0, 20);
    res.innerHTML = r.length ? r.map(([n, t, a]) => `<button type="button" ${a}><span>${esc(n)}</span><small>${esc(t)}</small></button>`).join("") : "<p>No encontré nada con ese nombre. Pruebe con otra palabra.</p>";
  }

  // ---------- Pintar ----------
  function pintar() {
    lineas = [];
    $("h1").textContent = VISTAS[vista][0];
    $(".tb-bajada").textContent = VISTAS[vista][1];
    raiz.querySelectorAll(".tb-riel [data-ver]").forEach((b) => (b.dataset.ver === vista ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    raiz.querySelectorAll("[data-ejemplo]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.ejemplo === "1") === ejemplo)));
    $("[data-ir]").value = vista;
    if (!D) return;
    const av = $(".tb-aviso"), nuevo = !ejemplo && (!D.desde || Date.now() - D.desde < f.dias * DIA);
    av.hidden = !ejemplo && !nuevo;
    if (ejemplo) av.innerHTML = '<span><b>Datos de ejemplo.</b> Son personas inventadas: sirven para mostrar cómo se verá, no son resultados de SABERES.</span><button type="button" class="tb-pil" data-ejemplo="0">Ver datos reales</button>';
    else if (nuevo) av.innerHTML = `<span>${D.desde ? `<b>Se mide desde el ${esc(fecha(D.desde, { day: "numeric", month: "long", year: "numeric" }))}.</b> Lo anterior no se guardó y no se puede recuperar.` : "<b>Todavía no hay ninguna visita medida.</b> Las cifras aparecen solas cuando la gente entre."}</span><button type="button" class="tb-pil" data-ejemplo="1">Ver con datos de ejemplo</button>`;
    $(".tb-cuenta").textContent = cuantas();
    $(".tb-pie .tb-pp").textContent = `Ver ${cuantas().toLowerCase()}`;
    const seccion = DIBUJOS.get(vista), frase = FRASES.get(vista);
    $(".tb-frase").innerHTML = D.pocas || !D.ahora.visitas ? "" : `${typeof frase === "function" ? frase() : ""}${D.antes ? "" : " <small>Todavía no hay un período anterior completo para comparar.</small>"}`;
    $(".tb-que").hidden = !!D.pocas;
    $(".tb-que dl").innerHTML = [...(QUE_ES[vista] || []), ...QUE_ES.todas].map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join("");
    $("#tb-vista").innerHTML = D.pocas ? `<div class="tb-vacio"><h2>Muy pocas personas para mostrar</h2><p>Se necesitan al menos ${D.minimo}, para que no se pueda reconocer a nadie. Pruebe con un período más largo o quite un filtro.</p><button type="button" class="tb-pil" data-limpiar-todo>Quitar filtros</button></div>` : typeof seccion === "function" ? seccion() : "";
    dibujar();
  }

  // Si llega tarde la respuesta de un filtro anterior, se ignora
  async function traer() {
    const n = ++vez, caja = $("#tb-vista"), de = ejemplo;
    caja.setAttribute("aria-busy", "true");
    try {
      const [datos, s] = await Promise.all([api("admin-indicadores", { metodo: "POST", body: { ...f, ejemplo: de } }), de ? null : api("admin-bienestar").catch(() => null)]);
      if (n !== vez) return;
      D = datos; soledad = de ? datos.bienestar : s;
      if (String(organizaciones) !== String(D.organizaciones)) { organizaciones = D.organizaciones || []; pintarFiltros(); }
      caja.removeAttribute("aria-busy");
      pintar();
    } catch (e) {
      if (n !== vez) return;
      // Que las cifras de antes no parezcan las del filtro nuevo
      D = null;
      caja.removeAttribute("aria-busy");
      caja.innerHTML = `<div class="tb-vacio" role="alert"><h2>No pude traer los indicadores</h2><p>${esc(e.message)}</p><button type="button" class="tb-pil" data-reintentar>Intentar de nuevo</button></div>`;
      $(".tb-cuenta").textContent = $(".tb-frase").textContent = "";
      $(".tb-que").hidden = true;
      throw e;
    }
  }
  const sinRuido = (p) => p?.catch(() => {}); // traer() ya mostró el error

  function ver(v) {
    vista = v;
    history.replaceState(null, "", `#indicadores/${v}`);
    pintar();
    scrollTo(0, 0);
  }

  // El menú, por grupos. En el celular es una lista que se despliega
  const menu = (grupo, boton, envuelve) => ["", "Personas", "Uso", "Resultados", "Gestión"].map((g) => {
    const dentro = Object.entries(VISTAS).filter(([, x]) => x[2] === g).map(([i, x]) => boton(i, x)).join("");
    return !g ? dentro : envuelve ? grupo(g, dentro) : grupo(g) + dentro;
  }).join("");

  function armar() {
    armado = true;
    raiz.innerHTML = `<div class="tb-riel"><nav aria-label="Secciones de los indicadores">${menu((x) => `<p>${x}</p>`, (i, x) => `<button type="button" data-ver="${i}">${x[0]}</button>`)}</nav>
      <label class="tb-ira">Sección<select data-ir>${menu((x, dentro) => `<optgroup label="${x}">${dentro}</optgroup>`, (i, x) => `<option value="${i}">${x[0]}</option>`, true)}</select></label>
      <div class="tb-fuente"><span id="tb-fuente">Qué datos ver</span><div class="tb-seg" role="group" aria-labelledby="tb-fuente"><button type="button" data-ejemplo="0">Reales</button><button type="button" data-ejemplo="1">Ejemplo</button></div></div></div>
      <main class="tb-main"><h1></h1><p class="tb-bajada"></p><div class="tb-aviso" hidden></div><p class="tb-frase"></p>
      <div class="tb-filtros" role="group" aria-label="Filtros"><button type="button" class="tb-lupa" data-lupa="" aria-haspopup="dialog"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM16.500 16.500L21 21"/></svg></i>Buscar y filtrar</button><span class="tb-chips"></span><button type="button" class="tb-pil" data-copiar>Copiar resumen</button><button type="button" class="tb-pil" data-bajar>Descargar para Excel</button><button type="button" class="tb-pil" data-imprimir>Imprimir o PDF</button><span class="tb-cuenta" role="status"></span></div>
      <section class="tb-g" id="tb-vista"></section><details class="tb-que" hidden><summary>Qué significa y cómo se calcula cada cifra</summary><dl></dl></details></main>
      <dialog class="lupa" aria-label="Buscar y filtrar"><div class="tb-dt"><h2>Buscar y filtrar</h2><button type="button" class="tb-pil" data-cerrar>Cerrar</button></div><input class="tb-busca" type="search" autocomplete="off" aria-label="Buscar" placeholder="Comuna, guía, historia, tema…"><div class="tb-res" aria-live="polite" hidden></div>
        <div class="tb-panel-filtros"><h3>Filtros</h3><div class="tb-fg"></div><div class="tb-pie"><button type="button" class="tb-pil" data-limpiar hidden>Quitar filtros</button><button type="button" class="tb-pp" data-cerrar>Ver</button></div></div></dialog>
      <dialog class="ficha" aria-label="Detalle de la guía"></dialog><div class="tb-tip" hidden></div>`;
    pintarFiltros();
    raiz.addEventListener("change", (ev) => {
      if ("ir" in ev.target.dataset) return ver(ev.target.value);
      const i = ev.target.dataset.f;
      if (!i) return;
      sinRuido(filtrar({ [i]: i === "dias" ? Number(ev.target.value) : ev.target.value }));
      $(`[data-f="${i}"]`)?.focus(); // se volvió a pintar: que no se pierda el lugar
    });
    raiz.addEventListener("input", (ev) => { if (ev.target.matches(".tb-busca")) buscar(); });
    raiz.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.matches(".tb-busca")) { ev.preventDefault(); $(".tb-res button")?.click(); } });
    raiz.addEventListener("pointerover", (ev) => { const x = ev.target.closest("[data-t]"); if (x) globo(ev, x.dataset.t); else if (!ev.target.closest("svg.tb-l")) $(".tb-tip").hidden = true; });
    raiz.addEventListener("click", async (ev) => {
      if (ev.target.matches("dialog")) return ev.target.close();
      const b = ev.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      if (b.closest(".tb-res")) $("dialog.lupa").close();
      if ("cerrar" in d) return b.closest("dialog").close();
      if (d.ver) return ver(d.ver);
      if (d.guia) { const g = D?.guias.find((x) => x.id === d.guia); return g && fichaGuia(g); }
      if ("lupa" in d) { $(".tb-busca").value = ""; buscar(); $("dialog.lupa").showModal(); return ($(`[data-f="${d.lupa}"]`) || $(".tb-busca")).focus(); }
      if (d.ejemplo) { if ((d.ejemplo === "1") === ejemplo) return; ejemplo = d.ejemplo === "1"; pintar(); return sinRuido(traer()); }
      if (d.comuna) return sinRuido(filtrar({ region: d.region, comuna: d.comuna }));
      if (d.region) return sinRuido(filtrar({ region: f.region === d.region ? "" : d.region }));
      if (d.pon) return sinRuido(filtrar({ [d.pon]: d.pon === "dias" ? Number(d.valor) : d.valor }));
      if (d.quitar) return sinRuido(filtrar({ [d.quitar]: "" }));
      if ("limpiar" in d || "limpiarTodo" in d) return sinRuido(filtrar({ ...INICIAL, dias: f.dias }));
      if ("reintentar" in d) return sinRuido(traer());
      if (d.convenio) { filtrar({ convenio: d.convenio }).catch(() => {}); return ver("resumen"); }
      if ("imprimir" in d) return print();
      if ("bajar" in d) return D && !D.pocas && bajar();
      if (d.orden) { orden = d.orden; return pintar(); }
      if ("copiar" in d && D && !D.pocas) {
        const filtros = conFiltros();
        const texto = `SABERES · ${VISTAS[vista][0]}${ejemplo ? " (DATOS DE EJEMPLO, personas inventadas)" : ""}\n${filtros}\n${$(".tb-frase").textContent}\n${[...raiz.querySelectorAll("#tb-vista .tb-k")].map((x) => `${x.querySelector("p").textContent}: ${x.querySelector("b").textContent}`).join("\n")}`;
        try { await navigator.clipboard.writeText(texto); b.textContent = "Copiado ✓"; } catch { b.textContent = "No se pudo copiar"; }
        setTimeout(() => { b.textContent = "Copiar resumen"; }, 1800);
      }
    });
    // El globo vuelve a la página antes de que se vacíe la ficha
    $("dialog.ficha").addEventListener("close", (ev) => { const t = $(".tb-tip"); raiz.append(t); t.hidden = true; ev.target.replaceChildren(); });
    let ancho = 0;
    new ResizeObserver(() => { if (raiz.clientWidth !== ancho) { ancho = raiz.clientWidth; dibujar(); } }).observe(raiz);
  }

  return {
    abrir() {
      if (!armado) armar();
      const pedida = location.hash.split("/")[1];
      if (Object.hasOwn(VISTAS, pedida || "")) vista = pedida;
      ver(vista);
      return sinRuido(traer());
    },
    actualizar: () => traer(),
    // Al salir no queda ninguna cifra en la página
    vaciar() { vez++; D = soledad = null; if (armado) { raiz.querySelectorAll("dialog[open]").forEach((d) => d.close()); $("#tb-vista").replaceChildren(); $(".tb-cuenta").textContent = $(".tb-frase").textContent = ""; organizaciones = []; f = { ...INICIAL }; pintarFiltros(); } },
  };
}
