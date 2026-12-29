// Vigía de producción: ¿la página y el backend responden, y corren lo último de main?
// Solo lee (GET). No publica ni avisa en ninguna parte: escribe lo que encontró y sale con código 1 si algo está mal.
//
//   npm run vigia   (o node herramientas/vigia-produccion.mjs)
//   SITIO=https://… BACKEND=https://… GRACIA_MIN=0 node herramientas/vigia-produccion.mjs
//
// También corre solo en GitHub (.github/workflows/vigia.yml).
const sinBarra = (u) => u.replace(/\/+$/, "");
const SITIO = sinBarra(process.env.SITIO || "https://saberesdetodos.cl");
const BACKEND = sinBarra(process.env.BACKEND || "https://saberes-api.onrender.com");
const REPO = "restry12/Cavarean";
const API = `${sinBarra(process.env.GITHUB_API || "https://api.github.com")}/repos/${REPO}`;
const ARCHIVOS = `${sinBarra(process.env.GITHUB_RAW || "https://raw.githubusercontent.com")}/${REPO}`;
const ESPERA_MS = Number(process.env.ESPERA_MS ?? 15000); // antes de probar otra vez algo que no respondió
const GRACIA_MIN = Number(process.env.GRACIA_MIN ?? 30); // lo que se le da a un cambio nuevo para publicarse
const PACIENCIA_PAGINA_S = 25; // lo que espera la página antes de decir que no pudo (TIEMPO_API en public/app.js)

const problemas = [], notas = [];
const corto = (sha) => sha.slice(0, 7);
const dia = (f) => new Date(f).toLocaleDateString("es-CL", { day: "numeric", month: "long", timeZone: "America/Santiago" });

async function leer(url, { segundos = 60, headers = {} } = {}) {
  const inicio = Date.now();
  const r = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(segundos * 1000) });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* no era JSON */ }
  return { ok: r.ok, estado: r.status, texto, json, segundos: Math.round((Date.now() - inicio) / 1000) };
}
// Prueba dos veces, para no alarmar por un tropiezo. null = no respondió (y queda anotado como problema)
async function revisar(nombre, url, opciones) {
  let falla;
  for (let intento = 0; intento < 2; intento++) {
    if (intento) await new Promise((r) => setTimeout(r, ESPERA_MS));
    try {
      const r = await leer(url, opciones);
      if (r.ok) return r;
      falla = `respondió con error ${r.estado}`;
    } catch (e) {
      falla = `no respondió: ${e.name === "TimeoutError" ? `pasaron ${opciones?.segundos ?? 60} segundos` : "no se pudo conectar"}`;
    }
  }
  problemas.push(`${nombre} ${falla} (${url}).`);
  return null;
}

// ---------- main: sus commits, del más nuevo al más viejo, sin entrar a los de cada rama ----------
async function commitsDeMain() {
  const r = await leer(`${API}/commits?sha=main&per_page=100`, { headers: process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {} });
  if (!r.ok || !r.json?.length) throw new Error(`GitHub respondió ${r.estado}`);
  const porSha = new Map(r.json.map((c) => [c.sha, c]));
  const lista = [];
  for (let c = r.json[0]; c; c = porSha.get(c.parents[0]?.sha)) lista.push({ sha: c.sha, fecha: c.commit.committer.date, titulo: c.commit.message.split("\n")[0] });
  return lista;
}
// ¿El archivo publicado es igual al de ese commit?
const igualEn = async (sha, archivo, publicado) => {
  const r = await leer(`${ARCHIVOS}/${sha}/public/${archivo}`);
  if (!r.ok) throw new Error(`GitHub respondió ${r.estado}`);
  return r.texto === publicado;
};

const minutosDe = (c) => (Date.now() - new Date(c.fecha)) / 60000;
/** ¿Corre lo último? Falta algo si hay un cambio sin publicar que ya pasó el tiempo de gracia. */
function comparar(nombre, sha, main) {
  const i = main.findIndex((c) => c.sha.startsWith(sha));
  if (i === 0) return notas.push(`${nombre} corre lo último de main (${corto(sha)}).`);
  if (i < 0) return problemas.push(`${nombre} corre ${corto(sha)}, que no está entre los últimos cambios de main.`);
  const atraso = `${nombre} corre ${corto(sha)} (${dia(main[i].fecha)}) y le ${i === 1 ? "falta 1 cambio" : `faltan ${i} cambios`} de main. El último es ${corto(main[0].sha)} (${dia(main[0].fecha)}): «${main[0].titulo}».`;
  if (minutosDe(main[i - 1]) < GRACIA_MIN) notas.push(`${atraso} Se subió hace menos de ${GRACIA_MIN} minutos: puede estar publicándose.`);
  else problemas.push(atraso);
}

// ---------- Revisar ----------
// Primero /salud, con paciencia: si el backend dormía, esto lo despierta antes de pedir las guías
const salud = await revisar("El backend", `${BACKEND}/salud`, { segundos: 100 });
if (salud && salud.json?.ok !== true) problemas.push("El backend respondió, pero no dice que está bien.");
if (salud?.segundos >= PACIENCIA_PAGINA_S) notas.push(`Ojo: el backend estaba dormido y tardó ${salud.segundos} segundos en contestar. La página espera solo ${PACIENCIA_PAGINA_S}.`);

const [pagina, app, guias, version] = await Promise.all([
  revisar("La página", `${SITIO}/`),
  revisar("El código de la página", `${SITIO}/app.js`),
  revisar("La lista de guías", `${SITIO}/api/guias`),
  leer(`${SITIO}/api/version`).catch(() => null), // una página anterior a este vigía no la tiene
]);
if (pagina && !/SABERES/.test(pagina.texto)) problemas.push("La página respondió, pero no parece ser SABERES.");
if (guias && !(Array.isArray(guias.json) && guias.json.length)) problemas.push("La lista de guías llegó vacía o mal.");

try {
  const main = await commitsDeMain();
  const deLaPagina = version?.ok ? version.json?.version : null;
  if (deLaPagina) comparar("La página", deLaPagina, main);
  else if (app && pagina) {
    // Sin versión se compara el contenido: primero con main y, si no es igual, con los cambios anteriores
    const igualAMain = await igualEn(main[0].sha, "app.js", app.texto);
    notas.push(`La página no dice qué versión corre. Su public/app.js es ${igualAMain ? "igual" : "distinto"} al de main.`);
    let igual = null;
    for (const c of main.slice(0, 25)) {
      if (await igualEn(c.sha, "app.js", app.texto) && await igualEn(c.sha, "index.html", pagina.texto)) { igual = c; break; }
    }
    if (igual) comparar("Por su contenido, la página", igual.sha, main);
    else problemas.push("El contenido de la página no calza con ninguno de los últimos cambios de main.");
  }
  if (salud?.json?.version) comparar("El backend", salud.json.version, main);
  else if (salud) {
    // El backend de main siempre dice su versión: si no la dice, es uno más viejo
    (minutosDe(main[0]) < GRACIA_MIN ? notas : problemas).push("El backend no dice qué versión corre: es anterior a lo que hay en main, o no corre en Render.");
  }
} catch (e) {
  problemas.push(`No se pudo comparar con main: ${e.message}.`);
}

for (const n of notas) console.log(`· ${n}`);
if (problemas.length) {
  console.error(`\nPRODUCCIÓN CON PROBLEMAS (${problemas.length}):`);
  for (const p of problemas) console.error(`✗ ${p}`);
  console.error("\nSi falta publicar: revise en Vercel (página) y en Render (backend) que cada subida a main se publique sola.");
  process.exitCode = 1;
} else console.log("\nProducción está al día y responde.");
