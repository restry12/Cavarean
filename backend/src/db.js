// SABERES · Conexión a Postgres (Supabase u otro). Solo el backend entra a la base.
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL (la conexión a Postgres).");

const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || process.env.PGSSL === "disable";

// Supabase exige SSL, pero su certificado no está en el almacén por defecto de Node. Con PG_CA (el certificado
// de Supabase → Project Settings → Database → SSL, texto completo) se comprueba que la base es la de verdad.
// Sin PG_CA la conexión va cifrada, pero no se comprueba con quién se habla: se avisa en cada arranque.
function tls() {
  const ca = (process.env.PG_CA || "").replace(/\\n/g, "\n").trim();
  if (ca) return { ca, rejectUnauthorized: true };
  console.warn("[db] sin PG_CA: la conexión va cifrada, pero no se comprueba el certificado de la base (ver backend/.env.example)");
  return { rejectUnauthorized: false };
}

export const pool = new pg.Pool({
  connectionString: url,
  max: Number(process.env.PG_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl: local ? false : tls(),
});
pool.on("error", (e) => console.error("[db] conexión caída:", e.message));

export const q = (texto, valores) => pool.query(texto, valores);
export const una = async (texto, valores) => (await pool.query(texto, valores)).rows[0] ?? null;
export const filas = async (texto, valores) => (await pool.query(texto, valores)).rows;

// Corre fn(cliente) dentro de una transacción
export async function transaccion(fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
