// SABERES · Registro de lo que hace el equipo en el panel (tabla «auditoria»: no se puede modificar)
// Va quién, qué y sobre qué id. Nunca nombres, teléfonos ni lo que se buscó.
import { pool } from "./db.js";

/** Anota una acción. Con `cliente`, en la misma transacción: si no queda anotada, no se hace. */
export const anotar = (quien, accion, objeto = "", detalle = "", cliente = pool) => cliente.query(
  "insert into public.auditoria (quien, accion, objeto, detalle) values ($1, $2, $3, $4)",
  [quien || "?", accion, String(objeto).slice(0, 80), String(detalle).slice(0, 300)]);
