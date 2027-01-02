import { formatDistance, formatMoney, formatNumber } from '../../config/games.js'
import {
  currentWeekMiles,
  currentWeekTrips,
  isTripWeekLocked,
  mileagePaySummary,
  perDiemDaysForTrips,
  routeOverrunSummary,
  totalMiles,
  tripBreakMinutes,
  tripDistance,
  tripOdometerDistance,
  tripVehicleLabel,
} from '../../lib/phase1.js'
import { splitPayrollWork } from '../../lib/payrollWork.js'
import { formatTripWeekMoment } from '../../lib/tripWeek.js'
import { useGame } from '../GameContext.jsx'
import PremiumGate from '../premium/PremiumGate.jsx'
import AppLink from '../ui/AppLink.jsx'
import DataTable from '../ui/DataTable.jsx'
import Icon from '../ui/Icon.jsx'
import MileageChart from './MileageChart.jsx'
import TripForm from './TripForm.jsx'

function formatDateTime(value) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return value || '—'
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function WeekSummary({ state }) {
  const game = useGame()
  const trips = currentWeekTrips(state)
  const salaried = state.currentLevel <= 1
  const monthly = game.payrollPeriod === 'monthly'
  const { salariedTrips, mileageTrips, salaryShare } = splitPayrollWork([{ week: Number(state.currentWeek || 1), level: state.currentLevel }], trips)
  const beforePromotion = salaried || salariedTrips.length === 0 ? null : {
    distance: salariedTrips.reduce((sum, trip) => sum + tripDistance(trip), 0),
    // No ETS2 o salário é do mês, então a parte dele só aparece no holerite.
    salary: monthly ? 0 : (game.level1Gross * salaryShare) + routeOverrunSummary(salariedTrips, undefined, game.routeOverrunRate, game).pay,
  }
  const pay = mileagePaySummary(mileageTrips, game)
  const perDiem = perDiemDaysForTrips(monthly ? mileageTrips : trips).days
  const paidCategories = Object.entries(pay.totals).filter(([, value]) => value > 0)
  return (
    <section className="panel week-summary">
      <header className="panel-heading"><h2>Semana {state.currentWeek}</h2></header>
      <dl className="lines">
        <div><dt>Distância da semana</dt><dd>{formatDistance(currentWeekMiles(state), game)}</dd></div>
        <div><dt>Distância na carreira</dt><dd>{formatDistance(totalMiles(state), game)}</dd></div>
        {salaried
          ? <div><dt>Salário {game.payrollPeriodLabel}</dt><dd>{formatMoney(game.level1Gross, game)}</dd></div>
          : <>
            {beforePromotion && <div><dt>Antes da promoção<small>{formatDistance(beforePromotion.distance, game)}, {monthly ? 'pagos pelo salário do mês' : `salário do Nível 1 com ${game.overtimeLabel}`}</small></dt><dd>{monthly ? 'no holerite' : formatMoney(beforePromotion.salary, game)}</dd></div>}
            {paidCategories.map(([category, value]) => <div key={category}><dt>{game.payLabels[category]}<small>{formatDistance(value, game)} a {formatMoney(game.payRates[category], game)}</small></dt><dd>{formatMoney(value * game.payRates[category], game)}</dd></div>)}
          </>}
        {!salaried && perDiem > 0 && <div><dt>{game.perDiemLabel}<small>{perDiem} {perDiem === 1 ? 'dia' : 'dias'} a {formatMoney(game.perDiemRate, game)}</small></dt><dd>{formatMoney(perDiem * game.perDiemRate, game)}</dd></div>}
        {!salaried && <div className="total"><dt>Bruto da semana</dt><dd>{formatMoney(pay.gross + (beforePromotion?.salary || 0), game)}</dd></div>}
      </dl>
      <p className="form-hint">{salaried
        ? `No Nível 1 o salário é fixo. A distância conta para a promoção.`
        : `Estimativa antes dos impostos. ${perDiem > 0 ? `${game.perDiemLabel} é somado à parte.` : `${game.perDiemLabel} entra quando a viagem passa a noite fora.`}`}</p>
    </section>
  )
}

export default function TripsTab({ career, state, phase1Ended, onAddTrip, onSaveTripDraft, onSaveDefaultTruck, onDeleteTrip }) {
  const game = useGame()
  const locked = (trip) => career.serverBacked
    ? Number(trip.week || 1) !== Number(state.currentWeek)
    : isTripWeekLocked(state, trip.week, game)

  const columns = [
    { key: 'route', label: 'Viagem', className: 'main', render: (trip) => <><strong>{trip.origin || '—'} → {trip.destination || '—'}</strong>{trip.cargo && <small>{trip.cargo}</small>}</> },
    { key: 'week', label: 'Semana', render: (trip) => trip.week || 1 },
    { key: 'when', label: 'Saída e chegada', render: (trip) => <>{formatTripWeekMoment(trip.departureDay, trip.departureTime) || formatDateTime(trip.departureAt)}<small>{formatTripWeekMoment(trip.arrivalDay, trip.arrivalTime) || formatDateTime(trip.arrivalAt)}</small></> },
    { key: 'distance', label: 'Distância', className: 'number', render: (trip) => formatDistance(tripDistance(trip), game) },
    {
      key: 'type', label: 'Tipo', render: (trip) => {
        const empty = trip.type === 'Deadhead'
        const category = game.payLabels[trip.payCategory]
        return <>{empty ? game.tripTypes.deadhead : game.tripTypes.loaded}{!empty && trip.payCategory && trip.payCategory !== 'normal' && category && <small>{category}</small>}{game.id === 'ets2' && <small>Pausa de {tripBreakMinutes(trip, game)} min</small>}</>
      },
    },
    {
      key: 'truck', label: 'Caminhão', render: (trip) => {
        const odometer = tripOdometerDistance(trip)
        return <>{tripVehicleLabel(trip) || '—'}{odometer != null && <small>{formatNumber(trip.odometerStart)} → {formatNumber(trip.odometerEnd)} {game.distanceUnit}, percorrido: {formatDistance(odometer, game)}</small>}</>
      },
    },
    { key: 'actions', label: '', className: 'actions', render: (trip) => locked(trip) ? <small>Semana fechada</small> : <button className="button quiet danger compact" type="button" onClick={() => onDeleteTrip(trip)}><Icon name="trash" />Excluir</button> },
  ]

  return (
    <>
      <div className="split-layout">
        {phase1Ended ? (
          <section className="panel" data-tour="trip-form">
            <header className="panel-heading"><h2>As viagens de empregado terminaram</h2><p>Você comprou o caminhão e deixou a empresa. As viagens antigas continuam abaixo; as novas vão acontecer na Fase 2.</p></header>
            <AppLink className="button primary" to={`${game.routes.phase2}?career=${encodeURIComponent(career.id)}`}>Abrir a Fase 2</AppLink>
          </section>
        ) : (
          <TripForm key={career.serverBacked ? `server-trip-form:${JSON.stringify(state.tripDraft || {})}` : 'local-trip-form'} career={career} state={state} onAdd={onAddTrip} onSaveDraft={onSaveTripDraft} onSaveDefaultTruck={onSaveDefaultTruck} />
        )}
        <WeekSummary state={state} />
      </div>

      <section className="panel">
        <header className="panel-heading"><h2>Viagens registradas</h2></header>
        <DataTable label="Viagens registradas" columns={columns} rows={[...state.trips].reverse()} rowKey={(trip) => trip.id} empty="As viagens que você enviar aparecem aqui." />
      </section>

      {state.trips.length > 0 && (
        <PremiumGate feature="ADVANCED_CHARTS" variant="chart">
          <MileageChart trips={state.trips} />
        </PremiumGate>
      )}
    </>
  )
}
