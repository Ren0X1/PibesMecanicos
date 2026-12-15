import { useEffect, useState } from 'react'
import { Car, Bike, Shield, LogOut, Wrench, Users, Sun, Moon, BarChart3, Bell, Settings } from 'lucide-react'
import * as mo from 'motion/react-m'
import { theme, css, FONT, getThemeMode, MOTION } from '../lib/theme.js'
import { getCars } from '../lib/api.js'
import { pedirCoche } from '../lib/abrirCoche.js'
import { useIsMobile } from '../lib/useIsMobile.js'
import { useIsTouch } from '../lib/useTouch.js'
import { t, useLang } from '../lib/i18n.js'
import NotificationCenter from './NotificationCenter.jsx'

/* La llave inglesa del favicon, delante del nombre. */
export function Mark({ size = 27 }) {
  return (
    <div style={{
      width: size, height: size, flexShrink: 0, borderRadius: 7,
      display: 'grid', placeItems: 'center',
      background: theme.accent, color: theme.accentInk,
    }}>
      <Wrench size={Math.round(size * 0.58)} strokeWidth={2.2} />
    </div>
  )
}

export function Brand({ size = 26, fontSize = 15 }) {
  return (
    <div style={{ ...css.flex, gap: 9, flexShrink: 0 }}>
      <Mark size={size} />
      <span style={{
        fontFamily: FONT.sans, fontSize, fontWeight: 600, letterSpacing: '-0.01em',
        whiteSpace: 'nowrap', color: theme.white,
      }}>Pibes Mecánicos</span>
    </div>
  )
}

export default function Nav({ user, view, setView, onLogout, dataVersion, onToggleTheme, onOpenSettings }) {
  useLang()
  const [coches, setCoches] = useState([])
  const [abierto, setAbierto] = useState(null)
  useEffect(() => {
    let vivo = true
    getCars(user.id).then(l => { if (vivo) setCoches(l || []) }).catch(() => {})
    return () => { vivo = false }
  }, [user.id, dataVersion])
  useEffect(() => {
    const f = e => setAbierto(e.detail?.id ?? null)
    window.addEventListener('pm:coche-abierto', f)
    return () => window.removeEventListener('pm:coche-abierto', f)
  }, [])
  const narrow = useIsMobile()
  const touch = useIsTouch()
  /* La barra inferior no depende del ancho sino de cómo se apunta:
     un iPad en horizontal mide 1024 px y aun así se navega con el
     pulgar, no con el ratón. */
  const m = narrow || touch
  const isDark = getThemeMode() === 'dark'

  const tabs = [
    { id: 'dashboard', icon: Car, label: t('nav.vehicles') },
    { id: 'stats', icon: BarChart3, label: t('nav.summary') },
    { id: 'reminders', icon: Bell, label: t('nav.alerts') },
    { id: 'groups', icon: Users, label: t('nav.groups') },
    { id: 'workshops', icon: Wrench, label: t('nav.workshops') },
    ...(user.role === 'admin' ? [{ id: 'admin', icon: Shield, label: t('nav.admin') }] : []),
  ]

  const iconBtn = {
    background: 'none', border: 'none', color: theme.mutedLight,
    cursor: 'pointer', display: 'grid', placeItems: 'center', padding: 0, width: 36, height: 36,
  }
  /* A dónde lleva pulsar una notificación: a la ficha de su vehículo
     o a la sección donde se resuelve. */
  const irA = ({ coche, view: v }) => {
    setView(v || 'dashboard')
    if (coche) pedirCoche(coche)
  }

  // ─── MÓVIL: barra superior + navegación inferior ───
  if (m) {
    return (
      <>
        <header style={{
          background: theme.bg, borderBottom: `1px solid ${theme.border}`,
          position: 'sticky', top: 0, zIndex: 100,
          /* Instalada en un iPhone, la barra de estado se dibuja
             ENCIMA de la página: sin esta reserva el logo sale
             debajo del reloj. */
          paddingTop: 'env(safe-area-inset-top, 0)',
        }}>
          <div style={{ ...css.flexBetween, height: 52, padding: '0 8px 0 16px' }}>
            <Brand size={26} fontSize={15} />
            <div style={{ ...css.flex, gap: 2 }}>
              <button onClick={onToggleTheme} title={isDark ? t('nav.lightMode') : t('nav.darkMode')} style={iconBtn}>
                {isDark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <NotificationCenter userId={user.id} isMobile={m} dataVersion={dataVersion} onIr={irA} />
              <button onClick={onOpenSettings} title={t('nav.settings')} style={iconBtn}><Settings size={18} /></button>
              <button onClick={onLogout} title={t('nav.logout')} style={iconBtn}><LogOut size={18} /></button>
            </div>
          </div>
        </header>

        <nav style={{
          position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100,
          background: theme.card, borderTop: `1px solid ${theme.border}`,
          display: 'flex',
          paddingBottom: 'env(safe-area-inset-bottom, 0)',
        }}>
          {tabs.map((t, i) => {
            const on = view === t.id
            const Icon = t.icon
            return (
              <button key={t.id} onClick={() => { setView(t.id); if (t.id === 'dashboard') pedirCoche(null) }} style={{
                flex: 1, minWidth: 0, position: 'relative',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                background: 'transparent', border: 'none',
                padding: '10px 0 12px', minHeight: 56, justifyContent: 'center', cursor: 'pointer',
                color: on ? theme.white : theme.mutedLight,
                fontFamily: FONT.sans, fontSize: 'clamp(10px, 2.9vw, 11px)', letterSpacing: '-0.015em', fontWeight: on ? 600 : 500,
              }}>
                <Icon size={21} strokeWidth={on ? 2 : 1.7} />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                  {t.label}
                </span>
              </button>
            )
          })}
        </nav>
      </>
    )
  }

  // ─── ESCRITORIO: la barra lateral ───
  return <Lateral {...{ user, view, setView, onLogout, dataVersion, onToggleTheme, onOpenSettings, tabs, isDark, coches, abierto, iconBtn, irA }} />

}

/* El ancho de la barra lateral, en un solo sitio: App deja ese hueco
   a la izquierda con la variable --pm-side, que solo vale algo
   mientras la barra está puesta (en el móvil no hay). */
const LADO = 240

function Lateral({ user, view, setView, onLogout, dataVersion, onToggleTheme, onOpenSettings, tabs, isDark, coches, abierto, iconBtn, irA }) {
  useEffect(() => {
    document.documentElement.style.setProperty('--pm-side', LADO + 'px')
    return () => document.documentElement.style.setProperty('--pm-side', '0px')
  }, [])
  const item = (on) => ({
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 34,
    padding: '0 10px', border: 'none', borderRadius: 6, cursor: 'pointer', textAlign: 'left',
    background: 'transparent', color: on ? theme.white : theme.muted,
    fontFamily: FONT.sans, fontSize: 14, fontWeight: on ? 500 : 400, position: 'relative',
  })
  /* Lo elegido lleva un fondo gris que se desliza de una entrada a
     otra (layoutId): la vista sigue el cambio en vez de saltar. */
  const fondo = <mo.span layoutId="pm-lateral" transition={{ duration: MOTION.t.ui, ease: MOTION.ease.out }}
    style={{ position: 'absolute', inset: 0, background: theme.raised, borderRadius: 6, zIndex: 0 }} />
  const abrir = (id) => {
    setView('dashboard')
    pedirCoche(id)
  }
  return (
    <aside style={{
      position: 'fixed', top: 0, bottom: 0, left: 0, width: LADO, zIndex: 100,
      background: theme.bg, borderRight: `1px solid ${theme.border}`,
      display: 'flex', flexDirection: 'column', padding: '20px 12px 14px',
      paddingTop: 'max(20px, env(safe-area-inset-top, 0px))',
    }}>
      <div style={{ padding: '0 10px 18px' }}><Brand /></div>

      <nav style={{ display: 'grid', gap: 1 }}>
        {tabs.map(x => {
          const on = view === x.id && !(x.id === 'dashboard' && abierto)
          const Icon = x.icon
          return (
            <button key={x.id} onClick={() => { setView(x.id); if (x.id === 'dashboard' && abierto) pedirCoche(null) }}
              style={item(on)} aria-current={on ? 'page' : undefined}>
              {on && fondo}
              <span style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icon size={16} strokeWidth={1.7} /> {x.label}
              </span>
            </button>
          )
        })}
      </nav>

      {coches.length > 0 && (
        <>
          <div style={{ ...css.lbl, padding: '22px 10px 6px' }}>{t('gar.vehicles')}</div>
          <div style={{ display: 'grid', gap: 1, overflowY: 'auto', minHeight: 0 }}>
            {coches.map(c => {
              const on = view === 'dashboard' && abierto === c.id
              const Icon = c.vehicle_type === 'moto' ? Bike : Car
              return (
                <button key={c.id} onClick={() => abrir(c.id)} style={item(on)} aria-current={on ? 'page' : undefined}>
                  {on && fondo}
                  <span style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                    <Icon size={16} strokeWidth={1.7} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{c.brand} {c.model}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </>
      )}

      <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: `1px solid ${theme.border}` }}>
        <NotificationCenter userId={user.id} isMobile={false} dataVersion={dataVersion} onIr={irA} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '4px 0 6px' }}>
          <button onClick={onToggleTheme} title={isDark ? t('nav.lightMode') : t('nav.darkMode')} aria-label={isDark ? t('nav.lightMode') : t('nav.darkMode')} style={iconBtn}>
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button onClick={onOpenSettings} title={t('nav.settings')} aria-label={t('nav.settings')} style={iconBtn}><Settings size={17} /></button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 10px 0' }}>
          <span style={{
            width: 28, height: 28, borderRadius: '50%', background: theme.raised, color: theme.white,
            display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 12.5, flexShrink: 0,
          }}>{(user.name || '?').slice(0, 1).toUpperCase()}</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: theme.white, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</span>
          <button onClick={onLogout} title={t('nav.logout')} aria-label={t('nav.logout')} style={iconBtn}><LogOut size={16} /></button>
        </div>
      </div>
    </aside>
  )
}
