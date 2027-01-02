import { formatDistance, formatMoney } from '../../config/games.js'
import { currentWeekMiles, totalMiles } from '../../lib/phase1.js'
import { useGame } from '../GameContext.jsx'

// A posição na estrada é por trecho: cada nível ocupa metade dela, mesmo que o segundo seja bem mais longo.
function roadPosition(level, distance, [level2Goal, level3Goal]) {
  if (level >= 3) return 100
  if (level === 2) return 50 + Math.min(1, Math.max(0, (distance - level2Goal) / (level3Goal - level2Goal))) * 50
  return Math.min(1, distance / level2Goal) * 50
}

function CareerRoad({ level, distance, ended }) {
  const game = useGame()
  const position = roadPosition(level, distance, game.promotionGoals)
  const goal = game.promotionGoals[level - 1]
  const messageFor = () => {
    if (ended) return `Fase 1 encerrada no Nível ${level}, com ${formatDistance(distance, game)}`
    if (level >= 3) return `Nível máximo da fase, com ${formatDistance(distance, game)}`
    if (distance >= goal) return `Distância completa para o Nível ${level + 1}`
    return `Faltam ${formatDistance(goal - distance, game)} para o Nível ${level + 1}`
  }
  const message = messageFor()
  return (
    <div className="career-road">
      <div className="career-road-track" role="img" aria-label={message}>
        <span className="career-road-done" style={{ width: `${position}%` }} />
        {[0, 50, 100].map((milestone, index) => (
          <span className={`career-road-sign${level > index ? ' reached' : ''}`} style={{ left: `${milestone}%` }} key={milestone}>N{index + 1}</span>
        ))}
      </div>
      <p>{message}</p>
    </div>
  )
}

// Na Fase 0 a estrada termina na CDL: o que falta é o dinheiro do curso.
function CdlRoad({ balance }) {
  const game = useGame()
  const saved = Math.min(Math.max(0, Number(balance || 0)), game.cdlPrice)
  const message = saved >= game.cdlPrice
    ? `Seu saldo já paga o curso de CDL (${formatMoney(game.cdlPrice, game)})`
    : `${formatMoney(saved, game)} de ${formatMoney(game.cdlPrice, game)} para o curso de CDL`
  return (
    <div className="career-road">
      <div className="career-road-track" role="img" aria-label={message}>
        <span className="career-road-done" style={{ width: `${saved / game.cdlPrice * 100}%` }} />
        <span className={`career-road-sign${saved >= game.cdlPrice ? ' reached' : ''}`} style={{ left: '100%' }}>CDL</span>
      </div>
      <p>{message}</p>
    </div>
  )
}

export default function CareerHeader({ career, state, phase1Ended = false, onBack }) {
  const game = useGame()
  const monthly = game.payrollPeriod === 'monthly'
  return (
    <header className="phase1-header">
      <div className="phase1-header-inner">
        <button className="back-link" type="button" onClick={onBack}>← Fases</button>
        <div className="phase1-driver-block">
          <h1>{career.driverName}</h1>
          <p>{game.levelRoles[state.currentLevel - 1]} no {game.shortName}</p>
          <p className="phase1-driver-place">{career.company || (career.selfEmployed ? 'Por conta própria' : 'Sem empresa')}, {career.city || 'sem base'}</p>
        </div>
        <div className="phase1-header-summary" data-tour="career-summary">
          <dl className="facts">
            <div><dt>Saldo</dt><dd className={Number(state.balance) < 0 ? 'negative' : undefined}>{formatMoney(state.balance, game)}</dd></div>
            <div><dt>{monthly ? `Mês ${state.currentPayrollMonth}, semana ${state.currentWeek}` : `Semana ${state.currentWeek}`}</dt><dd>{formatDistance(currentWeekMiles(state), game)}</dd></div>
          </dl>
          {game.courier ? <CdlRoad balance={state.balance} /> : <CareerRoad level={state.currentLevel} distance={totalMiles(state)} ended={phase1Ended} />}
        </div>
      </div>
    </header>
  )
}
