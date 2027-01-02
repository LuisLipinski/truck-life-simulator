import { useEffect, useMemo, useState } from 'react'
import { formatDistance } from '../../config/games.js'
import { careerApi } from '../../lib/careerApi.js'
import { setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { dueAmount } from '../../lib/financing.js'
import { financingApi } from '../../lib/financingApi.js'
import { formatCurrency } from '../../lib/money.js'
import { payrollApi } from '../../lib/payrollApi.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { weekdayLabel } from '../../lib/tripWeek.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import AppLink from '../ui/AppLink.jsx'
import { Field } from '../ui/Field.jsx'
import MoneyInput from '../ui/MoneyInput.jsx'
import LoadState from '../ui/LoadState.jsx'
import { ClosedPayslips, FiscalSources, MonthWeeks, PaidDistance, PayslipLines, WorkedDays } from './PayslipParts.jsx'
import ServerAutoReserveControl from './ServerAutoReserveControl.jsx'

const OWN_ACCOUNT_CODES = ['OWN_DELIVERIES', 'OWN_CAR_COST', 'SELF_EMPLOYMENT_TAX', 'OWN_INCOME_TAX']
const SETTINGS = ['level1Gross', 'routeOverrunRate', 'benefits', 'perDiemRate']
const list = (value) => Array.isArray(value) ? value : []

function generatedAt(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function periodTitle(payslip, game) {
  return game.id === 'ets2' ? `Mês ${payslip.payrollMonth || '—'}` : `Semana ${payslip.operationalWeek || payslip.endOperationalWeek || '—'}`
}

const EUROPEAN_TAXES = {
  INCOME_TAX: 'Imposto de renda',
  PENSION_INSURANCE: 'Previdência',
  HEALTH_INSURANCE: 'Seguro-saúde',
  CARE_INSURANCE: 'Seguro de cuidados',
  UNEMPLOYMENT_INSURANCE: 'Seguro-desemprego',
  DISABILITY_INSURANCE: 'Seguro por invalidez',
  SICKNESS_INSURANCE: 'Seguro-doença',
  SOCIAL_CONTRIBUTIONS: 'Contribuições sociais',
}

function taxLabel(line, game) {
  if (game.id === 'ets2' && EUROPEAN_TAXES[line.code]) return EUROPEAN_TAXES[line.code]
  if (line.code === 'STATE_INCOME_TAX' && game.stateName) return `${game.stateName} Income Tax`
  if (line.code === 'STATE_PAYROLL_TAX') return game.stateCode === 'CA' ? 'California SDI' : `${game.stateName || 'State'} payroll contribution`
  return line.label || line.code
}

// Prévia e holerite gerado têm a mesma composição; aqui ela vira o formato que a tela mostra.
function toPayslip(source, game) {
  const lines = list(source.lines)
  const line = (code) => lines.find((item) => item.code === code)
  const taxes = lines
    .filter((item) => item.type === 'DEDUCTION' && !['BENEFITS', 'INCIDENT_DEDUCTION', ...OWN_ACCOUNT_CODES].includes(item.code))
    .map((item) => ({ label: taxLabel(item, game), amount: Number(item.amount || 0) }))
  const overtime = line('ROUTE_OVERRUN')
  const perDiem = line('PER_DIEM')
  // O salário só vem com a fração do período quando houve promoção no meio dele.
  const salary = line('BASE_SALARY')
  const bonus = line('CUSTOMER_BONUS')
  const [deliveries, carCost, selfEmploymentTax, ownIncomeTax] = OWN_ACCOUNT_CODES.map(line)
  const amount = (item) => Number(item?.amount || 0)
  return {
    selfEmployed: Boolean(source.contextSnapshot?.selfEmployed),
    ownAccount: deliveries ? {
      distance: Number(deliveries.quantity || 0),
      rate: deliveries.rate,
      income: amount(deliveries),
      costRate: carCost?.rate,
      cost: amount(carCost),
      selfEmploymentTax: amount(selfEmploymentTax),
      incomeTax: amount(ownIncomeTax),
      net: amount(deliveries) - amount(carCost) - amount(selfEmploymentTax) - amount(ownIncomeTax),
    } : null,
    gross: Number(source.grossAmount || 0),
    promotionSalary: salary?.quantity == null ? 0 : Number(salary.amount || 0),
    // Quem recebe por distância também tem dias longos, mas só o Nível 1 recebe hora extra por eles.
    overtime: overtime ? { minutes: Number(source.overrunMinutes ?? Number(overtime.quantity || 0) * 60), rate: overtime.rate, amount: Number(overtime.amount || 0) } : null,
    customerBonus: bonus ? { amount: Number(bonus.amount || 0), rating: Number(bonus.quantity || 0) } : null,
    taxes: taxes.length > 0 ? taxes : [{ label: 'Impostos', amount: Number(source.taxAmount || 0) }],
    benefits: Number(source.benefitsAmount || 0),
    net: Number(source.netSalaryAmount || 0),
    perDiem: { amount: Number(source.perDiemAmount || 0), days: Number(perDiem?.quantity || 0), rate: perDiem?.rate },
    incidents: Number(source.incidentDeductionAmount || 0),
    deposit: Number(source.depositAmount || 0),
  }
}

function toWorkedDays(days) {
  return list(days).map((day) => ({
    week: day.operationalWeek,
    day: weekdayLabel(String(day.day || '').toLowerCase()) || 'Dia',
    elapsed: Number(day.elapsedMinutes || 0),
    pause: Number(day.breakMinutes || 0),
    worked: Number(day.workedMinutes || 0),
    extra: Number(day.overrunMinutes || 0),
  }))
}

export default function ServerPayslipTab({ career, state, phase1Ended = false }) {
  const game = useGame()
  const confirm = useConfirm()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [contracts, setContracts] = useState([])
  const [form, setForm] = useState(null)
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [reserveDirty, setReserveDirty] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  // Depois de uma resposta incerta, nada novo é enviado até a tela confirmar o que o servidor tem.
  const [uncertain, setUncertain] = useState(false)

  const monthly = game.id === 'ets2'
  const currentWeek = Math.max(1, Number(career?.currentOperationalWeek || 1))
  const currentMonth = Math.max(1, Number(career?.currentPayrollMonth || 1))
  const alone = Boolean(career?.selfEmployed)
  const periodName = monthly ? `Mês ${currentMonth}` : `Semana ${currentWeek}`

  async function fetchData() {
    const [periods, payslips, settings, preview] = await Promise.all([
      payrollApi.listPeriods(game.id, career.serverCareerId),
      payrollApi.listPayslips(game.id, career.serverCareerId),
      payrollApi.getSettings(game.id, career.serverCareerId),
      payrollApi.getPreview(game.id, career.serverCareerId),
    ])
    return { periods: list(periods), payslips: list(payslips), settings, preview }
  }

  function apply(next) {
    setData(next)
    setForm(next.settings && Object.fromEntries(SETTINGS.map((key) => [key, String(next.settings[key] ?? '')])))
    setSettingsDirty(false)
    setError(null)
    setUncertain(false)
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchData()
      .then((next) => { if (active) apply(next) })
      .catch((nextError) => { if (active) setError(nextError) })
      .finally(() => { if (active) setLoading(false) })
    financingApi.listContracts(game.id, career.serverCareerId)
      .then((next) => { if (active) setContracts(list(next)) })
      .catch(() => { /* Sem os contratos, só falta o aviso da parcela; a cobrança é do servidor. */ })
    return () => { active = false }
  }, [career.serverCareerId, game.id])

  const closedWeeks = useMemo(
    () => list(data?.periods).filter((period) => Number(period.payrollMonth) === currentMonth).map((period) => Number(period.operationalWeek)).sort((a, b) => a - b),
    [currentMonth, data],
  )

  async function refreshCareer() {
    const next = await careerApi.get(game.id, career.serverCareerId)
    setServerCareerSnapshot(game.id, career.id, next)
    window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, { detail: { careerId: career.id, gameId: game.id, source: 'server-payroll' } }))
    return next
  }

  // Devolve a carreira atualizada, ou null quando algo salvo não pôde ser relido.
  async function refreshAll() {
    try {
      const [updatedCareer, nextData, nextContracts] = await Promise.all([
        refreshCareer(),
        fetchData(),
        financingApi.listContracts(game.id, career.serverCareerId).catch(() => null),
      ])
      apply(nextData)
      if (nextContracts) setContracts(list(nextContracts))
      return updatedCareer
    } catch {
      setUncertain(true)
      return null
    }
  }

  async function synchronize() {
    setBusy('sync')
    if (await refreshAll()) toast.success('Está tudo em dia com o servidor.')
    else toast.error('O servidor ainda não respondeu. Tente de novo em instantes.')
    setBusy(null)
  }

  function retry() {
    setLoading(true)
    fetchData().then(apply).catch(setError).finally(() => setLoading(false))
  }

  // Sem resposta, o pedido pode ter sido gravado mesmo assim: procura o registro antes de dizer que falhou.
  // Uma recusa (4xx) é definitiva; só um conflito pede para atualizar a tela.
  async function recoverFromFailure(failure, load, match, title) {
    const refused = failure?.status >= 400 && failure.status < 500
    if (!refused) {
      try {
        const saved = list(await load(game.id, career.serverCareerId)).find(match)
        if (saved) return saved
      } catch {
        // Continua sem confirmação.
      }
    }
    setUncertain(!refused || failure.status === 409)
    setBusy(null)
    toast.error(failure?.message || 'O servidor não respondeu.', { title: refused ? title : 'O servidor não confirmou' })
    return null
  }

  async function closeWeek() {
    const week = currentWeek
    const confirmed = await confirm({
      title: `Encerrar a Semana ${week}?`,
      message: `As viagens dela não poderão mais ser excluídas. A Semana ${week + 1} começa, e o salário cai no holerite do mês.`,
      confirmLabel: 'Encerrar semana',
      tone: 'success',
    })
    if (!confirmed) return
    setBusy('close')
    try {
      await payrollApi.closeOperationalWeek(game.id, career.serverCareerId, week)
    } catch (nextError) {
      const saved = await recoverFromFailure(nextError, payrollApi.listPeriods, (period) => Number(period.operationalWeek) === week, 'A semana não foi encerrada')
      if (!saved) return
    }
    await refreshAll()
    setBusy(null)
    const missing = game.minWeeksPerPayroll - closedWeeks.length - 1
    toast.success(missing > 0
      ? `Falta${missing === 1 ? '' : 'm'} ${missing} ${missing === 1 ? 'semana' : 'semanas'} para o holerite do mês.`
      : 'O holerite do mês já pode ser gerado.', { title: `Semana ${week} encerrada` })
  }

  async function generatePayslip() {
    const week = currentWeek
    const month = currentMonth
    const currency = data.preview?.displayCurrency || game.currency
    const money = (value) => formatCurrency(value, currency)
    const due = contracts.reduce((total, contract) => total + dueAmount(contract, { week, month }, game.id), 0)
    const confirmed = await confirm({
      title: monthly ? `Gerar o holerite do ${periodName}?` : `Fechar a ${periodName}?`,
      message: [
        Number(data.preview?.totalDistance || 0) === 0 && `Você não registrou ${game.courier ? 'entregas' : 'viagens'} ${monthly ? 'neste mês' : 'nesta semana'}.`,
        data.preview?.ready && `O depósito é de ${money(data.preview.depositAmount)}.`,
        due > 0 && `Em seguida saem ${money(due)} de parcelas que vencem agora.`,
        monthly ? `Entram as semanas ${closedWeeks.join(', ')}.` : `As ${game.courier ? 'entregas' : 'viagens'} da semana não poderão mais ser excluídas, e a próxima começa.`,
      ].filter(Boolean).join(' '),
      confirmLabel: alone ? 'Fechar semana' : 'Gerar holerite',
      tone: 'success',
    })
    if (!confirmed) return

    setBusy('generate')
    const balanceBefore = Number(career.currentBalance ?? NaN)
    let created
    try {
      created = await payrollApi.generatePayslip(game.id, career.serverCareerId, { expectedOperationalWeek: week, expectedPayrollMonth: month })
    } catch (nextError) {
      created = await recoverFromFailure(nextError, payrollApi.listPayslips, (payslip) => monthly
        ? Number(payslip.payrollMonth) === month
        : Number(payslip.operationalWeek ?? payslip.endOperationalWeek) === week, 'O holerite não foi gerado')
      if (!created) return
    }
    const updated = await refreshAll()
    setBusy(null)
    const credit = Number(created.balanceCreditAmount || 0)
    const reserved = Number(created.reserveContributionAmount || 0)
    const installments = updated && Number.isFinite(balanceBefore) ? balanceBefore + credit - Number(updated.balance || 0) : 0
    toast.success([
      `${money(created.depositAmount)} depositados${reserved > 0 ? `, com ${money(reserved)} guardados na reserva` : ''}.`,
      installments > 0.004 && `${money(installments)} pagaram as parcelas do período.`,
      updated && `Seu saldo agora é ${money(updated.balance)}.`,
    ].filter(Boolean).join(' '), { title: `${periodTitle(created, game)} ${monthly ? 'fechado' : 'fechada'}`, duration: 7000 })
  }

  async function saveSettings(event) {
    event.preventDefault()
    setBusy('settings')
    try {
      const settings = await payrollApi.updateSettings(game.id, career.serverCareerId, {
        expectedOperationalWeek: currentWeek,
        expectedPayrollMonth: monthly ? currentMonth : null,
        ...Object.fromEntries(SETTINGS.map((key) => [key, Number(form[key])])),
      })
      apply({ ...data, settings, preview: await payrollApi.getPreview(game.id, career.serverCareerId) })
      toast.success('O holerite já usa os novos valores.')
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: 'Os valores não foram salvos' })
    } finally {
      setBusy(null)
    }
  }

  if (loading || !data) {
    return <LoadState loading={loading} loadingText="Carregando o holerite…" title="O holerite não carregou" error={error} onRetry={retry} />
  }

  const { preview, settings, payslips } = data
  const level = Number(settings?.currentLevel || preview?.level || career?.currentLevel || 1)
  const currency = preview?.displayCurrency || settings?.displayCurrency || game.currency
  const money = (value) => formatCurrency(value, currency)
  const distance = Number(preview?.totalDistance || 0)
  const salaried = alone ? false : level === 1 || list(preview?.lines).some((line) => line.code === 'BASE_SALARY')
  const mileageLines = list(preview?.lines).filter((line) => line.code?.startsWith('MILEAGE_'))
  const paysPerDiem = level > 1 || !monthly
  const ready = !monthly || closedWeeks.length >= game.minWeeksPerPayroll
  const due = contracts.reduce((total, contract) => total + dueAmount(contract, { week: currentWeek, month: currentMonth }, game.id), 0)
  const unpaidTrips = distance > 0 || (state?.trips || []).some((trip) => Number(trip.week) >= currentWeek)
  const nothingToPay = phase1Ended && !unpaidTrips
  const settingsField = (key, label, ariaLabel, hint) => (
    <Field label={label} hint={hint}>
      <MoneyInput aria-label={ariaLabel} disabled={!settings?.editable || Boolean(busy)} value={form[key]} onChange={(amount) => { setForm((current) => ({ ...current, [key]: amount })); setSettingsDirty(true) }} />
    </Field>
  )

  return (
    <>
      {uncertain && (
        <div className="note warning with-action" role="alert">
          <div><strong>O servidor não confirmou a última operação</strong><p>Atualize antes de continuar, para não fechar o mesmo período duas vezes.</p></div>
          <button className="button secondary compact" type="button" disabled={busy === 'sync'} onClick={synchronize}>{busy === 'sync' ? 'Atualizando…' : 'Atualizar agora'}</button>
        </div>
      )}
      {monthly && !nothingToPay && <MonthWeeks month={currentMonth} closedWeeks={closedWeeks} currentWeek={currentWeek} disabled={Boolean(busy) || uncertain} busy={busy === 'close'} onClose={closeWeek} />}

      {nothingToPay ? (
        <section className="panel" data-tour="payslip-preview">
          <header className="panel-heading"><h2>Não há mais holerite de empregado</h2><p>Você deixou a empresa quando comprou o caminhão, e todas as viagens daquela época já foram pagas.</p></header>
          <AppLink className="button primary" to={`${game.routes.phase2}?career=${encodeURIComponent(career.id)}`}>Abrir a Fase 2</AppLink>
        </section>
      ) : (
        <div className="split-layout">
          <section className="panel payslip-preview-card" data-tour="payslip-preview">
            <header className="panel-heading"><h2>{alone ? `${periodName} por conta própria` : `${phase1Ended ? 'Último holerite' : 'Holerite'}: ${periodName}`}</h2><p>{distance > 0 ? `${formatDistance(distance, game)} no período.` : `Nenhuma ${game.courier ? 'entrega' : 'viagem'} ${monthly ? 'nas semanas encerradas' : 'nesta semana'} até agora.`}</p></header>
            {preview?.ready
              ? <PayslipLines payslip={toPayslip(preview, game)} money={money} />
              : <p className="empty-inline">{monthly ? 'Encerre a primeira semana para ver a prévia.' : `Registre uma ${game.courier ? 'entrega' : 'viagem'} para ver a prévia.`}</p>}
            {due > 0 && <p className="note"><strong>Parcelas de {money(due)} vencem agora.</strong> Elas saem do saldo logo depois do depósito.</p>}
            <button className="button primary" type="button" disabled={!ready || Boolean(busy) || uncertain || settingsDirty || reserveDirty} onClick={generatePayslip}>{busy === 'generate' ? (alone ? 'Fechando a semana…' : 'Gerando holerite…') : alone ? 'Fechar semana e receber' : monthly ? 'Gerar holerite mensal e depositar' : 'Gerar holerite e depositar'}</button>
            {(settingsDirty || reserveDirty) && <p className="form-hint">Salve {settingsDirty ? 'os valores' : 'o aporte da reserva'} para liberar o holerite.</p>}
          </section>

          <div className="stack">
            {salaried && <WorkedDays days={toWorkedDays(preview?.dailyWorkBreakdown)} />}
            {mileageLines.length > 0 && <PaidDistance distance={mileageLines.reduce((total, line) => total + Number(line.quantity || 0), 0)} money={money} categories={mileageLines.map((line) => ({ label: game.payLabels[line.code.replace('MILEAGE_', '').toLowerCase()] || line.label, distance: Number(line.quantity), rate: Number(line.rate) }))} />}

            {form && !alone && (
              <details className="panel disclosure payslip-settings">
                <summary>Ajustar os valores <small>{[salaried && 'salário, hora extra', paysPerDiem && game.perDiemLabel.toLowerCase(), 'descontos'].filter(Boolean).join(', ')}</small></summary>
                <form className="disclosure-body" onSubmit={saveSettings}>
                  {!settings.editable && <p className="form-hint">O mês já tem semana encerrada. Os valores podem ser ajustados no próximo.</p>}
                  {salaried && (
                    <div className="field-grid">
                      {settingsField('level1Gross', `Salário ${game.payrollPeriodLabel} bruto`, 'Salário N1')}
                      {settingsField('routeOverrunRate', `Valor por hora de ${game.overtimeLabel}`, 'Route Overrun por hora')}
                    </div>
                  )}
                  {paysPerDiem && settingsField('perDiemRate', `${game.perDiemLabel} por dia`, game.perDiemLabel)}
                  {settingsField('benefits', 'Outros descontos', 'Benefícios', 'Plano de saúde, previdência. Os impostos já são calculados.')}
                  {settingsDirty && <button className="button secondary" type="submit" disabled={!settings.editable || Boolean(busy) || uncertain}>{busy === 'settings' ? 'Salvando…' : 'Salvar valores'}</button>}
                </form>
              </details>
            )}
            <ServerAutoReserveControl career={career} disabled={Boolean(busy) || uncertain || settingsDirty} onDirtyChange={setReserveDirty} />
            <FiscalSources />
          </div>
        </div>
      )}

      <ClosedPayslips items={payslips.map((payslip) => ({
        id: payslip.id,
        title: periodTitle(payslip, game),
        detail: [Number(payslip.contextSnapshot?.careerPhase ?? 1) === 0 ? (payslip.contextSnapshot?.selfEmployed ? 'por conta própria' : 'entregador') : `nível ${payslip.level}`, formatDistance(payslip.totalDistance, game), generatedAt(payslip.generatedAt)].filter(Boolean).join(', '),
        money: (value) => formatCurrency(value, payslip.displayCurrency),
        payslip: toPayslip(payslip, game),
        note: Number(payslip.reserveContributionAmount || 0) > 0 && `${formatCurrency(payslip.reserveContributionAmount, payslip.displayCurrency)} foram para a reserva e ${formatCurrency(payslip.balanceCreditAmount, payslip.displayCurrency)} para o saldo.`,
      }))} />
    </>
  )
}
