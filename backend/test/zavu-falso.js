// Para las pruebas (node --import): reemplaza a Zavu y a la IA que transcribe. Sin internet ni costo.
// El audio que «manda» la persona trae en la dirección lo que dice: https://archivos.zavu.dev/<texto>.ogg
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";

const real = globalThis.fetch;
// Un tono, para que ffmpeg no lo tome como silencio. La frecuencia no importa: el texto va en `dicho`
const tono = execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-f", "ogg", "-"], { maxBuffer: 1e7 });
let dicho = "";
globalThis.fetch = async (url, op) => {
  const u = new URL(String(url?.url || url));
  if (u.hostname === "api.zavu.dev" && op?.method === "POST") {
    const m = JSON.parse(op.body);
    console.log(`[zavu → ${m.to}] ${m.text}`);
    return Response.json({ message: { id: "m" } });
  }
  if (u.hostname === "api.zavu.dev") {
    return Response.json({ message: { content: { mediaUrl: `https://archivos.zavu.dev/${u.pathname.split("/").pop()}` } } });
  }
  if (u.hostname === "archivos.zavu.dev") {
    dicho = Buffer.from(u.pathname.slice(1).split("~")[1], "base64url").toString("utf8");
    console.log(`[prueba] audio descargado: ${dicho}`);
    return new Response(tono, { headers: { "Content-Type": "audio/ogg" } });
  }
  if (typeof op?.body === "string" && op.body.includes('"input_audio"')) {
    return Response.json({ choices: [{ message: { content: `<texto>${dicho}</texto>` } }], usage: {} });
  }
  return real(url, op);
};
