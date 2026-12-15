/* ─────────────────────────────────────────────────────────────
   SISTEMA VISUAL «LIBRO» (D1)

   Claro y sobrio, como un buen libro de cuentas. La interfaz no
   lleva color: los botones y lo seleccionado van en tinta (negro
   en claro, blanco en oscuro), las cifras en Geist Mono como las
   columnas de un libro, y el único color —el que elige el
   usuario— va en los DATOS: «hoy» en la carretera, las gráficas,
   lo que viene. Rojo, ámbar y verde siguen siendo vencido,
   próximo y al día, y nada más.

   Sustituye a «Acero» (grafito, radio cero, versalitas mono).

   Dos campos para no confundirse:
   · theme.accent  → la TINTA de la interfaz (botones, selección).
                     Se llama así porque lo usan doscientos sitios
                     y todos querían decir «lo que manda en la UI».
   · theme.data    → el COLOR de los datos, el que elige el usuario.
   ───────────────────────────────────────────────────────────── */

export const FONT = {
  sans: "Geist, Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  /* Ya no hay letra de titular aparte: los titulares son Geist a
     peso 600. Se deja el nombre para no tocar cada componente. */
  display: "Geist, Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  mono: "'Geist Mono', ui-monospace, Consolas, monospace",
}

// ─── Paletas ───

const dark = {
  bg: '#0f1113', card: '#17191c', cardHover: '#1c1f22', raised: '#1f2226',
  border: '#26292e', rule: '#3a3e44', input: '#121417',
  text: '#d9d9dc', white: '#f1f1f2', muted: '#a1a1a6', mutedLight: '#75757b',
  green: '#5fcf7a', greenSoft: 'rgba(95,207,122,0.12)',
  yellow: '#e5a93b', yellowSoft: 'rgba(229,169,59,0.12)',
  red: '#f0646a', redSoft: 'rgba(240,100,106,0.12)',
  scrim: 'rgba(0,0,0,0.6)',
}

const light = {
  bg: '#f2f4f7', card: '#ffffff', cardHover: '#f6f7f9', raised: '#eef0f3',
  border: '#e3e6ea', rule: '#d4d7dc', input: '#ffffff',
  text: '#1f2023', white: '#0a0a0a', muted: '#6b6b6b', mutedLight: '#9a9a9a',
  green: '#2e7d32', greenSoft: 'rgba(46,125,50,0.09)',
  yellow: '#a15c07', yellowSoft: 'rgba(161,92,7,0.10)',
  red: '#c4242a', redSoft: 'rgba(196,36,42,0.08)',
  scrim: 'rgba(10,10,10,0.42)',
}

/* La tinta de la interfaz: lo que antes era el acento naranja en
   botones y selección. */
const INK = {
  dark: { accent: '#ededed', accentHover: '#ffffff', accentInk: '#0f1113', accentSoft: 'rgba(237,237,237,0.08)' },
  light: { accent: '#141414', accentHover: '#2b2b2b', accentInk: '#ffffff', accentSoft: 'rgba(20,20,20,0.06)' },
}

/* ─── El color de los datos ────────────────────────────────────
   Lo elige el usuario. Cada uno trae dos versiones, porque un tono
   que luce sobre oscuro es ilegible sobre blanco.

   No están el verde menta ni el rojo cereza a propósito: chocarían
   con el verde de «al día» y el rojo de «vencido».

   Sin etiqueta: el nombre se traduce al pintar, con la clave
   accent.<id>, para que siga al idioma sin recargar. */
export const ACCENTS = {
  azul:      { dark: '#5b9bf0', light: '#1d5fbf' },
  mandarina: { dark: '#ff8a3d', light: '#a84a0c' },
  turquesa:  { dark: '#2dd4bf', light: '#0d7d70' },
  manzana:   { dark: '#9fd93a', light: '#5c7a12' },
  oro:       { dark: '#eac136', light: '#8a6a10' },
  coral:     { dark: '#ff7a68', light: '#bd4536' },
  frambuesa: { dark: '#e8446f', light: '#b52350' },
  purpura:   { dark: '#a78bfa', light: '#6d28d9' },
  marfil:    { dark: '#ecdfc4', light: '#7a6a48' },
}

export const DEFAULT_ACCENT = 'azul'

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

let accentId = DEFAULT_ACCENT
try { accentId = localStorage.getItem('pm_accent') || DEFAULT_ACCENT } catch {}
if (!ACCENTS[accentId]) accentId = DEFAULT_ACCENT

export function getAccentId() { return accentId }

/* Quien pinte con estos colores necesita enterarse de los cambios:
   el tema vive fuera de React, así que se avisa a mano. */
const themeListeners = new Set()
export function onThemeChange(fn) {
  themeListeners.add(fn)
  return () => themeListeners.delete(fn)
}
const notifyTheme = () => themeListeners.forEach(fn => fn())

export function setAccentId(id) {
  if (!ACCENTS[id]) id = DEFAULT_ACCENT
  accentId = id
  try { localStorage.setItem('pm_accent', id) } catch {}
  notifyTheme()
}

function dataFields(isLight) {
  const base = ACCENTS[accentId][isLight ? 'light' : 'dark']
  const [r, g, b] = hexToRgb(base)
  return { data: base, dataSoft: `rgba(${r},${g},${b},${isLight ? 0.12 : 0.16})` }
}

// ─── Tema reactivo mediante Proxy ───

let mode = 'dark'
try { mode = localStorage.getItem('pm_theme') || 'dark' } catch {}

const INK_KEYS = new Set(['accent', 'accentHover', 'accentInk', 'accentSoft'])
const DATA_KEYS = new Set(['data', 'dataSoft'])

export const theme = new Proxy({}, {
  get(_, prop) {
    const isLight = mode === 'light'
    if (INK_KEYS.has(prop)) return INK[isLight ? 'light' : 'dark'][prop]
    if (DATA_KEYS.has(prop)) return dataFields(isLight)[prop]
    return (isLight ? light : dark)[prop]
  }
})

export function getThemeMode() { return mode }

export function setThemeMode(m) {
  mode = m
  try { localStorage.setItem('pm_theme', m) } catch {}
  const palette = m === 'light' ? light : dark
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = palette.bg
  document.documentElement.setAttribute('data-theme', m)
  document.body.style.background = palette.bg
  document.body.style.color = palette.text
  notifyTheme()
}

/* ─── Movimiento ──────────────────────────────────────────────
   Las curvas y los tiempos de todas las animaciones. Lo que entra
   frena al llegar (out); lo que se ve una vez y largo, expo; lo que
   se va para siempre, exit, y más corto. Nunca rebote. */
export const MOTION = {
  ease: {
    out: [0.22, 1, 0.36, 1],
    expo: [0.16, 1, 0.3, 1],
    inOut: [0.76, 0, 0.24, 1],
    exit: [0.55, 0.055, 0.675, 0.19],
  },
  t: { press: 0.14, hover: 0.18, ui: 0.24, open: 0.32, reveal: 0.8, roll: 0.9 },
  stagger: { row: 0.05, line: 0.09, digit: 0.06 },
}

// ─── Helpers de estilo (getters: siempre leen el tema vivo) ───

export const css = {
  /* El ancho lo fija --pm-max en index.html; así la barra y el
     contenido crecen a la vez y quedan alineados. */
  get container() { return {
    width: '100%', maxWidth: 'var(--pm-max)', margin: '0 auto',
    paddingLeft: 'max(20px, env(safe-area-inset-left, 0px))',
    paddingRight: 'max(20px, env(safe-area-inset-right, 0px))',
  } },
  get flex() { return { display: 'flex', alignItems: 'center', gap: 8 } },
  get flexBetween() { return { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },

  /* Tarjeta: blanca sobre el fondo gris, un filete y 8 px de radio. */
  get card() {
    return {
      background: theme.card, border: `1px solid ${theme.border}`,
      borderRadius: 8, padding: 16, marginBottom: 10,
    }
  },

  /* Botón principal: en tinta. Sin color: el color es de los datos. */
  btn(bg, color) {
    return {
      background: bg || theme.accent, color: color || theme.accentInk,
      border: 'none', borderRadius: 6, padding: '0 14px', minHeight: 36,
      fontFamily: FONT.sans, fontSize: 14, fontWeight: 500,
      cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      transition: 'background .15s, opacity .15s, transform .14s cubic-bezier(.22,1,.36,1)', whiteSpace: 'nowrap',
    }
  },
  btnSm(bg, color) {
    return {
      background: bg || theme.accent, color: color || theme.accentInk,
      border: 'none', borderRadius: 6, padding: '0 10px', minHeight: 30,
      fontFamily: FONT.sans, fontSize: 13, fontWeight: 500,
      cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      whiteSpace: 'nowrap', transition: 'background .15s, opacity .15s, transform .14s cubic-bezier(.22,1,.36,1)',
    }
  },
  /* El secundario: gris lleno, sin filete. */
  get btnOutline() {
    return {
      background: theme.raised, color: theme.white,
      border: '1px solid transparent', borderRadius: 6, padding: '0 14px', minHeight: 36,
      fontFamily: FONT.sans, fontSize: 14, fontWeight: 500,
      cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      whiteSpace: 'nowrap', transition: 'background .15s, opacity .15s, transform .14s cubic-bezier(.22,1,.36,1)',
    }
  },

  get input() {
    return {
      background: theme.input, color: theme.white,
      border: `1px solid ${theme.rule}`, borderRadius: 6,
      padding: '9px 12px', width: '100%', fontSize: 14,
      fontFamily: FONT.sans, outline: 'none', boxSizing: 'border-box',
    }
  },
  get select() {
    return {
      background: theme.input, color: theme.white,
      border: `1px solid ${theme.rule}`, borderRadius: 6,
      padding: '9px 12px', width: '100%', fontSize: 14,
      fontFamily: FONT.sans, outline: 'none', boxSizing: 'border-box',
    }
  },

  /* El rótulo: texto normal, gris y en minúsculas de frase. Acero
     los ponía en versalita monoespaciada; aquí se leen como texto. */
  get lbl() {
    return {
      fontFamily: FONT.sans, fontSize: 12.5, fontWeight: 400,
      letterSpacing: 0, textTransform: 'none', color: theme.muted,
    }
  },
  get label() { return { ...css.lbl, display: 'block', marginBottom: 6, fontSize: 13 } },

  /* Titulares: Geist a 600, en minúsculas de frase. */
  get h1() { return { fontFamily: FONT.sans, fontSize: 24, fontWeight: 600, letterSpacing: '-0.015em', textTransform: 'none', lineHeight: 1.2, margin: 0, color: theme.white } },
  get h2() { return { fontFamily: FONT.sans, fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em', textTransform: 'none', lineHeight: 1.25, margin: 0, color: theme.white } },
  get h3() { return { fontFamily: FONT.sans, fontSize: 15, fontWeight: 600, letterSpacing: '-0.005em', textTransform: 'none', lineHeight: 1.3, margin: 0, color: theme.white } },
  get subtitle() { return { ...css.lbl, fontSize: 13.5, margin: 0, marginTop: 3 } },

  /* Distintivo: una pastilla de fondo pálido y texto del mismo tono. */
  badge(bg, color) {
    return {
      background: bg, color, border: 'none',
      padding: '2px 8px', borderRadius: 6,
      fontFamily: FONT.sans, fontSize: 12, fontWeight: 500,
      letterSpacing: 0, textTransform: 'none',
      display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap',
    }
  },

  /* Paleta de las gráficas: el color de los datos primero, el resto
     en grises y en los estados. Es función para que no se congele. */
  get chartColors() {
    return [theme.data, theme.mutedLight, theme.yellow, theme.red, theme.muted, theme.text]
  },

  /* Cifras: Geist Mono, de ancho fijo, como columnas de un libro. */
  get num() { return { fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' } },

  get grid2() { return { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 } },
  get overlay() { return { position: 'fixed', inset: 0, background: theme.scrim, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 } },
  get modal() { return { background: theme.card, borderRadius: 10, border: `1px solid ${theme.border}`, padding: 22, width: '100%', maxWidth: 540, maxHeight: '86vh', overflowY: 'auto' } },

  get th() { return { ...css.lbl, padding: '10px 12px', textAlign: 'left', borderBottom: `1px solid ${theme.border}`, fontWeight: 400, whiteSpace: 'nowrap' } },
  get td() { return { padding: '11px 12px', borderBottom: `1px solid ${theme.border}`, fontSize: 13.5 } },
}
