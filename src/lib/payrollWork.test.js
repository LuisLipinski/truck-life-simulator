import { describe, expect, it } from 'vitest'
import { payrollWeekLevels, splitPayrollWork } from './payrollWork.js'

const trip = (week, departureDay, arrivalDay, careerLevel) => ({ week, departureDay, arrivalDay, baseSnapshot: careerLevel ? { careerLevel } : {} })

describe('splitPayrollWork', () => {
  it('pays the whole salary in a Level 1 week, even without trips', () => {
    expect(splitPayrollWork([{ week: 1, level: 1 }], [])).toEqual({ salariedTrips: [], mileageTrips: [], salaryShare: 1 })
  })

  it('only changes the trips made after a promotion in the middle of the week', () => {
    const before = trip(1, 'monday', 'wednesday', 1)
    const after = trip(1, 'thursday', 'friday', 2)
    expect(splitPayrollWork([{ week: 1, level: 2 }], [before, after])).toEqual({ salariedTrips: [before], mileageTrips: [after], salaryShare: 0.6 })
  })

  it('fills the week when the last trip ends on the weekend or in the next week', () => {
    expect(splitPayrollWork([{ week: 1, level: 2 }], [trip(1, 'friday', 'sunday', 1)]).salaryShare).toBe(1)
    expect(splitPayrollWork([{ week: 1, level: 2 }], [trip(1, 'sunday', 'monday', 1)]).salaryShare).toBe(1)
  })

  it('adds the weeks closed before the promotion in a monthly period', () => {
    const weeks = payrollWeekLevels([1, 2, 3, 4], { currentLevel: 2, closedWeekLevels: { 1: 1, 2: 1 } })
    const trips = [trip(1, 'monday', 'monday', 1), trip(3, 'monday', 'tuesday', 1), trip(4, 'monday', 'monday', 2)]
    const split = splitPayrollWork(weeks, trips)
    expect(split.salariedTrips).toEqual([trips[0], trips[1]])
    expect(split.mileageTrips).toEqual([trips[2]])
    expect(split.salaryShare).toBe(0.6)
  })

  it('follows the closing level for trips saved before the level was recorded', () => {
    expect(splitPayrollWork([{ week: 1, level: 2 }], [trip(1, 'monday', 'monday')])).toMatchObject({ salariedTrips: [], salaryShare: 0 })
    expect(splitPayrollWork([], []).salaryShare).toBe(0)
  })
})
