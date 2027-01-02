// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveCareers } from '../../lib/storage.js'
import SessionNavigation from './SessionNavigation.jsx'

const { authState } = vi.hoisted(() => ({ authState: {} }))

vi.mock('./AuthProvider.jsx', () => ({ useAuth: () => authState }))

let container
let root

function render() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<SessionNavigation />))
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  window.location.hash = '#/'
  Object.assign(authState, {
    isAuthenticated: true,
    waitingForAccount: false,
    user: { id: 'user-session', displayName: 'Road Driver' },
    logout: vi.fn(async () => {}),
  })
  saveCareers([{
    id: 'ats-local-session', gameId: 'ats', driverName: 'Road Driver', city: 'Phoenix, AZ', company: 'Session Freight',
    stateCode: 'AZ', currency: 'USD', exchangeRate: 1, exchangeRateAsOf: '2026-08-01',
  }], 'ats')
})

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  localStorage.clear()
  window.location.hash = '#/'
  root = null
  container = null
})

describe('SessionNavigation', () => {
  it('keeps the account in a menu and offers to bring local careers', () => {
    render()
    expect(container.querySelector('.session-migration-link')).toBeNull()
    act(() => container.querySelector('.account-menu-button').click())

    const link = container.querySelector('.session-migration-link')
    expect(link.textContent).toContain('Levar 1 carreira para a conta')
    expect(link.getAttribute('href')).toBe('#/account')

    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(container.querySelector('.session-migration-link')).toBeNull()
  })

  it('offers login right away to people without an account', () => {
    Object.assign(authState, { isAuthenticated: false, user: null })
    render()
    expect(container.querySelector('.app-bar-login')?.getAttribute('href')).toBe('#/login')
  })

  it('only reports the connection to people who already used an account here', () => {
    Object.assign(authState, { isAuthenticated: false, user: null, waitingForAccount: true })
    render()
    expect(container.querySelector('.app-bar-login')).toBeNull()
    expect(container.textContent).toContain('Conectando')
  })
})
