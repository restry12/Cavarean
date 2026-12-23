// SABERES · Cambios de las cuentas que no quedan en ninguna otra parte (tabla «movimientos_cuenta»)
// Para los indicadores: cuántas personas dejan de pagar, no terminan de pagar o se van. Sin nombres ni teléfonos.
import { pool } from "./db.js";

const guardar = (usuarioId, tipo, codigo, cliente) => cliente.query(
  "insert into public.movimientos_cuenta (usuario_id, tipo, codigo) values ($1, $2, $3)", [usuarioId, tipo, codigo]);

/** Anota sin esperar y sin fallar: medir nunca corta lo que la persona estaba haciendo. */
export const anotarMovimiento = (usuarioId, tipo) => guardar(usuarioId, tipo, null, pool)
  .catch((e) => console.warn("[movimientos] no se anotó:", e.message));

/** Entró con el código de su organización. Va en la misma transacción que lo activa. */
export const anotarConvenio = (usuarioId, codigo, cliente) => guardar(usuarioId, "convenio", codigo, cliente);

/**
 * Antes de borrar una cuenta: que se fue, con qué plan, y el monto y la fecha de cada pago. Sin nada que diga
 * quién era: sus pagos se borran con ella y los ingresos de SABERES tienen que seguir cuadrando.
 */
export async function anotarBorrada(usuarioId, cliente) {
  await cliente.query(
    `insert into public.movimientos_cuenta (tipo, plan)
     select 'cuenta_borrada', case when u.estado_acceso = 'activo' and u.acceso_hasta > now()
       then case when o.acceso_hasta > now() and u.acceso_hasta <= o.acceso_hasta then 'Convenio' else 'Persona' end else 'Gratis' end
     from public.usuarios u left join public.codigos_acceso o on o.codigo = u.codigo_acceso where u.id = $1`, [usuarioId]);
  await cliente.query(
    `insert into public.movimientos_cuenta (tipo, monto, creado_en)
     select 'pago_de_cuenta_borrada', monto, creado_en from public.pagos where usuario_id = $1`, [usuarioId]);
}
