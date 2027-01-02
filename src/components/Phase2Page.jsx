import { useEffect, useRef, useState } from 'react'
import { careerApi } from '../lib/careerApi.js'
import { setServerCareerSnapshot } from '../lib/careerServerState.js'
import { formatCurrency } from '../lib/money.js'
import { phase2Api } from '../lib/phase2Api.js'
import { CAREER_UPDATED_EVENT } from '../lib/storage.js'
import { WEEKDAY_OPTIONS, weekdayLabel } from '../lib/tripWeek.js'
import { vehicleApi } from '../lib/vehicleApi.js'
import { useGame } from './GameContext.jsx'
import { useToast } from './ToastProvider.jsx'
import AppLink from './ui/AppLink.jsx'
import { Field } from './ui/Field.jsx'
import LoadState from './ui/LoadState.jsx'

function operationId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
}

const SETTLEMENT_LABELS = {
  UNUSED_LEAVE: 'Férias não tiradas',
  EXTRA_MONTHLY_PAY: '13º e 14º proporcionais',
  HOLIDAY_ALLOWANCE: 'Adicional de férias',
  SEVERANCE_FUND: 'Fundo de rescisão (TFR)',
}

// A Itália tem só o 13º; os outros países com salário extra têm os dois.
function settlementLabel(code, countryCode) {
  if (code === 'EXTRA_MONTHLY_PAY' && countryCode === 'IT') return '13º proporcional'
  return SETTLEMENT_LABELS[code] || 'Outros valores'
}

const locationsOf = (game) => (game.id === 'ets2' ? game.countryOptions : game.stateOptions) || []

function locationName(game, countryCode, stateCode) {
  const code = game.id === 'ets2' ? countryCode : stateCode
  return locationsOf(game).find((item) => item.code === code)?.name || code || 'não informado'
}

// O acerto com a empresa antiga e a escolha da transportadora, antes de a Fase 2 começar.
function TransitionForm({ career, transition, onCompleted }) {
  const game = useGame()
  const ets2 = game.id === 'ets2'
  // Repetir um pedido que ficou sem resposta usa o mesmo número, para o servidor não registrar duas vezes.
  const operation = useRef(null)
  const [form, setForm] = useState({ affiliation: 'CURRENT_COMPANY', carrierName: '', carrierLocation: '', effectiveDay: '' })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const settlementItems = Array.isArray(transition.settlementItems) ? transition.settlementItems : []
  const money = (value) => formatCurrency(value, transition.displayCurrency)
  const otherCompany = form.affiliation === 'OTHER_COMPANY'
  const set = (key) => (event) => { setForm((current) => ({ ...current, [key]: event.target.value })); setError(null) }

  async function submit(event) {
    event.preventDefault()
    const carrierName = form.carrierName.trim()
    if (otherCompany && !carrierName) return setError('Informe o nome da nova transportadora.')
    if (otherCompany && !form.carrierLocation) return setError(`Escolha o ${ets2 ? 'país' : 'estado'} da nova transportadora.`)
    if (!form.effectiveDay) return setError('Escolha o dia em que a mudança passa a valer.')

    operation.current ||= operationId()
    setSubmitting(true)
    try {
      await onCompleted(await phase2Api.completeTransition(game.id, career.serverCareerId, {
        operationId: operation.current,
        affiliation: form.affiliation,
        ...(otherCompany ? { carrierName, [ets2 ? 'carrierCountryCode' : 'carrierStateCode']: form.carrierLocation } : {}),
        effectiveDay: form.effectiveDay,
        expectedBalance: Number(transition.currentBalance || 0).toFixed(2),
      }))
    } catch (nextError) {
      setError(nextError?.message || 'O servidor não respondeu. Tente de novo em instantes.')
      setSubmitting(false)
    }
  }

  return (
    <section className="panel phase2-transition" aria-labelledby="phase2-transition-title">
      <header className="panel-heading">
        <h2 id="phase2-transition-title">Falta combinar com quem você vai rodar</h2>
        <p>Você comprou o caminhão e deixa de ser funcionário da {transition.previousCompanyName}. Agora escolha a transportadora em que vai trabalhar como agregado.</p>
      </header>
      <dl className="lines">
        {settlementItems.map((item) => (
          <div key={item.code}><dt>{settlementLabel(item.code, transition.terminationCountryCode)}{Number(item.grossAmount) > Number(item.amount) && <small>{money(item.grossAmount)} menos impostos</small>}</dt><dd>{money(item.amount)}</dd></div>
        ))}
        <div className="total"><dt>Rescisão da {transition.previousCompanyName}<small>{locationName(game, transition.terminationCountryCode, transition.terminationStateCode)}, semana {transition.terminationOperationalWeek}</small></dt><dd>{money(transition.statutorySettlementAmount)}</dd></div>
      </dl>
      <p className="form-hint">{transition.policySummary} A conta usa os salários já pagos: se ainda falta o último, <AppLink to={`${game.routes.phase1}?career=${encodeURIComponent(career.id)}&tab=payslip`}>gere o holerite</AppLink> antes de continuar.{transition.policySource && <> <a href={transition.policySource} target="_blank" rel="noreferrer">Ver a regra</a></>}</p>

      <form onSubmit={submit}>
        <fieldset disabled={submitting}>
          <div className="field-grid">
            <Field label="Transportadora">
              <select name="affiliation" value={form.affiliation} onChange={set('affiliation')}>
                <option value="CURRENT_COMPANY">Continuar com a {transition.previousCompanyName}</option>
                <option value="OTHER_COMPANY">Ir para outra empresa</option>
              </select>
            </Field>
            {otherCompany && (
              <>
                <Field label="Nome da transportadora"><input name="carrierName" value={form.carrierName} onChange={set('carrierName')} maxLength={160} placeholder={game.companyPlaceholder ? `Ex.: ${game.companyPlaceholder}` : undefined} required /></Field>
                <Field label={ets2 ? 'País da transportadora' : 'Estado da transportadora'} hint="Vai definir o pagamento por frete.">
                  <select name="carrierLocation" value={form.carrierLocation} onChange={set('carrierLocation')} required>
                    <option value="">Escolha</option>
                    {locationsOf(game).map((location) => <option value={location.code} key={location.code}>{ets2 && location.flag ? `${location.flag} ` : ''}{location.name}</option>)}
                  </select>
                </Field>
              </>
            )}
            <Field label="Vale a partir de">
              <select name="effectiveDay" value={form.effectiveDay} onChange={set('effectiveDay')} required>
                <option value="">Escolha o dia</option>
                {WEEKDAY_OPTIONS.map((day) => <option value={day.value.toUpperCase()} key={day.value}>{day.label}</option>)}
              </select>
            </Field>
          </div>
          {error && <p className="note error" role="alert">{error}</p>}
          <button className="button primary" type="submit">{submitting ? 'Salvando…' : 'Começar a Fase 2'}</button>
        </fieldset>
      </form>
    </section>
  )
}

export default function Phase2Page({ career, onBack }) {
  const game = useGame()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const connected = Boolean(career?.serverBacked && career?.serverCareerId)
  const inPhase2 = Number(career?.currentPhase || 1) >= 2

  useEffect(() => {
    if (!connected || !inPhase2) {
      setLoading(false)
      return undefined
    }
    const controller = new AbortController()
    const options = { signal: controller.signal }
    setLoading(true)
    setError(null)
    Promise.all([
      vehicleApi.list(game.id, career.serverCareerId, options),
      phase2Api.transition(game.id, career.serverCareerId, options),
    ]).then(([vehicles, transition]) => {
      if (controller.signal.aborted) return
      const items = Array.isArray(vehicles) ? vehicles : []
      setData({ vehicle: items.find((item) => item.status === 'ACTIVE') || items[0] || null, transition })
    }).catch((nextError) => {
      if (!controller.signal.aborted) setError(nextError)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [attempt, career?.serverCareerId, connected, game.id, inPhase2])

  async function completeTransition(transition) {
    setData((current) => ({ ...current, transition }))
    try {
      setServerCareerSnapshot(game.id, career.id, await careerApi.get(game.id, career.serverCareerId))
    } catch {
      // A mudança já está salva; a carreira é relida na próxima abertura.
    }
    window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, { detail: { careerId: career.id, gameId: game.id, source: 'phase2-transition' } }))
    toast.success(`Você agora é agregado da ${transition.carrierContract?.carrierName || transition.previousCompanyName}.`, { title: 'Fase 2 iniciada' })
  }

  const backButton = <button className="back-link" type="button" onClick={onBack}>← Fases</button>
  const phase1Link = (tab) => `${game.routes.phase1}?career=${encodeURIComponent(career?.id || '')}&tab=${tab}`

  if (!connected || !inPhase2) {
    return (
      <main className="page-shell narrow-shell">
        {backButton}
        <div className="empty-state">
          <h1>A Fase 2 ainda está bloqueada</h1>
          <p>{connected ? 'Ela abre quando você compra o primeiro caminhão, à vista ou financiado.' : 'Ela precisa de uma carreira salva na sua conta, com o primeiro caminhão comprado.'}</p>
          {connected && <AppLink className="button primary" to={phase1Link('financing')}>Comprar o caminhão</AppLink>}
        </div>
      </main>
    )
  }

  if (loading || error || !data?.vehicle) {
    return <main className="page-shell narrow-shell">{backButton}<LoadState loading={loading} loadingText="Carregando a Fase 2…" title="A Fase 2 não carregou" error={error} onRetry={() => setAttempt((value) => value + 1)} /></main>
  }

  const { vehicle, transition } = data
  const carrier = transition?.carrierContract

  return (
    <main className="page-shell narrow-shell">
      {backButton}
      <header className="page-heading"><h1>Fase 2: caminhão próprio</h1><p>{career.driverName}, com um {vehicle.make} {vehicle.model}.</p></header>

      {transition?.status === 'PENDING'
        ? <TransitionForm career={career} transition={transition} onCompleted={completeTransition} />
        : (
          <section className="panel">
            <header className="panel-heading"><h2>A Fase 2 ainda está em construção</h2><p>Os fretes como agregado, o combustível e a manutenção ainda não existem aqui. Seu caminhão, suas dívidas e seu saldo ficam guardados.</p></header>
            <div className="button-row">
              <AppLink className="button secondary" to={phase1Link('financing')}>Ver parcelas</AppLink>
              <AppLink className="button secondary" to={phase1Link('payslip')}>Ver holerites</AppLink>
            </div>
          </section>
        )}

      {carrier && (
        <section className="panel">
          <header className="panel-heading"><h2>Agregado da {carrier.carrierName}</h2></header>
          <dl className="lines">
            <div><dt>{game.id === 'ets2' ? 'País do contrato' : 'Estado do contrato'}<small>Vai definir o pagamento por frete</small></dt><dd>{locationName(game, carrier.jurisdictionCountryCode, carrier.jurisdictionStateCode)}</dd></div>
            <div><dt>Início</dt><dd>Semana {carrier.startedOperationalWeek}, {weekdayLabel(String(carrier.startedEffectiveDay || '').toLowerCase()).toLowerCase()}</dd></div>
          </dl>
        </section>
      )}

      <section className="panel">
        <header className="panel-heading"><h2>Seu caminhão</h2></header>
        <dl className="lines">
          <div><dt>Modelo</dt><dd>{[vehicle.make, vehicle.model, vehicle.modelYear].filter(Boolean).join(' ')}</dd></div>
          <div><dt>Compra</dt><dd>{formatCurrency(vehicle.purchasePrice, vehicle.displayCurrency)}<small>{vehicle.acquisitionType === 'FINANCED' ? 'Financiado' : 'À vista'}, semana {vehicle.acquiredOperationalWeek}</small></dd></div>
          <div><dt>Odômetro na compra</dt><dd>{Number(vehicle.initialOdometer || 0).toLocaleString('pt-BR')} {game.distanceUnit}</dd></div>
        </dl>
      </section>
    </main>
  )
}
