// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ account: null }))
vi.mock('./auth/CareerServerProvider.jsx', () => ({ useCareerSync: () => ({ account: mocks.account, failedGames: [], retry: () => {} }) }))
vi.mock('./auth/AuthProvider.jsx', () => ({ useAuth: () => ({ isAuthenticated: false, waitingForAccount: Boolean(mocks.account) }) }))

import HomePage from '../pages/HomePage.jsx'
import PhasesPage from '../pages/PhasesPage.jsx'
import { GameProvider } from './GameContext.jsx'
import Phase2Page from './Phase2Page.jsx'
import { ToastProvider } from './ToastProvider.jsx'

let container
let root

function render(page) {
  act(() => root.render(<ToastProvider><GameProvider gameId="ats">{page}</GameProvider></ToastProvider>))
  return container.textContent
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
  mocks.account = null
})

describe('career opened by its address', () => {
  it('waits for the account instead of saying the career does not exist', () => {
    mocks.account = 'connecting'
    for (const page of [<PhasesPage key="phases" careerId="server-1" />, <Phase2Page key="phase2" career={null} onBack={() => {}} />]) {
      const text = render(page)
      expect(text).toContain('Conectando à sua conta para abrir a carreira…')
      expect(text).not.toContain('não encontrada')
      expect(text).not.toContain('bloqueada')
    }
  })

  it('offers another try when the server does not answer', () => {
    mocks.account = 'unreachable'
    expect(render(<PhasesPage careerId="server-1" />)).toContain('A carreira não abriu')
    expect(container.querySelector('button').textContent).toBe('Tentar novamente')
  })

  it('says it was not found only when there is nothing left to load', () => {
    expect(render(<PhasesPage careerId="server-1" />)).toContain('Carreira não encontrada')
  })

  it('does not invite to create the first career while the account loads', () => {
    mocks.account = 'connecting'
    expect(render(<HomePage />)).toContain('Carregando suas carreiras…')
    expect(container.textContent).not.toContain('Criar a primeira carreira')
    mocks.account = null
    expect(render(<HomePage />)).toContain('Criar a primeira carreira')
  })
})
