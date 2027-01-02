import { Fragment } from 'react'
import { formatRating, perMile } from '../../config/courier.js'
import { formatDistance, formatMoney } from '../../config/games.js'
import { formatDuration } from '../../lib/tripWeek.js'
import { useGame } from '../GameContext.jsx'

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// Linhas do holerite. Valores zerados só aparecem quando ajudam a entender a conta.
export function PayslipLines({ payslip, money }) {
  const game = useGame()
  const { gross, promotionSalary, overtime, customerBonus, taxes, benefits, net, perDiem, ownAccount, incidents, deposit, selfEmployed } = payslip
  const salary = selfEmployed ? [] : [
    {
      label: 'Salário bruto',
      value: gross,
      detail: [
        promotionSalary > 0 && `Inclui ${money(promotionSalary)} de salário do Nível 1, até a promoção`,
        overtime?.minutes > 0 && `Inclui ${formatDuration(overtime.minutes)} de ${game.overtimeLabel} a ${money(overtime.rate)}/h: ${money(overtime.amount)}`,
        customerBonus && `Inclui ${money(customerBonus.amount)} de bônus pela nota média ${formatRating(customerBonus.rating)}`,
      ].filter(Boolean),
    },
    ...taxes.map((tax) => ({ label: tax.label, value: -tax.amount })),
    benefits > 0 && { label: 'Outros descontos', value: -benefits },
    { label: 'Salário líquido', value: net, kind: 'total' },
    perDiem?.amount > 0 && { label: game.perDiemLabel, value: perDiem.amount, detail: perDiem.days > 0 && `${perDiem.days} ${perDiem.days === 1 ? 'dia' : 'dias'} × ${money(perDiem.rate)}` },
  ]
  const own = ownAccount ? [
    { label: 'Entregas por conta própria', value: ownAccount.income, detail: `${formatDistance(ownAccount.distance, game)} × ${perMile(ownAccount.rate, game)}` },
    { label: 'Custo do carro', value: -ownAccount.cost, detail: `${perMile(ownAccount.costRate, game)} por milha: combustível, manutenção, seguro e desgaste` },
    { label: 'Imposto de autônomo', value: -ownAccount.selfEmploymentTax },
    ownAccount.incomeTax > 0 && { label: 'Imposto de renda dessas entregas', value: -ownAccount.incomeTax },
    { label: 'Rendimento por conta própria', value: ownAccount.net, kind: 'total' },
  ] : []
  const rows = [
    ...salary,
    ...own,
    incidents > 0 && { label: 'Multas e acidentes', value: -incidents },
    { label: 'Depósito', value: deposit, kind: 'deposit' },
  ].filter(Boolean)
  return (
    <dl className="lines payslip-lines">
      {rows.map(({ label, value, detail, kind }) => (
        <div className={kind} key={label}><dt>{label}{[detail].flat().filter(Boolean).map((line) => <small key={line}>{line}</small>)}</dt><dd>{money(value)}</dd></div>
      ))}
    </dl>
  )
}

// Horas por dia: { week, day, elapsed, pause, worked, extra }, em minutos.
export function WorkedDays({ days }) {
  const game = useGame()
  if (days.length === 0) return null
  return (
    <section className="panel worked-days">
      <header className="panel-heading"><h2>Horas trabalhadas</h2><p>{game.id === 'ets2' ? 'Passou de 8 horas líquidas no dia, conta hora extra.' : `Passou de 8 horas no dia, conta ${game.courier ? 'hora extra' : game.overtimeLabel}.`}</p></header>
      <dl className="lines">
        {days.map(({ week, day, elapsed, pause, worked, extra }) => (
          <div key={`${week}-${day}`}>
            <dt>{capitalize(day)}<small>Semana {week}{pause > 0 && `, ${formatDuration(elapsed)} menos ${formatDuration(pause)} de pausa`}</small></dt>
            <dd>{formatDuration(worked)}{extra > 0 && <small className="positive">+{formatDuration(extra)} extra</small>}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function PaidDistance({ distance, categories, money }) {
  const game = useGame()
  return (
    <section className="panel">
      <header className="panel-heading"><h2>{formatDistance(distance, game)} pagos</h2></header>
      <dl className="lines">
        {categories.map(({ label, distance: covered, rate }) => <div key={label}><dt>{label}<small>{formatDistance(covered, game)} × {money(rate)}</small></dt><dd>{money(covered * rate)}</dd></div>)}
      </dl>
    </section>
  )
}

// No ETS2 o salário é mensal: a pessoa encerra de quatro a cinco semanas antes de receber.
export function MonthWeeks({ month, closedWeeks, currentWeek, disabled, busy, onClose }) {
  const game = useGame()
  const missing = Math.max(0, game.minWeeksPerPayroll - closedWeeks.length)
  const full = closedWeeks.length >= game.maxWeeksPerPayroll
  return (
    <section className="panel month-weeks" data-tour="payroll-period">
      <div>
        <h2>Semanas do mês {month}</h2>
        <ol className="week-dots" aria-label={`${closedWeeks.length} de ${game.minWeeksPerPayroll} semanas encerradas`}>
          {Array.from({ length: game.maxWeeksPerPayroll }, (_, index) => (
            <li key={index} className={index < closedWeeks.length ? 'closed' : index >= game.minWeeksPerPayroll ? 'optional' : ''}>{closedWeeks[index] ?? ''}</li>
          ))}
        </ol>
        <p>{full
          ? 'O mês está completo. Gere o holerite para abrir o próximo.'
          : missing > 0
            ? `Encerre mais ${missing} ${missing === 1 ? 'semana' : 'semanas'} para receber.`
            : 'Já dá para gerar o holerite. A quinta semana é opcional.'}</p>
      </div>
      {!full && <button className="button secondary" type="button" disabled={disabled} onClick={onClose}>{busy ? 'Encerrando…' : `Encerrar Semana ${currentWeek}`}</button>}
    </section>
  )
}

export function FiscalSources() {
  const game = useGame()
  const sources = [
    ...(game.financeSources || []),
    ...(game.cityMarketSources || []),
    ...(game.currency !== game.baseCurrency ? game.exchangeRateSources || [] : []),
  ]
  const uniqueSources = [...new Map(sources.map((source) => [source[1], source])).values()]
  return (
    <details className="panel disclosure">
      <summary>De onde vêm os impostos <small>{game.countryName || game.stateName}</small></summary>
      <div className="disclosure-body">
        <p>{game.taxAssumptions} É uma estimativa para a simulação, não uma folha oficial.</p>
        {game.currency !== game.baseCurrency && <p>As contas são feitas em {game.baseCurrency} e convertidas pela cotação de {game.exchangeRateAsOf}: 1 {game.baseCurrency} = {formatMoney(game.exchangeRate, game)}.</p>}
        {uniqueSources.length > 0 && <p className="form-hint">Fontes: {uniqueSources.map(([label, url], index) => <Fragment key={url}>{index > 0 && ', '}<a href={url} target="_blank" rel="noreferrer">{label}</a></Fragment>)}</p>}
      </div>
    </details>
  )
}

// Holerites já gerados, do mais novo para o mais antigo: { id, title, detail, payslip, money, note, days }.
export function ClosedPayslips({ items }) {
  const game = useGame()
  return (
    <section className="panel">
      <header className="panel-heading"><h2>{game.payrollPeriod === 'monthly' ? 'Meses fechados' : 'Semanas fechadas'}</h2></header>
      {items.length === 0 ? <p className="empty-inline">Os holerites gerados ficam guardados aqui.</p> : (
        <div className="closed-payslips">
          {items.map(({ id, title, detail, payslip, money, note, children }, index) => (
            <details className="disclosure" key={id} open={index === 0}>
              <summary><span>{title}<small>{detail}</small></span><strong>{money(payslip.deposit)}</strong></summary>
              <div className="disclosure-body"><PayslipLines payslip={payslip} money={money} />{note && <p className="form-hint">{note}</p>}{children}</div>
            </details>
          ))}
        </div>
      )}
    </section>
  )
}
