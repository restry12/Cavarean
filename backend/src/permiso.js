// SABERES · Permiso para publicar, y qué datos de quien publica pueden ver las demás personas
import { una } from "./db.js";
import { falla } from "./util.js";

// Qué texto aceptó la persona (public/app.js, pedirPermisoDePublicar). Si cambia lo que se acepta, cambiar la versión:
// así se puede demostrar qué aceptó cada una y cuándo.
export const VERSION_PERMISO = "2026-12";

/** Su edad y su comuna, solo si lo permitió. A la propia persona siempre se le muestran las suyas. */
export const datosVisibles = (fila, usuario) => (fila.mostrar_datos === true || (usuario && fila.autor_id === usuario.id)
  ? { edad: fila.edad, comuna: fila.comuna } : { edad: null, comuna: "" });

/**
 * Antes de publicar por primera vez (guía, historia o lección) la persona da su permiso.
 * consentimiento: { mostrarDatos: true|false }. Sin permiso → 409 { pedirConsentimiento: true } y la página pregunta.
 */
export async function exigirPermiso(u, consentimiento, que = "lo que creó") {
  if (consentimiento && typeof consentimiento === "object") {
    await una("update public.usuarios set consentimiento_en = now(), consentimiento_version = $3, mostrar_datos = $2 where id = $1",
      [u.id, consentimiento.mostrarDatos === true, VERSION_PERMISO]);
  } else if (!u.consentimiento_en) {
    throw Object.assign(falla(409, `Antes de publicar necesito su permiso para mostrar ${que}.`), { datos: { pedirConsentimiento: true } });
  }
}
