// SABERES · Acceso solo con pago
// Una sola regla, usada en TODAS las entradas (palabra clave, código por WhatsApp, mensaje ENTRAR,
// registro, webhook de Zavu) y en cada pedido con sesión (sesion.js).
//
// ACCESO_LIBRE=1 la apaga (desarrollo, demo, pruebas): todas las cuentas entran.
import { falla } from "./util.js";

export const accesoLibre = () => process.env.ACCESO_LIBRE === "1";

/** ¿Esta cuenta puede usar SABERES ahora? */
export function accesoActivo(u, ahora = new Date()) {
  if (!u) return false;
  if (accesoLibre()) return u.estado_acceso !== "bloqueado";
  return u.estado_acceso === "activo" && !!u.acceso_hasta && new Date(u.acceso_hasta) > ahora;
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
  return "Su cuenta ya está creada, pero todavía no está activa. Apenas registremos su pago, podrá entrar.";
}

/** Error 403 que la página entiende: lleva a la pantalla «Renovar» o «Cuenta pendiente» */
export function sinAcceso(u) {
  return Object.assign(falla(403, mensajeSinAcceso(u)), {
    datos: {
      sinPago: true,
      estado: u?.estado_acceso === "bloqueado" ? "bloqueado" : u?.acceso_hasta ? "vencido" : "pendiente",
      nombre: u?.nombre ? String(u.nombre).split(/\s+/)[0] : undefined,
      ...(u?.acceso_hasta && { accesoHasta: u.acceso_hasta }),
    },
  });
}

/** Lo que la página puede saber del acceso de la cuenta (para avisar antes de que venza) */
export const datosDeAcceso = (u) => ({
  estadoAcceso: accesoActivo(u) ? "activo" : u?.estado_acceso === "bloqueado" ? "bloqueado" : u?.acceso_hasta ? "vencido" : "pendiente",
  accesoHasta: u?.acceso_hasta || null,
});
