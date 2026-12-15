import { t, fmtNum } from './i18n.js'
import { formatDate } from './constants.js'

/* Cuánto queda para una pieza, dicho igual en todas partes: garaje,
   ficha y notificaciones. Devuelve la cifra corta («−1.250 km»,
   «−713 días») y la nota de debajo.

   Manda lo que la ha puesto en rojo o en ámbar. Si la pieza va solo
   por fecha, o le quedan km pero la fecha ya aprieta, la cifra son
   días: el garaje miraba solo los km y pintaba un guion, y la ficha
   ponía la frase entera en grande y pisaba la celda de al lado. */
export const diasTexto = n => t('itv.days', { n: n < 0 ? `−${-n}` : n })
const kmTexto = n => `${n < 0 ? '−' : ''}${fmtNum(Math.abs(n))} ${t('common.km')}`

export function loQueQueda(record, status, progress) {
  const { kmLeft, daysLeft } = progress || {}
  const fecha = record.next_date ? formatDate(record.next_date) : null
  const aprietaKm = kmLeft != null && (kmLeft <= 0 || (status === 'warn' && kmLeft <= 2000 && !(daysLeft <= 0)))
  const mandaFecha = daysLeft != null && !aprietaKm && (kmLeft == null || daysLeft <= 0 || status === 'warn')

  if (mandaFecha) return { cifra: diasTexto(daysLeft), nota: daysLeft < 0 ? t('maint.dateOver', { date: fecha }) : fecha }
  if (kmLeft == null) return null
  return {
    cifra: kmTexto(kmLeft),
    nota: kmLeft <= 0 ? t('maint.dueAt', { km: fmtNum(record.next_km) }) : fecha ? t('maint.orOn', { date: fecha }) : null,
  }
}
