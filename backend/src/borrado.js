// SABERES · Borrar audios y videos de verdad
// Lo que una persona borra no puede quedar en internet porque el almacenamiento falló un momento:
// la dirección queda anotada en la base y se reintenta cada hora hasta que se borre.
import { filas, pool, q } from "./db.js";
import { borrarMedia } from "./media.js";

/** Anota archivos por borrar. Con `cliente`, dentro de su transacción: o se borra todo, o nada. */
export async function anotarPorBorrar(urls, cliente = pool) {
  const lista = [...new Set(urls.filter(Boolean))];
  if (lista.length) await cliente.query("insert into public.media_por_borrar (url) select unnest($1::text[]) on conflict do nothing", [lista]);
}

/** Borra lo anotado. Lo que falla queda para la próxima. Nunca lanza errores. */
export async function borrarPendientes(limite = 200) {
  try {
    const rows = await filas("select url, intentos from public.media_por_borrar order by intentos, creado_en limit $1", [limite]);
    for (const { url, intentos } of rows) {
      try {
        await borrarMedia(url);
        await q("delete from public.media_por_borrar where url = $1", [url]);
      } catch (e) {
        await q("update public.media_por_borrar set intentos = intentos + 1 where url = $1", [url]);
        if (intentos >= 5) console.error(`[media] van ${intentos + 1} intentos de borrar un archivo: ${e.message}`);
      }
    }
  } catch (e) { console.warn("[media] no pude borrar los pendientes:", e.message); }
}

/** Borra un archivo ahora; si no se puede, queda anotado. Nunca lanza errores. */
export async function borrarArchivo(url) {
  if (!url) return;
  try { await borrarMedia(url); } catch (e) {
    console.warn("[media] no se borró, se reintenta:", e.message);
    await anotarPorBorrar([url]).catch((x) => console.error("[media] no se pudo anotar un archivo por borrar:", x.message));
  }
}

/** Cada hora: guías que no se publicaron en 24 h, con su audio o video. */
export async function limpiarGuias() {
  await q(`with b as (
      delete from public.guias where estado = 'borrador' and aprendieron = 0 and creado_en < now() - interval '24 hours' returning media
    ) insert into public.media_por_borrar (url) select distinct media->>'url' from b where coalesce(media->>'url', '') <> '' on conflict do nothing`);
}
