import AppLink from '../components/ui/AppLink.jsx'
import { useAuth } from '../components/auth/AuthProvider.jsx'
import { useCareerSync } from '../components/auth/CareerServerProvider.jsx'
import { GAMES } from '../config/games.js'
import { loadCareers } from '../lib/storage.js'

function careerCountLabel(gameId, account) {
  const count = loadCareers(gameId).length
  if (count === 0 && account) return account === 'connecting' ? 'Carregando suas carreiras…' : 'Abrir carreiras'
  if (count === 0) return 'Criar a primeira carreira'
  return count === 1 ? '1 carreira' : `${count} carreiras`
}

export default function HomePage() {
  const auth = useAuth()
  const { account } = useCareerSync()
  const showAccountInvite = !auth.isAuthenticated && !auth.waitingForAccount
  return (
    <main className="page-shell home-shell">
      <header className="home-heading">
        <h1>Carreira de motorista para ATS e ETS2</h1>
        <p>Você dirige no jogo. Aqui ficam o salário, as contas e as promoções de cada viagem.</p>
      </header>
      <section className="game-grid" aria-label="Jogos">
        {Object.values(GAMES).map((game) => (
          <AppLink className="game-card" to={game.routes.careers} aria-label={`Abrir ${game.name}`} key={game.id}>
            <img src={game.image} alt="" onError={(event) => { event.currentTarget.hidden = true }} />
            <span className="game-card-copy">
              <strong>{game.name}</strong>
              <span>{game.description}</span>
              <span className="game-card-count">{careerCountLabel(game.id, account)}</span>
            </span>
          </AppLink>
        ))}
      </section>
      <footer className="home-footer">
        {auth.isAuthenticated
          ? <p>As carreiras da sua conta ficam salvas no servidor e abrem em qualquer aparelho.</p>
          : showAccountInvite && <p>Dá para jogar sem conta: a carreira fica salva só neste navegador. Para abrir em outros aparelhos, <AppLink to="/register">crie uma conta</AppLink>.</p>}
      </footer>
    </main>
  )
}
