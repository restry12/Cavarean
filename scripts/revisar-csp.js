// Revisa que la CSP de vercel.json permita exactamente los <script> en línea de public/index.html.
// Si alguien cambia uno de esos scripts sin actualizar su hash, la página dejaría de funcionar en producción.
// Uso: node scripts/revisar-csp.js  (también corre en CI)
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const csp = vercel.headers.find((h) => h.source === "/(.*)").headers.find((h) => h.key === "Content-Security-Policy").value;
const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
const faltan = hashes.filter((h) => !csp.includes(h));
if (faltan.length) {
  console.error(`La CSP de vercel.json no permite ${faltan.length} script(s) en línea de index.html. Agregue: ${faltan.join(" ")}`);
  process.exit(1);
}
console.log(`CSP al día (${hashes.length} scripts en línea).`);
