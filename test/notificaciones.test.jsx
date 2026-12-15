import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

/* ─────────────────────────────────────────────────────────────
   Las notificaciones

   - el panel y los formularios cuelgan de body: dentro de la página,
     que entra con un transform, «fixed» no se mide contra la ventana
     y salían fuera de la pantalla;
   - pulsar una lleva a donde se arregla;
   - y pedir un vehículo con el garaje cerrado no se pierde: lo
     recoge al abrirse.
   ───────────────────────────────────────────────────────────── */

vi.mock('../src/lib/demo/mode.js', async (orig) => {
  const real = await orig()
  return { ...real, isDemo: () => true }
})

import NotificationCenter from '../src/components/NotificationCenter.jsx'
import Dashboard from '../src/components/Dashboard.jsx'
import * as demo from '../src/lib/demo/store.js'
import { pedirCoche, recogerCoche } from '../src/lib/abrirCoche.js'
import { loQueQueda } from '../src/lib/queda.js'
import { setLang } from '../src/lib/i18n.js'
import { diasHasta, getMaintStatus } from '../src/lib/constants.js'

let host, root
const espera = async () => {
  for (let i = 0; i < 8; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)) })
}
const montar = async (el) => { await act(async () => { root.render(el) }); await espera() }
const botonCon = (texto) => [...document.body.querySelectorAll('button')].find(b => b.textContent.includes(texto))
const campana = () => host.querySelector('[aria-haspopup="dialog"]')

beforeEach(() => {
  demo.resetDemo()
  setLang('es')
  recogerCoche()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => { root.unmount() })
  host.remove()
})

describe.each([['en el móvil', true], ['en el ordenador', false]])('%s', (_, isMobile) => {
  it('se abre fuera de la barra y lleva a la ficha al pulsar', async () => {
    const onIr = vi.fn()
    await montar(<NotificationCenter userId={demo.DEMO_USER_ID} isMobile={isMobile} onIr={onIr} />)
    expect(campana().getAttribute('aria-label')).toMatch(/Notificaciones: \d+/)
    await act(async () => { campana().click() })
    const panel = document.body.querySelector('[role="dialog"]')
    expect(panel).toBeTruthy()
    expect(host.contains(panel)).toBe(false)
    expect(panel.textContent).toContain('Urgente')
    await act(async () => { botonCon('Filtro de aire').click() })
    expect(onIr).toHaveBeenCalledWith({ coche: 'c-bmw' })
  })
})

it('ocultar una la quita de la cuenta', async () => {
  await montar(<NotificationCenter userId={demo.DEMO_USER_ID} isMobile={false} onIr={() => {}} />)
  const cuenta = () => Number(campana().getAttribute('aria-label').match(/\d+/)[0])
  const antes = cuenta()
  await act(async () => { campana().click() })
  await act(async () => { document.body.querySelector('[role="dialog"] button[aria-label^="Ocultar"]').click() })
  expect(cuenta()).toBe(antes - 1)
})

it('pedir un vehículo antes de que el garaje exista lo abre igual', async () => {
  pedirCoche('c-mt07')
  await montar(<Dashboard user={demo.getDemoUser()} onToast={() => {}} />)
  expect(host.querySelector('[role="tablist"]')).toBeTruthy()
  expect(host.textContent).toContain('MT-07')
})

describe('los días que faltan', () => {
  const dentroDe = n => {
    const d = new Date(); d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  it('se cuentan por calendario: hoy 0, mañana 1, ayer -1', () => {
    expect([0, 1, -1, 18].map(n => diasHasta(dentroDe(n)))).toEqual([0, 1, -1, 18])
    expect(diasHasta(null)).toBe(null)
  })
  it('lo que toca mañana todavía no está vencido', () => {
    expect(getMaintStatus({ next_date: dentroDe(1) }, 0)).toBe('warn')
  })
})

describe('lo que queda se dice corto y con lo que manda', () => {
  const q = (r, status, p) => loQueQueda(r, status, p)
  it('una pieza que va solo por fecha dice días, no un guion', () => {
    const r = q({ next_km: 0, next_date: '2025-01-01' }, 'overdue', { kmLeft: null, daysLeft: -713 })
    expect(r.cifra).toBe('−713 días')
    expect(r.nota).toContain('2025')
  })
  it('con km por delante y la fecha pasada o cerca, manda la fecha', () => {
    const r = { next_km: 60000, next_date: '2025-01-01' }
    expect(q(r, 'overdue', { kmLeft: 5000, daysLeft: -3 }).cifra).toBe('−3 días')
    expect(q(r, 'warn', { kmLeft: 5000, daysLeft: 12 }).cifra).toBe('12 días')
  })
  it('en lo demás mandan los km', () => {
    const r = { next_km: 60000, next_date: '2030-01-01' }
    expect(q(r, 'overdue', { kmLeft: -1250, daysLeft: 90 }).cifra).toBe('−1.250 km')
    expect(q(r, 'warn', { kmLeft: 550, daysLeft: 90 }).cifra).toBe('550 km')
    expect(q(r, 'ok', { kmLeft: 37091, daysLeft: 900 }).cifra).toBe('37.091 km')
    expect(q({}, 'ok', {})).toBe(null)
  })
})
