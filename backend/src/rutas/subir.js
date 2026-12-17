// SABERES · POST /api/subir-curso (sesión obligatoria, IA): plan B de "Enseñar" con un audio o video ya grabado
import multer from "multer";
import { NO_ENTENDI, SIN_IA_GRABACION, procesarArchivo, tipoDeMime } from "../cursos.js";
import { guardarGuia } from "../guias.js";
import { borrarMedia } from "../media.js";
import { FueraDePolitica, guiaSegura } from "../seguridad.js";
import { falla, limitar, textoCorto } from "../util.js";

// La página deja subir hasta 4 MB (límite de Vercel); aquí se acepta un poco más por si se llama directo
const MAX_MB = Number(process.env.SUBIDA_MAX_MB) || 25;
// El proxy espera 55 s: todo (ffmpeg + transcribir + los agentes) tiene que caber antes
const PRESUPUESTO_MS = 50000;

export const recibirArchivo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 10 },
}).single("archivo");

export async function subirCurso(req, res) {
  const inicio = Date.now();
  const u = req.usuario;
  const f = req.file;
  if (!f?.buffer?.length) throw falla(400, "No me llegó ningún archivo. ¿Lo intentamos de nuevo?");
  const tipo = tipoDeMime(f.mimetype);
  if (!tipo) throw falla(400, "Ese archivo no es un audio ni un video. Pruebe con una grabación.");
  await limitar(`ensenar:${u.id}`, { max: 10, minutos: 60,
    mensaje: "Ya ordenó muchas guías en esta hora. Descanse un ratito y vuelva a intentarlo." });

  const { texto, media, iaCaida } = await procesarArchivo({
    datos: f.buffer, tipo, mime: f.mimetype, presupuestoMs: 24000,
  });
  if (!texto) throw falla(iaCaida ? 503 : 400, iaCaida ? SIN_IA_GRABACION : NO_ENTENDI);

  const g = await guiaSegura({
    texto, titulo: textoCorto(req.body?.titulo, 80), autor: u.nombre, comuna: u.comuna, usuarioId: u.id, conVideo: tipo === "video",
    presupuestoMs: Math.max(5000, PRESUPUESTO_MS - (Date.now() - inicio)),
  }).catch((e) => {
    // Lo prohibido tampoco queda guardado como audio o video
    if (e instanceof FueraDePolitica && media?.url) borrarMedia(media.url).catch((x) => console.warn("[media] no se borró:", x.message));
    throw e;
  });
  res.json(await guardarGuia({
    ...g, autor_id: u.id, edad: u.edad, telefono: "", origen: "subida", media, transcripcion: texto,
  }));
}
