import { useEffect, useRef, useState } from 'react'
import { CAREER_IMPORT_ASSOCIATION_UPDATED_EVENT, countPendingCareerImports } from '../../lib/careerMigration.js'
import { useAuth } from './AuthProvider.jsx'

const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
])

function currentPath() {
  return String(window.location.hash || '#/').replace(/^#/, '').split('?')[0] || '/'
}

function AccountMenu({ auth, pendingImports }) {
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const menu = useRef(null)
  const name = auth.user?.displayName || auth.user?.email || 'Conta'

  useEffect(() => {
    if (!open) return undefined
    const closeOutside = (event) => { if (!menu.current?.contains(event.target)) setOpen(false) }
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      menu.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  async function signOut() {
    setSigningOut(true)
    try {
      await auth.logout()
    } finally {
      setSigningOut(false)
      setOpen(false)
      window.location.hash = '#/'
    }
  }

  return (
    <div className="account-menu" ref={menu}>
      <button className="account-menu-button" type="button" aria-expanded={open} aria-controls="account-menu-items" onClick={() => setOpen((value) => !value)}>
        <span className="account-initial" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
        <span className="account-name">{name}</span>
        {pendingImports > 0 && <span className="account-dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="account-menu-items" id="account-menu-items">
          <a href="#/account" onClick={() => setOpen(false)}>Minha conta</a>
          {pendingImports > 0 && (
            <a className="session-migration-link" href="#/account" onClick={() => setOpen(false)}>
              Levar {pendingImports} {pendingImports === 1 ? 'carreira' : 'carreiras'} para a conta
            </a>
          )}
          <button type="button" onClick={signOut} disabled={signingOut}>{signingOut ? 'Saindo…' : 'Sair'}</button>
        </div>
      )}
    </div>
  )
}

export default function SessionNavigation() {
  const auth = useAuth()
  const [path, setPath] = useState(currentPath)
  const [, setImportRevision] = useState(0)
  const pendingImports = auth.isAuthenticated && auth.user?.id
    ? countPendingCareerImports(auth.user.id)
    : 0

  useEffect(() => {
    const onHashChange = () => setPath(currentPath())
    const onImport = () => setImportRevision((value) => value + 1)
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener(CAREER_IMPORT_ASSOCIATION_UPDATED_EVENT, onImport)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener(CAREER_IMPORT_ASSOCIATION_UPDATED_EVENT, onImport)
    }
  }, [])

  return (
    <header className="app-bar">
      <a className="app-brand" href="#/">Truck Life Simulator</a>
      <nav aria-label="Conta">
        {auth.isAuthenticated
          ? <AccountMenu auth={auth} pendingImports={pendingImports} />
          : auth.waitingForAccount
            ? auth.status === 'error'
              ? <button className="button quiet compact" type="button" onClick={() => window.location.reload()}>Conectar de novo</button>
              : <span className="app-bar-status" role="status">Conectando…</span>
            : !PUBLIC_AUTH_PATHS.has(path) && <a className="app-bar-login" href="#/login">Entrar</a>}
      </nav>
    </header>
  )
}
