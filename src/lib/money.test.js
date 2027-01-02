import { describe, expect, it } from 'vitest'
import { formatCurrency, moneyInput, moneyPayload, parseMoney } from './money.js'

describe('parseMoney', () => {
  it.each([
    ['1234,56', 1234.56], ['1234.56', 1234.56], ['1.234,56', 1234.56], ['1,234.56', 1234.56],
    ['1.234', 1234], ['1,234', 1234], ['1.234.567,8', 1234567.8], ['1.234.567', 1234567],
    ['US$ 1.234,56', 1234.56], ['1 234,56', 1234.56], ['0,5', 0.5], ['-12,30', -12.3], ['850', 850], [12.5, 12.5],
  ])('reads %s', (text, expected) => expect(parseMoney(text)).toBe(expected))

  it.each(['', 'abc', '1,2345', '12.34.5', '1.23,45', '12,', '1.2345,00', '--5'])('refuses %s', (text) => {
    expect(parseMoney(text)).toBeNaN()
  })

  it('formats for fields and for the API', () => {
    expect(moneyInput(1234.5)).toBe('1.234,50')
    expect(moneyPayload('1.234,5')).toBe('1234.50')
    expect(moneyPayload('x')).toBeNull()
    expect(formatCurrency(1234.5, 'USD').replace(/\s/g, ' ')).toBe('US$ 1.234,50')
  })
})
