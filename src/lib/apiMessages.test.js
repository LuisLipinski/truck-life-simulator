import { describe, expect, it } from 'vitest'
import { apiMessage } from './apiMessages.js'

describe('apiMessage', () => {
  it('answers in Portuguese for known problems', () => {
    expect(apiMessage({ code: 'VEHICLE_CASH_BALANCE_INSUFFICIENT', detail: 'The current career balance cannot cover the cash purchase price' }))
      .toContain('Seu saldo não cobre o preço do caminhão')
    expect(apiMessage({ code: 'TRIP_SCHEDULE_OVERLAP' })).toContain('Você já tem uma viagem nesse horário')
    expect(apiMessage({ code: 'FINANCE_WEEK_CONFLICT', detail: 'x' })).toContain('Recarregue a página')
  })

  it('tells the highest loan allowed', () => {
    expect(apiMessage({ code: 'PERSONAL_LOAN_LIMIT_EXCEEDED', maximumAmount: 26600, currency: 'USD' }).replace(/\s/g, ' ')).toContain('até US$ 26.600,00')
    expect(apiMessage({ code: 'PERSONAL_LOAN_LIMIT_EXCEEDED', maximumAmount: 0 })).toContain('Quite uma parte')
  })

  it('never shows the English detail, even for codes without their own text', () => {
    expect(apiMessage({ code: 'SOMETHING_NEW', detail: 'Detail' })).toBe('Não foi possível concluir o pedido. Código: SOMETHING_NEW.')
    expect(apiMessage({ code: 'CAREER_NOT_FOUND', detail: 'The requested career does not exist' })).toContain('não existe mais')
    expect(apiMessage({ code: 'PHASE2_OPERATION_ID_CONFLICT' })).toContain('Recarregue a página')
    expect(apiMessage({ code: 'PASSWORD_RESET_TOKEN_EXPIRED' })).toContain('link não vale mais')
    expect(apiMessage({ code: 'REFRESH_TOKEN_EXPIRED' })).toContain('sessão terminou')
    expect(apiMessage({ code: 'VEHICLE_YEAR_INVALID' })).toContain('Confira os campos')
    expect(apiMessage(null)).toBe('Não foi possível concluir o pedido.')
  })
})
