import { useEffect, useState } from 'react'
import { formatRating } from '../../config/courier.js'
import { careerApi } from '../../lib/careerApi.js'
import { setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { cdlApi } from '../../lib/cdlApi.js'
import { formatCurrency } from '../../lib/money.js'
import { payrollApi } from '../../lib/payrollApi.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { WEEKDAY_OPTIONS } from '../../lib/tripWeek.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import { Field, Stat } from '../ui/Field.jsx'
import LoadState from '../ui/LoadState.jsx'

// O fim da Fase 0: pagar o curso ou deixar uma transportadora pagar.
export default function CdlTab({ career, onOpenTab, onObtained }) {
  const game = useGame()
  const confirm = useConfirm()
  const toast = useToast()
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [carrierName, setCarrierName] = useState('')
  const [effectiveDay, setEffectiveDay] = useState(WEEKDAY_OPTIONS[0].value)
  const [busy, setBusy] = useState(false)
  const [settlement, setSettlement] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    cdlApi.status(game.id, career.serverCareerId, { signal: controller.signal })
      .then((next) => { if (!controller.signal.aborted) setStatus(next) })
      .catch((nextError) => { if (!controller.signal.aborted) setError(nextError) })
    payrollApi.getEmploymentSettlement(game.id, career.serverCareerId, { signal: controller.signal })
      .then((quote) => { if (!controller.signal.aborted) setSettlement(Number(quote?.amount || 0)) })
      .catch(() => { /* É só uma prévia: quem calcula e paga a rescisão é o servidor. */ })
    return () => controller.abort()
  }, [attempt, career.serverCareerId, career.serverVersion, game.id])

  if (!status) {
    return <LoadState loading={!error} loadingText="Carregando a CDL…" title="A CDL não carregou" error={error} onRetry={() => setAttempt((value) => value + 1)} />
  }

  const money = (value) => formatCurrency(value, status.currency)
  const balance = Number(status.balance || 0)
  const price = Number(status.schoolPrice || 0)
  const deliveries = Number(status.deliveries || 0)
  const rating = Number(status.averageRating || 0)
  const requiredRating = Number(status.requiredRating || 0)
  const canPay = balance >= price
  const enoughDeliveries = deliveries >= status.requiredDeliveries
  const goodRating = rating >= requiredRating

  async function obtain(funding) {
    const carrier = carrierName.trim()
    if (carrier.length < 2) {
      toast.error('Informe a transportadora em que você vai trabalhar.')
      document.getElementById('cdl-carrier')?.focus()
      return
    }
    const sponsored = funding === 'CARRIER'
    const accepted = await confirm({
      title: 'Tirar a CDL?',
      message: `Você ${status.companyName ? `sai da ${status.companyName}` : 'deixa as entregas'} e começa na ${carrier} como caminhoneiro de Nível 1. ${sponsored
        ? `A transportadora paga o curso, e você fica nela até o Nível 2. Se sair antes, devolve ${money(price)}.`
        : `${money(price)} saem do saldo.`}${settlement > 0 ? ` A rescisão de ${money(settlement)} cai no saldo.` : ''} A Fase 0 termina aqui.`,
      confirmLabel: 'Tirar a CDL',
      tone: 'success',
    })
    if (!accepted) return
    setBusy(true)
    try {
      await cdlApi.obtain(game.id, career.serverCareerId, {
        funding,
        carrierName: carrier,
        effectiveDay: effectiveDay.toUpperCase(),
        expectedOperationalWeek: Number(career.currentOperationalWeek || 1),
        expectedBalance: balance.toFixed(2),
      })
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: 'A CDL não saiu' })
      setBusy(false)
      setAttempt((value) => value + 1)
      return
    }
    toast.success(`Você agora é caminhoneiro na ${carrier}.`, { title: 'CDL na mão' })
    onObtained?.()
    try {
      const [next, events] = await Promise.all([
        careerApi.get(game.id, career.serverCareerId),
        careerApi.events(game.id, career.serverCareerId).catch(() => undefined),
      ])
      setServerCareerSnapshot(game.id, career.id, next, events)
      window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, { detail: { careerId: career.id, gameId: game.id, source: 'server-cdl' } }))
    } catch {
      // A CDL já está salva; ao recarregar, a carreira abre na Fase 1.
      window.location.reload()
    }
  }

  return (
    <>
      <div className="stat-row">
        <Stat label="Saldo" value={money(balance)} detail={canPay ? 'Cobre o curso' : `Faltam ${money(price - balance)} para o curso`} />
        <Stat label="Entregas" value={deliveries} detail="Na Fase 0" />
        <Stat label="Nota média" value={deliveries > 0 ? formatRating(rating) : '—'} detail="De 1 a 5 estrelas" />
      </div>

      {status.weekOpen && (
        <div className="note warning with-action" role="status">
          <div><strong>Feche a semana primeiro</strong><p>Há entregas que ainda não entraram no holerite. Gere o holerite e volte aqui.</p></div>
          <button className="button secondary compact" type="button" onClick={() => onOpenTab('payslip')}>Abrir o holerite</button>
        </div>
      )}

      <section className="panel">
        <header className="panel-heading"><h2>Para onde você vai com a CDL</h2><p>Você deixa as entregas e entra em uma transportadora, no Nível 1. Saldo, contas e dívidas vão junto.</p></header>
        <div className="field-grid">
          <Field label="Transportadora"><input id="cdl-carrier" value={carrierName} maxLength="160" onChange={(event) => setCarrierName(event.target.value)} placeholder="Ex.: Pacific Horizon Logistics" autoComplete="off" /></Field>
          <Field label="Primeiro dia nela">
            <select value={effectiveDay} onChange={(event) => setEffectiveDay(event.target.value)}>{WEEKDAY_OPTIONS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}</select>
          </Field>
        </div>
      </section>

      <section className="card-grid" aria-label="Como pagar o curso">
        <article className={`panel qualification-card${canPay ? ' ready' : ''}`}>
          <h2>Você paga o curso</h2>
          <p>Vale o dinheiro que você juntou ou um empréstimo.</p>
          <ul className="checklist">
            <li className={canPay ? 'done' : ''}>{money(price)} no saldo{!canPay && <small>Faltam {money(price - balance)}</small>}</li>
            <li className="done">Livre para trocar de empresa depois</li>
          </ul>
          <button className="button primary" type="button" disabled={busy || !canPay || status.weekOpen} onClick={() => obtain('OWN_MONEY')}>{canPay ? `Pagar ${money(price)}` : 'Saldo insuficiente'}</button>
          {!canPay && <button className="button quiet" type="button" onClick={() => onOpenTab('financing')}>Ver empréstimos</button>}
        </article>
        <article className={`panel qualification-card${status.sponsorshipAvailable ? ' ready' : ''}`}>
          <h2>A transportadora paga</h2>
          <p>Você fica nela até o Nível 2. Se sair antes, devolve {money(price)}.</p>
          <ul className="checklist">
            <li className={enoughDeliveries ? 'done' : ''}>{status.requiredDeliveries} entregas{!enoughDeliveries && <small>Faltam {status.requiredDeliveries - deliveries}</small>}</li>
            <li className={goodRating ? 'done' : ''}>Nota média de {formatRating(requiredRating)} ou mais{!goodRating && <small>{deliveries > 0 ? `Hoje está em ${formatRating(rating)}` : 'Você ainda não tem nota'}</small>}</li>
          </ul>
          <button className="button primary" type="button" disabled={busy || !status.sponsorshipAvailable || status.weekOpen} onClick={() => obtain('CARRIER')}>{status.sponsorshipAvailable ? 'Aceitar o curso' : 'Ainda não disponível'}</button>
        </article>
      </section>
    </>
  )
}
