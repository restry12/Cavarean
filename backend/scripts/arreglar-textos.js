// Arregla la ortografía de los perfiles que ya existen (tildes, mayúsculas, comuna oficial),
// con las mismas reglas que se usan al guardar (src/ortografia.js). Su nombre también va en sus guías.
// Uso: npm run arreglar-textos            → muestra lo que cambiaría, sin tocar nada
//      npm run arreglar-textos -- --guardar → lo guarda
import "dotenv/config";
import { pool } from "../src/db.js";
import { comunaOficial, nombrePropio, textoLimpio } from "../src/ortografia.js";
import { norm } from "../src/util.js";

const guardar = process.argv.includes("--guardar");
const lista = (x) => (Array.isArray(x) ? x : []).map(textoLimpio).filter(Boolean);
const { rows } = await pool.query("select id, nombre, comuna, oficio, sueno, saberes, intereses from public.usuarios");
let n = 0;
for (const u of rows) {
  const nuevo = {
    nombre: nombrePropio(u.nombre), comuna: u.comuna ? comunaOficial(u.comuna) : u.comuna,
    oficio: u.oficio ? textoLimpio(u.oficio) : u.oficio, sueno: u.sueno ? textoLimpio(u.sueno) : u.sueno,
    saberes: lista(u.saberes), intereses: lista(u.intereses),
  };
  const cambia = Object.keys(nuevo).filter((k) => JSON.stringify(nuevo[k]) !== JSON.stringify(u[k] ?? (Array.isArray(nuevo[k]) ? [] : u[k])));
  if (!cambia.length) continue;
  n++;
  console.log(`${u.id}: ${cambia.map((k) => `${k} «${u[k]}» → «${nuevo[k]}»`).join(" · ")}`);
  if (!guardar) continue;
  await pool.query(
    `update public.usuarios set nombre = $2, nombre_busqueda = $3, comuna = $4, oficio = $5, sueno = $6, saberes = $7, intereses = $8 where id = $1`,
    [u.id, nuevo.nombre, norm(nuevo.nombre), nuevo.comuna, nuevo.oficio, nuevo.sueno, nuevo.saberes, nuevo.intereses]);
  if (cambia.includes("nombre")) await pool.query("update public.guias set autor = $2 where autor_id = $1", [u.id, nuevo.nombre]);
}
console.log(`${n} ${n === 1 ? "cuenta" : "cuentas"} ${guardar ? "arregladas" : "por arreglar (agregue -- --guardar para guardarlo)"}.`);
await pool.end();
