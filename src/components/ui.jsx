import { useState, useEffect, useCallback, createContext, useContext } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle, Clock, AlertTriangle, X } from 'lucide-react'
import { AnimatePresence, animate } from 'motion/react'
import * as m from 'motion/react-m'
import { theme, css, FONT, MOTION } from '../lib/theme.js'
import { t } from '../lib/i18n.js'
import { Roll, quieto } from './Motion.jsx'

/* ─────────────────────────────────────────────────────────────
   Preguntar antes de lo que no se puede deshacer

   Lo hacía el confirm() del navegador: tipografía del sistema,
   botones del sistema y el nombre del servidor arriba, en medio de
   una interfaz donde todo lo demás está cuidado al píxel.

   Vive en un proveedor y no en cada pantalla para no tener que
   colgar un modal en cada una: se pide la función con useConfirm()
   y se espera su respuesta.

       const confirmar = useConfirm()
       if (!await confirmar(t('todo.confirm', { title }))) return

   Fuera del proveedor —los tests, el banco de pruebas— cae al
   confirm() de siempre, que es exactamente lo que había antes. */

const ConfirmCtx = createContext(null)

export function ConfirmProvider({ children }) {
  const [pregunta, setPregunta] = useState(null)

  const confirmar = useCallback((mensaje, opciones = {}) => (
    new Promise(resolve => setPregunta({ mensaje, ...opciones, resolve }))
  ), [])

  const responder = (valor) => {
    pregunta?.resolve(valor)
    setPregunta(null)
  }

  /* Casi todo lo que se pregunta es un borrado, así que el botón va
     en rojo salvo que se diga lo contrario. */
  const peligro = pregunta?.peligro !== false

  return (
    <ConfirmCtx.Provider value={confirmar}>
      {children}
      <Modal open={!!pregunta} onClose={() => responder(false)} title={t('common.confirmTitle')}>
        <p style={{
          fontSize: 13.5, lineHeight: 1.55, color: theme.text, margin: '2px 0 20px',
        }}>{pregunta?.mensaje}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={() => responder(false)} style={css.btnOutline}>
            {t('common.cancel')}
          </button>
          <button onClick={() => responder(true)}
            style={peligro ? css.btn(theme.red, theme.card) : css.btn()}>
            {pregunta?.ok || t('common.confirm')}
          </button>
        </div>
      </Modal>
    </ConfirmCtx.Provider>
  )
}

export function useConfirm() {
  const desdeArriba = useContext(ConfirmCtx)
  return desdeArriba || (async (mensaje) => window.confirm(mensaje))
}

/* ── Cabecera de sección ──────────────────────────────────────
   Filete grueso arriba, titular en Archivo Black y metadato en
   versalitas. Sin numeración. */
export function SectionHead({ title, sub, action, style }) {
  /* La cabecera de cada pantalla en D1: el titular, una línea gris
     debajo y la acción a la derecha. Sin filete encima. */
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
      gap: 16, flexWrap: 'wrap', marginBottom: 20, paddingTop: 10,
      ...style,
    }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={css.h1}>{title}</h1>
        {sub && <div style={css.subtitle}>{sub}</div>}
      </div>
      {action}
    </div>
  )
}

/* ── Etiqueta menor, con filete que ocupa el resto de la línea ── */
export function Label({ children, right, style }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 9,
      borderTop: `1px solid ${theme.border}`, paddingTop: 9, marginBottom: 9,
      ...css.lbl, ...style,
    }}>
      <span style={{ whiteSpace: 'nowrap' }}>{children}</span>
      <span style={{ flex: 1, height: 1, background: theme.border }} />
      {right != null && <span style={{ color: theme.accent, fontWeight: 600 }}>{right}</span>}
    </div>
  )
}

/* ── Indicador de arco: la firma del sistema ──────────────────
   Arco de 300° que resume el estado del vehículo de 0 a 100. */
export function Gauge({ value = 0, color, size = 38, bg }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  const c = color || theme.green
  /* Se llena desde cero la primera vez (M1). Quieto, sale lleno. */
  const [shown, setShown] = useState(() => (quieto() ? v : 0))
  useEffect(() => {
    if (quieto()) { setShown(v); return }
    const ctl = animate(0, v, { duration: MOTION.t.roll, ease: MOTION.ease.expo, onUpdate: x => setShown(x) })
    return () => ctl.stop()
  }, [v])
  const sweep = shown * 0.83   // 83 % de la circunferencia = 300°
  return (
    <div style={{
      position: 'relative', width: size, height: size,
      display: 'grid', placeItems: 'center', flexShrink: 0,
    }}>
      <div style={{
        position: 'absolute', inset: 1, borderRadius: '50%',
        background: `conic-gradient(from 210deg, ${c} 0 ${sweep}%, ${theme.raised} ${sweep}% 83%, transparent 83% 100%)`,
      }} />
      <div style={{
        position: 'absolute', inset: Math.max(3, Math.round(size * 0.1)),
        borderRadius: '50%', background: bg || theme.card,
      }} />
      <span style={{
        position: 'relative', ...css.num,
        fontSize: Math.round(size * 0.29), fontWeight: 600, color: theme.white,
      }}>{v}</span>
    </div>
  )
}

export function StatusBadge({ status }) {
  if (status === 'ok') return <span style={css.badge(theme.greenSoft, theme.green)}><CheckCircle size={11} /> {t('status.ok')}</span>
  if (status === 'warn') return <span style={css.badge(theme.yellowSoft, theme.yellow)}><Clock size={11} /> {t('status.warn')}</span>
  return <span style={css.badge(theme.redSoft, theme.red)}><AlertTriangle size={11} /> {t('status.overdue')}</span>
}

export function Modal({ open, onClose, title, children }) {
  /* Mientras haya un modal abierto los gestos de deslizamiento se
     inhiben: si no, arrastrar dentro del modal cambiaría de sección. */
  useEffect(() => {
    if (!open) return
    document.body.dataset.modalOpen = '1'
    return () => { delete document.body.dataset.modalOpen }
  }, [open])

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640
  /* M5 · El fondo se oscurece en 240 ms y el formulario sube 6 px
     desde el 97 % (en el móvil, desde abajo como una hoja). Al irse
     tarda dos tercios: lo que se va no se hace esperar. */
  const salida = { duration: 0.17, ease: MOTION.ease.exit }
  /* En un portal, fuera de la página: las pantallas entran con un
     transform, y dentro de algo transformado «position: fixed» deja
     de medirse contra la ventana. El formulario salía por debajo de
     la pantalla, tapado por la barra del móvil. */
  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div key="pm-modal" style={{ ...css.overlay, ...(isMobile ? { alignItems: 'flex-end', padding: 0 } : {}) }}
          onClick={onClose}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: salida }}
          transition={{ duration: MOTION.t.ui, ease: 'easeOut' }}>
          <m.div
            role="dialog" aria-modal="true"
            style={{
              ...css.modal,
              ...(isMobile ? { maxWidth: '100%', maxHeight: '92vh', borderRadius: '16px 16px 0 0', padding: '18px 16px calc(18px + env(safe-area-inset-bottom, 0px))' } : {}),
            }}
            onClick={e => e.stopPropagation()}
            initial={isMobile ? { y: 40, opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            animate={isMobile ? { y: 0, opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobile ? { y: 30, opacity: 0, transition: salida } : { opacity: 0, scale: 0.98, y: 4, transition: salida }}
            transition={{ duration: MOTION.t.ui, ease: MOTION.ease.out }}
          >
            <div style={{ ...css.flexBetween, marginBottom: 16, gap: 12 }}>
              <h3 style={{ ...css.h2, fontSize: isMobile ? 17 : 18 }}>{title}</h3>
              <button onClick={onClose} aria-label={t('common.close')} style={{ background: 'none', border: 'none', color: theme.muted, cursor: 'pointer', padding: 4, display: 'flex' }}>
                <X size={19} />
              </button>
            </div>
            {children}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export function ResponsiveGrid2({ children }) {
  const isMobile = window.innerWidth < 640
  return <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10 }}>{children}</div>
}

export function Field({ label, children }) {
  return <div style={{ marginBottom: 13 }}><label style={css.label}>{label}</label>{children}</div>
}

/* ── Indicador agregado ──────────────────────────────────────
   Sin recuadro de icono de color: etiqueta arriba, cifra grande
   monoespaciada debajo. */
export function Stat({ icon, label, value, sub, color }) {
  return (
    <div style={{
      background: theme.card, border: `1px solid ${theme.border}`, borderRadius: 8,
      padding: '14px 16px', minWidth: 0,
    }}>
      <div style={{ ...css.lbl, display: 'flex', alignItems: 'center', gap: 6 }}>
        {icon}
        <span style={{ minWidth: 0, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{label}</span>
      </div>
      <div style={{
        ...css.num, fontSize: 22, fontWeight: 600, marginTop: 6,
        color: color || theme.white, lineHeight: 1.15,
      }}><Roll text={value} /></div>
      {sub && <div style={{ ...css.lbl, fontSize: 12.5, marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

export function Loader({ text = 'Cargando' }) {
  /* M8 · En vez de un «Cargando» en mitad de la pantalla, la forma
     de lo que viene: un titular, una franja de cifras y unas filas,
     en bloques grises de su tamaño. Sin brillo que los recorra. El
     texto sigue ahí para quien no ve los bloques. */
  const sk = (w, h, extra) => <span className="pm-sk" style={{ width: w, height: h, ...extra }} />
  return (
    <div role="status" aria-live="polite" style={{ padding: '28px 0' }}>
      <span className="pm-sr">{text}</span>
      {sk(220, 26)}
      {sk(160, 14, { marginTop: 10 })}
      <div style={{ ...css.card, marginTop: 22, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 18 }}>
        {[0, 1, 2, 3].map(i => <div key={i}>{sk(80, 12)}{sk('70%', 24, { marginTop: 8 })}</div>)}
      </div>
      <div style={{ ...css.card, padding: 0 }}>
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '15px 16px', borderBottom: i < 4 ? `1px solid ${theme.border}` : 'none' }}>
            {sk(`${40 - i * 4}%`, 14)}{sk(70, 14)}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Toast({ message, type = 'success', onClose }) {
  const color = type === 'error' ? theme.red : theme.green
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640
  /* Sube 16 px mientras aparece y se va en dos tercios del tiempo. */
  return (
    <AnimatePresence>
    {message && (
    <m.div key={message}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10, transition: { duration: 0.17, ease: MOTION.ease.exit } }}
      transition={{ duration: MOTION.t.ui, ease: MOTION.ease.out }}
      role="status"
      style={{
      position: 'fixed', zIndex: 2000,
      bottom: isMobile ? 'calc(env(safe-area-inset-bottom, 0) + 74px)' : 24,
      ...(isMobile ? { left: 14, right: 14 } : { right: 24 }),
      background: theme.card, border: `1px solid ${theme.border}`,
      borderLeft: `3px solid ${color}`, borderRadius: 8,
      padding: '11px 14px', display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <span style={{ fontSize: 13, color: theme.text, flex: 1 }}>{message}</span>
      <button onClick={onClose} aria-label={t('common.close')} style={{ background: 'none', border: 'none', color: theme.muted, cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
        <X size={14} />
      </button>
    </m.div>
    )}
    </AnimatePresence>
  )
}

export function DateInput({ value, onChange, style: s, ...props }) {
  const toDisplay = (iso) => {
    if (!iso) return ''
    const p = iso.split('-')
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : ''
  }
  const [text, setText] = useState(toDisplay(value))

  useEffect(() => { setText(toDisplay(value)) }, [value])

  const handleChange = (e) => {
    let raw = e.target.value.replace(/[^\d]/g, '')
    if (raw.length > 8) raw = raw.slice(0, 8)
    let display = raw
    if (raw.length > 2) display = raw.slice(0, 2) + '/' + raw.slice(2)
    if (raw.length > 4) display = raw.slice(0, 2) + '/' + raw.slice(2, 4) + '/' + raw.slice(4)
    setText(display)
    if (raw.length === 8) {
      const iso = `${raw.slice(4)}-${raw.slice(2, 4)}-${raw.slice(0, 2)}`
      onChange({ target: { value: iso } })
    } else if (raw.length === 0) {
      onChange({ target: { value: '' } })
    }
  }

  return <input type="text" inputMode="numeric" pattern="[0-9/]*" placeholder="DD/MM/AAAA"
    value={text} onChange={handleChange} style={{ ...css.input, ...css.num, ...s }} {...props} />
}

export function NumInput({ value, onChange, step, decimal, style: s, ...props }) {
  const [text, setText] = useState(value != null && value !== 0 ? String(value) : '')

  const isDecimal = decimal || (step && parseFloat(step) < 1)

  useEffect(() => {
    // No pisar lo que el usuario está tecleando si ya equivale al valor
    // (p. ej. ha escrito "3," que se interpreta como 3 — hay que dejar la coma)
    const currentNum = text === '' ? 0 : parseFloat(text.replace(',', '.'))
    if (currentNum !== value) {
      setText(value != null && value !== 0 ? String(value) : '')
    }
  }, [value])

  const handleChange = (e) => {
    let v = e.target.value
    if (!isDecimal) {
      v = v.replace(/[^\d]/g, '')
    } else {
      // Dígitos + coma + punto (el teclado ES del iPhone muestra coma)
      v = v.replace(/[^\d.,]/g, '')
      // Solo el primer separador decimal; el resto fuera
      const sepIdx = v.search(/[.,]/)
      if (sepIdx !== -1) {
        const sep = v[sepIdx]
        v = v.slice(0, sepIdx) + sep + v.slice(sepIdx + 1).replace(/[.,]/g, '')
      }
    }
    setText(v)
    const normalized = v.replace(',', '.')
    const num = (normalized === '' || normalized === '.') ? 0 : parseFloat(normalized)
    if (!isNaN(num)) onChange({ target: { value: num } })
  }

  return <input type="text" inputMode={isDecimal ? 'decimal' : 'numeric'}
    pattern={isDecimal ? '[0-9.,]*' : '[0-9]*'}
    value={text} onChange={handleChange}
    onFocus={e => { if (e.target.value === '0') { setText('') } }}
    placeholder="0" style={{ ...css.input, ...css.num, ...s }} {...props} />
}
