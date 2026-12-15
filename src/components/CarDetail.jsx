import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Wrench, Edit2, Trash2, ChevronLeft, ChevronDown, Calendar,
  Fuel, Settings, TrendingUp, Save, Car, Bike,
  Plus, Package, ExternalLink, FileDown, Euro, CheckSquare, FileText, FileSpreadsheet,
  Link2, Hammer
} from 'lucide-react'
import { theme, css, MOTION } from '../lib/theme.js'
import * as m from 'motion/react-m'
import { Roll, Crece, Pliega, quieto } from './Motion.jsx'
import { useIsMobile } from '../lib/useIsMobile.js'
import {
  updateCar, getMaintenanceRecords, upsertMaintenanceRecord,
  deleteMaintenanceRecord, getKmLogs, createKmLog, deleteKmLog,
  getCarParts, createCarPart, updateCarPart, deleteCarPart, getFuelLogs, getItvRecords, getVehicleTodos, getWorkshops,
  getCustomJobs, createCustomJob, updateCustomJob, deleteCustomJob
} from '../lib/api.js'
import {
  MAINT_TYPES, FUEL_TYPES, TRANS_TYPES, VEHICLE_TYPES, getMaintStatus, formatDate,
  getMaintenanceForVehicle, fuelLabel, transLabel,
  maintName, maintDefKm, maintDefMonths, hasSides, hasSideData, worstOf, worstSide,
  SIDES, sideLabel, sideShort, nextFrom, byUrgency, healthScore, diasHasta,
} from '../lib/constants.js'
import { Modal, Field, Loader, ResponsiveGrid2, DateInput, NumInput, useConfirm, Gauge } from './ui.jsx'
import { MaintIcon } from '../lib/maintIcons.jsx'
import SwipeArea, { useEdgeBack } from './SwipeArea.jsx'
import { t, useLang, fmtNum, fmtMoney } from '../lib/i18n.js'
import FuelTab from './FuelTab.jsx'
import ExpenseTab from './ExpenseTab.jsx'
import ItvCard from './ItvCard.jsx'
import TodoTab from './TodoTab.jsx'
import SpendChart from './SpendChart.jsx'
import TwoColumn, { useTwoCol, Panel, AttentionList } from './TwoColumn.jsx'
import { exportCarPdf } from '../lib/pdfExport.js'
import { exportCarExcel } from '../lib/excelExport.js'

const today = new Date().toISOString().split('T')[0]

/* ── Pestañas ──
   Una sola fila con un filete en tinta bajo la elegida, que viaja de
   una a otra en vez de saltar (layoutId). En el móvil la fila se
   desliza de lado. */
function TabBar({ tabs, active, onChange, isMobile }) {
  /* La elegida siempre a la vista: en el móvil no caben todas, y al
     cambiar deslizando se quedaba fuera de la pantalla. */
  const fila = useRef(null)
  useEffect(() => {
    const f = fila.current, b = f?.querySelector('[aria-selected="true"]')
    if (b) f.scrollTo?.({ left: b.offsetLeft - (f.clientWidth - b.offsetWidth) / 2, behavior: quieto() ? 'auto' : 'smooth' })
  }, [active])
  return (
    <div ref={fila} role="tablist" style={{
      position: 'relative',
      display: 'flex', gap: 2, borderBottom: `1px solid ${theme.border}`,
      marginBottom: 14, overflowX: 'auto', scrollbarWidth: 'none',
    }}>
      {tabs.map(x => {
        const on = active === x.id
        return (
          <button key={x.id} role="tab" aria-selected={on} onClick={() => onChange(x.id)} style={{
            position: 'relative', flex: 'none', display: 'flex', alignItems: 'center', gap: 7,
            padding: isMobile ? '12px 12px' : '10px 12px', background: 'transparent', border: 'none', borderRadius: 0,
            color: on ? theme.white : theme.muted, fontFamily: 'inherit',
            fontSize: isMobile ? 14.5 : 14, fontWeight: on ? 500 : 400, cursor: 'pointer',
            whiteSpace: 'nowrap', transition: 'color .18s ease',
          }}>
            {x.icon}{x.label}
            {x.badge && <span style={{ ...css.num, fontSize: 12, color: theme.mutedLight }}>{x.badge}</span>}
            {on && (
              <m.span layoutId="pm-tab-ink" transition={{ duration: MOTION.t.ui, ease: MOTION.ease.out }}
                style={{ position: 'absolute', left: 8, right: 8, bottom: -1, height: 2, borderRadius: 2, background: theme.accent }} />
            )}
          </button>
        )
      })}
    </div>
  )
}

/* ── Mobile Maintenance Card ── */
/* El color de un estado. Se usa para el filete del lado que manda,
   así que sale del tema y no de una constante de módulo. */
const colorEstado = (status) =>
  status === 'overdue' ? theme.red : status === 'warn' ? theme.yellow : theme.green

/* Los dos lados de un eje, uno por línea. El que manda —el que
   decide cuándo toca— lleva el filete al canto en el color de su
   estado, que es como se marca lo importante en esta interfaz. */
function SideLines({ record, color, width = 66 }) {
  const peor = worstSide(record)
  return (
    <div style={{ display: 'grid', gap: 3 }}>
      {SIDES.map(lado => {
        const km = record[`last_km_${lado}`]
        const fecha = record[`last_date_${lado}`]
        const manda = lado === peor
        return (
          <div key={lado} style={{
            display: 'flex', alignItems: 'baseline', gap: 8,
            borderLeft: `3px solid ${manda ? color : 'transparent'}`, paddingLeft: 7,
          }}>
            <span style={{ ...css.lbl, width, flexShrink: 0 }}>{sideLabel(lado)}</span>
            <span style={{ ...css.num, fontSize: 12, color: manda ? theme.white : theme.muted }}>
              {km != null ? `${fmtNum(km)} ${t('common.km')}` : '—'}
            </span>
            <span style={{ ...css.num, fontSize: 11, color: theme.mutedLight }}>
              {fecha ? formatDate(fecha) : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/* El recambio enlazado, en un distintivo que lleva a su ficha. */
function PartChip({ part, onClick }) {
  if (!part) return null
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onClick?.(part) }}
      style={{ ...css.badge(theme.accentSoft, theme.accent), cursor: 'pointer', maxWidth: '100%' }}>
      <Link2 size={10} /> {part.reference || part.name}
    </button>
  )
}

/* ─────────────────────────────────────────────────────────────
   La lista de mantenimientos, ordenada por lo que toca

   La ficha contesta una pregunta: ¿qué le toca a este vehículo?
   Antes eran veinticuatro filas del mismo peso en el orden fijo de
   la lista, con las vencidas perdidas entre las que no tienen
   datos. Ahora van en grupos —vencido, próximo, al día— y, dentro
   de cada uno, por lo que antes toca. Lo que nunca se ha
   apuntado se recoge al final en fichas de «+».
   ───────────────────────────────────────────────────────────── */

/* Lo que se lee en la columna «Queda»: la cifra y una línea debajo.
   Un próximo a cero no es un vencido: es una pieza sin intervalo. */
function quedaDe(record, status, progress) {
  const fecha = record.next_date ? formatDate(record.next_date) : null
  const color = status === 'overdue' ? theme.red : status === 'warn' ? theme.yellow : theme.green
  const { kmLeft, daysLeft } = progress || {}
  if (kmLeft != null) {
    if (kmLeft <= 0) {
      return { main: `${kmLeft < 0 ? '−' : ''}${fmtNum(Math.abs(kmLeft))} ${t('common.km')}`, sub: t('maint.dueAt', { km: fmtNum(record.next_km) }), color }
    }
    /* Quedan km pero la fecha ya pasó: manda la fecha. */
    if (daysLeft != null && daysLeft <= 0) {
      return { main: t('maint.dateOver', { date: fecha }), sub: `${fmtNum(kmLeft)} ${t('common.km')}`, color }
    }
    return { main: `${fmtNum(kmLeft)} ${t('common.km')}`, sub: fecha ? t('maint.orOn', { date: fecha }) : null, color }
  }
  if (fecha) {
    return { main: daysLeft != null && daysLeft <= 0 ? t('maint.dateOver', { date: fecha }) : fecha, sub: null, color }
  }
  return { main: t('maint.noInterval'), sub: null, color: theme.muted, quiet: true }
}

const colorBarra = (status) =>
  status === 'overdue' ? theme.red : status === 'warn' ? theme.yellow : theme.green

/* La vida gastada, en un trazo fino, del color de su estado: verde
   al día, ámbar cerca del límite y rojo pasada. */
function VidaBar({ fraction, status, width = 80, delay = 0 }) {
  if (fraction == null) return <span style={{ display: 'block', textAlign: 'right', color: theme.mutedLight }}>—</span>
  return <Crece fraction={fraction} color={colorBarra(status)} delay={delay} width={width} track={theme.raised} />
}

/* Los mantenimientos del vehículo, repartidos en grupos. */
function agrupar(types, maintenance, currentKm) {
  const apuntados = [], vacios = []
  types.forEach(mt => {
    const record = maintenance.find(x => x.type_id === mt.id)
    if (record) apuntados.push({ mt, record })
    else vacios.push(mt)
  })
  const ordenados = byUrgency(apuntados, currentKm)
  return {
    overdue: ordenados.filter(x => x.status === 'overdue'),
    warn: ordenados.filter(x => x.status === 'warn'),
    ok: ordenados.filter(x => x.status === 'ok'),
    empty: vacios,
  }
}

const GRUPOS = [
  { id: 'overdue', label: () => t('car.statOverdue'), color: () => theme.red },
  { id: 'warn', label: () => t('car.statWarn'), color: () => theme.yellow },
  { id: 'ok', label: () => t('car.statOk'), color: () => theme.green },
]

function GrupoTitulo({ label, n, color, extra, mob }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 9,
      padding: mob ? '14px 16px 6px' : '18px 20px 8px',
      fontSize: 13.5, fontWeight: 600, color: theme.white,
    }}>
      <span style={{ width: 8, height: 8, borderRadius: 2, background: color, flexShrink: 0 }} />
      {label}
      <span style={{ ...css.num, color: theme.muted, fontWeight: 500 }}>{n}</span>
      {extra && <span style={{ fontWeight: 400, color: theme.muted, fontSize: 12.5 }}>· {extra}</span>}
    </div>
  )
}

/* Las piezas que nunca se han apuntado van al final, plegadas bajo
   «Sin apuntar». Al abrirlas salen una debajo de otra, como filas
   normales con «Sin datos»: un toque y se apunta. Se probó a
   recogerlas en un bloque de fichas de «+», y con veinte piezas
   vacías era una nube de botones que no se leía. */
const SIN_DATOS = () => <span style={{ ...css.lbl }}>{t('common.noData')}</span>

/* ── Escritorio: una tabla, con los grupos como filas de título ── */
function MaintTable({ grupos, vehicleType, parts, onEdit, onOpenPart, recien }) {
  let orden = 0   // para escalonar las barras de vida, fila a fila
  const [vaciasAbiertas, setVaciasAbiertas] = useState(false)
  const total = grupos.overdue.length + grupos.warn.length + grupos.ok.length + grupos.empty.length
  const lapiz = (fila, o) => { const l = fila.querySelector('[data-lapiz]'); if (l) l.style.opacity = o }
  const fila = ({ mt, record, status, progress }) => {
    const q = quedaDe(record, status, progress)
    const porLados = hasSides(mt, vehicleType) && hasSideData(record)
    const peor = porLados ? worstSide(record) : null
    const recambio = parts.find(x => x.id === record.part_id) || null
    const k = orden++
    /* M6 · layout: si al guardar la pieza cambia de grupo, la fila
       viaja hasta su sitio nuevo en vez de saltar; y un destello
       marca dónde ha quedado. */
    return (
      <m.tr key={mt.id} layout="position" transition={{ layout: { duration: 0.45, ease: MOTION.ease.inOut } }}
        className={recien === mt.id ? 'pm-flash' : undefined}
        style={{ cursor: 'pointer', position: 'relative' }}
        onClick={() => onEdit(mt.id)}
        onMouseEnter={e => { e.currentTarget.style.background = theme.cardHover; lapiz(e.currentTarget, 1) }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; lapiz(e.currentTarget, 0.35) }}>
        <td style={{ ...css.td, paddingLeft: 20, fontWeight: 600, color: theme.white }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <MaintIcon id={mt.id} color={theme.muted} />
            {maintName(mt, vehicleType)}
          </span>
          {recambio && (
            <div style={{ marginTop: 5, marginLeft: 25 }}>
              <PartChip part={recambio} onClick={onOpenPart} />
            </div>
          )}
        </td>
        <td style={{ ...css.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
          <div style={{ ...css.num, fontSize: 14, fontWeight: q.quiet ? 400 : 600, color: q.color }}>{q.main}</div>
          {q.sub && <div style={{ ...css.num, fontSize: 11.5, color: theme.muted, marginTop: 2 }}>{q.sub}</div>}
        </td>
        <td style={{ ...css.td, width: 130 }}>
          <VidaBar fraction={progress?.fraction} status={status} delay={k * MOTION.stagger.row} />
        </td>
        <td style={{ ...css.td, textAlign: 'right', whiteSpace: 'nowrap', color: theme.muted }}>
          {porLados ? (
            <div style={{ display: 'grid', gap: 2, justifyItems: 'end' }}>
              {SIDES.map(lado => (
                <div key={lado} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                  <span style={{ ...css.lbl, fontSize: 10 }}>{sideShort(lado)}</span>
                  <span style={{ ...css.num, fontSize: 12.5, color: lado === peor ? theme.white : theme.muted }}>
                    {record[`last_km_${lado}`] != null ? fmtNum(record[`last_km_${lado}`]) : '—'}
                    {' · '}
                    {record[`last_date_${lado}`] ? formatDate(record[`last_date_${lado}`]) : '—'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <span style={{ ...css.num, fontSize: 12.5 }}>
              {record.last_km != null ? fmtNum(record.last_km) : '—'} · {record.last_date ? formatDate(record.last_date) : '—'}
            </span>
          )}
        </td>
        <td style={{ ...css.td, ...css.num, textAlign: 'right', whiteSpace: 'nowrap', color: record.cost ? theme.white : theme.mutedLight }}>
          {record.cost ? fmtMoney(record.cost) : '—'}
        </td>
        <td style={{ ...css.td, width: 40, textAlign: 'center' }}>
          <span data-lapiz style={{ opacity: 0.35, color: theme.muted, transition: 'opacity .15s', display: 'inline-flex' }}
            aria-label={t('common.edit')}>
            <Edit2 size={14} />
          </span>
        </td>
      </m.tr>
    )
  }
  const filaVacia = (mt, i) => (
    <m.tr key={mt.id} style={{ cursor: 'pointer' }}
      initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: i * 0.025, ease: MOTION.ease.out }}
      onClick={() => onEdit(mt.id)}
      onMouseEnter={e => { e.currentTarget.style.background = theme.cardHover; lapiz(e.currentTarget, 1) }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; lapiz(e.currentTarget, 0.35) }}>
      <td style={{ ...css.td, paddingLeft: 20, fontWeight: 600, color: theme.text }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <MaintIcon id={mt.id} color={theme.mutedLight} />
          {maintName(mt, vehicleType)}
        </span>
      </td>
      <td style={{ ...css.td, textAlign: 'right' }}>{SIN_DATOS()}</td>
      {[0, 1, 2].map(k => (
        <td key={k} style={{ ...css.td, textAlign: 'right', color: theme.mutedLight }}>—</td>
      ))}
      <td style={{ ...css.td, width: 40, textAlign: 'center' }}>
        <span data-lapiz style={{ opacity: 0.35, color: theme.muted, transition: 'opacity .15s', display: 'inline-flex' }}
          aria-label={t('common.edit')}>
          <Edit2 size={14} />
        </span>
      </td>
    </m.tr>
  )
  const titulo = (g, n) => (
    <tr key={`g-${g.id}`}>
      <td colSpan={6} style={{ padding: 0 }}>
        <GrupoTitulo label={g.label()} n={n} color={g.color()} />
      </td>
    </tr>
  )
  return (
    <div style={{ ...css.card, padding: 0, overflow: 'hidden' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr>
              <th style={{ ...css.th, paddingLeft: 20 }}>{t('car.element')}</th>
              <th style={{ ...css.th, textAlign: 'right' }}>{t('car.left')}</th>
              <th style={{ ...css.th, textAlign: 'right' }}>{t('car.life')}</th>
              <th style={{ ...css.th, textAlign: 'right' }}>{t('car.lastLabel')}</th>
              <th style={{ ...css.th, textAlign: 'right' }}>{t('common.cost')}</th>
              <th style={css.th} />
            </tr>
          </thead>
          <tbody>
            {GRUPOS.flatMap(g => grupos[g.id].length
              ? [titulo(g, grupos[g.id].length), ...grupos[g.id].map(fila)]
              : [])}
            {grupos.empty.length > 0 && (
              <tr key="g-empty">
                <td colSpan={6} style={{ padding: 0, borderTop: `1px solid ${theme.rule}` }}>
                  <button type="button" onClick={() => setVaciasAbiertas(a => !a)} aria-expanded={vaciasAbiertas}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 9, width: '100%',
                      padding: '14px 20px', background: 'transparent', border: 'none', cursor: 'pointer',
                      fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: theme.white, textAlign: 'left',
                    }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: theme.rule, flexShrink: 0 }} />
                    {t('maint.notLogged')}
                    <span style={{ ...css.num, color: theme.muted, fontWeight: 500 }}>{grupos.empty.length}</span>
                    <ChevronDown size={16} color={theme.muted} style={{
                      marginLeft: 'auto', transform: vaciasAbiertas ? 'rotate(180deg)' : 'none', transition: 'transform .32s cubic-bezier(.22,1,.36,1)',
                    }} />
                  </button>
                </td>
              </tr>
            )}
            {vaciasAbiertas && grupos.empty.map(filaVacia)}
          </tbody>
        </table>
      </div>
      {total === 0 && <p style={{ ...css.lbl, padding: 20 }}>{t('common.noData')}</p>}
    </div>
  )
}

/* ── Móvil: filas de 60 px; lo que no urge, plegado ── */
function MaintListMobile({ grupos, vehicleType, onEdit, recien }) {
  /* Si no hay nada vencido ni próximo, lo que está al día arranca
     abierto: una pantalla con dos grupos plegados no dice nada. */
  const nadaUrgente = !grupos.overdue.length && !grupos.warn.length
  const [abiertos, setAbiertos] = useState({ ok: nadaUrgente, empty: false })
  const alternar = id => setAbiertos(a => ({ ...a, [id]: !a[id] }))

  const fila = ({ mt, record, status, progress }) => {
    const q = quedaDe(record, status, progress)
    return (
      <m.button key={mt.id} type="button" onClick={() => onEdit(mt.id)}
        layout="position" transition={{ layout: { duration: 0.45, ease: MOTION.ease.inOut } }}
        className={recien === mt.id ? 'pm-flash' : undefined}
        style={{
        display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 60,
        padding: '10px 16px 10px 0', background: 'transparent', border: 'none',
        borderBottom: `1px solid ${theme.border}`, cursor: 'pointer', textAlign: 'left',
        fontFamily: 'inherit', color: theme.text,
      }}>
        <span style={{ width: 3, alignSelf: 'stretch', background: colorBarra(status), flexShrink: 0 }} />
        <MaintIcon id={mt.id} color={theme.muted} size={16} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', color: theme.white, fontWeight: 600, fontSize: 14.5 }}>{maintName(mt, vehicleType)}</span>
          <span style={{ display: 'block', ...css.num, fontSize: 12, color: theme.muted, marginTop: 2 }}>
            {record.last_km != null ? fmtNum(record.last_km) : '—'}{record.last_date ? ` · ${formatDate(record.last_date)}` : ''}
          </span>
        </span>
        <span style={{ textAlign: 'right', flexShrink: 0 }}>
          <span style={{ display: 'block', ...css.num, fontSize: 14, fontWeight: q.quiet ? 400 : 600, color: q.color }}>{q.main}</span>
          {q.sub && <span style={{ display: 'block', ...css.num, fontSize: 11.5, color: theme.muted, marginTop: 2 }}>{q.sub}</span>}
        </span>
      </m.button>
    )
  }

  const filaVacia = (mt) => (
    <button key={mt.id} type="button" onClick={() => onEdit(mt.id)} style={{
      display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 52,
      padding: '10px 16px 10px 15px', background: 'transparent', border: 'none',
      borderBottom: `1px solid ${theme.border}`, cursor: 'pointer', textAlign: 'left',
      fontFamily: 'inherit', color: theme.text,
    }}>
      <MaintIcon id={mt.id} color={theme.mutedLight} size={16} />
      <span style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 14.5 }}>{maintName(mt, vehicleType)}</span>
      {SIN_DATOS()}
    </button>
  )

  const plegable = (id, label, color, n, contenido) => (
    <div key={id}>
      <button type="button" onClick={() => alternar(id)} aria-expanded={abiertos[id]} style={{
        display: 'flex', alignItems: 'center', gap: 9, width: '100%', minHeight: 48,
        padding: '0 16px', background: 'transparent', border: 'none',
        borderBottom: `1px solid ${theme.border}`, cursor: 'pointer',
        fontFamily: 'inherit', fontSize: 14, fontWeight: 600, color: theme.white, textAlign: 'left',
      }}>
        <span style={{ width: 8, height: 8, borderRadius: 2, background: color, flexShrink: 0 }} />
        <span style={{ flex: 1 }}>{label} <span style={{ ...css.num, color: theme.muted, fontWeight: 500 }}>{n}</span></span>
        <ChevronDown size={16} color={theme.muted}
          style={{ transform: abiertos[id] ? 'rotate(180deg)' : 'none', transition: 'transform .32s cubic-bezier(.22,1,.36,1)' }} />
      </button>
      <Pliega abierto={abiertos[id]}>{contenido}</Pliega>
    </div>
  )

  return (
    <div style={{ ...css.card, padding: 0, overflow: 'hidden' }}>
      {['overdue', 'warn'].map(id => {
        const g = GRUPOS.find(x => x.id === id)
        return grupos[id].length > 0 && (
          <div key={id}>
            <GrupoTitulo label={g.label()} n={grupos[id].length} color={g.color()} mob />
            {grupos[id].map(fila)}
          </div>
        )
      })}
      {grupos.ok.length > 0 && plegable('ok', t('car.statOk'), theme.green, grupos.ok.length, grupos.ok.map(fila))}
      {grupos.empty.length > 0 && plegable('empty', t('maint.notLogged'), theme.rule, grupos.empty.length,
        grupos.empty.map(filaVacia))}
    </div>
  )
}

/* ── Las cifras de arriba ────────────────────────────────────────
   Lo que toca, los km, la ITV y lo gastado en 12 meses, en una
   tarjeta partida por filetes. «Lo que toca» es la pieza más
   urgente, y las que van a la par (aceite y filtro) se dicen
   juntas. Las cifras ruedan al abrir la ficha (M1). */
function Cifras({ grupos, car, itvRecords, maintenance, fuelLogs, jobs, mob }) {
  const vehicleType = car.vehicle_type
  const apuntados = [...grupos.overdue, ...grupos.warn, ...grupos.ok]
  const primero = apuntados.find(x => x.record.next_km > 0 || x.record.next_date) || null
  const aLaPar = primero
    ? apuntados.filter(x => x.status === primero.status
        && Number(x.record.next_km || 0) === Number(primero.record.next_km || 0)
        && (x.record.next_date || '') === (primero.record.next_date || ''))
    : []
  const q = primero ? quedaDe(primero.record, primero.status, primero.progress) : null

  const itv = itvRecords?.[0] || null
  const dias = diasHasta(itv?.expiry_date)

  /* Lo gastado en los últimos 365 días: taller, trabajos y combustible. */
  const hace = Date.now() - 365 * 86400000
  const dentro = f => f && new Date(f).getTime() >= hace
  const gasto = maintenance.reduce((n, x) => n + (dentro(x.last_date) ? +(x.cost || 0) : 0), 0)
    + jobs.reduce((n, x) => n + (dentro(x.date) ? +(x.cost || 0) : 0), 0)
    + fuelLogs.reduce((n, x) => n + (dentro(x.date) ? +(x.total_cost || 0) : 0), 0)

  const celda = { padding: mob ? '14px 16px' : '16px 20px', minWidth: 0 }
  const cifra = { ...css.num, fontSize: mob ? 21 : 27, fontWeight: 500, lineHeight: 1.15, marginTop: 4, color: theme.white, whiteSpace: 'nowrap' }
  /* La nota baja a otra línea en vez de cortarse: lo que se perdía
     era justo el dato («tocaba a …»). */
  const nota = { ...css.lbl, marginTop: 3, lineHeight: 1.35 }
  const sep = (i) => (mob
    ? { borderLeft: i % 2 ? `1px solid ${theme.border}` : 'none', borderTop: i > 1 ? `1px solid ${theme.border}` : 'none' }
    : { borderLeft: i ? `1px solid ${theme.border}` : 'none' })
  return (
    <div style={{ ...css.card, padding: 0, display: 'grid', gridTemplateColumns: mob ? 'repeat(2, minmax(0,1fr))' : 'repeat(4, minmax(0,1fr))', marginBottom: 12, overflow: 'hidden' }}>
      <div style={{ ...celda, ...sep(0) }}>
        <div style={css.lbl}>{t('car.nextUp')}</div>
        {q ? (
          <>
            <div style={{ ...cifra, fontWeight: 600, color: q.color }}><Roll text={q.main} /></div>
            <div style={nota}>{aLaPar.map(x => maintName(x.mt, vehicleType)).join(' · ')}{q.sub ? ` · ${q.sub}` : ''}</div>
          </>
        ) : <div style={{ ...nota, marginTop: 8 }}>{t('car.nextNone')}</div>}
      </div>
      <div style={{ ...celda, ...sep(1) }}>
        <div style={css.lbl}>{t('car.tabKm')}</div>
        <div style={cifra}><Roll text={fmtNum(car.current_km)} delay={0.08} /></div>
      </div>
      <div style={{ ...celda, ...sep(2) }}>
        <div style={css.lbl}>{t('itv.short')}</div>
        <div style={{ ...cifra, color: dias === null ? theme.mutedLight : dias < 0 ? theme.red : dias <= 30 ? theme.yellow : theme.white }}>
          {dias === null ? '—' : dias < 0 ? t('dash.itvExpired') : <Roll text={t('itv.days', { n: dias })} delay={0.16} />}
        </div>
        {itv?.expiry_date && <div style={nota}>{t('itv.expiresOn', { date: formatDate(itv.expiry_date) })}</div>}
      </div>
      <div style={{ ...celda, ...sep(3) }}>
        <div style={css.lbl}>{t('car.spend12')}</div>
        <div style={{ ...cifra, fontWeight: 600 }}><Roll text={fmtMoney(gasto, 0)} delay={0.24} /></div>
        <div style={nota}>{t('car.perMonthAvg', { n: fmtMoney(gasto / 12, 0) })}</div>
      </div>
    </div>
  )
}

/* ── La carretera ───────────────────────────────────────────────
   Una regla de kilómetros desde un poco antes de hoy hasta la
   última pieza que toca, con cada una en el km en que le toca. Lo
   vencido queda detrás de «hoy», en rojo y en una sola etiqueta;
   lo siguiente, en el color de los datos. Las etiquetas se reparten
   arriba y abajo, y la que no cabe se queda en punto. Responde de un
   vistazo a «¿qué me toca y cuándo?». */
const anchoTexto = txt => [...txt].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 12.5 : 6.7), 0)

function Carretera({ grupos, car, mob }) {
  /* El ancho real de la regla: las etiquetas se reparten midiendo en
     píxeles, no en tanto por ciento. */
  const [regla, setRegla] = useState(null)
  const [ancho, setAncho] = useState(mob ? 310 : 1000)
  useEffect(() => {
    if (!regla || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setAncho(e.contentRect.width) })
    ro.observe(regla)
    return () => ro.disconnect()
  }, [regla])

  const km = Number(car.current_km || 0)
  const items = [...grupos.overdue, ...grupos.warn, ...grupos.ok].filter(x => Number(x.record.next_km) > 0)
  if (!items.length) return null
  const nombre = x => maintName(x.mt, car.vehicle_type)
  const atras = items.filter(x => Number(x.record.next_km) <= km)
  const delante = []
  items.filter(x => Number(x.record.next_km) > km)
    .sort((a, b) => a.record.next_km - b.record.next_km)
    .forEach(x => {
      const k = Number(x.record.next_km)
      const g = delante.find(d => d.km === k)
      if (g) g.nombres.push(nombre(x)); else delante.push({ km: k, nombres: [nombre(x)] })
    })

  const desde = atras.length ? Math.min(...atras.map(x => Number(x.record.next_km))) : km
  const hasta = delante.length ? delante[delante.length - 1].km : km + 5000
  const tramo = Math.max(hasta - desde, 5000)
  /* Si hay algo atrás, más margen a la izquierda para su etiqueta. */
  const K0 = desde - tramo * (atras.length && !mob ? 0.2 : 0.1), K1 = hasta + tramo * 0.06
  const px = k => ((k - K0) / (K1 - K0)) * ancho

  /* Marcas de la regla: un paso redondo, y solo las que caben enteras. */
  const paso = [1000, 2000, 5000, 10000, 20000, 25000, 50000, 100000].find(p => (K1 - K0) / p <= (mob ? 3 : 6)) || 100000
  const marcas = []
  for (let k = Math.ceil(K0 / paso) * paso; k <= K1; k += paso) if (px(k) > 26 && px(k) < ancho - 26) marcas.push(k)

  /* Cada etiqueta busca sitio: arriba o abajo, hacia la derecha o
     hacia la izquierda de su punto, y en su versión larga o en la
     corta. Nunca se sale de la tarjeta ni pisa a otra; la que no
     cabe de ninguna manera se queda en punto. */
  const hoy = px(km)
  const ocupado = { arriba: [[hoy - 4, hoy - 3]], abajo: [] }
  const etiquetas = []
  const colocar = (key, x, textos, color, { lados = ['arriba', 'abajo'], izq = false, fuerte = false } = {}) => {
    for (const texto of textos) {
      const w = anchoTexto(texto)
      for (const lado of lados) {
        const der = lado === 'arriba' && x >= hoy ? Math.max(x - 2, hoy + 8) : x - 2
        const sitios = [der, x + 6 - w]
        for (const x0 of izq ? sitios.reverse() : sitios) {
          if (x0 < -2 || x0 + w > ancho + 2) continue
          if (ocupado[lado].some(([a, b]) => x0 < b + 10 && x0 + w > a - 10)) continue
          ocupado[lado].push([x0, x0 + w])
          etiquetas.push({ key, x0, lado, texto, color, fuerte })
          return
        }
      }
    }
  }
  const corto = n => n[0] + (n.length > 1 ? ` +${n.length - 1}` : '')
  if (atras.length) {
    const n = atras.map(nombre)
    const x = px(Math.max(...atras.map(a => Number(a.record.next_km))))
    colocar('atras', x, [n.join(' · '), corto(n), n.length].map(names => t('car.roadBehind', { names })), theme.red, { lados: ['abajo'], izq: true })
  }
  const [siguiente, ...resto] = delante
  if (siguiente) {
    const falta = ` · ${fmtNum(siguiente.km - km)} ${t('common.km')}`
    colocar('sig', px(siguiente.km), [siguiente.nombres.join(' · ') + falta, corto(siguiente.nombres) + falta, corto(siguiente.nombres)], theme.data, { fuerte: true })
  }
  /* La última antes que las de en medio: es la que dice hasta dónde
     llega la regla. */
  const turnos = resto.length > 1 ? [resto[resto.length - 1], ...resto.slice(0, -1)] : resto
  turnos.forEach((d, i) => colocar(d.km, px(d.km), [d.nombres.join(' · '), corto(d.nombres)], theme.muted,
    { lados: i % 2 ? ['abajo', 'arriba'] : ['arriba', 'abajo'] }))

  const puntos = [
    ...atras.map((x, i) => ({ key: 'a' + i, km: Number(x.record.next_km), color: theme.red })),
    ...delante.map((d, i) => ({ key: d.km, km: d.km, color: i === 0 ? theme.data : theme.white })),
  ]
  const Y = 66
  return (
    <div style={{ ...css.card, padding: mob ? '14px 16px 6px' : '18px 20px 8px', marginBottom: 12 }}>
      <h3 style={css.h3}>{t('car.road')}</h3>
      <div style={{ ...css.lbl, marginTop: 2 }}>{t('car.roadSub')}</div>
      <div ref={setRegla} style={{ position: 'relative', height: 132, marginTop: 6 }} aria-hidden="true">
        <div style={{ position: 'absolute', left: 0, right: 0, top: Y, height: 1, background: theme.rule }} />
        {marcas.map(k => (
          <div key={k} style={{ position: 'absolute', left: px(k), top: Y, width: 1, height: 6, background: theme.rule }}>
            <span style={{ ...css.num, position: 'absolute', top: 44, left: -40, width: 80, textAlign: 'center', fontSize: 11.5, color: theme.mutedLight }}>{fmtNum(k)}</span>
          </div>
        ))}
        <m.div initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.6, ease: MOTION.ease.expo }}
          style={{ position: 'absolute', left: hoy, top: 20, height: 57, width: 2, borderRadius: 1, background: theme.data, transformOrigin: 'bottom' }}>
          <b style={{ ...css.num, position: 'absolute', top: -18, whiteSpace: 'nowrap', fontSize: 12, fontWeight: 500, color: theme.data,
            ...(hoy > ancho * 0.6 ? { right: 6 } : { left: 6 }) }}>
            {t('car.roadToday', { km: fmtNum(km) })}
          </b>
        </m.div>
        {puntos.map((p, i) => (
          <m.div key={p.key} initial={{ scale: 0 }} animate={{ scale: 1 }}
            transition={{ duration: 0.45, delay: 0.2 + i * 0.05, ease: MOTION.ease.expo }}
            style={{ position: 'absolute', left: px(p.km) - 4, top: Y - 4, width: 9, height: 9, borderRadius: '50%', background: p.color }} />
        ))}
        {etiquetas.map(e => (
          <span key={e.key} style={{
            position: 'absolute', left: e.x0, top: e.lado === 'arriba' ? Y - 26 : Y + 12, whiteSpace: 'nowrap',
            fontSize: 12, lineHeight: '17px', color: e.color, fontWeight: e.fuerte ? 500 : 400,
          }}>{e.texto}</span>
        ))}
      </div>
    </div>
  )
}

/* ── Modals ── */
function KmLogModal({ open, onClose, onSave, carKm }) {
  const [km, setKm] = useState(carKm || 0)
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const handleSave = async () => { setSaving(true); try { await onSave({ km, date, notes }) } finally { setSaving(false) } }
  return (
    <Modal open={open} onClose={onClose} title={t('car.logKmTitle')}>
      <Field label={t('car.tabKm')}><NumInput value={km} onChange={e => setKm(+e.target.value)} /></Field>
      <Field label={t('common.date')}><DateInput value={date} onChange={e => setDate(e.target.value)} /></Field>
      <Field label={t('common.notes')}><input style={css.input} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('common.optional')} /></Field>
      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 8, gap: 8 }}>
        <button onClick={onClose} style={css.btnOutline}>{t('common.cancel')}</button>
        <button onClick={handleSave} disabled={saving} style={css.btn()}><Save size={14} /> {saving ? t('common.saving') : t('common.save')}</button>
      </div>
    </Modal>
  )
}

/* Elegir qué se ha cambiado: los dos lados o uno solo. Lo elegido
   se marca con el acento, como todo lo elegido en la aplicación. */
function ScopePicker({ value, onChange }) {   // value null = ninguno
  const opciones = [
    { id: 'ambos', label: t('side.both') },
    { id: 'izq', label: sideLabel('izq') },
    { id: 'der', label: sideLabel('der') },
  ]
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
      {opciones.map(o => {
        const activo = o.id === value
        return (
          <button key={o.id} type="button" onClick={() => onChange(o.id)} style={{
            ...css.btn(activo ? theme.accent : theme.bg, activo ? theme.accentInk : theme.muted),
            flex: 1, justifyContent: 'center',
            border: `1px solid ${activo ? theme.accent : theme.border}`,
            padding: '10px 6px',
          }}>{o.label}</button>
        )
      })}
    </div>
  )
}

/* ─────────────────────────────────────────────────────────────
   El formulario de un mantenimiento

   Si la pieza va por eje y el vehículo es un coche, primero se dice
   qué lado se ha cambiado y después se rellena una sola vez: el km,
   la fecha, el coste y el taller. «Los dos» apunta lo mismo en los
   dos lados; un lado solo deja el otro como estaba.

   El próximo se calcula desde el lado que peor queda DESPUÉS del
   cambio: si cambias el izquierdo y el derecho sigue siendo el
   viejo, el aviso lo tiene que seguir mandando el derecho.
   ───────────────────────────────────────────────────────────── */
/* Se exporta solo para poder probarlo: que abrir esta ficha y
   guardar sin elegir lado NO toque los lados es la clase de fallo
   que hay que dejar clavada con un test. */
export function MaintModal({ open, onClose, onSave, onDelete, typeId, existing, currentKm, vehicleType, workshops = [], parts = [], onOpenPart }) {
  const confirmar = useConfirm()
  const mtype = MAINT_TYPES.find(x => x.id === typeId)
  const porLados = hasSides(mtype, vehicleType)
  const defKm = maintDefKm(mtype, vehicleType)
  const defMeses = maintDefMonths(mtype, vehicleType)

  /* Lo que ya hay guardado de cada lado: de aquí se parte, y solo se
     pisa el lado que diga el usuario. */
  const guardados = {
    izq: existing?.last_km_izq != null ? { km: existing.last_km_izq, date: existing.last_date_izq || '' } : null,
    der: existing?.last_km_der != null ? { km: existing.last_km_der, date: existing.last_date_der || '' } : null,
  }

  /* Si el eje ya tiene lados apuntados, se entra SIN ningún lado
     elegido. Abrir la ficha para enlazar un recambio o corregir el
     coste no puede reescribir los dos lados con la misma fecha:
     eso borraba el lado que se había cambiado aparte. Con los datos
     en blanco sí se arranca en «los dos», que es lo normal cuando
     se apunta por primera vez. */
  const yaTieneLados = porLados && hasSideData(existing)
  const [scope, setScope] = useState(yaTieneLados ? null : 'ambos')
  const [form, setForm] = useState({
    last_km: existing?.last_km ?? currentKm,
    last_date: existing?.last_date || '',
    next_km: existing?.next_km ?? (defKm ? currentKm + defKm : 0),
    next_date: existing?.next_date || '',
    cost: existing?.cost ?? 0,
    notes: existing?.notes || '',
    workshop_id: existing?.workshop_id || null,
    part_id: existing?.part_id || null,
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  /* Los lados tal como quedarían con lo que hay escrito ahora. Sin
     lado elegido, los de antes: no se toca ninguno. */
  const ladosCon = (km, date, cual) => {
    const par = { km, date }
    if (!porLados) return { izq: par, der: null }
    if (!cual) return { ...guardados }
    return cual === 'ambos' ? { izq: par, der: par } : { ...guardados, [cual]: par }
  }

  const recalcular = (km, date, cual = scope) => {
    const lados = ladosCon(km, date, cual)
    const peor = worstOf([lados.izq, lados.der]) || { km, date }
    const siguiente = nextFrom(peor.km, peor.date, mtype, vehicleType)
    setForm(f => ({
      ...f, last_km: km, last_date: date,
      next_km: siguiente.next_km,
      next_date: siguiente.next_date || f.next_date,
    }))
  }

  /* Al cambiar de lado se traen los datos de ese lado, para no
     tener que volver a escribirlos. */
  const elegirScope = (cual) => {
    setScope(cual)
    const g = cual === 'ambos' ? worstOf([guardados.izq, guardados.der]) : guardados[cual]
    recalcular(g ? g.km : form.last_km, g ? g.date : form.last_date, cual)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const lados = ladosCon(form.last_km, form.last_date, scope)
      const peor = worstOf([lados.izq, lados.der]) || { km: form.last_km, date: form.last_date }
      await onSave({
        ...form,
        last_km: peor.km, last_date: peor.date || null,
        last_km_izq: porLados ? (lados.izq?.km ?? null) : null,
        last_date_izq: porLados ? (lados.izq?.date || null) : null,
        last_km_der: porLados ? (lados.der?.km ?? null) : null,
        last_date_der: porLados ? (lados.der?.date || null) : null,
      })
    } finally { setSaving(false) }
  }

  const recambio = parts.find(x => x.id === form.part_id) || null
  const hayGuardado = porLados && (guardados.izq || guardados.der)

  return (
    <Modal open={open} onClose={onClose} title={
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
        <MaintIcon id={typeId} size={17} />{maintName(mtype, vehicleType) || t('common.maintenance')}
      </span>
    }>
      <p style={{ ...css.subtitle, marginBottom: 16 }}>
        {t('car.interval')}: {defKm ? `${fmtNum(defKm)} km` : '—'}{defMeses ? t('car.everyMonths', { n: defMeses }) : ''}
      </p>

      {porLados && (
        <>
          <Field label={t('side.whatChanged')}>
            <ScopePicker value={scope} onChange={elegirScope} />
          </Field>
          {hayGuardado && (
            <div style={{ border: `1px solid ${theme.border}`, padding: '10px 12px', marginBottom: 14 }}>
              <span style={{ ...css.lbl, display: 'block', marginBottom: 6 }}>{t('car.lastLabel')}</span>
              <SideLines record={existing} color={colorEstado(getMaintStatus(existing, currentKm))} />
            </div>
          )}
          <p style={{ ...css.lbl, color: theme.mutedLight, marginTop: -6, marginBottom: 14, letterSpacing: 0, textTransform: 'none', fontSize: 10.5 }}>
            {scope ? t('side.hint') : t('side.untouched')}
          </p>
        </>
      )}

      <ResponsiveGrid2>
        {/* Sin lado elegido no hay cambio que apuntar, así que los
            dos campos del último cambio se quedan quietos. */}
        <Field label={t('car.lastChange')}>
          <NumInput value={form.last_km} disabled={porLados && !scope}
            style={porLados && !scope ? { opacity: 0.45 } : null}
            onChange={e => recalcular(+e.target.value, form.last_date)} />
        </Field>
        <Field label={t('car.lastChangeDate')}>
          <DateInput value={form.last_date} disabled={porLados && !scope}
            style={porLados && !scope ? { opacity: 0.45 } : null}
            onChange={e => recalcular(form.last_km, e.target.value)} />
        </Field>
        <Field label={t('car.nextChange')}><NumInput value={form.next_km} onChange={e => set('next_km', +e.target.value)} /></Field>
        <Field label={t('car.nextChangeDate')}><DateInput value={form.next_date} onChange={e => set('next_date', e.target.value)} /></Field>
      </ResponsiveGrid2>
      <ResponsiveGrid2>
        <Field label={t('car.costEur')}><NumInput decimal value={form.cost} onChange={e => set('cost', +e.target.value)} /></Field>
        {/* Quién lo hizo. Es lo que permite luego sumar el gasto por
            taller; en blanco significa «no consta», no «ninguno». */}
        <Field label={t('car.workshop')}>
          <select style={css.select} value={form.workshop_id || ''}
            onChange={e => set('workshop_id', e.target.value || null)}>
            <option value="">{t('car.noWorkshop')}</option>
            {workshops.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Field>
      </ResponsiveGrid2>

      {/* El recambio que lleva esta pieza. Va en el eje, no en el
          lado: delante y detrás pueden ser medidas distintas. */}
      <Field label={t('part.linked')}>
        {parts.length === 0 ? (
          <p style={{ ...css.lbl, color: theme.mutedLight, textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>
            {t('part.noneToLink')}
          </p>
        ) : (
          <>
            <select style={css.select} value={form.part_id || ''}
              onChange={e => set('part_id', e.target.value || null)}>
              <option value="">{t('part.none')}</option>
              {parts.map(x => <option key={x.id} value={x.id}>{x.reference ? `${x.name} — ${x.reference}` : x.name}</option>)}
            </select>
            {recambio && (
              <div style={{ marginTop: 8 }}>
                <PartChip part={recambio} onClick={onOpenPart} />
              </div>
            )}
          </>
        )}
      </Field>

      <Field label={t('common.notes')}>
        <input style={css.input} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder={t('car.maintNotesPh')} />
      </Field>
      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 8, gap: 8 }}>
        {/* La papelera vivía en cada fila de la lista, al lado del
            lápiz: un toque mal dado y se iba lo apuntado. Ahora está
            aquí dentro, y pregunta. */}
        {existing && onDelete && (
          <button type="button" style={{ ...css.btnOutline, color: theme.red, marginRight: 'auto' }}
            onClick={async () => {
              if (!await confirmar(t('maint.deleteConfirm', { name: maintName(mtype, vehicleType) }))) return
              await onDelete()
            }}>
            <Trash2 size={13} /> {t('common.delete')}
          </button>
        )}
        <button onClick={onClose} style={css.btnOutline}>{t('common.cancel')}</button>
        <button onClick={handleSave} disabled={saving} style={css.btn()}><Save size={14} /> {saving ? t('common.saving') : t('common.save')}</button>
      </div>
    </Modal>
  )
}

function CarEditModal({ open, onClose, onSave, car }) {
  const [form, setForm] = useState({ ...car })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = async () => { setSaving(true); try { await onSave(form) } finally { setSaving(false) } }
  return (
    <Modal open={open} onClose={onClose} title={t('car.editVehicle')}>
      <Field label={t('dash.type')}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
          {VEHICLE_TYPES.map(v => (
            <button key={v.value} onClick={() => set('vehicle_type', v.value)} type="button" style={{
              ...css.btn(form.vehicle_type === v.value ? theme.accent : theme.bg, form.vehicle_type === v.value ? theme.accentInk : theme.muted),
              flex: 1, justifyContent: 'center', border: `1px solid ${form.vehicle_type === v.value ? theme.accent : theme.border}`,
              fontSize: 14, padding: '10px 8px',
            }}>{v.emoji} {v.label}</button>
          ))}
        </div>
      </Field>
      <ResponsiveGrid2>
        <Field label={t('common.plate')}><input style={css.input} value={form.plate} onChange={e => set('plate', e.target.value)} /></Field>
        <Field label={t('dash.brand')}><input style={css.input} value={form.brand} onChange={e => set('brand', e.target.value)} /></Field>
        <Field label={t('dash.model')}><input style={css.input} value={form.model} onChange={e => set('model', e.target.value)} /></Field>
        <Field label={t('dash.year')}><NumInput value={form.year} onChange={e => set('year', +e.target.value)} /></Field>
        <Field label={t('dash.transmission')}>
          <select style={css.select} value={form.transmission} onChange={e => set('transmission', e.target.value)}>
            {TRANS_TYPES.map(v => <option key={v} value={v}>{transLabel(v)}</option>)}
          </select>
        </Field>
        <Field label={t('dash.fuel')}>
          <select style={css.select} value={form.fuel} onChange={e => set('fuel', e.target.value)}>
            {FUEL_TYPES.map(v => <option key={v} value={v}>{fuelLabel(v)}</option>)}
          </select>
        </Field>
      </ResponsiveGrid2>
      <Field label={t('common.notes')}><input style={css.input} value={form.notes || ''} onChange={e => set('notes', e.target.value)} /></Field>
      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 8, gap: 8 }}>
        <button onClick={onClose} style={css.btnOutline}>{t('common.cancel')}</button>
        <button onClick={handleSave} disabled={saving} style={css.btn()}><Save size={14} /> {saving ? t('common.saving') : t('common.save')}</button>
      </div>
    </Modal>
  )
}

/* El mismo formulario crea y edita: con `initial` arranca con los
   datos del recambio. Cambiar el nombre o el enlace no rompe nada,
   porque los mantenimientos y trabajos lo enlazan por id. */
export function PartFormModal({ open, onClose, onSave, initial = null }) {
  const vacio = { name: '', reference: '', url: '' }
  const [form, setForm] = useState(initial
    ? { name: initial.name || '', reference: initial.reference || '', url: initial.url || '' }
    : vacio)
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try { await onSave(form); if (!initial) setForm(vacio) } finally { setSaving(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={initial ? t('part.editTitle') : t('car.addPartTitle')}>
      <Field label={t('common.name')}><input style={css.input} value={form.name} onChange={e => set('name', e.target.value)} placeholder={t('car.partNamePh')} /></Field>
      <Field label={t('common.reference')}><input style={{ ...css.input, ...css.num }} value={form.reference} onChange={e => set('reference', e.target.value)} placeholder={t('car.partRefPh')} /></Field>
      <Field label={t('car.linkOptional')}><input style={css.input} value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://..." /></Field>
      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 8, gap: 8 }}>
        <button onClick={onClose} style={css.btnOutline}>{t('common.cancel')}</button>
        <button onClick={handleSave} disabled={saving} style={css.btn()}><Save size={14} /> {saving ? t('common.saving') : t('common.save')}</button>
      </div>
    </Modal>
  )
}

/* En qué mantenimientos y en qué trabajos se está usando un
   recambio. Sirve para no borrar por error el que lleva puesto el
   coche y para llegar de un lado al otro. */
function usoDe(partId, maintenance = [], jobs = [], vehicleType) {
  const nombres = []
  maintenance.filter(m => m.part_id === partId).forEach(m => {
    const mt = MAINT_TYPES.find(x => x.id === m.type_id)
    nombres.push(mt ? maintName(mt, vehicleType) : m.type_id)
  })
  jobs.filter(j => j.part_id === partId).forEach(j => nombres.push(j.name))
  return nombres
}

/* ── Ficha de un recambio ── */
function PartDetailModal({ open, onClose, part, usos = [], onEdit }) {
  if (!part) return null
  return (
    <Modal open={open} onClose={onClose} title={t('part.detail')}>
      <h3 style={{ ...css.h3, marginBottom: 10 }}>{part.name}</h3>

      {part.reference && (
        <div style={{ marginBottom: 12 }}>
          <span style={{ ...css.lbl, display: 'block', marginBottom: 5 }}>{t('common.reference')}</span>
          <span style={{ ...css.num, fontSize: 14, color: theme.white }}>{part.reference}</span>
        </div>
      )}

      {part.url && (
        <div style={{ marginBottom: 12 }}>
          <span style={{ ...css.lbl, display: 'block', marginBottom: 5 }}>{t('common.link')}</span>
          <a href={part.url} target="_blank" rel="noopener noreferrer"
            style={{ color: theme.accent, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ExternalLink size={12} /> {t('common.openLink')}
          </a>
        </div>
      )}

      <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 12, marginTop: 4 }}>
        <span style={{ ...css.lbl, display: 'block', marginBottom: 6 }}>{t('part.usedIn')}</span>
        {usos.length === 0 ? (
          <span style={{ fontSize: 12.5, color: theme.mutedLight }}>{t('part.usedNowhere')}</span>
        ) : (
          <div style={{ display: 'grid', gap: 4 }}>
            {usos.map((nombre, i) => (
              <span key={i} style={{ fontSize: 13, color: theme.text, borderLeft: `3px solid ${theme.accent}`, paddingLeft: 8 }}>
                {nombre}
              </span>
            ))}
          </div>
        )}
      </div>

      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 16, gap: 8 }}>
        {onEdit && (
          <button onClick={() => onEdit(part)} style={css.btnOutline}><Edit2 size={13} /> {t('common.edit')}</button>
        )}
        <button onClick={onClose} style={css.btnOutline}>{t('common.close')}</button>
      </div>
    </Modal>
  )
}

/* ── Trabajos libres ── */
function JobFormModal({ open, onClose, onSave, initial, carKm, workshops = [], parts = [] }) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    date: initial?.date || today,
    km: initial?.km ?? carKm ?? 0,
    cost: initial?.cost ?? 0,
    workshop_id: initial?.workshop_id || null,
    part_id: initial?.part_id || null,
    notes: initial?.notes || '',
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try { await onSave(form) } finally { setSaving(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={initial ? t('job.edit') : t('job.new')}>
      <p style={{ ...css.subtitle, marginBottom: 16 }}>{t('job.hint')}</p>
      <Field label={t('job.one')}>
        <input style={css.input} value={form.name} onChange={e => set('name', e.target.value)} placeholder={t('job.namePh')} />
      </Field>
      <ResponsiveGrid2>
        <Field label={t('common.date')}><DateInput value={form.date} onChange={e => set('date', e.target.value)} /></Field>
        <Field label={t('car.tabKm')}><NumInput value={form.km} onChange={e => set('km', +e.target.value)} /></Field>
        <Field label={t('car.costEur')}><NumInput decimal value={form.cost} onChange={e => set('cost', +e.target.value)} /></Field>
        <Field label={t('car.workshop')}>
          <select style={css.select} value={form.workshop_id || ''} onChange={e => set('workshop_id', e.target.value || null)}>
            <option value="">{t('car.noWorkshop')}</option>
            {workshops.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Field>
      </ResponsiveGrid2>
      <Field label={t('part.linked')}>
        {parts.length === 0 ? (
          <p style={{ ...css.lbl, color: theme.mutedLight, textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>
            {t('part.noneToLink')}
          </p>
        ) : (
          <select style={css.select} value={form.part_id || ''} onChange={e => set('part_id', e.target.value || null)}>
            <option value="">{t('part.none')}</option>
            {parts.map(x => <option key={x.id} value={x.id}>{x.reference ? `${x.name} — ${x.reference}` : x.name}</option>)}
          </select>
        )}
      </Field>
      <Field label={t('common.notes')}>
        <input style={css.input} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder={t('common.optional')} />
      </Field>
      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 8, gap: 8 }}>
        <button onClick={onClose} style={css.btnOutline}>{t('common.cancel')}</button>
        <button onClick={handleSave} disabled={saving} style={css.btn()}><Save size={14} /> {saving ? t('common.saving') : t('common.save')}</button>
      </div>
    </Modal>
  )
}

/* Lo que no está en la lista: una rótula, una soldadura, un pulido.
   Aquí no hay próximo ni aviso —es un cuaderno— pero el coste entra
   en los gastos y en lo gastado por taller como cualquier otro. */
function JobsTab({ jobs, workshops, parts, carKm, isMobile, onSave, onDelete, onOpenPart }) {
  const [editando, setEditando] = useState(null)   // 'nuevo' | el trabajo | null
  const total = jobs.reduce((n, j) => n + +(j.cost || 0), 0)
  const nombreTaller = (id) => workshops.find(w => w.id === id)?.name || null

  return (
    <>
      <div style={{ ...css.card, padding: 0, overflow: 'hidden' }}>
        <div style={{ ...css.flexBetween, padding: isMobile ? '12px 14px' : '16px 20px', borderBottom: `1px solid ${theme.border}` }}>
          <div>
            <h3 style={css.h3}><Hammer size={15} style={{ marginRight: 6 }} />{t('job.tab')}</h3>
            {jobs.length > 0 && (
              <span style={{ ...css.subtitle, display: 'block' }}>
                {jobs.length === 1 ? t('job.countOne') : t('job.count', { n: jobs.length })} · {fmtMoney(total)}
              </span>
            )}
          </div>
          <button onClick={() => setEditando('nuevo')} style={css.btnSm(theme.accent, theme.accentInk)}>
            <Plus size={12} /> {t('common.add')}
          </button>
        </div>

        {jobs.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center' }}>
            <Hammer size={32} color={theme.mutedLight} style={{ marginBottom: 8 }} />
            <p style={css.lbl}>{t('job.empty')}</p>
            <button onClick={() => setEditando('nuevo')} style={{ ...css.btn(), marginTop: 12 }}>
              <Plus size={14} /> {t('job.add')}
            </button>
          </div>
        ) : isMobile ? (
          <div style={{ padding: 10 }}>
            {jobs.map(j => {
              const recambio = parts.find(x => x.id === j.part_id)
              return (
                <div key={j.id} style={{ padding: '10px 4px', borderBottom: `1px solid ${theme.border}` }}>
                  <div style={{ ...css.flexBetween, gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{j.name}</div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 4, alignItems: 'baseline', flexWrap: 'wrap' }}>
                        <span style={{ ...css.num, fontSize: 11.5, color: theme.mutedLight }}>{formatDate(j.date)}</span>
                        <span style={{ ...css.num, fontSize: 11.5, color: theme.mutedLight }}>{fmtNum(j.km)} {t('common.km')}</span>
                        <span style={{ ...css.num, fontSize: 12.5, color: theme.white }}>{fmtMoney(j.cost)}</span>
                      </div>
                      {nombreTaller(j.workshop_id) && (
                        <div style={{ fontSize: 12, color: theme.muted, marginTop: 3 }}>{nombreTaller(j.workshop_id)}</div>
                      )}
                      {j.notes && <div style={{ fontSize: 12, color: theme.muted, marginTop: 3 }}>{j.notes}</div>}
                      {recambio && <div style={{ marginTop: 6 }}><PartChip part={recambio} onClick={onOpenPart} /></div>}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <button onClick={() => setEditando(j)} style={css.btnSm(theme.accentSoft, theme.accent)}><Edit2 size={12} /></button>
                      <button onClick={() => onDelete(j.id)} style={css.btnSm(theme.redSoft, theme.red)}><Trash2 size={12} /></button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {[t('job.one'), t('common.date'), t('car.tabKm'), t('common.cost'), t('car.workshop'), t('part.linked'), ''].map((h, i) => (
                    <th key={i} style={css.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {jobs.map(j => {
                  const recambio = parts.find(x => x.id === j.part_id)
                  return (
                    <tr key={j.id}
                      onMouseEnter={e => e.currentTarget.style.background = theme.cardHover}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ ...css.td, fontWeight: 600 }}>
                        {j.name}
                        {j.notes && <div style={{ fontSize: 11.5, color: theme.mutedLight, fontWeight: 400, marginTop: 2 }}>{j.notes}</div>}
                      </td>
                      <td style={{ ...css.td, ...css.num, color: theme.muted }}>{formatDate(j.date)}</td>
                      <td style={{ ...css.td, ...css.num, color: theme.muted }}>{fmtNum(j.km)}</td>
                      <td style={{ ...css.td, ...css.num, color: theme.white }}>{fmtMoney(j.cost)}</td>
                      <td style={{ ...css.td, color: theme.muted }}>{nombreTaller(j.workshop_id) || '—'}</td>
                      <td style={css.td}>{recambio ? <PartChip part={recambio} onClick={onOpenPart} /> : '—'}</td>
                      <td style={css.td}>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button onClick={() => setEditando(j)} style={css.btnSm(theme.accentSoft, theme.accent)}><Edit2 size={12} /></button>
                          <button onClick={() => onDelete(j.id)} style={css.btnSm(theme.redSoft, theme.red)}><Trash2 size={12} /></button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editando && (
        <JobFormModal
          open={!!editando}
          initial={editando === 'nuevo' ? null : editando}
          carKm={carKm}
          workshops={workshops}
          parts={parts}
          onClose={() => setEditando(null)}
          onSave={async (form) => {
            await onSave(form, editando === 'nuevo' ? null : editando.id)
            setEditando(null)
          }}
        />
      )}
    </>
  )
}

/* ── Parts Tab ── */
function PartsTab({ carId, parts, maintenance = [], jobs = [], vehicleType, onAdd, onEdit, onDelete, onOpenPart, isMobile }) {
  const [showAdd, setShowAdd] = useState(false)
  const blue = theme.accent, blueSoft = theme.accentSoft
  return (
    <>
      <div style={{ ...css.card, padding: 0, overflow: 'hidden' }}>
        <div style={{ ...css.flexBetween, padding: isMobile ? '12px 14px' : '16px 20px', borderBottom: `1px solid ${theme.border}` }}>
          <h3 style={css.h3}><Package size={15} style={{ marginRight: 6 }} />{t('car.tabParts')}</h3>
          <button onClick={() => setShowAdd(true)} style={css.btnSm(theme.accent, theme.accentInk)}><Plus size={12} /> {t('common.add')}</button>
        </div>
        {parts.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center' }}>
            <Package size={32} color={theme.mutedLight} style={{ marginBottom: 8 }} />
            <p style={css.lbl}>{t('car.noParts')}</p>
            <button onClick={() => setShowAdd(true)} style={{ ...css.btn(), marginTop: 12 }}><Plus size={14} /> {t('car.addPart')}</button>
          </div>
        ) : isMobile ? (
          /* Mobile: card list */
          <div style={{ padding: 10 }}>
            {parts.map(p => {
              const usos = usoDe(p.id, maintenance, jobs, vehicleType)
              return (
                <div key={p.id} onClick={() => onOpenPart?.(p)}
                  style={{ padding: '10px 4px', borderBottom: `1px solid ${theme.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                      {p.reference && <span style={css.badge(blueSoft, blue)}>{p.reference}</span>}
                      {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ color: blue, fontSize: 12, display: 'flex', alignItems: 'center', gap: 3 }}><ExternalLink size={11} /> {t('common.link')}</a>}
                    </div>
                    {usos.length > 0 && (
                      <div style={{ ...css.lbl, marginTop: 5, textTransform: 'none', letterSpacing: 0, fontSize: 11, color: theme.muted }}>
                        {t('part.usedIn')}: {usos.join(' · ')}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button onClick={e => { e.stopPropagation(); onEdit(p) }} style={css.btnSm(theme.accentSoft, theme.accent)} aria-label={t('part.editTitle')}><Edit2 size={12} /></button>
                    <button onClick={e => { e.stopPropagation(); onDelete(p.id) }} style={css.btnSm(theme.redSoft, theme.red)}><Trash2 size={12} /></button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          /* Desktop: table */
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${theme.border}` }}>
                <th style={css.th}>{t('common.name')}</th><th style={css.th}>{t('common.reference')}</th><th style={css.th}>{t('part.usedIn')}</th><th style={css.th}>{t('common.link')}</th><th style={{ ...css.th, width: 84 }}></th>
              </tr>
            </thead>
            <tbody>
              {parts.map(p => {
                const usos = usoDe(p.id, maintenance, jobs, vehicleType)
                return (
                  <tr key={p.id} style={{ borderBottom: `1px solid ${theme.border}`, cursor: 'pointer' }}
                    onClick={() => onOpenPart?.(p)}
                    onMouseEnter={e => e.currentTarget.style.background = theme.cardHover}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ ...css.td, fontWeight: 600 }}>{p.name}</td>
                    <td style={css.td}>{p.reference ? <span style={css.badge(blueSoft, blue)}>{p.reference}</span> : <span style={{ color: theme.mutedLight, fontSize: 12 }}>—</span>}</td>
                    <td style={{ ...css.td, color: theme.muted, fontSize: 12 }}>{usos.length ? usos.join(' · ') : '—'}</td>
                    <td style={css.td}>{p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ color: blue, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}><ExternalLink size={12} /> {t('common.openLink')}</a> : <span style={{ color: theme.mutedLight, fontSize: 12 }}>—</span>}</td>
                    <td style={css.td}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button onClick={e => { e.stopPropagation(); onEdit(p) }} style={css.btnSm(theme.accentSoft, theme.accent)} aria-label={t('part.editTitle')}><Edit2 size={12} /></button>
                        <button onClick={e => { e.stopPropagation(); onDelete(p.id) }} style={css.btnSm(theme.redSoft, theme.red)}><Trash2 size={12} /></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <PartFormModal open={showAdd} onClose={() => setShowAdd(false)} onSave={async (form) => { await onAdd(form); setShowAdd(false) }} />
    </>
  )
}

/* ── Main CarDetail ── */
export default function CarDetail({ car: initialCar, onBack, onCarUpdated, onToast }) {
  useLang()
  const mob = useIsMobile()
  const [car, setCar] = useState(initialCar)
  const [maintenance, setMaintenance] = useState([])
  const [kmLogs, setKmLogs] = useState([])
  const [parts, setParts] = useState([])
  const [fuelLogs, setFuelLogs] = useState([])
  const [itvRecords, setItvRecords] = useState([])
  const [todos, setTodos] = useState([])
  const [jobs, setJobs] = useState([])
  const [workshops, setWorkshops] = useState([])
  const [partDetail, setPartDetail] = useState(null)
  const [partEdit, setPartEdit] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showKmModal, setShowKmModal] = useState(false)
  const [editMaintType, setEditMaintType] = useState(null)
  const [showEditCar, setShowEditCar] = useState(false)
  const [showExportMenu, setShowExportMenu] = useState(false)
  const [activeTab, setActiveTab] = useState('maint')
  /* La pieza recién guardada: lleva un destello un momento (M6). */
  const [recien, setRecien] = useState(null)
  /* Hacia qué lado se cambia de pestaña, para que el contenido entre
     desde ese lado (M3). */
  const tabPrevia = useRef(0)

  const loadData = async () => {
    try {
      const [maint, logs, carParts, fuel, itv, todoList, wsh, jobList] = await Promise.all([getMaintenanceRecords(car.id), getKmLogs(car.id), getCarParts(car.id), getFuelLogs(car.id), getItvRecords(car.id), getVehicleTodos(car.id), getWorkshops(), getCustomJobs(car.id)])
      setMaintenance(maint); setKmLogs(logs); setParts(carParts); setFuelLogs(fuel); setItvRecords(itv); setTodos(todoList); setWorkshops(wsh); setJobs(jobList)
    } catch (err) { onToast(t('car.loadError') + err.message, 'error') }
    finally { setLoading(false) }
  }

  useEffect(() => { loadData() }, [car.id])

  /* Deslizar desde el borde izquierdo vuelve al listado, como en iOS.
     Va aquí arriba a propósito: los hooks tienen que ejecutarse
     siempre, y más abajo hay un return temprano por la carga. */
  useEdgeBack(onBack)

  /* A partir del iPad mini de lado, la ITV, las tareas y el gasto
     se van a una columna fija que no cambia al cambiar de pestaña. */
  const { two } = useTwoCol()

  /* Los mantenimientos repartidos por lo que toca. De aquí salen la
     franja de arriba y la lista, así que las dos cuentan lo mismo. */
  const grupos = useMemo(
    () => agrupar(getMaintenanceForVehicle(car.vehicle_type, car.fuel), maintenance, car.current_km),
    [maintenance, car.current_km, car.vehicle_type, car.fuel])

  const handleSaveKm = async (data) => {
    try {
      await createKmLog({ car_id: car.id, km: data.km, date: data.date, notes: data.notes })
      const updated = await updateCar(car.id, { current_km: data.km })
      setCar(updated)
      setShowKmModal(false); onToast(t('car.kmLogged')); loadData()
    } catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleDeleteKm = async (logId) => {
    try {
      await deleteKmLog(logId)
      // Recalculate current_km from remaining logs
      const remaining = kmLogs.filter(l => l.id !== logId)
      if (remaining.length > 0) {
        const sorted = [...remaining].sort((a, b) => new Date(b.date) - new Date(a.date))
        const latest = sorted[0]
        const updated = await updateCar(car.id, { current_km: latest.km })
        setCar(updated)
      }
      onToast(t('car.recordDeleted')); loadData()
    } catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleSaveMaint = async (typeId, formData) => {
    try {
      await upsertMaintenanceRecord({ car_id: car.id, type_id: typeId, ...formData }); setEditMaintType(null); onToast(t('car.maintUpdated')); await loadData()
      setRecien(typeId); setTimeout(() => setRecien(r => (r === typeId ? null : r)), 1200)
    }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleDeleteMaint = async (typeId) => {
    try { await deleteMaintenanceRecord(car.id, typeId); onToast(t('car.recordDeleted')); loadData() }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleAddPart = async (form) => {
    try { await createCarPart({ car_id: car.id, ...form }); onToast(t('car.partAdded')); loadData() }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleUpdatePart = async (id, form) => {
    try { await updateCarPart(id, form); setPartEdit(null); onToast(t('part.updated')); loadData() }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleDeletePart = async (id) => {
    try { await deleteCarPart(id); setPartDetail(null); onToast(t('car.partDeleted')); loadData() }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  /* Trabajos libres: el mismo formulario crea y edita, así que aquí
     se decide por si llega o no un id. */
  const handleSaveJob = async (form, id) => {
    try {
      if (id) { await updateCustomJob(id, form); onToast(t('job.updated')) }
      else { await createCustomJob({ car_id: car.id, ...form }); onToast(t('job.added')) }
      loadData()
    } catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleDeleteJob = async (id) => {
    try { await deleteCustomJob(id); onToast(t('job.deleted')); loadData() }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }
  const handleEditCar = async (form) => {
    try {
      const updated = await updateCar(car.id, { plate: form.plate, brand: form.brand, model: form.model, year: form.year, transmission: form.transmission, fuel: form.fuel, notes: form.notes, vehicle_type: form.vehicle_type || 'coche' })
      setCar(updated); setShowEditCar(false); onToast(t('car.updated'))
    } catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }

  if (loading) return <Loader text={t('common.loading')} />

  const pendingTodos = todos.filter(t => !t.completed).length
  const detailTabs = [
    { id: 'maint', icon: <Wrench size={14} />, label: t('car.tabMaint') },
    { id: 'todos', icon: <CheckSquare size={14} />, label: t('car.tabTodos'), badge: pendingTodos > 0 ? pendingTodos : null },
    { id: 'parts', icon: <Package size={14} />, label: t('car.tabParts') },
    { id: 'jobs', icon: <Hammer size={14} />, label: t('job.tab') },
    { id: 'fuel', icon: <Fuel size={14} />, label: t('car.tabFuel') },
    { id: 'expenses', icon: <Euro size={14} />, label: t('car.tabExpenses') },
    { id: 'km', icon: <TrendingUp size={14} />, label: t('car.tabKm') },
  ]

  const tabIndex = Math.max(0, detailTabs.findIndex(t => t.id === activeTab))

  /* El número del anillo: el mismo cálculo que el garaje. */
  const salud = healthScore(maintenance, car.current_km)

  const acciones = (
  <div style={{ display: 'flex', gap: 8, alignSelf: mob ? 'stretch' : 'flex-start' }}>
    <button onClick={() => setShowKmModal(true)} style={{ ...css.btn(), flex: mob ? 1 : 'none', justifyContent: 'center' }}>
      <TrendingUp size={14} /> {t('car.logKm')}
    </button>
    <div style={{ position: 'relative' }}>
      <button onClick={() => setShowExportMenu(!showExportMenu)}
        style={{ ...css.btnOutline, color: theme.muted }} title={t('car.export')} aria-label={t('car.export')}>
        <FileDown size={14} />
      </button>
      {showExportMenu && (
        <>
          <div onClick={() => setShowExportMenu(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 50 }} />
          <div style={{
            position: 'absolute', top: '100%', right: 0, marginTop: 6,
            background: theme.card, border: `1px solid ${theme.border}`,
            borderRadius: 8, boxShadow: '0 12px 40px rgba(0,0,0,0.18)',
            zIndex: 51, minWidth: 180, overflow: 'hidden',
          }}>
            <button onClick={() => {
              setShowExportMenu(false)
              exportCarPdf({ car, maintenance, kmLogs, fuelLogs, parts, itvRecords, todos, jobs })
            }} style={{
              width: '100%', background: 'transparent', border: 'none',
              padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10,
              color: theme.text, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
              textAlign: 'left',
            }}>
              <FileText size={16} color={theme.red} />
              <div>
                <div style={{ fontWeight: 600 }}>{t('car.exportPdf')}</div>
                <div style={css.lbl}>{t('car.fullReport')}</div>
              </div>
            </button>
            <div style={{ height: 1, background: theme.border }} />
            <button onClick={async () => {
              setShowExportMenu(false)
              try {
                await exportCarExcel({ car, maintenance, kmLogs, fuelLogs, parts, itvRecords, todos, jobs })
              } catch (err) {
                onToast(t('car.exportXlsErr') + err.message, 'error')
              }
            }} style={{
              width: '100%', background: 'transparent', border: 'none',
              padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10,
              color: theme.text, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
              textAlign: 'left',
            }}>
              <FileSpreadsheet size={16} color={theme.green} />
              <div>
                <div style={{ fontWeight: 600 }}>{t('car.exportExcel')}</div>
                <div style={css.lbl}>{t('car.sheetData')}</div>
              </div>
            </button>
          </div>
        </>
      )}
    </div>
    <button onClick={() => setShowEditCar(true)} style={css.btnOutline} aria-label={t('car.editVehicle')}>
      <Edit2 size={14} />{!mob && ` ${t('common.edit')}`}
    </button>
  </div>
  )

  return (
    <div style={{ paddingTop: mob ? 16 : 24, paddingBottom: 40 }}>
      {/* En el móvil, la cabecera de siempre. En ordenador habla como
          la pantalla principal del garaje, que es de donde se viene:
          el anillo de salud, el titular a 23 px y una sola línea de
          datos en versalita, sin tarjeta alrededor. Antes la ficha
          llevaba otra cabecera, otras cifras y otras pestañas, y al
          pulsar «Ficha completa» parecía otra aplicación. */}
      {mob ? (
        <>
          <button onClick={onBack} style={{ ...css.btnOutline, marginBottom: 16, padding: mob ? '6px 12px' : '8px 16px' }}><ChevronLeft size={14} /> {t('common.back')}</button>

          {/* Header */}
          <div style={{ ...css.card, padding: mob ? 16 : 22, marginBottom: 14 }}>
            <div style={{ display: 'flex', flexDirection: mob ? 'column' : 'row', justifyContent: 'space-between', gap: mob ? 12 : 0 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <h2 style={{ ...css.h1, fontSize: mob ? 22 : 28 }}>{car.brand} {car.model}</h2>
                  <span style={css.badge(theme.accentSoft, theme.accent)}>{car.plate}</span>
                </div>
                <div style={{ display: 'flex', gap: mob ? 10 : 16, marginTop: 6, flexWrap: 'wrap', fontSize: mob ? 12 : 13 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: theme.muted }}>
                    {car.vehicle_type === 'moto' ? <Bike size={13} /> : <Car size={13} />} {VEHICLE_TYPES.find(v => v.value === (car.vehicle_type || 'coche'))?.label}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: theme.muted }}><Calendar size={13} /> {car.year}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: theme.muted }}><Settings size={13} /> {transLabel(car.transmission)}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: theme.muted }}><Fuel size={13} /> {fuelLabel(car.fuel)}</span>
                </div>
              </div>
              {acciones}

            </div>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', marginBottom: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 13, minWidth: 0 }}>
            <Gauge value={salud.score}
              color={salud.overdue > 0 ? theme.red : salud.warn > 0 ? theme.yellow : theme.green} size={40} />
            <div style={{ minWidth: 0 }}>
              <button onClick={onBack} style={{
                ...css.lbl, background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 3, marginBottom: 5,
              }}>
                <ChevronLeft size={12} /> {t('common.back')}
              </button>
              <h1 style={{ ...css.h1, fontSize: 23 }}>{car.brand} {car.model}</h1>
              <div style={{ ...css.lbl, marginTop: 6 }}>
                {car.plate} · {VEHICLE_TYPES.find(v => v.value === (car.vehicle_type || 'coche'))?.label} · {car.year} · {fuelLabel(car.fuel)} · {transLabel(car.transmission)}
              </div>
            </div>
          </div>
          {acciones}
        </div>
      )}

      <Cifras grupos={grupos} car={car} itvRecords={itvRecords} maintenance={maintenance} fuelLogs={fuelLogs} jobs={jobs} mob={mob} />
      <Carretera grupos={grupos} car={car} mob={mob} />

      {/* En estrecho la ITV se queda donde estaba, antes de las
          pestañas. En ancho se va a la columna. */}
      {!two && (
        <ItvCard carId={car.id} itvRecords={itvRecords} onReload={loadData} onToast={onToast} isMobile={mob} />
      )}

      {/* La columna no se repite en estrecho: ahí las tareas y el
          gasto ya están a un toque, en sus pestañas. */}
      <TwoColumn narrow="hide" context={two ? (
        <>
          <ItvCard carId={car.id} itvRecords={itvRecords} onReload={loadData} onToast={onToast} isMobile dense />

          <Panel
            title={t('car.tabTodos')}
            right={pendingTodos > 0 ? pendingTodos : null}
            onClick={() => setActiveTab('todos')}
          >
            <AttentionList
              empty={t('todo.empty')}
              items={todos.filter(x => !x.completed).slice(0, 4).map(x => ({
                key: x.id,
                title: x.title,
                sub: x.notes || null,
                color: x.priority === 'alta' ? theme.red : x.priority === 'baja' ? theme.green : theme.yellow,
              }))}
            />
          </Panel>

          <Panel title={t('car.tabExpenses')} pad={0} right={t('common.months12')}>
            <SpendChart maintenance={maintenance} fuelLogs={fuelLogs} jobs={jobs} />
          </Panel>
        </>
      ) : null}>

      {/* Tabs */}
      <TabBar tabs={detailTabs} active={activeTab} onChange={setActiveTab} isMobile={mob} />

      {/* El contenido de las pestañas se desliza en táctil */}
      <SwipeArea index={tabIndex} count={detailTabs.length}
        onChange={i => setActiveTab(detailTabs[i].id)}>
        <m.div key={activeTab}
          initial={{ opacity: 0, x: tabIndex >= tabPrevia.current ? 8 : -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, ease: MOTION.ease.out }}
          onAnimationStart={() => { tabPrevia.current = tabIndex }}>
        {/* Maintenance Tab */}
        {activeTab === 'maint' && (
          mob
            ? <MaintListMobile grupos={grupos} vehicleType={car.vehicle_type} onEdit={setEditMaintType} recien={recien} />
            : <MaintTable grupos={grupos} vehicleType={car.vehicle_type} parts={parts}
                onEdit={setEditMaintType} onOpenPart={setPartDetail} recien={recien} />
        )}

        {/* Parts Tab */}
        {activeTab === 'todos' && <TodoTab carId={car.id} todos={todos} onReload={loadData} onToast={onToast} isMobile={mob} />}

        {activeTab === 'parts' && <PartsTab carId={car.id} parts={parts} maintenance={maintenance} jobs={jobs}
          vehicleType={car.vehicle_type} onAdd={handleAddPart} onEdit={setPartEdit} onDelete={handleDeletePart}
          onOpenPart={setPartDetail} isMobile={mob} />}

        {activeTab === 'jobs' && <JobsTab jobs={jobs} workshops={workshops} parts={parts}
          carKm={car.current_km} isMobile={mob}
          onSave={handleSaveJob} onDelete={handleDeleteJob} onOpenPart={setPartDetail} />}

        {/* Fuel Tab */}
        {activeTab === 'fuel' && <FuelTab carId={car.id} carKm={car.current_km} fuelLogs={fuelLogs} onReload={loadData} onToast={onToast} isMobile={mob}
          onKmUpdate={async (km) => {
            const updated = await updateCar(car.id, { current_km: km })
            setCar(updated)
          }}
        />}

        {/* Expenses Tab */}
        {activeTab === 'expenses' && <ExpenseTab maintenance={maintenance} fuelLogs={fuelLogs} jobs={jobs}
          vehicleType={car.vehicle_type} isMobile={mob} currentKm={car.current_km} />}

        {/* KM History Tab */}
        {activeTab === 'km' && (
          <div style={{ ...css.card, padding: 0, overflow: 'hidden' }}>
            <div style={{ ...css.flexBetween, padding: mob ? '12px 14px' : '16px 20px', borderBottom: `1px solid ${theme.border}` }}>
              <h3 style={css.h3}><TrendingUp size={15} style={{ marginRight: 6 }} />{t('car.tabKm')}</h3>
              <button onClick={() => setShowKmModal(true)} style={css.btnSm(theme.accent, theme.accentInk)}><Plus size={12} /> {t('common.register')}</button>
            </div>
            {kmLogs.length === 0 ? (
              <p style={{ ...css.lbl, padding: 20, textAlign: 'center' }}>{t('car.noRecords')}</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${theme.border}` }}>
                      {[t('common.date'), t('car.tabKm'), t('common.notes'), ''].map((h, i) => <th key={i} style={css.th}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {kmLogs.map(l => (
                      <tr key={l.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                        <td style={{ ...css.td, fontSize: mob ? 12 : 13 }}>{formatDate(l.date)}</td>
                        <td style={{ ...css.td, fontWeight: 700 }}>{fmtNum(l.km)} {t('common.km')}</td>
                        <td style={{ ...css.td, color: theme.muted, fontSize: mob ? 12 : 13 }}>{l.notes || '—'}</td>
                        <td style={css.td}>
                          <button onClick={() => handleDeleteKm(l.id)} style={css.btnSm(theme.redSoft, theme.red)}><Trash2 size={12} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        </m.div>
      </SwipeArea>
      </TwoColumn>

      {/* Modals */}
      <KmLogModal open={showKmModal} onClose={() => setShowKmModal(false)} onSave={handleSaveKm} carKm={car.current_km} />
      {editMaintType && (
        <MaintModal open={!!editMaintType} onClose={() => setEditMaintType(null)} typeId={editMaintType}
          existing={maintenance.find(x => x.type_id === editMaintType) || null}
          workshops={workshops} parts={parts} vehicleType={car.vehicle_type}
          onOpenPart={setPartDetail}
          onDelete={async () => { await handleDeleteMaint(editMaintType); setEditMaintType(null) }}
          currentKm={car.current_km} onSave={data => handleSaveMaint(editMaintType, data)} />
      )}
      <PartDetailModal open={!!partDetail} part={partDetail} onClose={() => setPartDetail(null)}
        onEdit={p => { setPartDetail(null); setPartEdit(p) }}
        usos={partDetail ? usoDe(partDetail.id, maintenance, jobs, car.vehicle_type) : []} />
      {partEdit && (
        <PartFormModal key={partEdit.id} open initial={partEdit}
          onClose={() => setPartEdit(null)}
          onSave={form => handleUpdatePart(partEdit.id, form)} />
      )}
      <CarEditModal open={showEditCar} onClose={() => setShowEditCar(false)} car={car} onSave={handleEditCar} />
    </div>
  )
}
