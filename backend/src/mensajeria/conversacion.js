// SABERES · Cursos por WhatsApp, sin importar el proveedor (Meta directo o Zavu).
// 1) La persona manda el nombre del curso (texto) → queda pendiente para su teléfono.
// 2) Manda un audio o video → se descarga, transcribe, ordena y publica (o queda en revisión).
// 3) Se le responde con el link, por el mismo proveedor por el que escribió.
// Pendientes y mensajes vistos quedan en la base (tablas zavu_pendientes y zavu_vistos,
// que sirven para cualquier proveedor); nunca se publica un texto de relleno.
import { estructurarGuia } from "../../../supabase/functions/api/guias.js";
import { NO_ENTENDI, SIN_IA_GRABACION, procesarArchivo } from "../cursos.js";
import { q, transaccion, una } from "../db.js";
import { guardarGuia } from "../guias.js";
import { primerNombre, textoCorto } from "../util.js";
import { env } from "./comun.js";

const urlCurso = (id) => `${(env("URL_PUBLICA") || "http://localhost:3000").replace(/\/+$/, "")}/?guia=${encodeURIComponent(id)}`;

// Atender cada mensaje una sola vez (aunque el proveedor reintente)
async function primeraVez(m) {
  if (!m.id) return true;
  const r = await q("insert into public.zavu_vistos (message_id) values ($1) on conflict do nothing", [`${m.proveedor}:${m.id}`.slice(0, 200)]);
  return r.rowCount === 1;
}

export async function atender(m) {
  const tel = m.tel;
  if (!tel || !(await primeraVez(m))) return;
  const decir = (t) => m.responder(t);
  const nombre = primerNombre(m.nombre);

  try {
    if (m.tipo === "text") {
      const titulo = textoCorto(m.texto, 80);
      if (!titulo) return;
      await q(
        `insert into public.zavu_pendientes (telefono, titulo, autor) values ($1, $2, $3)
         on conflict (telefono) do update set titulo = excluded.titulo, autor = excluded.autor, actualizado_en = now()`,
        [tel, titulo, textoCorto(m.nombre, 80)]);
      return decir(`¡Qué bueno${nombre ? ", " + nombre : ""}! 🙌 Ahora mándeme un audio o video contando cómo se hace "${titulo}". Hable tranquilo, como si se lo explicara a un nieto.`);
    }

    if (m.tipo === "audio" || m.tipo === "video") {
      const tipo = m.tipo;
      await decir(`📹 ¡${tipo === "video" ? "Video" : "Audio"} recibido! Lo estoy ordenando… ⏳`);
      const p = await una("select titulo, autor from public.zavu_pendientes where telefono = $1", [tel]);
      // El texto que viene con el mismo video (la descripción) también sirve de nombre del curso
      const titulo = textoCorto(m.texto, 80) || p?.titulo || "";
      // Si el teléfono es de una cuenta de SABERES, el curso queda a su nombre
      const cuenta = await una("select id, nombre, edad, comuna from public.usuarios where telefono = $1 order by creado_en limit 1", [tel]);

      const { datos, mime } = await m.bajar();
      const { texto, media, iaCaida } = await procesarArchivo({ datos, tipo, mime: m.mime || mime, presupuestoMs: 120000 });
      if (!texto && iaCaida) return decir(`${SIN_IA_GRABACION.replace("o cuénteme escribiendo", "mándemelo otra vez")} 🙏`);
      if (!texto) return decir(`${NO_ENTENDI} 🙏 Mándeme el ${tipo} otra vez, hablando cerquita del celular.`);

      const g = await estructurarGuia({
        texto, titulo, autor: cuenta?.nombre || p?.autor || m.nombre || "", telefono: tel, comuna: cuenta?.comuna || "",
      });
      // Por WhatsApp no hay botón "Publicar": se publica al tiro, o queda en revisión si es un tema delicado
      const estado = g.riesgo === "alto" ? "en revisión" : "publicada";
      const guia = await transaccion(async (c) => {
        const nueva = await guardarGuia({
          ...g, autor_id: cuenta?.id, edad: cuenta?.edad, origen: "whatsapp", media, transcripcion: texto, telefono: tel,
        }, { estado, cliente: c });
        if (cuenta) await c.query("update public.usuarios set ensenados = ensenados + 1 where id = $1", [cuenta.id]);
        await c.query("delete from public.zavu_pendientes where telefono = $1", [tel]);
        return nueva;
      });
      const n = guia.pasos?.length || 0;
      const revision = estado !== "en revisión" ? ""
        : g.sinIA ? " Ahora no pude ordenarlo bien: una persona del equipo lo va a ordenar y revisar antes de mostrarlo a todos."
        : " Es un tema delicado: una persona del equipo lo revisará antes de mostrarlo a todos.";
      return decir(`✅ ¡Listo! Se creó el curso "${guia.titulo}" con ${n} ${n === 1 ? "paso" : "pasos"} en SABERES. Véalo aquí: ${urlCurso(guia.id)}${revision} 💛`);
    }

    return decir("¡Hola! 👋 Para crear su curso en SABERES: 1️⃣ mándeme el nombre del curso (por ejemplo: Pan amasado) y 2️⃣ después un audio o video contando cómo se hace. Yo me encargo del resto. 💛");
  } catch (e) {
    console.error(`[${m.proveedor}] error armando el curso:`, e);
    return decir("Tuve un problema armando su curso. ¿Lo intentamos de nuevo? 🙏");
  }
}
