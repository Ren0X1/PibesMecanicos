/* ─────────────────────────────────────────────────────────────
   Abrir la ficha de un vehículo desde fuera del garaje

   Lo piden la barra lateral y las notificaciones, y quien sabe
   abrirla es Dashboard. Si el garaje no está en pantalla (se pide
   desde Resumen, por ejemplo) un evento a secas se pierde: se lanza
   antes de que Dashboard exista para oírlo. Por eso el encargo se
   queda apuntado y Dashboard lo recoge al montarse.
   ───────────────────────────────────────────────────────────── */
const ABRIR = 'pm:abrir-coche'
let pendiente = null

/* id null = volver al garaje. */
export function pedirCoche(id) {
  pendiente = id
  window.dispatchEvent(new CustomEvent(ABRIR, { detail: { id } }))
}

export function recogerCoche() {
  const id = pendiente
  pendiente = null
  return id
}

export function alPedirCoche(fn) {
  const f = e => { pendiente = null; fn(e.detail?.id ?? null) }
  window.addEventListener(ABRIR, f)
  return () => window.removeEventListener(ABRIR, f)
}
