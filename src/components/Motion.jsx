import { useState } from 'react'
import * as m from 'motion/react-m'
import { MOTION } from '../lib/theme.js'

/* ─────────────────────────────────────────────────────────────
   Piezas de movimiento que se usan en toda la aplicación

   Las animaciones son de Motion (motion/react), cargado con
   LazyMotion en main.jsx. Todo respeta el «movimiento reducido»
   del sistema: con él, las cosas llegan a su sitio sin viajar.

   Una regla para todas: el texto real de una cifra es el único que
   hay en la página. Lo que se mueve es dibujo (aria-hidden o un
   ::before), así que lo leen igual un lector de pantalla y un test.
   ───────────────────────────────────────────────────────────── */

/* ¿Hay que estarse quieto? Sin matchMedia (los tests, un navegador
   muy viejo) se responde que sí: mejor quieto que a medias. */
export const quieto = () =>
  typeof window === 'undefined'
  || typeof window.matchMedia !== 'function'
  || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* M1 · Las cifras ruedan hasta su valor, columna a columna. Cada
   dígito es una tira del 0 al 9 (pintada con ::before en
   index.html) que sube hasta el suyo. Si el valor cambia sin
   desmontar, cada columna rueda del dígito de antes al de ahora. */
export function Roll({ text, delay = 0 }) {
  if (typeof text !== 'string' && typeof text !== 'number') return text ?? null
  return <RollTexto text={String(text)} delay={delay} />
}

function RollTexto({ text: t, delay }) {
  const [anima] = useState(() => !quieto())
  if (!anima) return t
  let i = 0
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {[...t].map((ch, k) => /\d/.test(ch)
        ? (
          <span key={k} className="pm-roll-col">
            <span className="pm-sr">{ch}</span>
            <m.span aria-hidden="true" className="pm-roll-strip"
              initial={{ y: '0em' }}
              animate={{ y: `${-1.15 * Number(ch)}em` }}
              transition={{ duration: MOTION.t.roll, delay: delay + (i++) * MOTION.stagger.digit, ease: MOTION.ease.expo }} />
          </span>
        )
        : <span key={k}>{ch}</span>)}
    </span>
  )
}

/* La entrada de una pantalla: sube 8 px mientras aparece. */
export function Entra({ children, style, delay = 0 }) {
  return (
    <m.div style={style}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION.t.open, delay, ease: MOTION.ease.out }}>
      {children}
    </m.div>
  )
}

/* Una barra que crece desde cero hasta su anchura (M2). */
export function Crece({ fraction, color, delay = 0, height = 4, width = 70, track }) {
  return (
    <div style={{ height, width, background: track, borderRadius: height / 2, overflow: 'hidden', marginLeft: 'auto' }}
      role="img" aria-label={`${Math.round(fraction * 100)} %`}>
      <m.div
        style={{ height: '100%', width: `${Math.round(fraction * 100)}%`, background: color, borderRadius: height / 2, transformOrigin: 'left' }}
        initial={{ scaleX: 0 }} animate={{ scaleX: 1 }}
        transition={{ duration: 0.7, delay, ease: MOTION.ease.expo }} />
    </div>
  )
}

/* Un bloque que se abre y se cierra a su altura real (M4). */
export function Pliega({ abierto, children }) {
  return (
    <m.div initial={false}
      animate={{ height: abierto ? 'auto' : 0, opacity: abierto ? 1 : 0 }}
      transition={{ duration: MOTION.t.open, ease: MOTION.ease.out }}
      style={{ overflow: 'hidden' }}
      aria-hidden={!abierto} inert={!abierto}>
      {children}
    </m.div>
  )
}
