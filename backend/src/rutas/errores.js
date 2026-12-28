// SABERES · POST /api/error: la página avisa que algo falló (public/vigia.js). Sin sesión.
// Limpieza y agrupación: ../errores.js. El equipo los ve en el panel (rutas/admin.js).
import { errorDePagina, guardarError } from "../errores.js";
import { falla, ipDe, limitar } from "../util.js";

export async function recibir(req, res) {
  await limitar(`error:${ipDe(req)}`, { max: 60, minutos: 60 });
  const x = errorDePagina(req.body);
  if (!x) throw falla(400, "No entendí ese aviso.");
  await guardarError(x);
  res.json({ ok: true });
}
