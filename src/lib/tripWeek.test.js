import { describe, expect, it } from 'vitest'
import { buildWeeklyDateTimeRange, formatTripWeekMoment, weekdayLabel, formatDuration, overlappingTrip } from './tripWeek.js'

describe('tripWeek', () => {
  it('builds a trip range inside the same weekday', () => {
    expect(buildWeeklyDateTimeRange('monday', '08:30', 'monday', '12:45')).toEqual({
      departureAt: '2000-01-03T08:30:00',
      arrivalAt: '2000-01-03T12:45:00',
    })
  })

  it('moves the arrival to the following synthetic week when the weekday wraps', () => {
    expect(buildWeeklyDateTimeRange('sunday', '22:00', 'monday', '02:00')).toEqual({
      departureAt: '2000-01-09T22:00:00',
      arrivalAt: '2000-01-10T02:00:00',
    })
  })

  it('requires the next weekday when a trip crosses midnight', () => {
    expect(() => buildWeeklyDateTimeRange('friday', '23:30', 'friday', '01:00')).toThrow(/próximo dia da semana/)
  })

  it('returns null while the draft is incomplete', () => {
    expect(buildWeeklyDateTimeRange('monday', '08:00', '', '')).toBeNull()
  })

  it('formats weekday moments for the UI', () => {
    expect(weekdayLabel('wednesday')).toBe('Quarta-feira')
    expect(formatTripWeekMoment('wednesday', '14:20')).toBe('Quarta-feira, 14:20')
  })

  it('finds a trip that occupies the same stretch of the week', () => {
    const schedule = (...args) => buildWeeklyDateTimeRange(...args)
    const saved = [{ id: 1, ...schedule('monday', '08:00', 'monday', '12:00') }, { id: 2 }]
    expect(overlappingTrip(schedule('monday', '11:00', 'monday', '13:00'), saved)?.id).toBe(1)
    expect(overlappingTrip(schedule('monday', '12:00', 'monday', '13:00'), saved)).toBeNull()
    expect(overlappingTrip(schedule('tuesday', '08:00', 'tuesday', '12:00'), saved)).toBeNull()
    expect(overlappingTrip(null, saved)).toBeNull()
  })

  it('keeps the driver busy until a trip of the previous week arrives', () => {
    const schedule = (...args) => buildWeeklyDateTimeRange(...args)
    const saved = [
      { id: 1, week: 1, ...schedule('monday', '08:00', 'monday', '12:00') },
      { id: 2, week: 2, ...schedule('sunday', '20:00', 'monday', '10:00') },
    ]
    expect(overlappingTrip(schedule('monday', '09:00', 'monday', '11:00'), saved, 3)?.id).toBe(2)
    expect(overlappingTrip(schedule('monday', '10:00', 'monday', '11:00'), saved, 3)).toBeNull()
    expect(overlappingTrip(schedule('monday', '09:00', 'monday', '11:00'), saved, 2)).toBeNull()
  })

  it('formats durations without leftover zeros', () => {
    expect([45, 60, 495, 0].map(formatDuration)).toEqual(['45 min', '1 h', '8 h 15 min', '0 min'])
  })
})
