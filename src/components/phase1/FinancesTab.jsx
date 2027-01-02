import { fromCents, toCents } from '../../lib/money.js'
import { EMERGENCY_RESERVE_ANNUAL_YIELD, monthlyExpenseTotal } from '../../lib/phase1.js'
import { useGame } from '../GameContext.jsx'
import FinancesView from './FinancesView.jsx'

const EXPENSES_APPLIED = 'Despesas mensais aplicadas'

export default function FinancesTab({ state, commit }) {
  const game = useGame()
  const balanceCents = toCents(state.balance || 0) || 0
  const reserveCents = Math.max(0, toCents(state.emergencyReserve || 0) || 0)
  const monthlyTotal = fromCents(toCents(monthlyExpenseTotal(state)) || 0)
  const lastApplied = (state.history || []).findLast((item) => item.desc === EXPENSES_APPLIED)

  // Toda mudança de saldo entra no histórico com o saldo que ficou.
  function move({ amount, type, desc, reserve = fromCents(reserveCents), changes = {} }) {
    const balance = fromCents(balanceCents + (toCents(amount) || 0))
    commit({
      ...state,
      ...changes,
      balance,
      emergencyReserve: reserve,
      history: [
        ...(state.history || []),
        { date: new Date().toLocaleString('pt-BR'), week: state.currentWeek, type, desc, value: amount, amount, balance, ...(type === 'Reserva' ? { reserve } : {}) },
      ],
    })
    return true
  }

  function updateCustom(update) {
    commit({ ...state, customExpenses: update(state.customExpenses || []) })
    return true
  }

  return (
    <FinancesView
      balance={fromCents(balanceCents)}
      reserve={fromCents(reserveCents)}
      annualRate={EMERGENCY_RESERVE_ANNUAL_YIELD}
      netWorth={{ total: fromCents(balanceCents + reserveCents), detail: 'Saldo mais reserva' }}
      expenses={Object.entries(state.expenses || {})
        .filter(([key]) => key !== 'emergency')
        .map(([key, amount]) => ({ id: key, label: game.expenseLabels[key] || key, amount }))}
      custom={(state.customExpenses || []).map((item) => ({ id: item.id, name: item.name, amount: item.value, included: item.monthly }))}
      monthlyTotal={monthlyTotal}
      lastApplied={lastApplied && (lastApplied.week ? `na semana ${lastApplied.week}` : `em ${lastApplied.date}`)}
      onAdjustBalance={(balance) => move({ amount: fromCents(toCents(balance) - balanceCents), type: 'Ajuste', desc: 'Ajuste manual de saldo' })}
      onDeposit={(amount) => move({ amount: -amount, type: 'Reserva', desc: 'Aporte manual à reserva de emergência', reserve: fromCents(reserveCents + toCents(amount)) })}
      onWithdraw={(amount, reason) => move({ amount, type: 'Reserva', desc: `Resgate da reserva — ${reason}`, reserve: fromCents(reserveCents - toCents(amount)) })}
      onUpdateExpense={(item, amount) => {
        commit({ ...state, expenses: { ...state.expenses, [item.id]: amount } })
        return true
      }}
      onAddCustom={({ name, amount, included }) => updateCustom((items) => [...items, { id: `exp_${Date.now()}`, name, value: amount, monthly: included }])}
      onToggleCustom={(target, included) => updateCustom((items) => items.map((item) => item.id === target.id ? { ...item, monthly: included } : item))}
      onRemoveCustom={(target) => updateCustom((items) => items.filter((item) => item.id !== target.id))}
      onApply={() => move({ amount: -monthlyTotal, type: 'Despesa', desc: EXPENSES_APPLIED })}
    />
  )
}
