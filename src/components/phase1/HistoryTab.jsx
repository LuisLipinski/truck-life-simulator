import { formatMoney } from '../../config/games.js'
import { careerEventDescription, careerEventLabel } from '../../lib/careerEvents.js'
import { WEEKDAY_OPTIONS, weekdayLabel } from '../../lib/tripWeek.js'
import { useGame } from '../GameContext.jsx'
import PremiumGate from '../premium/PremiumGate.jsx'
import DataTable from '../ui/DataTable.jsx'
import { Stat } from '../ui/Field.jsx'
import { BarChart, LineChart } from './Charts.jsx'

const list = (value) => Array.isArray(value) ? value : []
const newestFirst = (items) => [...items].reverse()
const movementAmount = (item) => Number(item.amount ?? item.value ?? 0)
const periodDeposit = (period) => Number(period.net ?? period.deposit ?? period.netPay ?? 0)

// Carreiras antigas guardavam data de calendário; hoje só o dia da semana faz sentido no jogo.
function effectiveDay(value) {
  const label = weekdayLabel(value)
  if (label) return label
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) {
    const date = new Date(`${value}T00:00:00Z`)
    if (!Number.isNaN(date.getTime())) return WEEKDAY_OPTIONS[(date.getUTCDay() + 6) % 7].label
  }
  return '—'
}

export default function HistoryTab({ career, state }) {
  const game = useGame()
  const monthly = game.payrollPeriod === 'monthly'
  const money = (value) => formatMoney(value, game)
  const history = list(state.history)
  const closedPeriods = list(state.closedWeeks)
  const incidents = list(state.incidents)
  const careerEvents = list(career?.events)
  const periodLabel = (period) => period.periodType === 'month' || period.month ? `Mês ${period.month}` : `Semana ${period.week || '—'}`

  const balanceData = history
    .filter((item) => Number.isFinite(Number(item.balance)))
    .slice(-12)
    .map((item) => ({ label: item.desc || item.description || 'Movimentação', value: Number(item.balance) }))
  const depositData = closedPeriods.slice(-8).map((period) => ({ label: periodLabel(period), value: periodDeposit(period) }))

  return (
    <>
      <div className="stat-row history-summary-grid" data-tour="history-summary">
        <Stat label="Movimentações" value={history.length} />
        <Stat label={monthly ? 'Meses fechados' : 'Semanas fechadas'} value={closedPeriods.length} />
        <Stat label="Ocorrências" value={incidents.length} />
        <Stat label="Mudanças na carreira" value={careerEvents.length} />
      </div>

      <section className="career-charts-grid" aria-label="Gráficos do dinheiro">
        <PremiumGate feature="ADVANCED_CHARTS" variant="chart">
          <LineChart title="Evolução do saldo" description="O saldo depois de cada uma das últimas 12 movimentações." data={balanceData} formatValue={money} emptyText="Com duas movimentações o gráfico aparece." />
        </PremiumGate>
        <PremiumGate feature="ADVANCED_CHARTS" variant="chart">
          <BarChart title={`Depósitos por ${monthly ? 'mês' : 'semana'}`} description={`O que caiu no saldo ${monthly ? 'nos últimos meses fechados' : 'nas últimas semanas fechadas'}.`} data={depositData} formatValue={money} emptyText="Feche um holerite para começar a comparar." />
        </PremiumGate>
      </section>

      <PremiumGate feature="FULL_HISTORY">
        <>
          <section className="panel">
            <header className="panel-heading"><h2>Movimentações do saldo</h2><p>Da mais recente para a mais antiga.</p></header>
            <DataTable
              label="Movimentações do saldo"
              rows={newestFirst(history)}
              rowKey={(item, index) => item.id || `${history.length - index}`}
              empty="Salários, contas e cobranças aparecem aqui."
              columns={[
                { key: 'description', label: 'Descrição', className: 'main', render: (item) => item.desc || item.description || '—' },
                { key: 'amount', label: 'Valor', className: 'number', render: (item) => <span className={movementAmount(item) < 0 ? 'negative' : 'positive'}>{money(movementAmount(item))}</span> },
                { key: 'balance', label: 'Saldo depois', className: 'number', render: (item) => money(item.balance) },
              ]}
            />
          </section>

          <section className="panel">
            <header className="panel-heading"><h2>{monthly ? 'Meses fechados' : 'Semanas fechadas'}</h2></header>
            <DataTable
              label={monthly ? 'Meses fechados' : 'Semanas fechadas'}
              rows={newestFirst(closedPeriods)}
              rowKey={(period, index) => period.id || `${closedPeriods.length - index}`}
              empty="Nenhum holerite gerado ainda."
              columns={[
                { key: 'period', label: 'Período', className: 'main', render: (period) => <>{periodLabel(period)}{monthly && list(period.weeks).length > 0 && <small>Semanas {period.weeks.join(', ')}</small>}</> },
                { key: 'gross', label: 'Bruto', className: 'number', render: (period) => money(period.gross ?? period.totalGross ?? 0) },
                { key: 'perDiem', label: game.perDiemLabel, className: 'number', render: (period) => money(period.perDiem ?? period.perDiemAmount ?? 0) },
                { key: 'incidents', label: 'Ocorrências', className: 'number', render: (period) => money(period.incidentDeduction ?? period.incidentDeductions ?? 0) },
                { key: 'deposit', label: 'Depósito', className: 'number', render: (period) => <strong>{money(periodDeposit(period))}</strong> },
              ]}
            />
          </section>

          <section className="panel">
            <header className="panel-heading"><h2>Mudanças na carreira</h2><p>Trocas de empresa, de base e correções de perfil.</p></header>
            <DataTable
              label="Mudanças na carreira"
              rows={newestFirst(careerEvents)}
              rowKey={(event, index) => event.id || `${careerEvents.length - index}`}
              empty="Nenhuma mudança até aqui."
              columns={[
                { key: 'event', label: 'Mudança', className: 'main', render: (event) => <strong>{careerEventLabel(event.type)}</strong> },
                { key: 'detail', label: 'De → para', render: (event) => careerEventDescription(event) },
                { key: 'day', label: 'Vale desde', render: (event) => effectiveDay(event.effectiveDate) },
              ]}
            />
          </section>
        </>
      </PremiumGate>
    </>
  )
}
