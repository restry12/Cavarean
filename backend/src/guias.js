// SABERES · Guardar y leer guías (lo comparten la web, la subida de archivos y WhatsApp)
import { filas, pool } from "./db.js";

const COLUMNAS = `id, titulo, categoria, autor, autor_id, edad, comuna, foto, materiales, pasos, ayudas, consejos,
  advertencias, claves, riesgo, estado, aprendieron, resumen_voz, media, origen, dudas, revision, creado_en`;
export const COLUMNAS_GUIA = COLUMNAS;

// Lo que ve el navegador: sin teléfono, relato ni transcripción.
// Un borrador que debe aprobar una persona se muestra "en revisión", con "aviso" (por qué) para leérselo.
export const esperaRevision = (g) => g.riesgo === "alto" || !!g.revision;
export function aGuia(g) {
  if (!g) return null;
  const { autor_id, creado_en, relato, transcripcion, telefono, publicada_en, revision, ...resto } = g;
  return {
    ...resto,
    autorId: autor_id,
    estado: g.estado === "borrador" && esperaRevision(g) ? "en revisión" : g.estado,
    ...(revision?.aviso && g.estado !== "publicada" && { aviso: revision.aviso }),
    origen: g.origen || "web",
  };
}

// g: lo que devuelve estructurarGuia + autor_id, edad, origen, media, transcripcion…
// cliente (opcional): para guardar dentro de una transacción
export async function guardarGuia(g, { estado = "borrador", cliente = pool } = {}) {
  const { rows: [fila] } = await cliente.query(
    `insert into public.guias (titulo, categoria, autor, autor_id, edad, comuna, materiales, pasos, ayudas, consejos,
       advertencias, claves, riesgo, estado, aprendieron, resumen_voz, relato, media, transcripcion, origen, telefono, dudas, revision, publicada_en)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,0,$15,$16,$17,$18,$19,$20,$21,$22, case when $14 = 'publicada' then now() end)
     returning ${COLUMNAS}`,
    [g.titulo, g.categoria, g.autor, g.autor_id || null, g.edad ?? null, g.comuna || "", g.materiales, g.pasos, g.ayudas,
      g.consejos, g.advertencias, g.claves, g.riesgo, estado, g.resumen_voz || "", g.relato || null,
      g.media ? JSON.stringify(g.media) : null, g.transcripcion || null, g.origen || "web", g.telefono || "", g.dudas || [], g.revision ? JSON.stringify(g.revision) : null]);
  return aGuia(fila);
}

export async function guiasPublicadas() {
  // Con mostrar_datos y muestra: al navegador salen siempre por guiaParaVer() (rutas/guias.js)
  return filas(`select ${COLUMNAS}, muestra, (select u.mostrar_datos from public.usuarios u where u.id = guias.autor_id) as mostrar_datos
    from public.guias where estado = 'publicada' order by creado_en desc`);
}
