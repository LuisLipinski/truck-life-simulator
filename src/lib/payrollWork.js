import { WEEKDAY_OPTIONS } from './tripWeek.js'

const WORKDAYS_PER_WEEK = 5
const weekdayNumber = (day) => WEEKDAY_OPTIONS.findIndex((option) => option.value === day) + 1
const round4 = (value) => Math.round(value * 10000) / 10000

// Viagens salvas antes de o nível ser gravado seguem o nível do fechamento.
function levelOfTrip(trip, closingLevel) {
  return Number(trip?.baseSnapshot?.careerLevel || closingLevel)
}

// O salário cobre de segunda a sexta; a viagem que termina no fim de semana ou vira a semana completa os cinco dias.
function workdayOfArrival(trip) {
  const departure = weekdayNumber(trip.departureDay)
  const arrival = weekdayNumber(trip.arrivalDay)
  if (!departure || !arrival || arrival < departure) return WORKDAYS_PER_WEEK
  return Math.min(WORKDAYS_PER_WEEK, arrival)
}

// Separa o que é pago pelo salário do Nível 1 e o que é pago por distância, porque uma promoção
// só muda as viagens feitas depois dela. `weeks` traz o nível em que cada semana foi fechada.
// É a mesma conta do servidor (PayrollWorkSplitter).
export function splitPayrollWork(weeks, trips) {
  const salariedTrips = []
  const mileageTrips = []
  let salariedWeeks = 0
  for (const { week, level } of weeks) {
    let workedDays = 0
    for (const trip of trips) {
      if (Number(trip.week || 1) !== week) continue
      if (level <= 1 || levelOfTrip(trip, level) <= 1) {
        salariedTrips.push(trip)
        workedDays = Math.max(workedDays, workdayOfArrival(trip))
      } else {
        mileageTrips.push(trip)
      }
    }
    salariedWeeks += level <= 1 ? 1 : workedDays / WORKDAYS_PER_WEEK
  }
  return { salariedTrips, mileageTrips, salaryShare: weeks.length > 0 ? round4(salariedWeeks / weeks.length) : 0 }
}

// Períodos já fechados no ETS2 guardam o nível da época; os antigos seguem o nível atual.
export function payrollWeekLevels(weeks, state) {
  const current = Number(state.currentLevel || state.careerLevel || 1)
  return weeks.map((week) => ({ week, level: Number(state.closedWeekLevels?.[week] || current) }))
}
