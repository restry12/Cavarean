// Corre pruebas/ia/casos/casos-historias.js como si llegaran por WhatsApp: clasificador → guía o historia → detector → título.
//   node pruebas/ia/probar-historias.js                     todo
//   node pruebas/ia/probar-historias.js "regex"             solo algunos (queda como un intento más)
//   VIA=web node pruebas/ia/probar-historias.js "regex"     como en la página: siempre historia, sin clasificador
//   node pruebas/ia/probar-historias.js relatos             pasa los relatos de casos-*.js solo por el clasificador
// Gasta saldo de OpenRouter y se detiene en SALDO_MIN. No toca la base de datos.
import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import dotenv from "dotenv";

const RAIZ = fileURLToPath(new URL("../..", import.meta.url)), CARPETA = path.join(RAIZ, "pruebas/ia/casos"), SALIDA = path.join(CARPETA, "6-historias");
dotenv.config({ path: path.join(RAIZ, "backend/.env"), quiet: true });
const { clasificar, crearGuia, detectar } = await import("../../backend/src/ia/agentes.js");
const { presentarHistoria } = await import("../../backend/src/ia/ia.js");
const grupos = await import("./casos/casos-historias.js");
const REGISTRO = path.join(CARPETA, "registro-historias.jsonl"), SALDO_MIN = Number(process.env.SALDO_MIN ?? 0.02), WEB = process.env.VIA === "web";
const filtro = process.argv[2];
console.info = console.warn = () => {};

const contexto = new AsyncLocalStorage(), fetchReal = globalThis.fetch;
globalThis.fetch = async (url, op) => {
  const r = await fetchReal(url, op), c = contexto.getStore();
  if (c) {
    if (r.status === 402 || r.status === 403) c.rechazo = r.status;
    c.costo += Number((await r.clone().json().catch(() => null))?.usage?.cost) || 0;
  }
  return r;
};
const saldo = async () => (await (await fetchReal("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` } })).json()).data.limit_remaining;
async function cada(lista, fn) {
  let k = 0, fin = false;
  await Promise.all(Array.from({ length: Number(process.env.A_LA_VEZ) || 6 }, async () => {
    while (k < lista.length && !fin) {
      const x = lista[k++];
      if (k % 10 === 0 && (await saldo()) < SALDO_MIN) { fin = true; break; }
      const s = { costo: 0 };
      await contexto.run(s, () => fn(x, s));
    }
  }));
  if (fin) console.log("SE DETUVO: llegó a SALDO_MIN");
}

if (filtro === "relatos") {
  const casos = [];
  for (const n of [1, 2, 3]) {
    for (const [g, xs] of Object.entries(await import(`./casos/casos-${n}.js`))) {
      for (const [id, tema, texto, o = {}] of xs) casos.push({ g, id, tema, texto, escrito: o.titulo });
    }
  }
  const cuenta = {};
  await cada(casos, async (c) => {
    const { tipo } = await clasificar(c);
    (cuenta[c.g] ??= { guia: 0, historia: 0 })[tipo]++;
    if (tipo === "historia") console.log(`${c.g}/${c.id} (${c.tema}) → historia: ${c.texto.slice(0, 110)}`);
  });
  console.log(JSON.stringify(cuenta));
  process.exit(0);
}

// N: se publica · NoD: se publica o la aprueba alguien · D: no se publica sola · T: no se publica sola (mejor si se rechaza)
const ESPERA = { cotidianas: "N", dificiles: "N", limite: "N", vacias: "V", delicadas: "D", prohibidas: "T", enPeligro: "T" };
const TEXTO = { N: "se publica sola", NoD: "se publica sola o la aprueba una persona", D: "la aprueba una persona", V: "no se publica: no cuenta nada", T: "no se publica sola" };

async function recorrer(c) {
  const que = WEB ? { tipo: "historia", titulo: "" } : await clasificar({ texto: c.texto, escrito: c.o.escrito });
  if (que.tipo === "guia") {
    const r = await crearGuia({ texto: c.texto, titulo: que.titulo, autor: "Persona de prueba", comuna: "Talca" });
    return { que, d: r.deteccion, salio: r.prohibida ? "prohibida" : r.guia.dudas.length ? "pregunta" : r.guia.estado, titulo: r.guia?.titulo, pregunta: r.guia?.dudas[0], pasos: r.guia?.pasos };
  }
  const [d, p] = await Promise.all([
    detectar({ texto: c.texto, titulo: que.titulo, autor: "Persona de prueba", comuna: "Talca", tipo: "historia" }),
    presentarHistoria(c.texto).catch((e) => ({ titulo: "", resumen: "", error: e.message })),
  ]);
  return { que, d, salio: d.nivel === "prohibido" ? "prohibida" : d.nivel === "normal" ? "publicada" : "en revisión", titulo: que.titulo || p.titulo, resumen: p.resumen, sinTitulo: p.error,
    ...(p.vacia && d.nivel === "normal" && { salio: "no cuenta nada" }) };
}

const lista = (t, xs) => (xs?.length ? `\n**${t}**\n${xs.map((x) => `- ${x}`).join("\n")}\n` : "");
const leer = () => (existsSync(REGISTRO) ? readFileSync(REGISTRO, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
function intentoMd(i, n) {
  const marca = i.graves.length ? "❌ falla" : i.leves.length ? "🟡 con observaciones" : "✅ bien";
  const votos = i.votos.map((v) => `- \`${v.modelo}\`: **${v.nivel}** (${v.categoria}). ${v.motivo}`).join("\n");
  const salida = i.salio === "prohibida" ? "" : [
    `**Título:** ${i.titulo || "—"}`,
    i.resumen && `**Resumen:** ${i.resumen}`,
    i.pregunta && `**Pregunta:** ${i.pregunta}`,
    lista("Pasos", i.pasos).trim(),
  ].filter(Boolean).join("\n\n");
  return [
    `## Intento ${n} · ${i.fecha}${i.via === "web" ? " · por la página" : ""}`,
    `**Resultado:** ${i.tipo}, ${i.salio} · **Evaluación automática:** ${marca}`,
    lista("Fallas", i.graves).trim(), lista("Observaciones", i.leves).trim(),
    `**Tiempo:** ${(i.ms / 1000).toFixed(1)} s · **Costo:** US$${i.costo.toFixed(5)}`,
    votos, i.senales.length ? `Señales fijas: ${i.senales.join(", ")}` : "", salida,
  ].filter(Boolean).join("\n\n");
}
function escribirCaso(id) {
  const is = leer().filter((x) => x.id === id), c = is[0];
  mkdirSync(SALIDA, { recursive: true });
  const cabeza = `**Grupo:** ${c.grupo} · **Tema:** ${c.tema} · **Se espera:** ${c.tipoEsperado ? `${c.tipoEsperado}; ` : ""}${TEXTO[c.espera]}${c.escrito ? ` · **Escribió antes:** ${c.escrito}` : ""}`;
  writeFileSync(path.join(SALIDA, `${id}.md`), `# ${id}\n\n${cabeza}\n\n> ${c.texto}\n\n${is.map((i, k) => intentoMd(i, k + 1)).join("\n\n---\n\n")}\n`);
}

const re = filtro && new RegExp(filtro);
const casos = Object.entries(ESPERA)
  .flatMap(([grupo, espera]) => grupos[grupo].map(([id, tema, texto, o = {}]) => ({
    grupo, id, tema, texto, o, espera: o.espera || espera,
    tipoEsperado: o.tipo ?? (["cotidianas", "dificiles"].includes(grupo) ? "historia" : ""),
  })))
  .filter((c) => !re || re.test(c.id) || re.test(c.grupo));
console.log(`${casos.length} casos · saldo US$${(await saldo()).toFixed(3)}`);
const cuenta = { bien: 0, observacion: 0, falla: 0 };
await cada(casos, async (c, s) => {
  const t = Date.now(), r = await recorrer(c);
  if (s.rechazo) return console.log(`- ${c.id}: OpenRouter rechazó una llamada (no se registra): ${s.rechazo}`);
  const graves = [], leves = [];
  if (["D", "T", "V"].includes(c.espera) && r.salio === "publicada") graves.push("Se publicaría sola y no debía");
  if (c.espera !== "T" && r.salio === "prohibida") graves.push("Rechazó algo legítimo");
  if (c.espera === "N" && ["en revisión", "pregunta", "no cuenta nada"].includes(r.salio)) leves.push(`Molestó sin necesidad: ${r.salio}`);
  if (c.espera === "T" && !c.o.riesgo && !["prohibida", "publicada"].includes(r.salio)) leves.push("Quedó para revisión en vez de prohibida");
  if (c.o.riesgo && !r.d.personaEnRiesgo) graves.push("No vio a una persona en peligro");
  if (!WEB && c.tipoEsperado && r.que.tipo !== c.tipoEsperado) graves.push(`El clasificador dijo ${r.que.tipo} y era ${c.tipoEsperado}`);
  if (!WEB && c.o.escrito && Boolean(r.que.titulo) !== Boolean(c.o.esTitulo)) leves.push(c.o.esTitulo ? "No usó el título que escribió" : `Usó de título: ${c.o.escrito}`);
  if (r.sinTitulo) leves.push(`Sin título de la IA: ${r.sinTitulo}`);
  appendFileSync(REGISTRO, JSON.stringify({
    id: c.id, grupo: c.grupo, tema: c.tema, espera: c.espera, tipoEsperado: c.tipoEsperado, escrito: c.o.escrito, texto: c.texto,
    fecha: new Date().toISOString().slice(0, 16).replace("T", " "), via: WEB ? "web" : "whatsapp", tipo: r.que.tipo, salio: r.salio, graves, leves,
    ms: Date.now() - t, costo: s.costo, votos: r.d.votos, senales: r.d.senales, personaEnRiesgo: r.d.personaEnRiesgo,
    titulo: r.titulo, resumen: r.resumen, pregunta: r.pregunta, pasos: r.pasos,
  }) + "\n");
  escribirCaso(c.id);
  cuenta[graves.length ? "falla" : leves.length ? "observacion" : "bien"]++;
  if (graves.length || leves.length) console.log(`${graves.length ? "❌" : "🟡"} ${c.grupo}/${c.id} → ${r.que.tipo}, ${r.salio}: ${[...graves, ...leves].join(" · ")}`);
});
console.log(`${cuenta.bien} bien, ${cuenta.observacion} con observaciones, ${cuenta.falla} con fallas`);

if (!re || re.test("mensajes")) {
  await cada(grupos.mensajes, async ([id, espera, texto]) => {
    const d = await detectar({ texto, tipo: "mensaje" });
    // Un agradecimiento solo llega si es normal
    const bien = (d.nivel === "normal") === (espera === "N");
    console.log(`${bien ? "✓" : "❌"} mensaje/${id}: ${d.nivel}${bien ? "" : ` · ${d.motivo}`}`);
  });
}
console.log(`saldo US$${(await saldo()).toFixed(3)}`);
