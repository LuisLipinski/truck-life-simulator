import { totalMiles } from '../../lib/phase1.js'
import { useGame } from '../GameContext.jsx'
import QualificationsView from './QualificationsView.jsx'

export default function QualificationsTab({ state, commit }) {
  const game = useGame()
  const level = Number(state.currentLevel || 1)
  const balance = Number(state.balance || 0)

  function pay(description, cost, changes) {
    const nextBalance = balance - cost
    commit({
      ...state,
      ...changes,
      balance: nextBalance,
      history: [...(state.history || []), { date: new Date().toLocaleString('pt-BR'), desc: description, amount: -cost, balance: nextBalance }],
    })
    return true
  }

  return (
    <QualificationsView
      level={level}
      distance={totalMiles(state)}
      balance={balance}
      promotions={game.promotionGoals.map((goal, index) => ({
        targetLevel: index + 2,
        module: game.promotionModules[index],
        goal,
        cost: game.promotionCosts[index],
      }))}
      dangerous={{
        acquired: Boolean(state.dangerousGoodsQualified ?? state.hazmatQualified),
        available: level >= 2,
        minimumLevel: 2,
        cost: game.dangerousQualification.cost,
      }}
      busy={false}
      onPromote={({ targetLevel, module, cost }) => pay(`Promoção para Nível ${targetLevel} — ${module}`, cost, {
        currentLevel: targetLevel,
        careerLevel: targetLevel,
        academy: { ...(state.academy || {}), [`level${targetLevel}`]: true },
      })}
      onQualify={() => pay(`Qualificação ${game.dangerousQualification.name}`, game.dangerousQualification.cost, {
        hazmatQualified: true,
        dangerousGoodsQualified: true,
      })}
    />
  )
}
