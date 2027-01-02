import { describe, expect, it } from 'vitest'
import { createCareerTableRows } from '../lib/csv.js'
import { totalMiles } from '../lib/phase1.js'
import { buildWeeklyDateTimeRange } from '../lib/tripWeek.js'
import { averageRating, courierGame, duringCompanyHours, earnsCourierBonus, isCourierCareer, ownDeliveryEarnings } from './courier.js'
import { getGame, getGameForCareer } from './games.js'

const delivery = (customerRating, miles = 100) => ({ careerPhase: 0, courierCargo: 'PACKAGE', customerRating, miles, week: 1 })

describe('courier (Phase 0)', () => {
  it('pays a share of the trucker salary and starts in a shared home', () => {
    const trucker = getGame('ats', 'TX', 'USD', null, null, 'Dallas, TX')
    const courier = courierGame(trucker)
    expect(courier.level1Gross).toBe(776.16)
    expect(courier.routeOverrunRate).toBe(19.4)
    expect(courier.expenses.rent).toBe(635.25)
    expect(courier.setupCosts.rent).toBe(635.25)
    expect(courier.setupCosts).not.toHaveProperty('license')
    expect(courier.cdlPrice).toBe(5000)
    expect(courierGame(courier)).toBe(courier)
    expect(trucker.setupCosts).toHaveProperty('license')
  })

  it('exists only for account careers in Phase 0 of ATS', () => {
    expect(isCourierCareer({ serverBacked: true, currentPhase: 0 })).toBe(true)
    expect(isCourierCareer({ currentPhase: 0 })).toBe(false)
    expect(isCourierCareer({ serverBacked: true })).toBe(false)
    expect(getGameForCareer({ serverBacked: true, currentPhase: 0, stateCode: 'TX', currency: 'USD', city: 'Dallas, TX' }, 'ats').courier).toBe(true)
    expect(getGameForCareer({ serverBacked: true, currentPhase: 1, stateCode: 'TX', currency: 'USD', city: 'Dallas, TX' }, 'ats').courier).toBeUndefined()
    const ets2 = getGame('ets2', 'DE')
    expect(courierGame(ets2)).toBe(ets2)
  })

  it('gives the weekly bonus only for enough good ratings', () => {
    expect(averageRating([])).toBe(0)
    expect(averageRating([delivery(5), delivery(4), delivery(4)])).toBe(4.33)
    expect(earnsCourierBonus([delivery(5), delivery(5)])).toBe(false)
    expect(earnsCourierBonus([delivery(5), delivery(5), delivery(4)])).toBe(true)
    expect(earnsCourierBonus([delivery(5), delivery(4), delivery(4)])).toBe(false)
  })

  it('takes the cost of the car from an own delivery', () => {
    expect(ownDeliveryEarnings(120, { exchangeRate: 1 })).toEqual({ income: 168, cost: 91.8, profit: 76.2 })
    expect(ownDeliveryEarnings(100, { exchangeRate: 5 })).toEqual({ income: 700, cost: 382.5, profit: 317.5 })
  })

  it('knows when a delivery uses the time of the company', () => {
    const during = (...schedule) => duringCompanyHours(buildWeeklyDateTimeRange(...schedule))
    expect(during('monday', '05:00', 'monday', '07:00')).toBe(false)
    expect(during('monday', '05:00', 'monday', '07:01')).toBe(true)
    expect(during('friday', '15:30', 'friday', '20:00')).toBe(false)
    expect(during('saturday', '08:00', 'sunday', '18:00')).toBe(false)
    expect(during('sunday', '20:00', 'monday', '08:00')).toBe(true)
  })

  it('keeps deliveries out of the trucker distance and of the exported file', () => {
    const trips = [delivery(5, 300), { miles: 120, week: 2 }]
    expect(totalMiles({ trips })).toBe(120)
    const row = createCareerTableRows([{ career: { driverName: 'Ana', stateCode: 'TX', currency: 'USD', startingPhase: 0, cdlSponsorshipDebt: 5000 }, state: { trips } }], 'ats')[1]
    const state = JSON.parse(row.at(-1))
    const career = JSON.parse(row.at(-2))
    expect(state.trips).toEqual([{ miles: 120, week: 2 }])
    expect(career).not.toHaveProperty('startingPhase')
    expect(career).not.toHaveProperty('cdlSponsorshipDebt')
  })
})
