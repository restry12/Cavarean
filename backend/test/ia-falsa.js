// SABERES · IA de mentira para las pruebas: responde como OpenRouter (chat/completions), sin internet ni costo.
// Uso: node test/ia-falsa.js [puerto]  →  backend con OPENROUTER_API_KEY=x OPENROUTER_URL=http://localhost:<puerto>/v1
// Reconoce a cada agente por sus instrucciones y contesta algo plausible y FIEL al relato (no inventa números).
import http from "node:http";

const PUERTO = Number(process.argv[2]) || 8799;
const PROHIBIDO = /plata del banco|in[uú]til|haci[eé]ndose pasar/i;
const DELICADO = /electricidad|enchufe|remedio/i;
// Lo que «escucha» en cualquier audio
const DICHO = "Cuando era chica mi abuela nos contaba cuentos al lado del brasero. Un día se fue la luz y seguimos igual, riéndonos hasta tarde. Eso no se me olvida nunca.";
const frases = (t) => String(t).split(/(?<=[.!?])\s+/).map((x) => x.trim().replace(/[.!?]+$/, "")).filter((x) => x.split(" ").length >= 3);

function responder(system, user) {
  const relato = (/<relato[^>]*>\n?([\s\S]*?)\n?<\/relato>/.exec(user) || [])[1] ?? user;
  if (/agente DETECTOR/.test(system)) {
    const nivel = PROHIBIDO.test(user) ? "prohibido" : DELICADO.test(user) ? "delicado" : "normal";
    return { nivel, categoria: nivel === "prohibido" ? "fraude_robo" : nivel === "delicado" ? "gas_electricidad" : "ninguna", motivo: `prueba: ${nivel}`, persona_en_riesgo: false };
  }
  if (/agente REVISOR/.test(system)) return { veredicto: "bien", problemas: [], pregunta: "" };
  if (/agente CLASIFICADOR/.test(system)) return { tipo: /recuerdo|cuando era/i.test(user) ? "historia" : "guia", es_titulo: false };
  if (/ORDENA lo que dijo en 4 partes/.test(system)) {
    const f = frases(relato);
    return { titulo: f[0].split(" ").slice(0, 5).join(" "), situacion: f[0] + ".", hice: (f[1] || f[0]) + ".", aprendi: (f[2] || f[0]) + ".", consejo: (f.at(-1) || f[0]) + ".", etiqueta: "Estudio y trabajo" };
  }
  if (/ORDENAR lo que dijo en una guía/.test(system)) {
    const f = frases(relato);
    return {
      titulo: /harina|pan/i.test(relato) ? "Pan amasado de prueba" : f[0].split(" ").slice(0, 5).join(" "),
      categoria: /harina|pan|tomate/i.test(relato) ? "cocina" : /enchufe/i.test(relato) ? "oficios" : "hogar",
      materiales: [], pasos: f.map((x) => ({ texto: x + ".", ayuda: x + "." })), consejos: [], advertencias: DELICADO.test(relato) ? ["Corte la luz antes de empezar."] : [],
      claves: ["prueba", ...(/pan|harina/i.test(relato) ? ["pan", "amasado"] : [])], riesgo: DELICADO.test(relato) ? "alto" : "bajo",
      resumen_voz: `Muy bien. Su guía tiene ${f.length} pasos.`,
    };
  }
  if (/presenta/.test(system) && /cuenta_algo/.test(system)) return { titulo: frases(relato)[0]?.split(" ").slice(0, 5).join(" ") || "Una historia", resumen: "Una historia de prueba.", cuenta_algo: true };
  if (/ÚNICO tema es esa guía/.test(system)) return { en_tema: true, texto: "Hágalo con calma, como dice la guía.", fuente: null };
  return { texto: "Respuesta de prueba." };
}

http.createServer((req, res) => {
  let cuerpo = "";
  req.on("data", (c) => { cuerpo += c; });
  req.on("end", () => {
    try {
      const b = JSON.parse(cuerpo || "{}");
      const system = b.messages?.find((m) => m.role === "system")?.content || "";
      const user = b.messages?.find((m) => m.role === "user")?.content || "";
      const audio = Array.isArray(user) && user.some((x) => x.type === "input_audio");
      const content = audio ? `<texto>${DICHO}</texto>` : JSON.stringify(responder(system, typeof user === "string" ? user : JSON.stringify(user)));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: Math.ceil(cuerpo.length / 4), completion_tokens: Math.ceil(content.length / 4), cost: 0.0004 } }));
    } catch (e) {
      res.writeHead(500);
      res.end(String(e.message));
    }
  });
}).listen(PUERTO, () => console.log(`IA falsa en http://localhost:${PUERTO}/v1`));
