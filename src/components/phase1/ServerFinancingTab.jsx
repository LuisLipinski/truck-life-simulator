import { useEffect, useRef, useState } from 'react'
import { careerApi } from '../../lib/careerApi.js'
import { setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { dueAmount } from '../../lib/financing.js'
import { financingApi } from '../../lib/financingApi.js'
import { formatCurrency, moneyPayload, parseMoney } from '../../lib/money.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { vehicleApi } from '../../lib/vehicleApi.js'
import { activeVehicle } from '../../lib/vehicles.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import AppLink from '../ui/AppLink.jsx'
import { Stat } from '../ui/Field.jsx'
import LoadState from '../ui/LoadState.jsx'
import ContractCard from './financing/ContractCard.jsx'
import LoanPanel from './financing/LoanPanel.jsx'
import VehiclePurchase from './financing/VehiclePurchase.jsx'

const list = (value) => Array.isArray(value) ? value : []

function operationId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
}

function OwnedVehicle({ vehicle, careerId }) {
  const game = useGame()
  const condition = { USED: 'usado', NEW: 'novo' }[vehicle.vehicleCondition]
  return (
    <section className="panel">
      <header className="panel-heading with-action">
        <div>
          <h2>{vehicle.make} {vehicle.model}</h2>
          <p>{[game.courier ? 'Seu carro' : 'Seu caminhão', condition, vehicle.modelYear, vehicle.acquisitionType === 'FINANCED' ? 'financiado' : 'comprado à vista'].filter(Boolean).join(', ')}. {game.courier ? 'Use em entregas por conta própria.' : 'Fase 2 desbloqueada.'}</p>
        </div>
        {!game.courier && <AppLink className="button primary" to={`${game.routes.phase2}?career=${encodeURIComponent(careerId)}`}>Abrir a Fase 2</AppLink>}
      </header>
      <dl className="lines">
        <div><dt>Preço de compra</dt><dd>{formatCurrency(vehicle.purchasePrice, vehicle.displayCurrency)}</dd></div>
        <div><dt>Odômetro na compra</dt><dd>{Number(vehicle.initialOdometer || 0).toLocaleString('pt-BR')} {game.distanceUnit}</dd></div>
        <div><dt>Quando</dt><dd>{vehicle.acquiredPayrollMonth ? `Mês ${vehicle.acquiredPayrollMonth}, semana` : 'Semana'} {vehicle.acquiredOperationalWeek}</dd></div>
      </dl>
    </section>
  )
}

export default function ServerFinancingTab({ career }) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // Repetir um pedido que ficou sem resposta usa o mesmo número, para o servidor não cobrar duas vezes.
  const operationIds = useRef({})

  const period = { week: Number(career.currentOperationalWeek || 1), month: Number(career.currentPayrollMonth || 1) }
  const balance = Number(career.currentBalance || 0)

  async function fetchData() {
    const [contracts, vehicles] = await Promise.all([
      financingApi.listContracts(game.id, career.serverCareerId),
      vehicleApi.list(game.id, career.serverCareerId),
    ])
    return { contracts: list(contracts), vehicles: list(vehicles) }
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchData()
      .then((next) => { if (active) setData(next) })
      .catch((nextError) => { if (active) setError(nextError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [career.serverCareerId, game.id])

  function retry() {
    setLoading(true)
    fetchData().then((next) => { setData(next); setError(null) }).catch(setError).finally(() => setLoading(false))
  }

  async function refresh(source) {
    const [nextData, nextCareer] = await Promise.all([fetchData(), careerApi.get(game.id, career.serverCareerId)])
    setData(nextData)
    setServerCareerSnapshot(game.id, career.id, nextCareer)
    window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, { detail: { careerId: career.id, gameId: game.id, source } }))
  }

  async function operate({ key, send, success, failureTitle, source = 'server-financing' }) {
    operationIds.current[key] ||= operationId()
    setBusy(true)
    try {
      await send({
        operationId: operationIds.current[key],
        expectedOperationalWeek: period.week,
        ...(game.id === 'ets2' ? { expectedPayrollMonth: period.month } : {}),
        expectedBalance: balance.toFixed(2),
      })
      delete operationIds.current[key]
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: failureTitle })
      return false
    } finally {
      setBusy(false)
    }
    await refresh(source).catch(() => toast.warning('Foi salvo, mas a tela não atualizou. Recarregue a página antes de continuar.'))
    toast.success(...success)
    return true
  }

  function acquire(details, offer) {
    const type = offer ? 'FINANCED' : 'CASH'
    return operate({
      key: `vehicle:${type}:${JSON.stringify(details)}:${offer?.termPeriods || ''}`,
      send: (context) => vehicleApi.acquire(game.id, career.serverCareerId, {
        acquisitionType: type,
        ...(game.courier ? { vehicleKind: 'CAR' } : {}),
        ...details,
        ...(offer ? { financingTermPeriods: Number(offer.termPeriods) } : {}),
        ...context,
      }),
      success: game.courier
        ? [`${details.make} ${details.model} é seu. Agora dá para registrar entregas por conta própria.`, { title: 'Carro próprio' }]
        : [`${details.make} ${details.model} é seu. A Fase 2 está aberta.`, { title: 'Primeiro caminhão próprio' }],
      failureTitle: `O ${game.courier ? 'carro' : 'caminhão'} não foi comprado`,
      source: 'vehicle-acquired',
    })
  }

  function contractLoan(offer) {
    return operate({
      key: `loan:${offer.policyVersion}:${offer.termPeriods}:${offer.requestedAmount}`,
      send: (context) => financingApi.createContract(game.id, career.serverCareerId, {
        productType: 'PERSONAL_LOAN',
        requestedAmount: Number(offer.requestedAmount).toFixed(2),
        termPeriods: Number(offer.termPeriods),
        ...context,
      }),
      success: [`${formatCurrency(offer.requestedAmount, offer.displayCurrency)} caíram no saldo.`, { title: 'Empréstimo contratado' }],
      failureTitle: 'O empréstimo não foi contratado',
    })
  }

  async function pay(contract, paymentType, rawAmount = null) {
    const money = (value) => formatCurrency(value, contract.displayCurrency)
    const amount = paymentType === 'REGULAR'
      ? dueAmount(contract, period, game.id).toFixed(2)
      : paymentType === 'EXTRA_PRINCIPAL' ? moneyPayload(rawAmount) : null
    if (paymentType === 'EXTRA_PRINCIPAL' && (!amount || parseMoney(amount) <= 0)) {
      toast.error('Informe quanto pagar a mais, como 500,00.')
      return false
    }
    const copy = {
      REGULAR: { title: 'Pagar a parcela?', message: `${money(amount)} saem do saldo agora.`, confirmLabel: 'Pagar parcela', done: `${money(amount)} pagos.` },
      EXTRA_PRINCIPAL: { title: 'Amortizar a dívida?', message: `${money(amount)} saem do saldo e reduzem a dívida. As próximas parcelas ficam menores.`, confirmLabel: 'Amortizar', done: `${money(amount)} abatidos da dívida.` },
      PAYOFF: { title: 'Quitar o contrato?', message: `${money(contract.remainingPrincipal)} saem do saldo, mais os juros já vencidos. Você não paga os juros futuros.`, confirmLabel: 'Quitar contrato', done: 'Contrato quitado.' },
    }[paymentType]
    const accepted = await confirm({ title: copy.title, message: copy.message, confirmLabel: copy.confirmLabel, tone: 'warning' })
    if (!accepted) return false
    return operate({
      key: `payment:${contract.id}:${paymentType}:${amount || ''}`,
      send: (context) => financingApi.pay(game.id, career.serverCareerId, contract.id, { paymentType, ...context, ...(amount ? { amount } : {}) }),
      success: [copy.done],
      failureTitle: 'O pagamento não foi feito',
    })
  }

  if (loading || !data) {
    return <LoadState loading={loading} loadingText="Carregando empréstimos…" title="Os empréstimos não carregaram" error={error} onRetry={retry} />
  }

  const currency = career.currency || data.contracts[0]?.displayCurrency || game.currency
  const vehicle = activeVehicle(data.vehicles, game.courier ? 'CAR' : 'TRUCK')
  const purchase = !vehicle && <VehiclePurchase career={career} currency={currency} busy={busy} onAcquire={acquire} />
  const openContracts = data.contracts.filter((contract) => contract.status !== 'PAID_OFF')
  const paidContracts = data.contracts.filter((contract) => contract.status === 'PAID_OFF')

  return (
    <>
      <div className="stat-row">
        <Stat label="Saldo" value={formatCurrency(balance, currency)} tone={balance < 0 ? 'negative' : ''} />
        <Stat label="Dívida" value={formatCurrency(openContracts.reduce((total, contract) => total + Number(contract.remainingPrincipal || 0), 0), currency)} detail="Sem os juros futuros" />
        <Stat label="Contratos em aberto" value={openContracts.length} />
      </div>
      {openContracts.map((contract) => <ContractCard key={contract.id} contract={contract} period={period} busy={busy} onPay={pay} />)}
      {vehicle && <OwnedVehicle vehicle={vehicle} careerId={career.id} />}
      {game.courier && purchase}
      <LoanPanel career={career} currency={currency} busy={busy} onContract={contractLoan} />
      {!game.courier && purchase}
      {paidContracts.length > 0 && (
        <details className="panel disclosure">
          <summary>Contratos quitados <small>{paidContracts.length}</small></summary>
          <div className="disclosure-body">{paidContracts.map((contract) => <ContractCard key={contract.id} contract={contract} period={period} busy={busy} onPay={pay} />)}</div>
        </details>
      )}
    </>
  )
}
