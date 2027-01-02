import { useCareerSync } from './auth/CareerServerProvider.jsx'
import { useGame } from './GameContext.jsx'
import AppLink from './ui/AppLink.jsx'
import LoadState from './ui/LoadState.jsx'

// A carreira do endereço não está neste navegador. Se a conta ainda está conectando, ela pode estar a caminho.
export default function MissingCareer() {
  const game = useGame()
  const { account } = useCareerSync()
  return (
    <main className="page-shell narrow-shell">
      <AppLink className="back-link" to={game.routes.careers}>← Carreiras</AppLink>
      {account
        ? <LoadState
            loading={account === 'connecting'}
            loadingText="Conectando à sua conta para abrir a carreira…"
            title="A carreira não abriu"
            onRetry={() => window.location.reload()}
          />
        : <div className="empty-state"><h2>Carreira não encontrada</h2><p>Ela pode ter sido excluída ou estar em outro navegador. Se for de uma conta, entre para abrir.</p></div>}
    </main>
  )
}
