// Aplica base-de-datos/migraciones/*.sql en orden (y datos-de-ejemplo.sql con --semilla) sobre DATABASE_URL.
// Lleva registro en public._migraciones para no repetir. Uso: npm run migrar [-- --semilla]
import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../src/db.js";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../base-de-datos");
const carpeta = path.join(raiz, "migraciones");

// En Postgres sin Supabase no existen estos roles; las migraciones los nombran en "revoke"
await pool.query(`do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$`);
await pool.query("create table if not exists public._migraciones (nombre text primary key, aplicada_en timestamptz default now())");
const hechas = new Set((await pool.query("select nombre from public._migraciones")).rows.map((r) => r.nombre));

for (const nombre of (await readdir(carpeta)).filter((f) => f.endsWith(".sql")).sort()) {
  if (hechas.has(nombre)) continue;
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(await readFile(path.join(carpeta, nombre), "utf8"));
    await c.query("insert into public._migraciones (nombre) values ($1)", [nombre]);
    await c.query("commit");
    console.log("✓", nombre);
  } catch (e) {
    await c.query("rollback");
    console.error("✗", nombre, e.message);
    process.exit(1);
  } finally {
    c.release();
  }
}

// Se anota como «seed.sql» (su nombre antiguo) para que las bases que ya lo tienen no lo carguen dos veces
if (process.argv.includes("--semilla") && !hechas.has("seed.sql")) {
  await pool.query(await readFile(path.join(raiz, "datos-de-ejemplo.sql"), "utf8"));
  await pool.query("insert into public._migraciones (nombre) values ('seed.sql')");
  console.log("✓ datos-de-ejemplo.sql");
}
await pool.end();
