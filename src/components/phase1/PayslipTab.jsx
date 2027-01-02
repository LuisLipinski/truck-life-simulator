import { useMemo, useState } from 'react'
import { formatDistance, formatMoney } from '../../config/games.js'
import {
  applyPendingIncidentDeductions,
  currentPayrollTrips,
  estimateTaxes,
  mileagePaySummary,
  monthlyEmergencyReserveYield,
  payrollWeeks,
  perDiemDaysForTrips,
  routeOverrunSummary,
  tripDistance,
  weeklyEmergencyReserveYield,
} from '../../lib/phase1.js'
import { payrollWeekLevels, splitPayrollWork } from '../../lib/payrollWork.js'
import { formatDuration, WEEKDAY_OPTIONS } from '../../lib/tripWeek.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import { CheckField, Field } from '../ui/Field.jsx'
import MoneyInput from '../ui/MoneyInput.jsx'
import { ClosedPayslips, FiscalSources, MonthWeeks, PaidDistance, PayslipLines, WorkedDays } from './PayslipParts.jsx'

const positive = (value) => Math.max(0, Number(value) || 0)
const now = () => new Date().toLocaleString('pt-BR')

function weekdayOf(date) {
  const index = (new Date(`${date}T00:00:00`).getDay() + 6) % 7
  return WEEKDAY_OPTIONS[index]?.label || date
}

function periodTitle(period) {
  return period.periodType === 'month' || period.month ? `Mês ${period.month}` : `Semana ${period.week || '—'}`
}

export default function PayslipTab({ career, state, commit }) {
  const game = useGame()
  const money = (value) => formatMoney(value, game)
  const toast = useToast()
  const confirm = useConfirm()
  const monthly = game.payrollPeriod === 'monthly'
  const [settings, setSettings] = useState({
    level1Gross: game.level1Gross,
    overtimeRate: game.routeOverrunRate,
    benefits: game.payrollBenefits ?? game.weeklyBenefits ?? 0,
    perDiemRate: game.perDiemRate,
  })
  const [autoReserve, setAutoReserve] = useState({
    enabled: Boolean(state.autoReserveContribution?.enabled),
    amount: state.autoReserveContribution?.amount ?? '',
  })
  const set = (key) => (value) => setSettings((current) => ({ ...current, [key]: value }))

  const level = Number(state.currentLevel || state.careerLevel || 1)
  const weekNumber = Number(state.currentWeek || 1)
  const monthNumber = Number(state.currentPayrollMonth || 1)
  const closedWeeks = useMemo(() => payrollWeeks(state, game), [game, state])
  const trips = useMemo(() => currentPayrollTrips(state, game), [game, state])
  // A promoção só muda o pagamento das viagens feitas depois dela.
  const { salariedTrips, mileageTrips, salaryShare } = useMemo(() => {
    const split = splitPayrollWork(payrollWeekLevels(closedWeeks, state), trips)
    return level === 1 ? { ...split, salaryShare: 1 } : split
  }, [closedWeeks, level, state, trips])
  const mileage = useMemo(() => mileagePaySummary(mileageTrips, game), [game, mileageTrips])
  // No Nível 1 só o ATS paga diária.
  const perDiemDays = useMemo(() => perDiemDaysForTrips(monthly ? mileageTrips : trips).days, [mileageTrips, monthly, trips])
  const work = useMemo(() => routeOverrunSummary(salariedTrips, undefined, game.routeOverrunRate, game), [game, salariedTrips])
  const distance = useMemo(() => trips.reduce((sum, trip) => sum + tripDistance(trip), 0), [trips])
  const ready = !monthly || closedWeeks.length >= game.minWeeksPerPayroll
  const periodName = monthly ? `Mês ${monthNumber}` : `Semana ${weekNumber}`

  function calculate() {
    const overtimeRate = positive(settings.overtimeRate)
    const salary = Math.round(positive(settings.level1Gross) * salaryShare * 100) / 100
    const overtimePay = Math.round((work.overrunMinutes * overtimeRate / 60) * 100) / 100
    const perDiem = perDiemDays * positive(settings.perDiemRate)
    const gross = salary + overtimePay + mileage.gross
    const taxBreakdown = estimateTaxes(gross, game)
    const taxesTotal = Object.values(taxBreakdown).reduce((sum, value) => sum + value, 0)
    const benefits = positive(settings.benefits)
    const net = gross - taxesTotal - benefits
    const beforeIncidents = Math.max(0, net + perDiem)
    const deductions = applyPendingIncidentDeductions(state.incidents, beforeIncidents, (incident) => {
      if (!monthly || !Number.isFinite(Number(incident.week))) return true
      const week = Number(incident.week)
      return week < Number(state.payPeriodStartWeek || 1) || closedWeeks.includes(week)
    })
    const paidCategories = Object.entries(mileage.totals).filter(([, covered]) => covered > 0)
    return {
      gross,
      promotionSalary: level === 1 ? 0 : salary,
      overtime: { minutes: work.overrunMinutes, rate: overtimeRate, amount: overtimePay },
      taxes: game.taxes.map(([key, label]) => ({ label, amount: taxBreakdown[key] || 0 })),
      taxBreakdown,
      taxesTotal,
      benefits,
      net,
      perDiem: { amount: perDiem, days: perDiemDays, rate: positive(settings.perDiemRate) },
      incidents: deductions.applied,
      incidentRecords: deductions.incidents,
      deposit: beforeIncidents - deductions.applied,
      reserveInterest: monthly ? monthlyEmergencyReserveYield(state.emergencyReserve) : weeklyEmergencyReserveYield(state.emergencyReserve),
      description: level === 1
        ? `Nível 1, salário ${game.payrollPeriodLabel}${work.overrunMinutes ? ` e ${formatDuration(work.overrunMinutes)} de ${game.overtimeLabel}` : ''}`
        : `Nível ${level}, ${[salary > 0 && 'salário até a promoção', ...paidCategories.map(([category, covered]) => `${game.payLabels[category]} ${formatDistance(covered, game)}`)].filter(Boolean).join(' e ') || `sem ${game.distanceName}`}`,
    }
  }

  const payslip = calculate()
  const paysPerDiem = level > 1 || !monthly

  async function closeWeek() {
    const confirmed = await confirm({
      title: `Encerrar a Semana ${weekNumber}?`,
      message: `${state.trips?.some((trip) => Number(trip.week || 1) === weekNumber) ? 'As viagens dela não poderão mais ser excluídas' : 'Ela não tem viagens registradas'}. A Semana ${weekNumber + 1} começa, e o salário cai no holerite do mês.`,
      confirmLabel: 'Encerrar semana',
      tone: 'success',
    })
    if (!confirmed) return
    commit({
      ...state,
      currentWeek: weekNumber + 1,
      closedOperationalWeeks: [...new Set([...(state.closedOperationalWeeks || []), weekNumber])].sort((a, b) => a - b),
      closedWeekLevels: { ...(state.closedWeekLevels || {}), [weekNumber]: level },
    })
    const missing = game.minWeeksPerPayroll - closedWeeks.length - 1
    toast.success(missing > 0
      ? `Falta${missing === 1 ? '' : 'm'} ${missing} ${missing === 1 ? 'semana' : 'semanas'} para o holerite do mês.`
      : 'O holerite do mês já pode ser gerado.', { title: `Semana ${weekNumber} encerrada` })
  }

  async function generatePayslip() {
    const contribution = autoReserve.enabled ? positive(autoReserve.amount) : 0
    if (autoReserve.enabled && contribution <= 0) {
      toast.error('Informe quanto guardar na reserva, ou desligue o aporte automático.')
      return
    }
    if (contribution > payslip.deposit) {
      toast.error(`O aporte automático não pode ser maior que o depósito ${monthly ? 'deste mês' : 'desta semana'}, de ${money(payslip.deposit)}.`)
      return
    }
    const confirmed = await confirm({
      title: monthly ? `Gerar o holerite do ${periodName}?` : `Fechar a ${periodName}?`,
      message: [
        trips.length === 0 && `Você não registrou viagens ${monthly ? 'neste mês' : 'nesta semana'}.`,
        `${money(payslip.deposit)} caem no saldo${contribution > 0 ? `, e ${money(contribution)} vão direto para a reserva` : ''}.`,
        monthly ? `Entram as semanas ${closedWeeks.join(', ')}.` : 'As viagens da semana não poderão mais ser excluídas, e a próxima começa.',
      ].filter(Boolean).join(' '),
      confirmLabel: 'Gerar holerite',
      tone: 'success',
    })
    if (!confirmed) return

    const balanceAfterSalary = Number(state.balance || 0) + payslip.deposit
    const nextBalance = balanceAfterSalary - contribution
    const reserveAfterContribution = Number(state.emergencyReserve || 0) + contribution
    const nextReserve = reserveAfterContribution + payslip.reserveInterest
    const closedPeriod = {
      periodType: monthly ? 'month' : 'week',
      week: monthly ? closedWeeks.at(-1) : weekNumber,
      month: monthly ? monthNumber : undefined,
      weeks: monthly ? closedWeeks : [weekNumber],
      startWeek: monthly ? closedWeeks[0] : weekNumber,
      endWeek: monthly ? closedWeeks.at(-1) : weekNumber,
      closedAt: now(),
      [game.distanceField]: distance,
      level,
      gross: payslip.gross,
      promotionSalary: payslip.promotionSalary,
      taxes: payslip.taxesTotal,
      taxBreakdown: payslip.taxBreakdown,
      benefits: payslip.benefits,
      netSalary: payslip.net,
      perDiem: payslip.perDiem.amount,
      incidentDeduction: payslip.incidents,
      reserveInterest: payslip.reserveInterest,
      deposit: payslip.deposit,
      desc: payslip.description,
      countryCode: game.countryCode,
      countryName: game.countryName,
      stateCode: game.stateCode,
      stateName: game.stateName,
      currency: game.currency,
      baseCurrency: game.baseCurrency || game.currency,
      exchangeRate: game.exchangeRate || 1,
      exchangeRateAsOf: game.exchangeRateAsOf || '',
      city: game.city || '',
      cityMarketLabel: game.cityMarketLabel || '',
      cityCostFactor: game.cityCostFactor || 1,
      citySalaryFactor: game.citySalaryFactor || 1,
      employer: career?.company || '',
      driverName: career?.driverName || '',
      routeElapsedMinutes: work.totalElapsedMinutes,
      routeBreakMinutes: work.totalBreakMinutes,
      routeWorkedMinutes: work.totalMinutes,
      routeOverrunHours: work.overrunHours,
      routeOverrunRate: salaryShare > 0 ? payslip.overtime.rate : 0,
      routeOverrunPay: payslip.overtime.amount,
    }
    const movement = (type, desc, amount, balance, reserve) => ({ date: now(), week: weekNumber, type, desc, value: amount, amount, balance, ...(reserve == null ? {} : { reserve }) })

    commit({
      ...state,
      balance: nextBalance,
      emergencyReserve: nextReserve,
      autoReserveContribution: { enabled: autoReserve.enabled, amount: contribution },
      currentWeek: monthly ? weekNumber : weekNumber + 1,
      currentPayrollMonth: monthly ? monthNumber + 1 : Number(state.currentPayrollMonth || 1),
      payPeriodStartWeek: monthly ? weekNumber : Number(state.payPeriodStartWeek || 1),
      incidents: payslip.incidentRecords,
      closedWeeks: [...(state.closedWeeks || []), closedPeriod],
      history: [
        ...(state.history || []),
        movement('Salário', `${periodName}: ${payslip.description}${payslip.incidents ? `, menos ${money(payslip.incidents)} de ocorrências` : ''}`, payslip.deposit, balanceAfterSalary),
        ...(contribution > 0 ? [movement('Reserva', `Aporte automático à reserva — ${periodName}`, -contribution, nextBalance, reserveAfterContribution)] : []),
        ...(payslip.reserveInterest > 0 ? [movement('Reserva', `Rendimento da reserva — ${periodName}`, payslip.reserveInterest, nextBalance, nextReserve)] : []),
      ],
    })
    toast.success(`${money(payslip.deposit)} depositados${contribution > 0 ? `, com ${money(contribution)} guardados na reserva` : ''}. Seu saldo agora é ${money(nextBalance)}.`, { title: `${periodName} ${monthly ? 'fechado' : 'fechada'}` })
  }

  const workedDays = work.days.map((day) => ({ week: day.week, day: weekdayOf(day.date), elapsed: day.elapsedMinutes, pause: day.breakMinutes, worked: day.minutes, extra: day.overrunMinutes }))
  const closedItems = [...(state.closedWeeks || [])].reverse().map((period, index, all) => ({
    id: `${all.length - index}`,
    title: periodTitle(period),
    detail: [period.periodType === 'month' && Array.isArray(period.weeks) && `semanas ${period.weeks.join(', ')}`, `nível ${period.level || 1}`, formatDistance(period.distance ?? period.miles, game), period.closedAt].filter(Boolean).join(', '),
    money,
    payslip: {
      gross: period.gross,
      promotionSalary: period.promotionSalary,
      overtime: { minutes: Number(period.routeOverrunHours || 0) * 60, rate: period.routeOverrunRate, amount: period.routeOverrunPay },
      taxes: [{ label: 'Impostos', amount: Number(period.taxes || 0) }],
      benefits: period.benefits,
      net: period.netSalary,
      perDiem: { amount: period.perDiem },
      incidents: period.incidentDeduction,
      deposit: period.deposit,
    },
  }))

  return (
    <>
      {monthly && <MonthWeeks month={monthNumber} closedWeeks={closedWeeks} currentWeek={weekNumber} onClose={closeWeek} />}
      <div className="split-layout">
        <section className="panel payslip-preview-card" data-tour="payslip-preview">
          <header className="panel-heading"><h2>Holerite: {periodName}</h2><p>{trips.length === 0 ? `Nenhuma viagem ${monthly ? 'nas semanas encerradas' : 'nesta semana'} até agora.` : `${trips.length} ${trips.length === 1 ? 'viagem' : 'viagens'}, ${formatDistance(distance, game)}.`}</p></header>
          <PayslipLines payslip={payslip} money={money} />
          <button className="button primary" type="button" disabled={!ready} onClick={generatePayslip}>{monthly ? 'Gerar holerite mensal e depositar' : 'Gerar holerite e depositar'}</button>
        </section>

        <div className="stack">
          <WorkedDays days={workedDays} />
          {mileage.gross > 0 && <PaidDistance distance={mileageTrips.reduce((sum, trip) => sum + tripDistance(trip), 0)} money={money} categories={Object.entries(mileage.totals).filter(([, covered]) => covered > 0).map(([category, covered]) => ({ label: game.payLabels[category], distance: covered, rate: game.payRates[category] }))} />}

          <details className="panel disclosure payslip-settings">
            <summary>Ajustar os valores <small>{[salaryShare > 0 && 'salário, hora extra', paysPerDiem && game.perDiemLabel.toLowerCase(), 'descontos'].filter(Boolean).join(', ')}</small></summary>
            <div className="disclosure-body">
              {salaryShare > 0 && (
                <div className="field-grid">
                  <Field label={`Salário ${game.payrollPeriodLabel} bruto`}><MoneyInput value={settings.level1Gross} onChange={set('level1Gross')} /></Field>
                  <Field label={`Valor por hora de ${game.overtimeLabel}`}><MoneyInput value={settings.overtimeRate} onChange={set('overtimeRate')} /></Field>
                </div>
              )}
              {paysPerDiem && <Field label={`${game.perDiemLabel} por dia`}><MoneyInput value={settings.perDiemRate} onChange={set('perDiemRate')} /></Field>}
              <Field label="Outros descontos" hint="Plano de saúde, previdência. Os impostos já são calculados."><MoneyInput value={settings.benefits} onChange={set('benefits')} /></Field>
            </div>
          </details>

          <section className="panel payslip-reserve-auto">
            <CheckField label={`Guardar uma parte na reserva a cada ${monthly ? 'mês' : 'semana'}`} checked={autoReserve.enabled} onChange={(event) => setAutoReserve((current) => ({ ...current, enabled: event.target.checked }))} />
            {autoReserve.enabled && <Field className="payslip-reserve-amount" label="Quanto guardar"><MoneyInput value={autoReserve.amount} onChange={(amount) => setAutoReserve((current) => ({ ...current, amount }))} placeholder="0,00" /></Field>}
          </section>

          <FiscalSources />
        </div>
      </div>
      <ClosedPayslips items={closedItems} />
    </>
  )
}
