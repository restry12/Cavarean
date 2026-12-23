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
const plural = (n, una, varias) => `${num(n)} ${n === 1 ? una : varias}`;
const fecha = (t, o = { day: "numeric", month: "short" }) => new Date(t).toLocaleDateString("es-CL", o);
const haceDias = (d) => fecha(Date.now() - d * DIA);

const TEMAS = { cocina: "Cocina", oficios: "Oficios", huerto: "Huerto", hogar: "Hogar", digital: "Tecnología", historias: "Historias" };
const APARATOS = { celular: "Celular", tablet: "Tablet", computador: "Computador" };
const EDADES = ["Menos de 60", "60 a 69", "70 a 79", "80 o más", "Sin dato"];
const PERIODOS = { 7: "Últimos 7 días", 30: "Últimos 30 días", 90: "Últimos 90 días", 365: "Últimos 12 meses" };
const REGIONES = globalThis.COMUNAS_CHILE?.porRegion || {};
const VISTAS = {
  resumen: ["Resumen", "Lo más importante de SABERES en una mirada."],
  aprendizaje: ["Aprendizaje", "Cuánto sabían antes, qué entendieron, si lo hicieron y si lo recuerdan."],
  tiempo: ["Tiempo y uso", "Cuánto rato están, en qué parte y a qué hora."],
  personas: ["Personas", "Quiénes son y si vuelven."],
  guias: ["Guías", "Cuáles funcionan, cuánto toman y en qué paso se quedan."],
  historias: ["Historias", "Qué se escucha y hasta dónde."],
  impacto: ["Impacto", "Personas que enseñan a otras, y compañía."],
  territorio: ["Territorio", "Alcance por región y comuna."],
  negocio: ["Negocio", "Cuentas, planes, ingresos y costo de la IA."],
};
const FILTROS = { dias: "Período", region: "Región", comuna: "Comuna", edad: "Edad", tema: "Tema de la guía", aparato: "Aparato", plan: "Plan" };
const INICIAL = { dias: 30, region: "", comuna: "", edad: "", tema: "", aparato: "", plan: "" };

export function crearTablero(raiz, api) {
  const $ = (s) => raiz.querySelector(s);
  let vista = "resumen", ejemplo = false, f = { ...INICIAL }, orden = "abiertas", D = null, soledad = null, vez = 0, lineas = [], armado = false;

  // ---------- Piezas ----------
  const cambio = (clave, tipo = "%", alza = true) => {
    if (!D.antes) return "<span>Sin período anterior</span>";
    const a = D.ahora[clave], b = D.antes[clave];
    if (!hay(a) || !hay(b) || (tipo === "%" && !b)) return "<span>Sin comparación</span>";
    const x = Math.round(tipo === "%" ? (a / b - 1) * 100 : a - b);
    const clase = !x || alza === null ? "" : x > 0 === alza ? "si" : "no";
    return `<span class="${clase}">${x ? `${x > 0 ? "▲" : "▼"} ${num(Math.abs(x))}${tipo === "%" ? "%" : " pts"} vs. antes` : "Igual que antes"}</span>`;
  };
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
  const linea = (nombre, valores, etiquetas, fmt = num, o = {}) => {
    if (!valores.some(hay)) return nadaAun();
    lineas.push({ nombre, valores, etiquetas, fmt, o });
    const con = valores.filter(hay);
    return `<svg class="tb-l" height="${o.alto || 220}" data-li="${lineas.length - 1}" role="img" aria-label="${esc(`${nombre}: de ${fmt(con[0])} a ${fmt(con.at(-1))}`)}"></svg>`;
  };
  const dias = () => D.series.dias.map(haceDias);
  // cab: [título, derecha?]; las celdas llegan ya seguras
  const tabla = (cab, filas) => (filas.length ? `<div class="tb-scroll"><table class="apila"><thead><tr>${cab.map(([t, r, boton]) => `<th${r ? ' class="r"' : ""}>${boton || esc(t)}</th>`).join("")}</tr></thead><tbody>${
    filas.map((x) => `<tr>${x.map((v, i) => `<td${cab[i][1] ? ' class="r"' : ""} data-l="${esc(cab[i][0])}">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : nadaAun());
  const tono = (z) => `rgb(${[251, 237, 230].map((a, i) => Math.round(a + ([142, 55, 23][i] - a) * z)).join()})`;
  const temas = (clave, fmt, max) => barras(D.temas.filter((t) => hay(t[clave])).map((t) => ({ n: TEMAS[t.tema], v: t[clave], t: `${fmt(t[clave])}, ${plural(t.abiertas, "vez abierta", "veces abiertas")}` })), fmt, max);
  function calor() {
    const max = Math.max(1, ...D.calor.flat());
    return `<div class="tb-cal"><span></span>${D.calor[0].map((_, h) => `<span>${h * 2}</span>`).join("")}${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d, i) => `<span class="d">${d}</span>${
      D.calor[i].map((n, h) => `<i style="background:${tono(n / max)}" data-t="${d}, de ${h * 2} a ${h * 2 + 2} h\n${plural(n, "visita", "visitas")}"></i>`).join("")}`).join("")}</div>`;
  }
  const gente = (n) => (hay(n) ? num(n) : `Menos de ${D.minimo}`);
  const kIndice = () => k("Índice de aprendizaje", num(D.ahora.indice), hay(D.ahora.indice) ? cambio("indice", "pts") : "Faltan respuestas", "h", "de 100");

  // ---------- Vistas ----------
  const DIBUJOS = new Map(Object.entries({
    resumen() {
      const a = D.ahora, buenas = D.guias.filter((g) => g.abiertas >= 5);
      const mejor = buenas.filter((g) => hay(g.indice)).sort((x, y) => y.indice - x.indice)[0], peor = buenas.filter((g) => hay(g.terminan) && g.terminan < 60).sort((x, y) => x.terminan - y.terminan)[0];
      const senales = [
        mejor && `<b>${esc(mejor.titulo)}</b> es la guía con más aprendizaje: índice ${num(mejor.indice)}.`,
        peor && `<b>${esc(peor.titulo)}</b> es la que menos se termina: ${por(peor.terminan)}. Vale la pena revisar en qué paso se quedan.`,
        D.dormidas && `<b>${plural(D.dormidas, "persona", "personas")}</b> que venían seguido llevan 3 semanas o más sin entrar.`,
        D.recorrido.sinResultado && `<b>${plural(D.recorrido.sinResultado, "búsqueda", "búsquedas")}</b> sin ninguna guía que mostrar.`,
      ].filter(Boolean);
      return ks(kIndice(), k("Personas activas", num(a.activas), cambio("activas")), k("Tiempo activo por persona", tiempo(a.msPersona), cambio("msPersona")),
        k("Tiempo cada vez que abren una guía", tiempo(a.msGuia), cambio("msGuia", "%", null)), k("Terminan la guía", por(a.terminan), cambio("terminan", "pts")), k("Siguen en la cuarta semana", por(a.semana4), hay(a.semana4) ? cambio("semana4", "pts") : "Se sabe 30 días después"))
        + c(8, "Personas activas", "Personas distintas con cuenta que entraron en cada tramo del período.", linea("Personas activas", D.series.activas, dias()))
        + c(4, "Qué mirar hoy", "Señales que salen de los datos filtrados.", senales.length ? `<ul class="tb-ins">${senales.map((s) => `<li>${s}</li>`).join("")}</ul>` : nadaAun("Con más uso, aquí aparecen las señales importantes."))
        + c(6, "De entrar a hacerlo de verdad", "Personas que llegan a cada etapa. Cada una sale de la anterior.", barras(D.embudo.map((e) => ({ n: e.nombre, v: e.personas, pocas: e.personas === null, t: `${plural(e.personas, "persona", "personas")}, ${por(a.activas ? (e.personas / a.activas) * 100 : null)} de quienes entraron` }))))
        + c(6, "Horas de más uso", "Visitas por día y hora de Chile. Más oscuro es más visitas.", calor())
        + c(6, "Aprendizaje por tema", "Índice de 0 a 100.", temas("indice", num, 100))
        + c(6, "Regiones con más personas", "Toque una región para filtrar todo.", grupos(D.porRegion.slice(0, 7), "personas", num, 0, regionAttr));
    },
    aprendizaje() {
      const a = D.ahora, L = D.aprendizaje, P = L.pesos;
      const partes = [["Comprensión", a.comprension, P.comprension, "Respuestas correctas al terminar"], ["Práctica", a.practica, P.practica, "Dicen que lo hicieron en su casa"], ["Recuerdo", a.recuerdo, P.recuerdo, "Respuestas correctas a los 7 y 30 días"], ["Avance", a.terminan, P.avance, "Guías abiertas que se terminan"]];
      const z = (v) => ((v - 1) / 4) * 100;
      const pares = D.temas.filter((t) => t.cambio.n).map((t) => `<div class="tb-ad" data-t="${esc(`${TEMAS[t.tema]}\nAntes: ${dec(t.cambio.antes)}\nDespués: ${dec(t.cambio.despues)}\n${plural(t.cambio.n, "respuesta", "respuestas")}`)}"><span>${TEMAS[t.tema]}</span><div class="tb-tr"><u style="left:${Math.min(z(t.cambio.antes), z(t.cambio.despues))}%;width:${Math.abs(z(t.cambio.despues) - z(t.cambio.antes))}%"></u><i style="left:${z(t.cambio.antes)}%;background:${AZ}"></i><i style="left:${z(t.cambio.despues)}%;background:${TC}"></i></div><em>${dec(t.cambio.antes)} → ${dec(t.cambio.despues)}</em></div>`).join("");
      const sube = L.cambio.n ? L.cambio.despues - L.cambio.antes : null;
      return ks(kIndice(), k("Se sienten más capaces", hay(sube) ? `${sube >= 0 ? "+" : "−"}${dec(Math.abs(sube))}` : NADA, "puntos de 5, antes y después"), k("Entendieron la guía", por(L.entendieron), "60 puntos o más"),
        k("Lo hicieron en casa", por(a.practica), cambio("practica", "pts")), k("Lo recuerdan a los 30 días", por(L.recuerdo[2].valor), "respuestas correctas"), k("Respuestas recibidas", num(L.respuestas), `de ${plural(L.personas, "persona", "personas")}`))
        + c(12, "Cómo se calcula el índice", "Cuatro partes con distinto peso. Cada cifra sale de 5 personas o más. Si una parte aún no las tiene, las demás se reparten su peso. La fórmula es una propuesta por validar.", `<div class="tb-for">${partes.map(([n, v, p, t]) => `<div><b>${num(v)}</b><div class="tb-m"><i style="width:${v || 0}%"></i></div><p><strong>${n}, pesa ${p}%.</strong> ${t}</p></div>`).join("")}</div>`)
        + c(6, "Cuánto sabían antes y después", "«¿Cuánto sabe de esto?», de 1 a 5. Solo quienes respondieron las dos veces.", pares ? `<div class="tb-ley"><span><i style="background:${AZ}"></i>Antes</span><span><i style="background:${TC}"></i>Después</span></div>${pares}` : nadaAun())
        + c(6, "Cuánto recuerdan con el tiempo", "Porcentaje de respuestas correctas. Respondiendo al azar se acierta cerca de 33%.", barras(L.recuerdo.map((r) => ({ n: r.nombre, v: r.valor, t: hay(r.valor) ? `${por(r.valor)}, ${plural(r.n, "respuesta", "respuestas")}` : NADA })), por, 100))
        + c(6, "Evolución del índice", "En cada tramo del período.", linea("Índice", D.series.indice, dias(), num, { max: 100 }))
        + c(6, "Cómo se reparten las personas", "Personas según su índice de aprendizaje.", L.reparto ? barras(L.reparto.map((r) => ({ n: r.nombre, v: r.personas, pocas: r.personas === null }))) : nadaAun(`Se muestra desde ${D.minimo} personas con respuestas.`))
        + c(6, "Lo hicieron en casa, por tema", "Porcentaje de quienes respondieron.", temas("practica", por, 100)) + c(6, "Aprendizaje por edad", "Índice de 0 a 100.", grupos(D.porEdad, "indice", num, 100));
    },
    tiempo() {
      const a = D.ahora, total = D.secciones.reduce((s, x) => s + x.ms, 0);
      return ks(k("Tiempo activo total", tiempo(a.msTotal), cambio("msTotal")), k("Por persona", tiempo(a.msPersona), cambio("msPersona")), k("Por visita", tiempo(a.msVisita), cambio("msVisita")),
        k("Visitas", num(a.visitas), cambio("visitas")), k("Visitas por persona", dec(a.visitasPersona), cambio("visitasPersona")), k("Visitas sin cuenta", num(a.sinCuenta), "no se sabe de quién son"))
        + c(8, "Tiempo activo por visita", "Promedio en minutos. Cuenta cuando la persona toca, habla o escucha; no cuenta una pestaña olvidada.", linea("Por visita", D.series.msVisita.map((x) => (hay(x) ? x / 60000 : null)), dias(), (x) => (hay(x) ? `${dec(x)} min` : NADA), { eje: dec }))
        + c(4, "Tiempo por parte de la página", "Parte del tiempo activo total.", barras(D.secciones.map((s) => ({ n: s.nombre, v: total ? (s.ms / total) * 100 : null, t: tiempo(s.ms) })), por))
        + c(6, "Cuándo entran", "Visitas por día y hora de Chile. Más oscuro es más visitas.", calor())
        + c(6, "Cuánto duran las visitas", "Cantidad de visitas.", barras(D.duracion.map((x) => ({ n: x.nombre, v: x.visitas }))))
        + c(6, "Minutos por visita según edad", "Promedio de cada grupo.", grupos(D.porEdad, "msVisita", minutos))
        + c(6, "Aparato que usan", "Personas activas. Quien usa dos cuenta en ambos.", barras(D.aparatos.map((x) => ({ n: APARATOS[x.nombre], v: x.personas, pocas: x.personas === null }))));
    },
    personas() {
      const a = D.ahora;
      const filas = D.cohortes.map((x) => `<tr><td>${haceDias(x.deDias)} a ${haceDias(x.aDias)}</td><td>${x.personas === null ? `Menos de ${D.minimo}` : num(x.personas)}</td>${x.meses.map((m) => (hay(m) ? `<td class="x" style="background:${tono(m / 100)};color:${m > 70 ? "#FFF8EE" : "#2B1D14"}">${por(m)}</td>` : "<td></td>")).join("")}</tr>`).join("");
      return ks(k("Personas activas", num(a.activas), cambio("activas")), k("Personas nuevas", num(a.nuevas), "cuentas creadas en el período"), k("Vuelven al día siguiente", por(a.dia1), cambio("dia1", "pts")),
        k("Vuelven la primera semana", por(a.semana1), cambio("semana1", "pts")), k("Siguen en la cuarta semana", por(a.semana4), cambio("semana4", "pts")))
        + c(4, "Edad", "Personas activas.", grupos(D.porEdad)) + c(4, "Cómo usan la página", "Porcentaje de personas activas.", barras([{ n: "Usan la voz", v: D.usan.voz }, { n: "Agrandan la letra", v: D.usan.letra }], por, 100))
        + c(4, "Del registro a la cuenta", "Visitas que empiezan y terminan de registrarse.", barras([{ n: "Empezaron", v: D.recorrido.registroEmpezado }, { n: "Terminaron", v: D.recorrido.registroTerminado }]))
        + c(12, "Quiénes siguen viniendo mes a mes", "De cada grupo que se registró junto, qué parte volvió en cada mes siguiente. No depende del período. Solo cuentas creadas desde que se mide.", `<div class="tb-scroll"><table class="coh"><thead><tr><th>Se registraron</th><th>Personas</th>${[1, 2, 3, 4, 5].map((n) => `<th>Mes ${n}</th>`).join("")}</tr></thead><tbody>${filas}</tbody></table></div>`)
        + c(12, "Personas nuevas", "Cuentas creadas en cada tramo del período.", linea("Personas nuevas", D.series.nuevas, dias()));
    },
    guias() {
      const a = D.ahora, col = (t, i) => [t, 1, `<button type="button" data-orden="${i}">${t}${orden === i ? " ▼" : ""}</button>`];
      const lista = [...D.guias].sort((x, y) => (y[orden] ?? -1) - (x[orden] ?? -1));
      return ks(k("Guías publicadas", num(D.guiasPublicadas), "hoy, en total"), k("Veces abiertas", num(a.abiertas), cambio("abiertas")), k("Tiempo cada vez", tiempo(a.msGuia), cambio("msGuia", "%", null)),
        k("Se terminan", por(a.terminan), cambio("terminan", "pts")), k("Ayudas cada vez", dec(a.ayudas), cambio("ayudas", "%", false)))
        + c(6, "Tiempo por tema", "Promedio cada vez que se abre una guía.", temas("ms", minutos)) + c(6, "Guías que se terminan, por tema", "Porcentaje de las que se abren.", temas("terminan", por, 100))
        + c(12, "Todas las guías con uso", "Toque un título de columna para ordenar, o una guía para ver cada paso.", tabla([["Guía"], ["Tema"], col("Abiertas", "abiertas"), col("Tiempo", "ms"), col("Se terminan", "terminan"), col("Ayudas", "ayudas"), col("Índice", "indice")],
          lista.map((g) => [`<button type="button" data-guia="${esc(g.id)}">${esc(g.titulo)}</button>`, TEMAS[g.tema] || "", num(g.abiertas), tiempo(g.ms), por(g.terminan), dec(g.ayudas), num(g.indice)])));
    },
    historias() {
      const a = D.ahora;
      return ks(k("Reproducciones", num(a.escuchas), cambio("escuchas")), k("Tiempo escuchado", tiempo(a.msEscuchado), cambio("msEscuchado")), k("La escuchan completa", por(a.completas), cambio("completas", "pts")),
        k("Parte escuchada", por(a.parte), "en promedio"), k("Me gusta", num(D.meGusta), "en el período"))
        + c(6, "Hasta dónde escuchan", "Porcentaje que sigue escuchando en cada parte de la historia.", linea("Siguen escuchando", D.oyen, D.oyen.map((_, i) => `${i * 10}%`), por, { max: 100 }))
        + c(6, "Más escuchadas", "Reproducciones.", barras(D.historias.slice(0, 7).map((h) => ({ n: h.titulo, v: h.escuchas }))))
        + c(12, "Todas las historias con uso", f.tema ? "Las escuchadas en visitas donde también se abrió una guía del tema elegido." : "Ordenadas por reproducciones.", tabla([["Historia"], ["Dura", 1], ["Reproducciones", 1], ["Parte escuchada", 1], ["Tiempo escuchado", 1], ["Me gusta", 1]],
          D.historias.map((h) => [esc(h.titulo), tiempo(h.ms), num(h.escuchas), por(h.parte), tiempo(h.msEscuchado), num(h.meGusta)])));
    },
    impacto() {
      const i = D.impacto;
      return ks(k("Personas que aprendieron", gente(i.aprendieron), "con un certificado nuevo"), k("Personas que enseñaron", gente(i.ensenaron), "publicaron una guía"), k("Aprendieron y enseñaron", gente(i.ambos), "cierran el círculo"),
        k("Certificados", num(D.ahora.certificados), cambio("certificados")), k("Mensajes de gracias", num(i.gracias), "a quienes enseñan"))
        + c(6, "Guías que enseñaron a más personas", "Personas distintas que obtuvieron el certificado.", barras([...D.guias].sort((x, y) => y.aprendieron - x.aprendieron).slice(0, 8).filter((g) => g.aprendieron).map((g) => ({ n: g.titulo, v: g.aprendieron }))))
        + c(6, "Se animan a enseñar", "Visitas en que alguien empezó a enseñar, y en que publicó.", barras([{ n: "Empezaron", v: D.recorrido.ensenarEmpezado }, { n: "Publicaron", v: D.recorrido.ensenarPublicado }]))
        + compania();
    },
    territorio() {
      const con = D.porRegion.filter((r) => r.nombre !== "Sin dato");
      return ks(k("Regiones con uso", num(con.length), "", "", "de 16"), k("Comunas con uso", num(D.porComuna.total), "", "", "de 346"), k("Personas activas", num(D.ahora.activas), cambio("activas")))
        + c(6, "Personas por región", "Toque una para filtrar todo.", grupos(D.porRegion, "personas", num, 0, regionAttr))
        + c(6, "Aprendizaje por región", "Índice de 0 a 100.", grupos(con, "indice", num, 100))
        + c(12, "Detalle por comuna", `Solo comunas con ${D.minimo} personas o más, para que no se pueda reconocer a nadie.`, tabla([["Comuna"], ["Región"], ["Personas", 1], ["Tiempo por persona", 1], ["Terminan", 1], ["Índice", 1]],
          D.porComuna.visibles.map((x) => [`<button type="button" data-comuna="${esc(x.nombre)}" data-region="${esc(x.region)}">${esc(x.nombre)}</button>`, esc(x.region), num(x.personas), tiempo(x.msPersona), por(x.terminan), num(x.indice)])));
    },
    negocio() {
      const n = D.negocio, a = D.ahora;
      return ks(k("Cuentas registradas", num(n.cuentas), "hoy, en total"), k("Pagan plan Persona", hay(n.pagan) ? num(n.pagan) : "Reservado", "al día hoy"), k("Ingresos", hay(n.ingresos) ? pesos(n.ingresos) : "Reservado", hay(n.pagos) ? `${plural(n.pagos, "pago", "pagos")} en el período` : `pagaron menos de ${D.minimo} personas`),
        k("Costo de la IA", usd(n.iaUsd), "toda la plataforma, sin filtros"), k("Costo de IA por persona activa", hayFiltro() ? NADA : usd(a.activas ? n.iaUsd / a.activas : null, 3), hayFiltro() ? "quite los filtros para verlo" : "en el período"))
        + c(6, "Cuentas por plan", "Todas las cuentas registradas.", barras(D.porPlan.map((p) => ({ n: p.nombre, v: p.cuentas, pocas: p.cuentas === null })))) + c(6, "Uso según plan", "Tiempo activo por persona.", grupos(D.porPlan, "msPersona", minutos))
        + c(12, "Personas nuevas", "Cuentas creadas en cada tramo del período.", linea("Personas nuevas", D.series.nuevas, dias()));
    },
  }));
  const regionAttr = (g) => (g.nombre !== "Sin dato" && `data-region="${esc(g.nombre)}"`);

  // Soledad: viene de otra ruta, en grupos de 10 o más, y no cambia con los filtros
  function compania() {
    const s = soledad, nota = "Tres preguntas, con permiso aparte. No cambia con los filtros. Un cambio no prueba que SABERES lo produjo: no hay grupo de comparación.";
    if (!s) return c(12, "Compañía y soledad", nota, nadaAun("No pude traer estas cifras. Toque Actualizar."));
    if (!hay(s.participantes)) return c(12, "Compañía y soledad", nota, nadaAun(`Se muestra desde ${s.minimo} personas que hayan respondido, para cuidar su privacidad.`));
    const grupo = (g) => ({ n: g.grupo, v: g.conSoledad, t: `${por(g.conSoledad)}, ${plural(g.personas, "persona", "personas")}` });
    const C = s.cambio, A = s.acompana;
    return c(12, "Compañía y soledad", nota, `<div class="tb-for"><div><b>${num(s.participantes)}</b><p>personas respondieron</p></div><div><b>${por(s.conSoledad)}</b><p>se sienten solas (6 o más, de 3 a 9)</p></div><div><b>${hay(C.personas) ? `${dec(C.promedioPrimera)} → ${dec(C.promedioUltima)}` : NADA}</b><p>puntaje de la primera a la última vez${hay(C.personas) ? `, en ${num(C.personas)} personas. Menos es mejor` : ""}</p></div><div><b>${hay(A.personas) ? por(A.unPoco + A.mucho) : NADA}</b><p>dice que SABERES le ha ayudado a sentirse más acompañado</p></div></div>`)
      + c(6, "Se sienten solas, por edad", `Porcentaje. Solo grupos de ${s.minimo} o más.`, barras(s.porEdad.filter((g) => hay(g.personas)).map(grupo), por, 100))
      + c(6, "Se sienten solas, por región", `Porcentaje. Solo grupos de ${s.minimo} o más.`, barras(s.porRegion.filter((g) => hay(g.personas)).map(grupo), por, 100));
  }

  function fichaGuia(g) {
    const d = $("dialog.ficha");
    d.innerHTML = `<div class="tb-dt"><div><h2>${esc(g.titulo)}</h2><p>${esc(TEMAS[g.tema] || "")}${g.pocas ? "" : `, ${plural(g.pasos.length, "paso", "pasos")}`}. Con los filtros actuales.</p></div><button type="button" class="tb-pil" data-cerrar>Cerrar</button></div><div class="tb-g">${g.pocas ? `<div class="tb-vacio"><h2>Muy pocas personas para mostrar</h2><p>La abrieron menos de ${D.minimo}. El detalle aparece desde ${D.minimo}, para que no se pueda reconocer a nadie.</p></div>` :
      ks(k("Índice de aprendizaje", num(g.indice), "", "h"), k("Veces abierta", num(g.abiertas)), k("Se termina", por(g.terminan)), k("La hicieron en casa", por(g.practica)))
      + c(6, "Quiénes llegan a cada paso", "Porcentaje de quienes la abren.", barras(g.pasos.map((p) => ({ n: `Paso ${p.paso}`, v: p.llegan })), por, 100))
      + c(6, "Dónde se quedan", "Personas que dejaron la guía en ese paso.", barras(g.pasos.map((p) => ({ n: `Paso ${p.paso}`, v: p.dejaron }))))
      + c(6, "Tiempo en cada paso", "Promedio.", barras(g.pasos.map((p) => ({ n: `Paso ${p.paso}`, v: p.ms })), minutos)) + c(6, "Ayudas en cada paso", "Veces que pidieron ayuda.", barras(g.pasos.map((p) => ({ n: `Paso ${p.paso}`, v: p.ayudas }))))}</div>`;
    d.showModal();
  }

  // ---------- Líneas (SVG a la medida del espacio) ----------
  const NS = "http://www.w3.org/2000/svg";
  const nodo = (tag, atr, texto) => { const e = document.createElementNS(NS, tag); for (const a in atr) e.setAttribute(a, atr[a]); if (texto != null) e.textContent = texto; return e; };
  function dibujar() {
    for (const sv of raiz.querySelectorAll("svg[data-li]")) {
      const { nombre, valores, etiquetas, fmt, o } = lineas[sv.dataset.li], W = sv.clientWidth, H = o.alto || 220, L = 46, R = 16, T = 10, B = 26;
      if (!W) continue;
      const mayor = Math.max(...valores.filter(hay)) * 1.08 || 1, e = 10 ** Math.floor(Math.log10(mayor / 4));
      const paso = o.max ? o.max / 4 : Math.max(o.eje ? 0 : 1, [1, 2, 2.5, 5, 10].map((x) => x * e).find((x) => x * 4 >= mayor)), max = paso * 4;
      const x = (i) => L + (W - L - R) * (valores.length < 2 ? 0.5 : i / (valores.length - 1)), y = (v) => T + (H - T - B) * (1 - v / max);
      const hijos = [];
      for (let i = 0; i < 5; i++) hijos.push(nodo("line", { x1: L, x2: W - R, y1: y(paso * i), y2: y(paso * i), stroke: "#E7E0D8" }), nodo("text", { x: L - 8, y: y(paso * i) + 4, "text-anchor": "end" }, (o.eje || fmt)(paso * i)));
      const cada = Math.ceil(etiquetas.length / Math.max(2, Math.floor((W - L) / 84)));
      etiquetas.forEach((t, i) => { if (i % cada === 0) hijos.push(nodo("text", { x: x(i), y: H - 4, "text-anchor": i === 0 ? "start" : i === etiquetas.length - 1 ? "end" : "middle" }, t)); });
      let d = "", sigue = false;
      valores.forEach((v, i) => { if (!hay(v)) { sigue = false; return; } d += `${sigue ? "L" : "M"}${x(i)} ${y(v)}`; sigue = true; });
      if (valores.every(hay) && valores.length > 1) hijos.push(nodo("path", { d: `${d}L${x(valores.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: TC, opacity: 0.1 }));
      hijos.push(nodo("path", { d, fill: "none", stroke: TC, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      // Un punto en el último valor, y en los que quedaron solos (sin línea que los muestre)
      valores.forEach((v, i) => { if (hay(v) && (!valores.slice(i + 1).some(hay) || (!hay(valores[i - 1]) && !hay(valores[i + 1])))) hijos.push(nodo("circle", { cx: x(i), cy: y(v), r: 5, fill: TC, stroke: "#FFFDFA", "stroke-width": 2 })); });
      const cruz = nodo("line", { y1: T, y2: H - B, stroke: "#5A4636", visibility: "hidden" });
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
      for (const i of ["edad", "tema", "aparato", "plan", "dias"]) for (const [v, n] of opciones()[i]) if (v) todo.push([n, FILTROS[i], `data-pon="${i}" data-valor="${esc(v)}"`]);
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
    if (!D) return;
    const av = $(".tb-aviso"), nuevo = !ejemplo && (!D.desde || Date.now() - D.desde < f.dias * DIA);
    av.hidden = !ejemplo && !nuevo;
    if (ejemplo) av.innerHTML = '<span><b>Datos de ejemplo.</b> Son personas inventadas: sirven para mostrar cómo se verá, no son resultados de SABERES.</span><button type="button" class="tb-pil" data-ejemplo="0">Ver datos reales</button>';
    else if (nuevo) av.innerHTML = `<span>${D.desde ? `<b>Se mide desde el ${esc(fecha(D.desde, { day: "numeric", month: "long", year: "numeric" }))}.</b> Lo anterior no se guardó y no se puede recuperar.` : "<b>Todavía no hay ninguna visita medida.</b> Las cifras aparecen solas cuando la gente entre."}</span><button type="button" class="tb-pil" data-ejemplo="1">Ver con datos de ejemplo</button>`;
    $(".tb-cuenta").textContent = cuantas();
    $(".tb-pie .tb-pp").textContent = `Ver ${cuantas().toLowerCase()}`;
    const seccion = DIBUJOS.get(vista);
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
      caja.removeAttribute("aria-busy");
      pintar();
    } catch (e) {
      if (n !== vez) return;
      // Que las cifras de antes no parezcan las del filtro nuevo
      D = null;
      caja.removeAttribute("aria-busy");
      caja.innerHTML = `<div class="tb-vacio" role="alert"><h2>No pude traer los indicadores</h2><p>${esc(e.message)}</p><button type="button" class="tb-pil" data-reintentar>Intentar de nuevo</button></div>`;
      $(".tb-cuenta").textContent = "";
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

  function armar() {
    armado = true;
    raiz.innerHTML = `<div class="tb-riel"><nav aria-label="Secciones de los indicadores">${Object.entries(VISTAS).map(([i, x]) => `<button type="button" data-ver="${i}">${x[0]}</button>`).join("")}</nav>
      <div class="tb-fuente"><span id="tb-fuente">Qué datos ver</span><div class="tb-seg" role="group" aria-labelledby="tb-fuente"><button type="button" data-ejemplo="0">Reales</button><button type="button" data-ejemplo="1">Ejemplo</button></div></div></div>
      <main class="tb-main"><h1></h1><p class="tb-bajada"></p><div class="tb-aviso" hidden></div>
      <div class="tb-filtros" role="group" aria-label="Filtros"><button type="button" class="tb-lupa" data-lupa="" aria-haspopup="dialog"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM16.500 16.500L21 21"/></svg></i>Buscar y filtrar</button><span class="tb-chips"></span><button type="button" class="tb-pil" data-copiar>Copiar resumen</button><span class="tb-cuenta" role="status"></span></div>
      <section class="tb-g" id="tb-vista"></section></main>
      <dialog class="lupa" aria-label="Buscar y filtrar"><div class="tb-dt"><h2>Buscar y filtrar</h2><button type="button" class="tb-pil" data-cerrar>Cerrar</button></div><input class="tb-busca" type="search" autocomplete="off" aria-label="Buscar" placeholder="Comuna, guía, historia, tema…"><div class="tb-res" aria-live="polite" hidden></div>
        <div class="tb-panel-filtros"><h3>Filtros</h3><div class="tb-fg"></div><div class="tb-pie"><button type="button" class="tb-pil" data-limpiar hidden>Quitar filtros</button><button type="button" class="tb-pp" data-cerrar>Ver</button></div></div></dialog>
      <dialog class="ficha" aria-label="Detalle de la guía"></dialog><div class="tb-tip" hidden></div>`;
    pintarFiltros();
    raiz.addEventListener("change", (ev) => {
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
      if (d.orden) { orden = d.orden; return pintar(); }
      if ("copiar" in d && D && !D.pocas) {
        const filtros = Object.keys(FILTROS).filter((i) => i === "dias" || f[i]).map(rotulo).join(" · ");
        const texto = `SABERES · ${VISTAS[vista][0]}${ejemplo ? " (DATOS DE EJEMPLO, personas inventadas)" : ""}\n${filtros}\n${[...raiz.querySelectorAll("#tb-vista .tb-k")].map((x) => `${x.querySelector("p").textContent}: ${x.querySelector("b").textContent}`).join("\n")}`;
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
    vaciar() { vez++; D = soledad = null; if (armado) { raiz.querySelectorAll("dialog[open]").forEach((d) => d.close()); $("#tb-vista").replaceChildren(); $(".tb-cuenta").textContent = ""; } },
  };
}
