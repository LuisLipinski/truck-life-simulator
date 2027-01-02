// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { beginBackendActivity } from '../lib/backendActivity.js'
import BackendLoadingOverlay, { SLOW_ACTION_DELAY_MS } from './BackendLoadingOverlay.jsx'

const { auth } = vi.hoisted(() => ({ auth: {} }))
vi.mock('./auth/AuthProvider.jsx', () => ({ useAuth: () => auth }))

let root
let container
let end

function start(hash, state) {
  window.location.hash = hash
  Object.assign(auth, { isAuthenticated: false, waitingForAccount: false, ...state })
  act(() => root.render(<BackendLoadingOverlay />))
  act(() => { end = beginBackendActivity() })
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => end?.())
  act(() => root.unmount())
  container.remove()
  window.location.hash = '#/'
  vi.useRealTimers()
})

describe('BackendLoadingOverlay', () => {
  it('never covers the simulator for people without an account', () => {
    start('#/ats', {})
    act(() => vi.advanceTimersByTime(180_000))
    expect(container.innerHTML).toBe('')
  })

  it('keeps the home page free even while a remembered session is restored', () => {
    start('#/', { waitingForAccount: true })
    act(() => vi.advanceTimersByTime(180_000))
    expect(container.querySelector('.backend-loading-overlay')).toBeNull()
  })

  it('covers career pages while a remembered session is restored', () => {
    start('#/ats', { waitingForAccount: true })
    act(() => vi.advanceTimersByTime(1000))
    expect(container.textContent).toContain('Ligando o servidor')
  })

  it('shows only a bar for a quick action of a signed-in person', () => {
    start('#/phase1', { isAuthenticated: true })
    act(() => vi.advanceTimersByTime(1000))
    expect(container.querySelector('.backend-loading-overlay')).toBeNull()
    expect(container.querySelector('.backend-progress')).not.toBeNull()
    act(() => vi.advanceTimersByTime(SLOW_ACTION_DELAY_MS))
    expect(container.querySelector('.backend-loading-overlay')).not.toBeNull()
  })
})
