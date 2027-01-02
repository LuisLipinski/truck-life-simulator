// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: {}, ready: true }))
vi.mock('../components/auth/CareerServerProvider.jsx', () => ({ useCareerSync: () => ({ ready: mocks.ready }) }))
vi.mock('../components/auth/AuthProvider.jsx', () => ({ useAuth: () => mocks.auth }))
vi.mock('../components/GuidedTutorial.jsx', () => ({ useTutorial: () => ({ startTutorial: () => {} }) }))

import { ConfirmProvider } from '../components/ConfirmProvider.jsx'
import { GameProvider } from '../components/GameContext.jsx'
import { ToastProvider } from '../components/ToastProvider.jsx'
import { careerApi } from '../lib/careerApi.js'
import NewCareerPage from './NewCareerPage.jsx'

let container
let root
const text = () => container.textContent.replace(/\u00a0/g, ' ')
const setValue = (element, value) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value)
  element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
})
const field = (label) => document.getElementById([...container.querySelectorAll('label')].find((item) => item.textContent === label).htmlFor)
const radio = (value) => container.querySelector(`input[type="radio"][value="${value}"]`)

function render(auth, gameId = 'ats') {
  mocks.auth = auth
  act(() => root.render(<ToastProvider><ConfirmProvider><GameProvider gameId={gameId}><NewCareerPage /></GameProvider></ConfirmProvider></ToastProvider>))
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('NewCareerPage start', () => {
  it('creates a courier with the fixed company car in Phase 0', async () => {
    const create = vi.spyOn(careerApi, 'create').mockRejectedValue(new Error('parou aqui'))
    render({ isAuthenticated: true, waitingForAccount: false, status: 'authenticated' })
    setValue(container.querySelector('#career-state'), 'TX')
    expect(text()).toContain('Nível 1, antes dos descontos')
    act(() => radio('COURIER').click())
    expect(text()).toContain('Como entregador, antes dos descontos')
    expect(text()).not.toContain('Licença / CDL inicial')
    setValue(field('Nome do motorista'), 'Ana')
    setValue(field('Empresa'), 'Lone Star Courier')
    setValue(field('Cidade-base'), 'Dallas, TX')
    act(() => radio('FIXED').click())
    setValue(field('Marca do carro'), 'Ford')
    setValue(field('Modelo do carro'), 'Bronco')
    await act(async () => container.querySelector('form').requestSubmit())

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      game: 'ATS', startingPhase: 0, companyName: 'Lone Star Courier', defaultTruckMake: 'Ford', defaultTruckModel: 'Bronco', initialBalance: 1967.56,
    }))
  })

  it('keeps what was typed while the account finishes loading', () => {
    const auth = { isAuthenticated: true, waitingForAccount: false, status: 'authenticated' }
    mocks.ready = false
    render(auth)
    setValue(field('Nome do motorista'), 'Ana')
    expect(container.querySelector('button[type="submit"]').disabled).toBe(true)
    mocks.ready = true
    render(auth)
    expect(field('Nome do motorista').value).toBe('Ana')
    expect(container.querySelector('button[type="submit"]').disabled).toBe(false)
  })

  it('keeps the courier closed without an account and absent from ETS2', () => {
    render({ isAuthenticated: false, waitingForAccount: false })
    expect(radio('COURIER').disabled).toBe(true)
    expect(text()).toContain('Para escolher, entre na sua conta')
    render({ isAuthenticated: true, waitingForAccount: false }, 'ets2')
    expect(radio('COURIER')).toBeNull()
  })
})
