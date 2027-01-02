import { useEffect, useRef, useState } from 'react'
import { careerApi } from '../../lib/careerApi.js'
import { setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { financeApi } from '../../lib/financeApi.js'
import { financingApi } from '../../lib/financingApi.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { vehicleApi } from '../../lib/vehicleApi.js'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import LoadState from '../ui/LoadState.jsx'
import FinancesView from './FinancesView.jsx'

function operationId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
}

const sum = (items, field) => items.reduce((total, item) => total + Number(item?.[field] || 0), 0)

export default function ServerFinancesTab({ career, state }) {
  const game = useGame()
  const toast = useToast()
  const [finance, setFinance] = useState(null)
  const [assets, setAssets] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // Repetir um pedido que ficou sem resposta usa o mesmo número, para o servidor não cobrar duas vezes.
  const operationIds = useRef({})

  useEffect(() => {
    let active = true
    setLoading(true)
    financeApi.get(game.id, career.serverCareerId)
      .then((next) => { if (active) setFinance(next) })
      .catch((nextError) => { if (active) setError(nextError) })
      .finally(() => { if (active) setLoading(false) })
    Promise.all([
      vehicleApi.list(game.id, career.serverCareerId),
      financingApi.listContracts(game.id, career.serverCareerId),
    ]).then(([vehicles, contracts]) => {
      if (active) setAssets({ vehicles: sum(vehicles || [], 'purchasePrice'), debts: sum((contracts || []).filter((contract) => contract.status !== 'PAID_OFF'), 'remainingPrincipal') })
    }).catch(() => { /* O patrimônio aparece como não carregado; o resto da tela funciona. */ })
    return () => { active = false }
  }, [career.serverCareerId, game.id])

  async function load() {
    setFinance(await financeApi.get(game.id, career.serverCareerId))
    setError(null)
  }

  function retry() {
    setLoading(true)
    load().catch(setError).finally(() => setLoading(false))
  }

  function context() {
    return {
      expectedOperationalWeek: Number(finance?.currentOperationalWeek || career.currentOperationalWeek || 1),
      ...(game.id === 'ets2' ? { expectedPayrollMonth: Number(finance?.currentPayrollMonth || career.currentPayrollMonth || 1) } : {}),
    }
  }

  async function refreshCareer() {
    setServerCareerSnapshot(game.id, career.id, await careerApi.get(game.id, career.serverCareerId))
    window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, { detail: { careerId: career.id, gameId: game.id, source: 'server-finances' } }))
  }

  async function save(request) {
    setBusy(true)
    try {
      const next = await request()
      if (next?.expenses) setFinance(next)
      else await load()
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: 'Nada foi alterado' })
      return false
    } finally {
      setBusy(false)
    }
    await refreshCareer().catch(() => toast.warning('Foi salvo, mas o topo da página só atualiza quando você recarregar.'))
    return true
  }

  async function operate(key, send, extras) {
    operationIds.current[key] ||= operationId()
    const saved = await save(() => send(game.id, career.serverCareerId, { operationId: operationIds.current[key], ...context(), ...extras }))
    if (saved) delete operationIds.current[key]
    return saved
  }

  function updateExpense(item, changes) {
    return save(() => financeApi.updateExpense(game.id, career.serverCareerId, item.id, {
      ...context(),
      name: item.name || null,
      amount: Number(item.amount).toFixed(2),
      included: item.included,
      ...changes,
    }))
  }

  if (loading || !finance) {
    return <LoadState loading={loading} loadingText="Carregando saldo e contas…" title="O saldo e as contas não carregaram" error={error} onRetry={retry} />
  }

  const balance = Number(finance.balance || 0)
  const reserve = Number(finance.emergencyReserve?.balance || 0)
  const expenses = (finance.expenses || []).map((item) => ({ ...item, amount: Number(item.amount || 0) }))
  const lastApplied = (state?.history || []).findLast((item) => item.type === 'MONTHLY_EXPENSE')

  return (
    <FinancesView
      balance={balance}
      reserve={reserve}
      annualRate={Number(finance.emergencyReserve?.annualYieldRate || 0)}
      netWorth={assets && {
        total: balance + reserve + assets.vehicles - assets.debts,
        detail: assets.vehicles > 0 || assets.debts > 0 ? `Saldo, reserva e ${game.courier ? 'carro' : 'veículos'}, menos dívidas` : 'Saldo mais reserva',
      }}
      expenses={expenses.filter((item) => item.type === 'STANDARD').map((item) => ({ id: item.id, label: game.expenseLabels?.[item.category] || item.category, amount: item.amount, included: item.included }))}
      custom={expenses.filter((item) => item.type === 'CUSTOM')}
      monthlyTotal={Number(finance.monthlyExpenseTotal || 0)}
      lastApplied={lastApplied && `na semana ${lastApplied.operationalWeek}`}
      busy={busy}
      onAdjustBalance={(value) => operate('balance', financeApi.adjustBalance, {
        expectedBalance: balance.toFixed(2),
        newBalance: value.toFixed(2),
        note: 'Correção manual pela tela de saldo',
      })}
      onDeposit={(amount) => operate('deposit', financeApi.depositReserve, { amount: amount.toFixed(2) })}
      onWithdraw={(amount, reason) => operate('withdraw', financeApi.withdrawReserve, { amount: amount.toFixed(2), reason })}
      onUpdateExpense={(item, amount) => updateExpense(item, { amount: amount.toFixed(2) })}
      onAddCustom={({ name, amount, included }) => save(() => financeApi.createExpense(game.id, career.serverCareerId, { ...context(), name, amount: amount.toFixed(2), included }))}
      onToggleCustom={(item, included) => updateExpense(item, { included })}
      onRemoveCustom={(item) => save(() => financeApi.deleteExpense(game.id, career.serverCareerId, item.id, context()))}
      onApply={() => operate('apply', financeApi.applyExpenses)}
    />
  )
}
