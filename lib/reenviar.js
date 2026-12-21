// Reenvía /api/<ruta> al backend (SABERES_API + /api/<ruta>).
// Lo usan server.js (local) y api/[ruta].js (Vercel): una sola lógica para los dos.
// El contrato que debe cumplir el backend está en docs/API.md.

// Solo se reenvían las rutas del contrato: así nadie puede usar este proxy
// (por ejemplo con "../") para llegar a otras rutas del backend.
export const RUTAS_API = new Set([
  "registro", "entrar", "pedir-codigo", "verificar-codigo", "pedir-entrada", "estado-entrada", "ver-codigo", "activar-codigo", "mi-plan", "guias", "buscar", "ayuda", "ensenar", "publicar", "descartar",
  "completar", "agradecer", "certificados", "aprendi", "gracias", "lecciones", "publicar-leccion", "subir-curso", "voz",
  "salir", "cuenta", "perfil", "cambiar-clave", "borrar-cuenta",
  "admin", "admin-accion", "admin-cuentas", "admin-pago", "admin-cuenta", // panel del equipo (public/admin.html)
  "historias", "subir-historia", "publicar-historia", "borrar-historia", "me-gusta",
]);

export const urlBackend = () => (process.env.SABERES_API || "").replace(/\/+$/, "");

/**
 * @param {{ ruta: string, metodo: string, tipo?: string, autorizacion?: string, ip?: string, cuerpo?: Buffer|string }} p
 * @returns {Promise<{ status: number, tipo: string, cuerpo: Buffer }>}
 */
export async function reenviar({ ruta, metodo, tipo, autorizacion, ip, cuerpo }) {
  const json = (status, datos) => ({ status, tipo: "application/json", cuerpo: Buffer.from(JSON.stringify(datos)) });
  if (!RUTAS_API.has(ruta)) return json(404, { error: "Ruta no encontrada." });
  const api = urlBackend();
  if (!api) return json(503, { error: "El servidor todavía no está conectado." });

  const headers = { "Content-Type": tipo || "application/json" };
  if (autorizacion) headers.Authorization = autorizacion;
  if (ip) headers["X-Forwarded-For"] = ip;
  // Le prueba al backend que la IP la puso este proxy (ver SABERES_PROXY_KEY en docs/API.md)
  if (process.env.SABERES_PROXY_KEY) headers["X-Saberes-Proxy"] = process.env.SABERES_PROXY_KEY;
  try {
    const r = await fetch(`${api}/api/${ruta}`, {
      method: metodo,
      headers,
      body: ["GET", "HEAD"].includes(metodo) ? undefined : cuerpo,
      signal: AbortSignal.timeout(55000),
    });
    return { status: r.status, tipo: r.headers.get("Content-Type") || "application/json", cuerpo: Buffer.from(await r.arrayBuffer()) };
  } catch (e) {
    console.warn("[api] el backend no respondió:", e.message);
    return json(502, { error: "El servidor no respondió." });
  }
}
