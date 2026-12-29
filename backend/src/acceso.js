// SABERES · Acceso solo con pago
// Una sola regla, usada en TODAS las entradas (palabra clave, código por WhatsApp, mensaje ENTRAR,
// registro, webhook de Zavu) y en cada pedido con sesión (sesion.js).
//
// ACCESO_LIBRE=1 la apaga (desarrollo, demo, pruebas): todas las cuentas entran.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { pool, una } from "./db.js";
import { dentroDelLimite, falla } from "./util.js";

export const accesoLibre = () => process.env.ACCESO_LIBRE === "1";

// ---------- Plan Gratis: mientras no se cobre con tarjeta (PAGO_TARJETA≠1) ----------
// Toda cuenta entra, sin fecha de término. Aprender no tiene límite; lo que gasta IA sí:
// 2 guías, 1 historia o lección de vida y 10 preguntas al día. Con PAGO_TARJETA=1 vuelven la prueba y el pago.
export const pagoActivo = () => process.env.PAGO_TARJETA === "1";
export const modoGratis = () => !pagoActivo() && !accesoLibre();
export const GRATIS = { guias: 2, historias: 1, preguntasDia: 10 };
/** ¿Esta cuenta usa el plan Gratis? (no paga ni tiene convenio) */
export const enGratis = (u, ahora = new Date()) => modoGratis() && !!u && u.estado_acceso !== "bloqueado" && !accesoPagado(u, ahora);
const limiteGratis = (mensaje) => Object.assign(falla(403, mensaje), { datos: { limiteGratis: true } });
const SIGUE = "Puede seguir aprendiendo todas las guías que quiera. Muy pronto podrá hacer más con el plan Persona, o ahora mismo con el código de su municipalidad, centro o club.";

// ---------- Planes ----------
// Persona: $9.990 al mes. Municipalidad, centro o club: gratis para la persona, con el código de su organización.
export const PRECIO_MENSUAL = "$9.990";

// La versión vigente de las condiciones de uso (public/legal.html). Si cambia, se le vuelve a pedir a todos que las acepten:
// en la página con la casilla «Leí y acepto», y por WhatsApp respondiendo ACEPTO.
export const CONDICIONES_VIGENTES = "2026-12";
export const faltanCondiciones = (cuenta) => !!cuenta && cuenta.condiciones_version !== CONDICIONES_VIGENTES;
// El mismo valor, en pesos, para cobrarlo con tarjeta (tarjeta.js)
export const MONTO_MENSUAL = 9990;
// Prueba gratis de cada cuenta nueva: 3 días o 2 guías, lo que pase primero
export const DIAS_PRUEBA = 3;
export const GUIAS_PRUEBA = 2;
// Al ordenar la última guía gratis queda un rato para revisarla y publicarla; después termina la prueba
const HORAS_PARA_PUBLICAR = 2;

/** ¿Pagó (o su organización paga) y está al día? */
export function accesoPagado(u, ahora = new Date()) {
  return u?.estado_acceso === "activo" && !!u.acceso_hasta && new Date(u.acceso_hasta) > ahora;
}

/** ¿Está usando su prueba gratis? */
export function enPrueba(u, ahora = new Date()) {
  return !!u && u.estado_acceso === "pendiente" && !!u.prueba_hasta && new Date(u.prueba_hasta) > ahora;
}

/** ¿Esta cuenta puede usar SABERES ahora? */
export function accesoActivo(u, ahora = new Date()) {
  if (!u) return false;
  if (accesoLibre() || modoGratis()) return u.estado_acceso !== "bloqueado";
  return accesoPagado(u, ahora) || enPrueba(u, ahora);
}

// ---------- Cuántas pruebas se regalan ----------
// Cada cuenta nueva recibe su prueba, salvo que desde la misma conexión ya se crearon varias
// (alguien creando cuentas para no pagar) o que se pase el tope diario de todo SABERES
// (PRUEBAS_MAX_DIA): así nadie puede usar la IA gratis creando cuentas sin parar.
const PRUEBAS_POR_IP = { max: Number(process.env.PRUEBAS_POR_IP) || 3, minutos: 30 * 24 * 60 };
export async function fechaDePrueba(ip) {
  if (accesoLibre()) return null;
  if (!(await dentroDelLimite(`prueba:${ip}`, PRUEBAS_POR_IP))) return null;
  if (!(await dentroDelLimite("prueba:todas", { max: Number(process.env.PRUEBAS_MAX_DIA) || 300, minutos: 24 * 60 }))) {
    console.error("[prueba] se alcanzó el tope de pruebas gratis por día (PRUEBAS_MAX_DIA)");
    return null;
  }
  return new Date(Date.now() + DIAS_PRUEBA * 24 * 60 * 60 * 1000);
}

// ---------- Guías de la prueba ----------
// Se aparta una guía ANTES de llamar a la IA (en la misma consulta que revisa el tope: dos pedidos
// a la vez no pueden pasarse) y se devuelve si la guía no se pudo ordenar.
// Cuentas pagadas: no cuenta nada. Devuelve { devolver, listo } para después de ordenar.
export async function apartarGuiaDePrueba(usuarioId) {
  const nada = { devolver: async () => {}, listo: async () => {} };
  if (!usuarioId || accesoLibre()) return nada;
  const u = await una("select * from public.usuarios where id = $1", [usuarioId]);
  if (!u || accesoPagado(u)) return nada;
  if (enGratis(u)) {
    const g = await una(
      "update public.usuarios set prueba_guias = prueba_guias + 1 where id = $1 and prueba_guias < $2 returning prueba_guias", [usuarioId, GRATIS.guias]);
    if (!g) throw limiteGratis(`Ya enseñó sus ${GRATIS.guias} guías gratis. ${SIGUE}`);
    return {
      devolver: () => una("update public.usuarios set prueba_guias = greatest(0, prueba_guias - 1) where id = $1 returning id", [usuarioId]),
      listo: async () => {},
    };
  }
  const r = await una(
    `update public.usuarios set prueba_guias = prueba_guias + 1
     where id = $1 and estado_acceso = 'pendiente' and prueba_hasta > now() and prueba_guias < $2
     returning prueba_guias`, [usuarioId, GUIAS_PRUEBA]);
  if (!r) throw sinAcceso(enPrueba(u) ? { ...u, prueba_guias: GUIAS_PRUEBA } : u);
  return {
    devolver: () => una("update public.usuarios set prueba_guias = greatest(0, prueba_guias - 1) where id = $1 returning id", [usuarioId]),
    // La última guía gratis: queda un rato para publicarla y la prueba termina
    listo: () => r.prueba_guias >= GUIAS_PRUEBA
      ? una(`update public.usuarios set prueba_hasta = least(prueba_hasta, now() + make_interval(hours => $2)) where id = $1 returning id`,
        [usuarioId, HORAS_PARA_PUBLICAR])
      : Promise.resolve(),
  };
}

// Lo que le queda en el plan Gratis, o null si su cuenta no tiene límites. (Web y WhatsApp: son los mismos contadores)
export const quedanGratis = (u) => enGratis(u) ? {
  guias: Math.max(0, GRATIS.guias - (u.prueba_guias || 0)),
  historias: Math.max(0, GRATIS.historias - (u.gratis_historias || 0)),
} : null;
const cuantasSon = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;
/** «le quedan 2 guías y 1 historia» · «ya usó sus 2 guías y su historia» */
export function textoQuedan({ guias, historias }) {
  const hay = [guias && cuantasSon(guias, "guía", "guías"), historias && cuantasSon(historias, "historia", "historias")].filter(Boolean);
  if (!hay.length) return `ya usó sus ${GRATIS.guias} guías y su historia`;
  return `${guias + historias === 1 ? "le queda" : "le quedan"} ${hay.join(" y ")}`;
}
export const LIMITE_GRATIS_COMPLETO = `Ya usó sus ${GRATIS.guias} guías y su historia del plan gratis. ${SIGUE}`;
export const RESUMEN_GRATIS = `Con el plan gratis puede enseñar ${cuantasSon(GRATIS.guias, "guía", "guías")} y contar ${cuantasSon(GRATIS.historias, "historia", "historias")}`;

// Devuelve al plan Gratis una guía que no se alcanzó a guardar, o que pasó a ser historia (CAMBIAR en WhatsApp)
export const devolverGuiaGratis = async (u, cliente = pool) => {
  if (enGratis(u)) await cliente.query("update public.usuarios set prueba_guias = greatest(0, prueba_guias - 1) where id = $1", [u.id]);
};
export const devolverHistoriaGratis = async (u, cliente = pool) => {
  if (enGratis(u)) await cliente.query("update public.usuarios set gratis_historias = greatest(0, gratis_historias - 1) where id = $1", [u.id]);
};

// Historias y lecciones de vida en el plan Gratis: una en total. Se aparta antes de gastar IA.
export async function apartarHistoriaGratis(u) {
  const nada = { devolver: async () => {} };
  if (!enGratis(u)) return nada;
  const r = await una(
    "update public.usuarios set gratis_historias = gratis_historias + 1 where id = $1 and gratis_historias < $2 returning id", [u.id, GRATIS.historias]);
  if (!r) throw limiteGratis(`Ya contó su historia gratis. ${SIGUE}`);
  return { devolver: () => una("update public.usuarios set gratis_historias = greatest(0, gratis_historias - 1) where id = $1 returning id", [u.id]) };
}

const fecha = (d) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" });

/** Qué decirle a la persona que no tiene el acceso al día (texto fijo, en "usted") */
export function mensajeSinAcceso(u) {
  if (u?.estado_acceso === "bloqueado") {
    return "Su cuenta está suspendida. Si cree que es un error, hable con el equipo de SABERES.";
  }
  if (u?.acceso_hasta && new Date(u.acceso_hasta) <= new Date()) {
    return `Su acceso a SABERES venció el ${fecha(u.acceso_hasta)}. Para seguir, renueve su pago y le activamos la cuenta al tiro.`;
  }
  if (u?.prueba_hasta) {
    return (u.prueba_guias || 0) >= GUIAS_PRUEBA
      ? `Ya usó sus ${GUIAS_PRUEBA} guías gratis. Para seguir, active su cuenta: ${PRECIO_MENSUAL} al mes, o gratis con el código de su municipalidad, centro o club.`
      : `Terminaron sus ${DIAS_PRUEBA} días gratis. Para seguir, active su cuenta: ${PRECIO_MENSUAL} al mes, o gratis con el código de su municipalidad, centro o club.`;
  }
  return `Su cuenta ya está creada, pero todavía no está activa. Para usarla: ${PRECIO_MENSUAL} al mes, o gratis con el código de su municipalidad, centro o club.`;
}

// ---------- Pase para activar una cuenta sin pago con el código de su municipalidad o club ----------
// Una cuenta sin pago no recibe sesión, pero sí este pase (15 min): con él, /api/activar-codigo
// sabe de qué cuenta se trata sin volver a pedirle que entre.
const SECRETO_PASE = process.env.CLAVE_PASES || randomBytes(32).toString("hex");
const MINUTOS_PASE = 15;
const firmar = (texto) => createHmac("sha256", SECRETO_PASE).update(texto).digest("base64url");

export function crearPase(usuarioId, ahora = Date.now()) {
  const texto = `${usuarioId}.${ahora + MINUTOS_PASE * 60 * 1000}`;
  return `${Buffer.from(texto).toString("base64url")}.${firmar(texto)}`;
}

/** El id de la cuenta si el pase es válido y no venció; si no, null */
export function leerPase(pase, ahora = Date.now()) {
  const [cuerpo, firma] = String(pase || "").split(".");
  if (!cuerpo || !firma) return null;
  const texto = Buffer.from(cuerpo, "base64url").toString();
  const esperada = Buffer.from(firmar(texto));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  const punto = texto.lastIndexOf(".");
  const vence = Number(texto.slice(punto + 1));
  return vence > ahora ? texto.slice(0, punto) : null;
}

/** Error 403 que la página entiende: lleva a la pantalla «Renovar» o «Cuenta pendiente» */
export function sinAcceso(u, extra = {}) {
  return Object.assign(falla(403, mensajeSinAcceso(u)), {
    datos: {
      sinPago: true,
      estado: estadoSinAcceso(u),
      // Terminó su prueba: ¿por las guías o por los días?
      ...(u?.prueba_hasta && { motivoPrueba: (u.prueba_guias || 0) >= GUIAS_PRUEBA ? "guias" : "dias" }),
      ...extra,
      nombre: u?.nombre ? String(u.nombre).split(/\s+/)[0] : undefined,
      ...(u?.acceso_hasta && { accesoHasta: u.acceso_hasta }),
      // Con el pase puede activarla al tiro con el código de su municipalidad, centro o club
      ...(u?.id && u.estado_acceso !== "bloqueado" && { pase: crearPase(u.id) }),
    },
  });
}

// bloqueado · vencido (pagó y se le acabó) · prueba (terminó su prueba gratis) · pendiente (nunca tuvo acceso)
const estadoSinAcceso = (u) => u?.estado_acceso === "bloqueado" ? "bloqueado" : u?.acceso_hasta ? "vencido" : u?.prueba_hasta ? "prueba" : "pendiente";

/** Lo que la página puede saber del acceso de la cuenta (para avisar antes de que venza) */
export const datosDeAcceso = (u) => enGratis(u) ? {
  estadoAcceso: "gratis",
  accesoHasta: null,
  gratis: {
    guias: GRATIS.guias, historias: GRATIS.historias,
    guiasQuedan: quedanGratis(u).guias,
    historiasQuedan: quedanGratis(u).historias,
  },
} : ({
  estadoAcceso: accesoLibre() && accesoActivo(u) ? "activo" : accesoPagado(u) ? "activo" : enPrueba(u) ? "prueba" : estadoSinAcceso(u),
  accesoHasta: u?.acceso_hasta || null,
  ...(enPrueba(u) && !accesoLibre() && {
    prueba: { hasta: u.prueba_hasta, guiasQuedan: Math.max(0, GUIAS_PRUEBA - (u.prueba_guias || 0)), dias: DIAS_PRUEBA, guias: GUIAS_PRUEBA, precio: PRECIO_MENSUAL },
  }),
});
