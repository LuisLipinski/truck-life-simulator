import { useState } from 'react'
import { CAR_COST_PER_MILE_USD, COURIER_CARGOS, duringCompanyHours, isDelivery, OWN_RATE_PER_MILE_USD, ownDeliveryEarnings, perMile } from '../../config/courier.js'
import { formatDistance, formatMoney } from '../../config/games.js'
import {
  suggestedTripBreakMinutes,
  tripDistance,
  tripOdometerDistance,
  validPayCategories,
} from '../../lib/phase1.js'
import { buildWeeklyDateTimeRange, formatDuration, formatTripWeekMoment, overlappingTrip, WEEKDAY_OPTIONS } from '../../lib/tripWeek.js'
import CityAutocomplete from '../CityAutocomplete.jsx'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import ChoiceField from '../ui/ChoiceField.jsx'
import { CheckField, Field } from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'
import RatingField from '../ui/RatingField.jsx'

const text = (value) => value == null ? '' : String(value)

const ROUTE_FIELDS = ['origin', 'originCompany', 'destination', 'destinationCompany', 'cargo', 'type', 'payCategory', 'distance', 'courierCargo']
const DETAIL_FIELDS = ['originCompany', 'destinationCompany', 'cargo', 'breakMinutes', 'odometerEnd']

function latestRecordedOdometerEnd(trips) {
  const trip = [...(trips || [])].reverse().find((item) => text(item?.odometerEnd).trim() !== '')
  return text(trip?.odometerEnd)
}

function emptyTrip({ truckMake = '', truckModel = '', odometerStart = '', payer = 'COMPANY' } = {}) {
  return {
    departureDay: '', departureTime: '', arrivalDay: '', arrivalTime: '',
    origin: '', originCompany: '', destination: '', destinationCompany: '',
    cargo: '', type: 'Loaded', payCategory: 'normal', distance: '', breakMinutes: '',
    truckMake, truckModel, odometerStart, odometerEnd: '',
    payer, courierCargo: COURIER_CARGOS[0].value, customerRating: '',
  }
}

function OwnEarnings({ miles }) {
  const game = useGame()
  const rate = Number(game.exchangeRate || 1)
  const { income, cost, profit } = ownDeliveryEarnings(miles, game)
  return (
    <p className="form-hint" aria-live="polite">{miles > 0
      ? `O cliente paga ${formatMoney(income, game)} e o carro custa ${formatMoney(cost, game)}. Sobram ${formatMoney(profit, game)} antes dos impostos.`
      : `O cliente paga ${perMile(OWN_RATE_PER_MILE_USD * rate, game)} por milha, e o carro custa ${perMile(CAR_COST_PER_MILE_USD * rate, game)}.`}</p>
  )
}

export default function TripForm({ career, state, onAdd, onSaveDraft, onSaveDefaultTruck }) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const courier = Boolean(game.courier)
  const vehicle = courier ? 'carro' : 'caminhão'
  // Entregas da Fase 0 e viagens de caminhão usam veículos diferentes.
  const sameWorkTrips = (state.trips || []).filter((trip) => isDelivery(trip) === courier)
  const savedTruckMake = text(career?.defaultTruckMake)
  const savedTruckModel = text(career?.defaultTruckModel)
  const hasSavedTruck = Boolean(savedTruckMake && savedTruckModel)
  const ownCar = courier ? state.ownCar : null
  const selfEmployed = courier && Boolean(career?.selfEmployed)
  const canChoosePayer = Boolean(ownCar) && !selfEmployed

  const [trip, setTrip] = useState(() => {
    const draft = state.tripDraft || {}
    const initial = emptyTrip({ truckMake: savedTruckMake, truckModel: savedTruckModel, odometerStart: lastOdometer(selfEmployed) })
    return Object.fromEntries(Object.entries(initial).map(([key, value]) => [key, draft[key] == null ? value : String(draft[key])]))
  })
  const [keepTruckSaved, setKeepTruckSaved] = useState(() => state.tripDraft?.keepTruckSaved == null ? hasSavedTruck : Boolean(state.tripDraft.keepTruckSaved))
  const [detailsOpen, setDetailsOpen] = useState(() => DETAIL_FIELDS.some((key) => text(state.tripDraft?.[key]).trim() !== ''))
  const [submitting, setSubmitting] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)

  const set = (key) => (valueOrEvent) => {
    const value = valueOrEvent?.target ? valueOrEvent.target.value : valueOrEvent
    setTrip((current) => ({ ...current, [key]: value }))
  }

  const empty = trip.type === 'Deadhead'
  const own = selfEmployed || (canChoosePayer && trip.payer === 'OWN')
  const categories = validPayCategories(state, game.id)
  const payCategory = empty ? 'deadhead' : (categories.includes(trip.payCategory) ? trip.payCategory : 'normal')
  const paidByDistance = state.currentLevel > 1
  const lastTrip = sameWorkTrips.at(-1)

  let schedule = null
  try {
    schedule = buildWeeklyDateTimeRange(trip.departureDay, trip.departureTime, trip.arrivalDay, trip.arrivalTime)
  } catch {
    // A mensagem aparece ao enviar; enquanto a pessoa preenche, só não há prévia.
  }
  const elapsedMinutes = schedule ? Math.round((new Date(schedule.arrivalAt) - new Date(schedule.departureAt)) / 60000) : 0
  const distance = Number(trip.distance)
  const validDistance = Number.isFinite(distance) && distance > 0
  const averageSpeed = elapsedMinutes > 0 && validDistance ? distance / (elapsedMinutes / 60) : 0
  const impossible = averageSpeed > game.maxAverageSpeed
  const breakSuggestion = suggestedTripBreakMinutes(schedule || {}, game)
  const odometerDistance = tripOdometerDistance(trip)
  const odometerDifference = odometerDistance == null || !validDistance ? null : Math.round((odometerDistance - distance) * 100) / 100

  // O carro próprio e o da empresa têm odômetros diferentes.
  function lastOdometer(ownVehicle) {
    return latestRecordedOdometerEnd(sameWorkTrips.filter((item) => Boolean(item.ownAccount) === ownVehicle))
  }

  function choosePayer(payer) {
    setTrip((current) => ({ ...current, payer, odometerStart: lastOdometer(payer === 'OWN') }))
  }

  function copyLastTrip({ reverse = false } = {}) {
    const source = {
      ...Object.fromEntries(ROUTE_FIELDS.filter((key) => lastTrip[key] != null).map((key) => [key, text(lastTrip[key])])),
      type: lastTrip.type === 'Deadhead' ? 'Deadhead' : 'Loaded',
      distance: text(tripDistance(lastTrip)),
    }
    setTrip((current) => ({
      ...current,
      ...source,
      ...(reverse ? {
        origin: source.destination,
        originCompany: source.destinationCompany,
        destination: source.origin,
        destinationCompany: source.originCompany,
        cargo: '',
      } : {}),
    }))
  }

  async function saveDraft() {
    if (submitting || savingDraft) return
    setSavingDraft(true)
    try {
      await onSaveDraft({ week: state.currentWeek, ...trip, keepTruckSaved, savedAt: new Date().toISOString() })
    } finally {
      setSavingDraft(false)
    }
  }

  // Devolve a primeira mensagem de erro, ou nada quando a viagem pode ser enviada.
  function problemWith(pauseMinutes) {
    if (!schedule) {
      try {
        buildWeeklyDateTimeRange(trip.departureDay, trip.departureTime, trip.arrivalDay, trip.arrivalTime)
      } catch (error) {
        return error.message
      }
      return 'Informe o dia da semana e o horário de saída e chegada.'
    }
    const crossing = overlappingTrip(schedule, state.trips, state.currentWeek)
    if (crossing) {
      return `Você já estava na estrada nesse horário: ${crossing.origin} → ${crossing.destination}, de ${formatTripWeekMoment(crossing.departureDay, crossing.departureTime)} até ${formatTripWeekMoment(crossing.arrivalDay, crossing.arrivalTime)}${Number(crossing.week || 1) === state.currentWeek ? '' : ', na semana passada'}. Mude o horário ou, se a viagem já é da semana seguinte, feche esta no Holerite.`
    }
    if (!trip.origin.trim() || !trip.destination.trim()) return 'Informe cidade de origem e destino.'
    if (!validDistance) return `Informe uma distância válida em ${game.distanceName}.`
    if (impossible) {
      return `${formatDistance(distance, game)} em ${formatDuration(elapsedMinutes)} dá ${Math.round(averageSpeed).toLocaleString('pt-BR')} ${game.distanceUnit}/h de média. Confira os horários e a distância.`
    }
    if (own && !selfEmployed && duringCompanyHours(schedule)) return 'De segunda a sexta, das 7h às 15h30, o seu tempo é da empresa. Mude o horário ou registre a entrega para ela.'
    if (courier && !Number(trip.customerRating)) return 'Escolha a nota que o cliente deu, de 1 a 5 estrelas.'
    if (!own && keepTruckSaved && (!trip.truckMake.trim() || !trip.truckModel.trim())) return `Para manter o ${vehicle} salvo, informe a marca e o modelo.`
    if (trip.odometerEnd.trim() !== '') {
      if (trip.odometerStart.trim() === '') return 'Informe também o odômetro inicial, ou deixe o final em branco.'
      const start = Number(trip.odometerStart)
      const end = Number(trip.odometerEnd)
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < 0) return 'As leituras do odômetro precisam ser números maiores ou iguais a zero.'
      if (end < start) return 'A leitura final do odômetro não pode ser menor que a inicial.'
    }
    if (!Number.isFinite(pauseMinutes) || pauseMinutes >= elapsedMinutes) return 'A pausa precisa ser menor que o tempo entre a saída e a chegada.'
    return null
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    const pauseMinutes = game.id === 'ets2' && trip.breakMinutes === ''
      ? breakSuggestion
      : Math.max(0, Number(trip.breakMinutes) || 0)
    const problem = problemWith(pauseMinutes)
    if (problem) {
      toast.error(problem)
      return
    }
    // Acontece, mas quase sempre é engano de digitação: a pessoa decide.
    if (trip.origin.trim().toLowerCase() === trip.destination.trim().toLowerCase()) {
      const accepted = await confirm({
        title: 'Origem e destino iguais?',
        message: `A ${courier ? 'entrega' : 'viagem'} sai de ${trip.origin.trim()} e chega na mesma cidade, com ${formatDistance(distance, game)}.`,
        confirmLabel: 'Registrar mesmo assim',
        tone: 'warning',
      })
      if (!accepted) return
    }

    const truckMake = own ? text(ownCar?.make) : trip.truckMake.trim()
    const truckModel = own ? text(ownCar?.model) : trip.truckModel.trim()
    const hasOdometer = trip.odometerEnd.trim() !== ''
    const record = {
      id: Date.now(),
      week: state.currentWeek,
      departureDay: trip.departureDay,
      departureTime: trip.departureTime,
      arrivalDay: trip.arrivalDay,
      arrivalTime: trip.arrivalTime,
      departureAt: schedule.departureAt,
      arrivalAt: schedule.arrivalAt,
      origin: trip.origin.trim(),
      originCompany: trip.originCompany.trim(),
      destination: trip.destination.trim(),
      destinationCompany: trip.destinationCompany.trim(),
      cargo: empty ? '' : trip.cargo.trim(),
      type: trip.type,
      payCategory,
      source: 'MANUAL',
      ...(truckMake ? { truckMake } : {}),
      ...(truckModel ? { truckModel } : {}),
      ...(hasOdometer ? { odometerStart: Number(trip.odometerStart), odometerEnd: Number(trip.odometerEnd) } : {}),
      ...(game.id === 'ets2' ? { breakMinutes: Math.round(pauseMinutes) } : {}),
      ...(courier ? { courierCargo: trip.courierCargo, customerRating: Number(trip.customerRating), ownAccount: own } : {}),
      [game.distanceField]: distance,
      createdAt: new Date().toISOString(),
    }

    setSubmitting(true)
    let saved = false
    try {
      saved = (await onAdd(record)) !== false
      if (saved && keepTruckSaved && !own) await onSaveDefaultTruck({ truckMake, truckModel })
    } finally {
      setSubmitting(false)
    }
    if (!saved) return

    setTrip(emptyTrip({
      truckMake: keepTruckSaved && !own ? truckMake : savedTruckMake,
      truckModel: keepTruckSaved && !own ? truckModel : savedTruckModel,
      payer: trip.payer,
      odometerStart: hasOdometer ? String(Number(trip.odometerEnd)) : trip.odometerStart,
    }))
    setKeepTruckSaved(keepTruckSaved || hasSavedTruck)
    setDetailsOpen(false)
  }

  const weekdayOptions = <>
    <option value="">Escolha</option>
    {WEEKDAY_OPTIONS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
  </>

  return (
    <form className="panel trip-form" data-tour="trip-form" onSubmit={submit}>
      <header className="panel-heading">
        <h2>{courier ? 'Registrar entrega' : 'Registrar viagem'}</h2>
        <p>Semana {state.currentWeek}. Use o dia da semana e a hora que aparecem no {game.shortName}.</p>
      </header>

      {lastTrip && (
        <div className="button-row trip-shortcuts">
          <button className="button secondary compact" type="button" disabled={submitting} onClick={() => copyLastTrip()}><Icon name="repeat" />Repetir a última</button>
          <button className="button secondary compact" type="button" disabled={submitting} onClick={() => copyLastTrip({ reverse: true })}><Icon name="swap" />Fazer a volta</button>
        </div>
      )}

      <fieldset className="trip-fields" disabled={submitting}>
        {canChoosePayer && (
          <ChoiceField legend="Para quem?" name="payer" value={own ? 'OWN' : 'COMPANY'} onChange={choosePayer} options={[
            { value: 'COMPANY', label: 'Para a empresa', hint: `Entra no salário da ${career.company || 'empresa'}.` },
            { value: 'OWN', label: 'Por conta própria', hint: `Com o seu ${ownCar.make} ${ownCar.model}, fora do horário da empresa.` },
          ]} />
        )}
        <div className="trip-stop">
          <CityAutocomplete value={trip.origin} onChange={set('origin')} label="Saída de" placeholder="Cidade de origem" required />
          <Field label="Dia da saída"><select value={trip.departureDay} onChange={set('departureDay')} required>{weekdayOptions}</select></Field>
          <Field label="Hora"><input type="time" value={trip.departureTime} onChange={set('departureTime')} required /></Field>
        </div>
        <div className="trip-stop">
          <CityAutocomplete value={trip.destination} onChange={set('destination')} label="Chegada em" placeholder="Cidade de destino" required />
          <Field label="Dia da chegada"><select value={trip.arrivalDay} onChange={set('arrivalDay')} required>{weekdayOptions}</select></Field>
          <Field label="Hora"><input type="time" value={trip.arrivalTime} onChange={set('arrivalTime')} required /></Field>
        </div>
        <div className="field-grid">
          <Field label={`Distância em ${game.distanceName}`}><input type="number" inputMode="numeric" min="1" step="1" value={trip.distance} onChange={set('distance')} required /></Field>
          {courier ? (
            <Field label="O que levou">
              <select name="courierCargo" value={trip.courierCargo} onChange={set('courierCargo')}>{COURIER_CARGOS.map((cargo) => <option value={cargo.value} key={cargo.value}>{cargo.label}</option>)}</select>
            </Field>
          ) : (
            <Field label="Tipo de viagem">
              <select value={trip.type} onChange={set('type')}><option value="Loaded">{game.tripTypes.loaded}</option><option value="Deadhead">{game.tripTypes.deadhead}</option></select>
            </Field>
          )}
          {paidByDistance && !courier && (
            <Field label="Categoria de pagamento">
              <select value={payCategory} disabled={empty} onChange={set('payCategory')}>{(empty ? ['deadhead'] : categories).map((category) => <option value={category} key={category}>{game.payLabels[category]}: {formatMoney(game.payRates[category], game)}/{game.distanceUnit}</option>)}</select>
            </Field>
          )}
        </div>
        {courier && <RatingField label="Nota do cliente" value={trip.customerRating} onChange={set('customerRating')} />}

        <p className={`trip-preview${impossible ? ' negative' : ''}`} aria-live="polite">
          {averageSpeed > 0
            ? <>{formatDuration(elapsedMinutes)} de {courier ? 'entrega' : 'viagem'}, média de {Math.round(averageSpeed).toLocaleString('pt-BR')} {game.distanceUnit}/h.{impossible && ' Não é possível: confira os horários e a distância.'}{game.id === 'ets2' && !impossible && trip.breakMinutes === '' && breakSuggestion > 0 && ` Pausa considerada: ${breakSuggestion} min.`}</>
            : 'Preencha horários e distância para conferir a média.'}
        </p>
        {own && <OwnEarnings miles={validDistance ? distance : 0} />}

        <details className="disclosure" open={detailsOpen} onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
          <summary>Mais detalhes <small>{courier ? '' : 'carga, '}empresas{own ? '' : `, ${vehicle}`}, odômetro{game.id === 'ets2' ? ', pausa' : ''}</small></summary>
          <div className="disclosure-body">
            <div className="field-grid">
              {!courier && <Field label="Carga"><input value={trip.cargo} disabled={empty} onChange={set('cargo')} placeholder={empty ? 'Viagem sem carga' : 'Ex.: alimentos'} /></Field>}
              {game.id === 'ets2' && (
                <Field label="Pausa em minutos" hint={`Em branco, vale a sugestão de ${breakSuggestion} min. O tempo entre duas viagens já não conta.`}>
                  <input type="number" min="0" step="15" value={trip.breakMinutes} onChange={set('breakMinutes')} placeholder={String(breakSuggestion)} />
                </Field>
              )}
              <Field label="Empresa de origem"><input value={trip.originCompany} onChange={set('originCompany')} placeholder={`Ex.: ${game.companyPlaceholder}`} /></Field>
              <Field label="Empresa de destino"><input value={trip.destinationCompany} onChange={set('destinationCompany')} placeholder="Cliente ou filial" /></Field>
              {!own && <><Field label={`Marca do ${vehicle}`}><input name="truckMake" value={trip.truckMake} onChange={set('truckMake')} placeholder={courier ? 'Ex.: Ford, Dodge, RAM' : 'Ex.: Volvo, Scania, Kenworth'} /></Field>
              <Field label={`Modelo do ${vehicle}`}><input name="truckModel" value={trip.truckModel} onChange={set('truckModel')} placeholder={courier ? 'Ex.: Bronco, Charger' : 'Vale caminhão de mod'} /></Field></>}
            </div>
            {!own && <CheckField name="keepTruckSaved" checked={keepTruckSaved} onChange={(event) => setKeepTruckSaved(event.target.checked)} label={courier ? 'Este é o meu carro fixo, cedido pela empresa' : 'Usar este caminhão nas próximas viagens'} hint={hasSavedTruck ? `Desmarque se for só nesta ${courier ? 'entrega' : 'viagem'}; o ${vehicle} salvo continua o mesmo.` : null} />}
            <div className="field-grid">
              <Field label={`Odômetro inicial (${game.distanceUnit})`}><input name="odometerStart" type="number" min="0" step="0.1" value={trip.odometerStart} onChange={set('odometerStart')} /></Field>
              <Field label={`Odômetro final (${game.distanceUnit})`} hint="Serve só para conferência e vira o inicial da próxima vez."><input name="odometerEnd" type="number" min="0" step="0.1" value={trip.odometerEnd} onChange={set('odometerEnd')} /></Field>
            </div>
            {odometerDistance != null && (
              <div className={`note${odometerDifference ? ' warning' : ''}`} role="status">
                <strong>Odômetro: {formatDistance(odometerDistance, game)}</strong>
                <p>{odometerDifference == null
                  ? 'Preencha a distância para comparar.'
                  : odometerDifference === 0
                    ? 'Bate com a distância informada.'
                    : `${formatDistance(Math.abs(odometerDifference), game)} ${odometerDifference > 0 ? 'acima' : 'abaixo'} da distância oficial. Vale o que você digitou.`}</p>
              </div>
            )}
          </div>
        </details>
      </fieldset>

      {state.tripDraft && <p className="form-hint">Há um rascunho salvo para esta {courier ? 'entrega' : 'viagem'}. Ele some quando você enviar.</p>}
      <div className="button-row form-actions">
        <button className="button primary" type="submit" disabled={submitting || savingDraft}>{submitting ? 'Enviando…' : courier ? 'Enviar entrega' : 'Enviar viagem'}</button>
        <button className="button secondary" type="button" onClick={saveDraft} disabled={submitting || savingDraft}>{savingDraft ? 'Salvando…' : 'Salvar rascunho'}</button>
      </div>
    </form>
  )
}
