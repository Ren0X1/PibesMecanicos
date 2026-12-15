import { useState, useEffect } from 'react'
import { Car, Plus, Trash2, Save, ChevronRight } from 'lucide-react'
import { theme, css, FONT } from '../lib/theme.js'
import { useIsMobile } from '../lib/useIsMobile.js'
import { getCars, createCar, deleteCar, getMaintenanceRecords, getCarParts, getItvRecords } from '../lib/api.js'
import { FUEL_TYPES, TRANS_TYPES, VEHICLE_TYPES, MAINT_TYPES, fuelLabel, transLabel, maintLabel, healthScore, byUrgency, diasHasta } from '../lib/constants.js'
import { Modal, Field, Loader, ResponsiveGrid2, NumInput, Gauge, StatusBadge, useConfirm } from './ui.jsx'
import { t, useLang, fmtNum } from '../lib/i18n.js'
import CarDetail from './CarDetail.jsx'
import { MaintIcon } from '../lib/maintIcons.jsx'
import { Roll, Entra } from './Motion.jsx'
import { alPedirCoche, recogerCoche } from '../lib/abrirCoche.js'

function CarFormModal({ open, onClose, onSave }) {
  useLang()
  const [form, setForm] = useState({
    plate: '', brand: '', model: '', year: new Date().getFullYear(),
    transmission: 'Manual', fuel: 'Gasolina', current_km: 0, notes: '',
    vehicle_type: 'coche',
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = async () => {
    if (!form.plate || !form.brand || !form.model) return
    setSaving(true)
    try { await onSave(form) } finally { setSaving(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('dash.new')}>
      <Field label={t('dash.type')}>
        <div style={{ display: 'flex', gap: 0, border: `1px solid ${theme.border}` }}>
          {VEHICLE_TYPES.map((v, i) => {
            const on = form.vehicle_type === v.value
            return (
              <button key={v.value} type="button" onClick={() => set('vehicle_type', v.value)} style={{
                flex: 1, padding: '11px 8px', cursor: 'pointer', border: 'none',
                borderLeft: i > 0 ? `1px solid ${theme.border}` : 'none',
                background: on ? theme.accent : 'transparent',
                color: on ? theme.accentInk : theme.muted,
                fontFamily: FONT.sans, fontSize: 13, fontWeight: 500,
                letterSpacing: 0, textTransform: 'none',
              }}>{v.label}</button>
            )
          })}
        </div>
      </Field>
      <ResponsiveGrid2>
        <Field label={t('dash.plate')}><input style={{ ...css.input, ...css.num }} value={form.plate} onChange={e => set('plate', e.target.value)} placeholder="1234 ABC" /></Field>
        <Field label={t('dash.brand')}><input style={css.input} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="BMW" /></Field>
        <Field label={t('dash.model')}><input style={css.input} value={form.model} onChange={e => set('model', e.target.value)} placeholder="320d" /></Field>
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
        <Field label={t('dash.currentKm')}><NumInput value={form.current_km} onChange={e => set('current_km', +e.target.value)} /></Field>
      </ResponsiveGrid2>
      <Field label={t('dash.notes')}><input style={css.input} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder={t('common.optional')} /></Field>
      <div style={{ ...css.flex, justifyContent: 'flex-end', marginTop: 6, gap: 8 }}>
        <button onClick={onClose} style={css.btnOutline}>{t('common.cancel')}</button>
        <button onClick={handleSave} disabled={saving} style={css.btn()}>
          <Save size={13} /> {saving ? t('common.saving') : t('common.save')}
        </button>
      </div>
    </Modal>
  )
}

/* Lo que toca en un vehículo: sus mantenimientos vencidos y
   próximos, de más a menos urgente, con su ITV si caduca en menos de
   un mes. Lo usan su tarjeta (el primero) y la lista de todos. */
function urgentesDe(car, meta) {
  const mt = meta || { maint: [], itv: null }
  const items = (mt.maint || []).map(record => ({ mt: MAINT_TYPES.find(x => x.id === record.type_id), record }))
    .filter(x => x.mt)
  const lista = byUrgency(items, car.current_km)
    .filter(x => x.status === 'overdue' || x.status === 'warn')
    .map(x => ({
      key: `${car.id}-${x.record.type_id}`, car, status: x.status, icon: x.record.type_id,
      name: maintLabel(x.mt, x.record, car.vehicle_type),
      left: x.progress?.kmLeft,
    }))
  const dias = itvDias(mt.itv)
  if (dias !== null && dias <= 30) {
    lista.push({ key: `${car.id}-itv`, car, status: dias < 0 ? 'overdue' : 'warn', icon: 'itv', name: t('itv.short'), days: dias })
  }
  const rango = { overdue: 0, warn: 1 }
  return lista.sort((a, b) => rango[a.status] - rango[b.status])
}

const itvDias = (itv) => diasHasta(itv?.expiry_date)

/* «Queda»: los km que faltan o los que se ha pasado; o los días de
   la ITV. */
function quedaTexto(x) {
  if (x.days != null) return x.days < 0 ? t('dash.itvExpired') : t('itv.days', { n: x.days })
  if (x.left == null) return '—'
  return `${x.left < 0 ? '−' : ''}${fmtNum(Math.abs(x.left))} ${t('common.km')}`
}
const colorEstado = (st) => (st === 'overdue' ? theme.red : st === 'warn' ? theme.yellow : theme.white)

/* La cabecera de cada página: el titular, una línea debajo y la
   acción a la derecha. */
export function PageHead({ title, sub, action }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={css.h1}>{title}</h1>
        {sub && <div style={css.subtitle}>{sub}</div>}
      </div>
      {action}
    </div>
  )
}

function VehicleCard({ car, meta, onOpen, onDelete, mob }) {
  useLang()
  const mt = meta || { maint: [], partsCount: 0, itv: null }
  const { score, overdue, warn } = healthScore(mt.maint, car.current_km)
  const gaugeColor = overdue > 0 ? theme.red : warn > 0 ? theme.yellow : theme.white
  const primero = urgentesDe(car, mt)[0] || null
  const dias = itvDias(mt.itv)
  const celda = { padding: mob ? '12px 14px' : '14px 18px', minWidth: 0 }
  const cifra = { ...css.num, fontSize: mob ? 15.5 : 19, fontWeight: 500, color: theme.white, marginTop: 3, whiteSpace: 'nowrap' }

  return (
    <article onClick={onOpen}
      style={{ ...css.card, padding: 0, marginBottom: 0, cursor: 'pointer', overflow: 'hidden', display: 'flex', flexDirection: 'column', transition: 'border-color .18s ease, transform .14s cubic-bezier(.22,1,.36,1)' }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = theme.rule }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = theme.border }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: mob ? '14px 14px' : '16px 18px' }}>
        <Gauge value={score} color={gaugeColor} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ ...css.h3, fontSize: 16 }}>{car.brand} {car.model}</h3>
          <div style={{ ...css.lbl, marginTop: 2 }}>
            {[car.plate, fuelLabel(car.fuel), transLabel(car.transmission), car.year].filter(Boolean).join(' · ')}
          </div>
        </div>
        <button onClick={e => { e.stopPropagation(); onDelete() }} title={t('common.delete')} aria-label={t('common.delete')}
          style={{ background: 'none', border: 'none', color: theme.mutedLight, cursor: 'pointer', display: 'flex', padding: 4 }}>
          <Trash2 size={15} />
        </button>
        <ChevronRight size={17} color={theme.mutedLight} />
      </div>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: mob ? 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', borderTop: `1px solid ${theme.border}` }}>
        <div style={celda}>
          <div style={css.lbl}>{t('car.nextUp')}</div>
          <div style={{ ...cifra, fontWeight: 600, color: primero ? colorEstado(primero.status) : theme.green, ...(primero ? {} : { fontFamily: 'inherit' }) }}>
            {primero ? <Roll text={quedaTexto(primero)} /> : <span style={{ fontFamily: 'inherit', fontSize: 15, fontWeight: 500 }}>{t('dash.upToDate')}</span>}
          </div>
          {primero && <div style={{ ...css.lbl, marginTop: 2, lineHeight: 1.3 }}>{primero.name}</div>}
        </div>
        <div style={{ ...celda, borderLeft: `1px solid ${theme.border}` }}>
          <div style={css.lbl}>{t('car.tabKm')}</div>
          <div style={cifra}><Roll text={fmtNum(car.current_km)} /></div>
        </div>
        <div style={{ ...celda, borderLeft: `1px solid ${theme.border}` }}>
          <div style={css.lbl}>{t('itv.short')}</div>
          <div style={{ ...cifra, color: dias !== null && dias < 0 ? theme.red : dias !== null && dias <= 30 ? theme.yellow : theme.white }}>
            {dias === null ? '—' : dias < 0 ? t('dash.itvExpired') : t('itv.days', { n: dias })}
          </div>
        </div>
      </div>
    </article>
  )
}

/* «Lo que toca en tus vehículos»: todo junto y por urgencia, para no
   tener que entrar coche por coche. */
function Pendientes({ cars, meta, onOpen, mob }) {
  const todos = cars.flatMap(c => urgentesDe(c, meta[c.id]))
    .sort((a, b) => ({ overdue: 0, warn: 1 })[a.status] - ({ overdue: 0, warn: 1 })[b.status])
  return (
    <div style={{ ...css.card, padding: 0, marginTop: 12, overflow: 'hidden' }}>
      <div style={{ ...css.flexBetween, padding: '16px 18px 8px' }}>
        <h3 style={css.h3}>{t('dash.nextAcross')}</h3>
        <span style={css.lbl}>{todos.length > 0 ? todos.length : ''}</span>
      </div>
      {todos.length === 0 ? (
        <p style={{ ...css.lbl, padding: '4px 18px 18px', fontSize: 13.5 }}>{t('dash.upToDate')}</p>
      ) : todos.slice(0, 8).map((x, i) => (
        <Entra key={x.key} delay={i * 0.04}>
          <div onClick={() => onOpen(x.car.id)} role="button" tabIndex={0}
            onKeyDown={e => { if (e.key === 'Enter') onOpen(x.car.id) }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: mob ? '8px 14px' : '8px 18px', borderTop: `1px solid ${theme.border}`, cursor: 'pointer', transition: 'background .18s ease' }}
            onMouseEnter={e => { e.currentTarget.style.background = theme.cardHover }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
            <MaintIcon id={x.icon} color={theme.mutedLight} size={16} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', color: theme.white, fontWeight: 500, lineHeight: 1.3 }}>{x.name}</span>
              <span style={{ ...css.lbl, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.car.brand} {x.car.model}</span>
            </span>
            {/* En el móvil la pastilla se comía el nombre: ahí el
                estado lo dice el color de la cifra. */}
            {!mob && <StatusBadge status={x.status} />}
            <span style={{ ...css.num, minWidth: mob ? 0 : 96, whiteSpace: 'nowrap', textAlign: 'right', color: colorEstado(x.status) }}>{quedaTexto(x)}</span>
          </div>
        </Entra>
      ))}
    </div>
  )
}

export default function Dashboard({ user, onToast }) {
  useLang()
  const mob = useIsMobile()
  /* 1024 es el iPad mini de lado: a partir de ahí ya compensa el
     raíl. La columna de contexto necesita 1400 para no ahogar la
     tabla, y a 1800 se estira todo. */
  const [cars, setCars] = useState([])
  const [carMeta, setCarMeta] = useState({})
  const [loading, setLoading] = useState(true)
  const [showNewCar, setShowNewCar] = useState(false)
  /* Si alguien pidió un vehículo antes de que el garaje existiera, se
     abre ese. */
  const [selectedCarId, setSelectedCarId] = useState(recogerCoche)

  /* La barra lateral abre fichas con un evento; y se le dice cuál
     está abierta, para marcarla. */
  useEffect(() => alPedirCoche(setSelectedCarId), [])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('pm:coche-abierto', { detail: { id: selectedCarId } }))
  }, [selectedCarId])

  const loadCars = async () => {
    try {
      const data = await getCars(user.id)
      setCars(data)
      const meta = {}
      for (const car of data) {
        const [maint, parts, itv] = await Promise.all([
          getMaintenanceRecords(car.id), getCarParts(car.id), getItvRecords(car.id),
        ])
        meta[car.id] = { maint, partsCount: parts.length, itv: itv[0] || null }
      }
      setCarMeta(meta)
    } catch (err) { onToast(t('dash.loadError') + err.message, 'error') }
    finally { setLoading(false) }
  }

  useEffect(() => { loadCars() }, [])

  const handleAddCar = async (form) => {
    try {
      await createCar({ ...form, user_id: user.id })
      setShowNewCar(false); onToast(t('dash.added')); loadCars()
    } catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }

  const confirmar = useConfirm()
  const handleDeleteCar = async (id) => {
    if (!await confirmar(t('dash.deleteConfirm'))) return
    try { await deleteCar(id); onToast(t('dash.deleted')); loadCars() }
    catch (err) { onToast(t('common.error') + ': ' + err.message, 'error') }
  }

  if (loading) return <div style={css.container}><Loader text={t('common.loading')} /></div>

  if (selectedCarId) {
    const car = cars.find(c => c.id === selectedCarId)
    if (!car) { setSelectedCarId(null); return null }
    return (
      <div style={css.container}>
        <Entra key={car.id}>
          <CarDetail car={car} onBack={() => { setSelectedCarId(null); loadCars() }} onCarUpdated={loadCars} onToast={onToast} />
        </Entra>
      </div>
    )
  }

  const needAttention = cars.filter(c => {
    const { overdue, warn } = healthScore((carMeta[c.id] || {}).maint, c.current_km)
    return overdue > 0 || warn > 0
  }).length

  return (
    <div style={css.container}>
      <Entra style={{ paddingTop: mob ? 18 : 30, paddingBottom: 40 }}>
        <PageHead
          title={t('dash.title')}
          sub={cars.length === 0
            ? t('dash.noneYet')
            : [
                cars.length === 1 ? t('dash.unit') : t('dash.units', { n: cars.length }),
                needAttention === 0
                  ? t('dash.allGood')
                  : needAttention === 1 ? t('dash.needAttention1') : t('dash.needAttention', { n: needAttention }),
              ].join(' · ')}
          action={
            <button onClick={() => setShowNewCar(true)} style={css.btnOutline}>
              <Plus size={15} /> {t('common.add')}
            </button>
          }
        />

        {cars.length === 0 ? (
          <div style={{ ...css.card, padding: 44, textAlign: 'center' }}>
            <Car size={32} color={theme.mutedLight} strokeWidth={1.5} />
            <p style={{ ...css.lbl, marginTop: 14 }}>{t('dash.empty')}</p>
            <button onClick={() => setShowNewCar(true)} style={{ ...css.btn(), marginTop: 16 }}>
              <Plus size={14} /> {t('dash.addFirst')}
            </button>
          </div>
        ) : (
          <>
          <div style={{
            display: 'grid', gap: 12,
            gridTemplateColumns: mob ? 'minmax(0, 1fr)' : 'repeat(auto-fit, minmax(380px, 1fr))',
          }}>
            {cars.map(car => (
              <VehicleCard
                key={car.id}
                car={car}
                meta={carMeta[car.id]}
                mob={mob}
                onOpen={() => setSelectedCarId(car.id)}
                onDelete={() => handleDeleteCar(car.id)}
              />
            ))}
          </div>
          <Pendientes mob={mob} cars={cars} meta={carMeta} onOpen={id => setSelectedCarId(id)} />
          </>
        )}
      </Entra>
      <CarFormModal open={showNewCar} onClose={() => setShowNewCar(false)} onSave={handleAddCar} />
    </div>
  )
}
