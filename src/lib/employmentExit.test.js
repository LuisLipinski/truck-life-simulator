import { describe, expect, it } from 'vitest'
import { getGame } from '../config/games.js'
import { quoteEmploymentExit } from './employmentExit.js'

const ats = (stateCode) => [getGame('ats', stateCode), { stateCode, company: 'Road Logistics' }]
const ets2 = (countryCode) => [getGame('ets2', countryCode), { countryCode, company: 'Road Logistics' }]
const month = (startWeek, gross, taxes = 0, extra = {}) => ({ weeks: [startWeek, startWeek + 1, startWeek + 2, startWeek + 3], endWeek: startWeek + 3, gross, taxes, employer: 'Road Logistics', ...extra })
const amounts = (quote) => Object.fromEntries(quote.items.map((item) => [item.code, item.amount]))

// Os valores são os mesmos dos testes do servidor (EmploymentSettlementPolicyTest).
describe('quoteEmploymentExit', () => {
  it('pays unused leave after taxes only in the states that treat it as wages', () => {
    const week = { week: 1, gross: 1300, taxes: 325, employer: 'Road Logistics' }
    for (const state of ['CA', 'CO', 'IL', 'LA', 'MT', 'NE', 'NM']) {
      expect(quoteEmploymentExit(...ats(state), [week])).toMatchObject({ amount: 37.5, currency: 'USD', items: [{ code: 'UNUSED_LEAVE', grossAmount: 50, amount: 37.5 }] })
    }
    for (const state of ['AZ', 'AR', 'ID', 'IA', 'KS', 'MO', 'NV', 'OK', 'OR', 'TX', 'UT', 'WA', 'WY']) {
      const quote = quoteEmploymentExit(...ats(state), [week])
      expect(quote).toMatchObject({ amount: 0, items: [] })
      expect(quote.policySummary).toContain('Neste estado')
    }
  })

  it('adds the 13th salary and the TFR in Italy', () => {
    const quote = quoteEmploymentExit(...ets2('IT'), [month(3, 2700), month(7, 2700)])
    expect(amounts(quote)).toEqual({ UNUSED_LEAVE: 415.38, EXTRA_MONTHLY_PAY: 450, SEVERANCE_FUND: 400 })
    expect(quote.amount).toBe(1265.38)
  })

  it('follows the rules of the other countries', () => {
    expect(amounts(quoteEmploymentExit(...ets2('PT'), [month(1, 1200), month(57, 1200)]))).toEqual({ UNUSED_LEAVE: 101.54, EXTRA_MONTHLY_PAY: 200 })
    expect(amounts(quoteEmploymentExit(...ets2('NL'), [month(1, 2600)]))).toEqual({ UNUSED_LEAVE: 200, HOLIDAY_ALLOWANCE: 208 })
    expect(amounts(quoteEmploymentExit(...ets2('DK'), [month(1, 20000)]))).toEqual({ UNUSED_LEAVE: 2500 })
    expect(quoteEmploymentExit(...ets2('TR'), [month(1, 30000)])).toMatchObject({ amount: 0, policySummary: expect.stringContaining('um ano') })
  })

  it('has a rule for every country of the game', () => {
    for (const { code } of getGame('ets2', 'DE').countryOptions) {
      const periods = Array.from({ length: 13 }, (_, index) => month((index * 4) + 1, 2000, 400))
      const quote = quoteEmploymentExit(...ets2(code), periods)
      expect(quote.amount, code).toBeGreaterThan(0)
      expect(quote.policySource, code).toMatch(/^https:/)
    }
  })

  it('leaves out the payslips of another company and the ones already settled', () => {
    const quote = quoteEmploymentExit(...ets2('NL'), [month(1, 9000, 0, { employer: 'Old Haul' }), month(5, 9000, 0, { exitSettled: true }), month(9, 2600)])
    expect(amounts(quote)).toEqual({ UNUSED_LEAVE: 200, HOLIDAY_ALLOWANCE: 208 })
    expect(quoteEmploymentExit(...ets2('NL'), []).amount).toBe(0)
  })
})
