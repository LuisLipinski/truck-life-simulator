import { useEffect } from 'react'
import SlowServerNote from '../ui/SlowServerNote.jsx'
import { useAuth } from './AuthProvider.jsx'

export function normalizeReturnTo(value, fallback = '/') {
  const candidate = String(value || '').trim()
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return fallback
  return candidate
}

export default function ProtectedRoute({ children, returnTo = '/' }) {
  const auth = useAuth()
  const safeReturnTo = normalizeReturnTo(returnTo)

  useEffect(() => {
    if (auth.status === 'anonymous') {
      window.location.hash = `#/login?returnTo=${encodeURIComponent(safeReturnTo)}`
    }
  }, [auth.status, safeReturnTo])

  if (auth.isAuthenticated) return children

  if (auth.status === 'error') {
    return (
      <main className="page-shell narrow-shell">
        <div className="empty-state" role="alert">
          <h1>Não deu para abrir sua conta</h1>
          <p>O servidor não respondeu. As carreiras deste navegador continuam aqui.</p>
          <div className="button-row">
            <button className="button primary" type="button" onClick={() => window.location.reload()}>Tentar novamente</button>
            <a className="button secondary" href="#/">Ir para o início</a>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="page-shell narrow-shell">
      <div className="empty-state" role="status">
        <h1>{auth.status === 'loading' ? 'Abrindo sua conta…' : 'Você precisa entrar'}</h1>
        <p>{auth.status === 'loading' ? 'Conferindo se você já está conectado.' : 'Levando você para a tela de entrada.'}</p>
        <SlowServerNote active={auth.status === 'loading'} />
      </div>
    </main>
  )
}
