import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Bell, X, BellOff, Undo2, EyeOff, ChevronDown, Users } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { MaintIcon } from '../lib/maintIcons.jsx'
import { theme, css, MOTION } from '../lib/theme.js'
import { getCars, getMaintenanceRecords, getItvRecords, getReminders, getMyInvitations } from '../lib/api.js'
import { MAINT_TYPES, byUrgency, formatDate, maintLabel, diasHasta } from '../lib/constants.js'
import { t, useLang, fmtNum } from '../lib/i18n.js'
import { getSnoozed, snooze, unsnooze, daysLeft, SNOOZE_DAYS } from '../lib/snooze.js'
import { Pliega } from './Motion.jsx'

/* ─────────────────────────────────────────────────────────────
   Las notificaciones

   Un panel con todo lo que pide atención, en tres grupos: urgente,
   atención e info. La urgencia la dice el grupo, así que cada fila
   se queda en lo suyo: qué es, de qué vehículo y cuánto queda. Se
   pulsa y lleva a donde se arregla.

   · En el ordenador sale al lado de la barra lateral, pegado al pie,
     que es donde está la campana.
   · En el móvil sube desde abajo como una hoja, igual que los
     formularios.

   Va en un portal: colgado de la barra, se recortaba y se salía de
   la pantalla.
   ───────────────────────────────────────────────────────────── */

const NIVELES = [
  { id: 'danger', label: () => t('notif.urgent'), color: () => theme.red },
  { id: 'warning', label: () => t('notif.attention'), color: () => theme.yellow },
  { id: 'info', label: () => t('notif.info'), color: () => theme.mutedLight },
]
const tinta = nivel => (nivel === 'danger' ? theme.red : nivel === 'warning' ? theme.yellow : theme.muted)

/* El icono de cada aviso: el del mantenimiento, el escudo de la ITV,
   la campana de un recordatorio o el grupo de una invitación. */
function AvisoIcon({ id, color }) {
  if (id === 'bell') return <Bell size={17} color={color} strokeWidth={1.75} />
  if (id === 'users') return <Users size={17} color={color} strokeWidth={1.75} />
  return <MaintIcon id={id} size={17} color={color} />
}

/* ── De dónde salen ── */

function avisosDeCoche(car, maint, itv) {
  const nombre = `${car.brand} ${car.model}`
  const ir = { coche: car.id }
  const items = maint
    .map(record => ({ mt: MAINT_TYPES.find(x => x.id === record.type_id), record }))
    .filter(x => x.mt)
  const avisos = byUrgency(items, car.current_km)
    .filter(x => x.status === 'overdue' || x.status === 'warn')
    .map(({ mt, record, status, progress }) => {
      const { kmLeft, daysLeft: dias } = progress || {}
      const porKm = kmLeft != null && (kmLeft <= 0 || !(dias != null && dias <= 0))
      return {
        id: `maint-${record.id}`, nivel: status === 'overdue' ? 'danger' : 'warning',
        icon: mt.id, title: maintLabel(mt, record, car.vehicle_type), ir,
        sub: [nombre, porKm && kmLeft <= 0 ? t('maint.dueAt', { km: fmtNum(record.next_km) })
          : record.next_date ? (porKm ? t('maint.orOn', { date: formatDate(record.next_date) }) : formatDate(record.next_date)) : null],
        cifra: porKm ? `${kmLeft < 0 ? '−' : ''}${fmtNum(Math.abs(kmLeft))} ${t('common.km')}`
          : dias != null ? t('itv.days', { n: dias < 0 ? `−${-dias}` : dias }) : null,
      }
    })

  const ult = itv[0]
  if (ult) {
    const base = { icon: 'itv', ir }
    if (ult.result === 'negativa' || (ult.result === 'desfavorable' && !ult.resolved)) {
      const negativa = ult.result === 'negativa'
      avisos.push({
        ...base, id: `itv-${negativa ? 'neg' : 'desf'}-${car.id}`, nivel: negativa ? 'danger' : 'warning',
        title: `${t('itv.short')} · ${t(negativa ? 'itv.negative' : 'itv.unfavorable')}`,
        sub: [nombre, ult.defects || t('itv.checkDefects')],
      })
    } else if (ult.expiry_date) {
      const dias = diasHasta(ult.expiry_date)
      if (dias <= 60) {
        avisos.push({
          ...base, id: `itv-${dias < 0 ? 'exp' : 'soon'}-${car.id}`, nivel: dias < 0 ? 'danger' : dias <= 30 ? 'warning' : 'info',
          title: t(dias < 0 ? 'itv.expiredTitle' : 'itv.soonTitle'), sub: [nombre, formatDate(ult.expiry_date)],
          cifra: t('itv.days', { n: dias < 0 ? `−${-dias}` : dias }),
        })
      }
    }
  }
  return avisos
}

async function cargar(userId) {
  const cars = await getCars(userId)
  const porCoche = await Promise.all(cars.map(async car => {
    const [maint, itv] = await Promise.all([getMaintenanceRecords(car.id), getItvRecords(car.id)])
    return avisosDeCoche(car, maint, itv)
  }))

  const recordatorios = (await getReminders(userId))
    .filter(r => !r.completed)
    .map(r => ({ r, faltan: diasHasta(r.due_date) }))
    .filter(x => x.faltan <= 7)
    .sort((a, b) => a.faltan - b.faltan)
    .map(({ r, faltan: dias }) => ({
      id: `rem-${r.id}`, nivel: dias < 0 ? 'danger' : dias <= 1 ? 'warning' : 'info', icon: 'bell',
      title: r.title, ir: { view: 'reminders' },
      sub: [r.cars ? `${r.cars.brand} ${r.cars.model}` : t('rem.generalShort'), formatDate(r.due_date)],
      cifra: dias === 0 ? t('rem.today') : dias === 1 ? t('rem.tomorrow') : t('itv.days', { n: dias < 0 ? `−${-dias}` : dias }),
    }))

  /* Sin invitaciones se sigue: es lo de menos. */
  const invitaciones = await getMyInvitations(userId).catch(() => [])
  return [
    ...porCoche.flat(), ...recordatorios,
    ...invitaciones.map(inv => ({
      id: `inv-${inv.id}`, nivel: 'info', icon: 'users', ir: { view: 'groups' },
      title: t('notif.invitation', { name: inv.groups?.name }),
      sub: [t('notif.goGroups', { name: inv.inviter?.name || t('common.unknown') })],
    })),
  ]
}

/* ── El panel ── */

export default function NotificationCenter({ userId, isMobile, dataVersion, onIr }) {
  const lang = useLang()
  const [alerts, setAlerts] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [snoozedMap, setSnoozedMap] = useState(() => getSnoozed(userId))
  const [showHidden, setShowHidden] = useState(false)
  const boton = useRef(null)
  const panel = useRef(null)

  /* Descartar no borra: esconde diez días y luego vuelve solo. */
  const hide = (id) => { snooze(userId, id); setSnoozedMap(getSnoozed(userId)) }
  const unhide = (id) => { unsnooze(userId, id); setSnoozedMap(getSnoozed(userId)) }

  useEffect(() => {
    let vivo = true
    const pedir = () => cargar(userId)
      .then(l => { if (vivo) { setAlerts(l); setSnoozedMap(getSnoozed(userId)) } })   // de paso caducan los plazos cumplidos
      .catch(err => console.error('Error loading alerts:', err))
      .finally(() => { if (vivo) setLoading(false) })
    pedir()
    const cada = setInterval(pedir, 60000)
    return () => { vivo = false; clearInterval(cada) }
  }, [userId, dataVersion, lang])

  /* Se cierra tocando fuera o con Escape. En el móvil, además, se
     inhiben los gestos de cambiar de sección mientras está abierta. */
  useEffect(() => {
    if (!open) return
    const fuera = e => { if (!panel.current?.contains(e.target) && !boton.current?.contains(e.target)) setOpen(false) }
    const tecla = e => { if (e.key === 'Escape') { setOpen(false); boton.current?.focus() } }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla)
    if (isMobile) document.body.dataset.modalOpen = '1'
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', tecla)
      if (isMobile) delete document.body.dataset.modalOpen
    }
  }, [open, isMobile])

  const visible = alerts.filter(a => !snoozedMap[a.id])
  const hidden = alerts.filter(a => snoozedMap[a.id])
  const total = visible.length
  const peor = NIVELES.find(n => visible.some(a => a.nivel === n.id))

  const ir = (destino) => { setOpen(false); onIr?.(destino) }

  const globo = total > 0 && (
    <span style={{
      ...css.num, minWidth: 18, height: 18, borderRadius: 9, padding: '0 5px',
      display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 600, lineHeight: 1,
      background: peor.id === 'info' ? theme.accent : peor.color(), color: theme.card,
      ...(isMobile ? { position: 'absolute', top: 1, right: 0, boxShadow: `0 0 0 2px ${theme.bg}` } : { marginLeft: 'auto' }),
    }}>{total}</span>
  )

  const iconoBtn = {
    background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
    width: 36, height: 36, display: 'grid', placeItems: 'center', padding: 0, color: theme.mutedLight,
  }

  const fila = (a) => (
    <m.div key={a.id} exit={{ opacity: 0, height: 0, transition: { duration: 0.2, ease: MOTION.ease.out } }}
      style={{ overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', paddingRight: 8, borderTop: `1px solid ${theme.border}` }}>
        <button onClick={() => ir(a.ir)} className="pm-fila" style={{
          flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: '17px minmax(0, 1fr) auto', columnGap: 12, alignItems: 'center',
          background: 'none', border: 'none', borderRadius: 0, cursor: 'pointer', textAlign: 'left',
          padding: '11px 6px 11px 18px', minHeight: 58, color: theme.text, fontFamily: 'inherit',
        }}>
          <AvisoIcon id={a.icon} color={theme.muted} />
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 500, lineHeight: 1.3, color: theme.white }}>{a.title}</span>
            <span style={{ ...css.lbl, display: 'block', lineHeight: 1.4, marginTop: 1 }}>{a.sub.filter(Boolean).join(' · ')}</span>
          </span>
          {a.cifra && <span style={{ ...css.num, fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', color: tinta(a.nivel) }}>{a.cifra}</span>}
        </button>
        <button onClick={() => hide(a.id)} title={t('notif.dismiss', { n: SNOOZE_DAYS })} aria-label={t('notif.dismiss', { n: SNOOZE_DAYS })} style={iconoBtn}>
          <EyeOff size={15} />
        </button>
      </div>
    </m.div>
  )

  const cuerpo = loading ? (
    <div style={{ padding: '4px 18px 18px', display: 'grid', gap: 16 }} role="status">
      <span className="pm-sr">{t('common.loading')}</span>
      {[0, 1, 2].map(i => <span key={i} className="pm-sk" style={{ height: 34 }} />)}
    </div>
  ) : (
    <>
      {total === 0 && (
        <div style={{ padding: '26px 18px 34px', textAlign: 'center' }}>
          <BellOff size={22} color={theme.mutedLight} strokeWidth={1.6} />
          <p style={{ color: theme.muted, marginTop: 10 }}>{t('notif.empty')}</p>
        </div>
      )}
      {NIVELES.map(n => {
        const suyos = visible.filter(a => a.nivel === n.id)
        return suyos.length > 0 && (
          <section key={n.id} style={{ paddingBottom: 10 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 18px 8px', fontSize: 13, fontWeight: 600, color: theme.white }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: n.color() }} />
              {n.label()} <span style={{ ...css.num, fontWeight: 400, color: theme.muted }}>{suyos.length}</span>
            </h3>
            <AnimatePresence initial={false}>{suyos.map(fila)}</AnimatePresence>
          </section>
        )
      })}

      {/* Las ocultas siguen ahí, solo que apartadas. */}
      {hidden.length > 0 && (
        <div style={{ borderTop: `1px solid ${theme.border}` }}>
          <button onClick={() => setShowHidden(v => !v)} aria-expanded={showHidden} style={{
            width: '100%', minHeight: 46, background: 'none', border: 'none', borderRadius: 0, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 8, padding: '0 18px', fontFamily: 'inherit', fontSize: 13, color: theme.muted,
          }}>
            <EyeOff size={14} /> {t('notif.hidden', { n: hidden.length })}
            <ChevronDown size={15} style={{ marginLeft: 'auto', transform: showHidden ? 'rotate(180deg)' : 'none', transition: 'transform .32s cubic-bezier(.22,1,.36,1)' }} />
          </button>
          <Pliega abierto={showHidden}>
            {hidden.map(a => (
              <div key={a.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '8px 8px 8px 18px', borderTop: `1px solid ${theme.border}` }}>
                <AvisoIcon id={a.icon} color={theme.mutedLight} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, color: theme.muted }}>{a.title}</div>
                  <div style={{ ...css.lbl, fontSize: 12, color: theme.mutedLight }}>{t('notif.backIn', { n: daysLeft(snoozedMap[a.id]) })}</div>
                </div>
                <button onClick={() => unhide(a.id)} title={t('notif.restore')} aria-label={t('notif.restore')} style={{ ...iconoBtn, color: theme.white }}><Undo2 size={15} /></button>
              </div>
            ))}
          </Pliega>
        </div>
      )}
    </>
  )

  const hoja = isMobile
    ? { left: 0, right: 0, bottom: 0, margin: '0 auto', maxWidth: 560, maxHeight: '82dvh', borderRadius: '16px 16px 0 0', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }
    : { left: 'calc(var(--pm-side, 0px) + 10px)', bottom: 14, width: 420, maxWidth: 'calc(100vw - var(--pm-side, 0px) - 24px)', maxHeight: 'min(680px, calc(100dvh - 28px))', borderRadius: 10 }
  const cerrado = isMobile ? { y: 40, opacity: 0 } : { x: -8, opacity: 0 }

  return (
    <>
      <button ref={boton} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog"
        aria-label={total > 0 ? `${t('notif.title')}: ${total}` : t('notif.title')}
        style={isMobile ? { ...iconoBtn, position: 'relative', color: theme.muted } : {
          display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 34, padding: '0 10px',
          background: open ? theme.raised : 'none', border: 'none', borderRadius: 6, cursor: 'pointer',
          fontFamily: 'inherit', fontSize: 14, color: open ? theme.white : theme.muted,
        }}>
        <Bell size={isMobile ? 19 : 16} strokeWidth={1.7} />
        {!isMobile && t('notif.title')}
        {globo}
      </button>

      {createPortal(
        <AnimatePresence>
          {open && isMobile && (
            <m.div key="velo" style={{ position: 'fixed', inset: 0, background: theme.scrim, zIndex: 900 }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.17 } }}
              transition={{ duration: MOTION.t.ui }} />
          )}
          {open && (
            <m.div key="panel" ref={panel} role="dialog" aria-label={t('notif.title')}
              initial={cerrado} animate={{ x: 0, y: 0, opacity: 1 }}
              exit={{ ...cerrado, transition: { duration: 0.17, ease: MOTION.ease.exit } }}
              transition={{ duration: MOTION.t.ui, ease: MOTION.ease.out }}
              style={{
                position: 'fixed', zIndex: 910, display: 'flex', flexDirection: 'column', overflow: 'hidden',
                background: theme.card, color: theme.text, border: `1px solid ${theme.border}`, fontSize: 14,
                boxShadow: '0 12px 40px rgba(0,0,0,0.18)', ...hoja,
              }}>
              <div style={{ ...css.flexBetween, padding: '14px 10px 8px 18px', flexShrink: 0 }}>
                <h2 style={{ ...css.h2, fontSize: 17 }}>{t('notif.title')}</h2>
                <button onClick={() => setOpen(false)} aria-label={t('common.close')} style={{ ...iconoBtn, color: theme.muted }}><X size={18} /></button>
              </div>
              <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', minHeight: 0 }}>{cuerpo}</div>
            </m.div>
          )}
        </AnimatePresence>,
        document.body)}
    </>
  )
}
