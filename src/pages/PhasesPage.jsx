import { useEffect } from 'react'
import { isCourierCareer } from '../config/courier.js'
import { useGame } from '../components/GameContext.jsx'
import MissingCareer from '../components/MissingCareer.jsx'
import AppLink from '../components/ui/AppLink.jsx'
import { getActiveCareerId, getCareer, setActiveCareer } from '../lib/storage.js'

export default function PhasesPage({ careerId }) {
  const game = useGame()
  const id = careerId || getActiveCareerId(game.id)
  const career = id ? getCareer(id, game.id) : null

  useEffect(() => {
    if (career?.id) setActiveCareer(career.id, game.id)
  }, [career?.id, game.id])

  if (!career) return <MissingCareer />

  const courier = isCourierCareer(career)
  const startedAsCourier = career.serverBacked && Number(career.startingPhase ?? 1) === 0
  const phase2Unlocked = Number(career.currentPhase ?? 1) >= 2
  const careerQuery = `?career=${encodeURIComponent(career.id)}`

  return (
    <main className="page-shell narrow-shell">
      <AppLink className="back-link" to={game.routes.careers}>← Carreiras</AppLink>
      <header className="page-heading">
        <h1>{career.driverName}</h1>
        <p>{career.company || (career.selfEmployed ? 'Por conta própria' : 'Sem empresa')} em {career.city}. Escolha a fase da carreira.</p>
      </header>
      <section className="phase-list">
        {courier && (
          <AppLink className="phase-card current" to={`${game.routes.phase1}${careerQuery}`}>
            <div><span className="phase-state">Fase ativa</span><h2>Fase 0 — Entregador</h2><p>Você faz entregas de carro e junta para a CDL.</p></div>
            <span className="phase-action">Abrir</span>
          </AppLink>
        )}
        {startedAsCourier && !courier && (
          <article className="phase-card disabled"><div><span className="phase-state">Concluída</span><h2>Fase 0 — Entregador</h2><p>Você tirou a CDL. As entregas continuam na lista de viagens da Fase 1.</p></div></article>
        )}
        {courier ? (
          <article className="phase-card disabled"><div><span className="phase-state">Bloqueada</span><h2>Fase 1 — Motorista Empregado</h2><p>Tire a CDL para começar como caminhoneiro.</p></div></article>
        ) : <AppLink className={`phase-card${phase2Unlocked ? '' : ' current'}`} data-tour="phase-one" to={`${game.routes.phase1}${careerQuery}`}>
          <div><span className="phase-state">{phase2Unlocked ? 'Fase anterior' : 'Fase ativa'}</span><h2>Fase 1 — Motorista Empregado</h2><p>Você dirige para a empresa, recebe salário e sobe do nível 1 ao 3.</p></div>
          <span className="phase-action">{phase2Unlocked ? 'Revisitar' : 'Abrir'}</span>
        </AppLink>}
        {phase2Unlocked ? (
          <AppLink className="phase-card current" to={`${game.routes.phase2}${careerQuery}`}>
            <div><span className="phase-state">Fase ativa</span><h2>Fase 2 — Caminhão próprio</h2><p>Você opera como agregado com o seu caminhão.</p></div>
            <span className="phase-action">Abrir</span>
          </AppLink>
        ) : (
          <article className="phase-card disabled"><div><span className="phase-state">Bloqueada</span><h2>Fase 2 — Caminhão próprio</h2><p>Adquira seu primeiro caminhão, à vista ou financiado, na aba Financeiro da Fase 1.</p></div></article>
        )}
        <article className="phase-card disabled"><div><span className="phase-state">Em breve</span><h2>Fase 3</h2><p>Ainda não está pronta.</p></div></article>
      </section>
    </main>
  )
}
