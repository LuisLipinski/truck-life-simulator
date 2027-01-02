// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App.jsx'

let root

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root'))
})

afterEach(() => {
  if (root) act(() => root.unmount())
  window.location.hash = '#/'
  root = null
})

describe('public authentication routes', () => {
  it.each([
    ['#/login', 'Entrar'],
    ['#/register', 'Criar conta'],
    ['#/verify-email', 'Confirmar o e-mail'],
    ['#/forgot-password', 'Esqueceu sua senha?'],
    ['#/reset-password', 'Criar nova senha'],
  ])('renders %s through the application hash router', async (hash, title) => {
    window.location.hash = hash
    await act(async () => root.render(<App />))
    expect(document.querySelector('.auth-shell h1')?.textContent).toBe(title)
  })

  it('exposes account actions without blocking local careers on the home page', async () => {
    window.location.hash = '#/'
    await act(async () => root.render(<App />))

    expect(document.querySelector('a[href="#/register"]')?.textContent).toBe('crie uma conta')
    expect(document.querySelector('a[href="#/ats"]')).not.toBeNull()
    expect(document.querySelector('a[href="#/ets2"]')).not.toBeNull()
    expect(document.body.textContent).toContain('Dá para jogar sem conta')
  })
})
