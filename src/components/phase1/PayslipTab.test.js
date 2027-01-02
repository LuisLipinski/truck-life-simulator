// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PayslipTab from './PayslipTab.jsx'
import { ConfirmProvider } from '../ConfirmProvider.jsx'
import { GameProvider } from '../GameContext.jsx'
import { ToastProvider } from '../ToastProvider.jsx'
import { monthlyEmergencyReserveYield, weeklyEmergencyReserveYield } from '../../lib/phase1.js'

let root
let container

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = null
  container = null
  vi.restoreAllMocks()
})

function baseState(overrides = {}) {
  return {
    balance: 500,
    emergencyReserve: 1000,
    autoReserveContribution: { enabled: false, amount: 0 },
    currentLevel: 1,
    careerLevel: 1,
    currentWeek: 1,
    currentPayrollMonth: 1,
    payPeriodStartWeek: 1,
    closedOperationalWeeks: [],
    trips: [],
    incidents: [],
    closedWeeks: [],
    history: [],
    ...overrides,
  }
}

function renderPayslip(state, commit = vi.fn(), gameOptions = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root.render(
      React.createElement(
        ToastProvider,
        null,
        React.createElement(ConfirmProvider, null,
          React.createElement(GameProvider, { gameId: gameOptions.gameId || 'ats', countryCode: gameOptions.countryCode || null, stateCode: gameOptions.stateCode || null, city: gameOptions.city || '', cityCostFactor: gameOptions.cityCostFactor || null, citySalaryFactor: gameOptions.citySalaryFactor || null, cityMarketLabel: gameOptions.cityMarketLabel || null }, React.createElement(PayslipTab, { state, commit })),
        ),
      ),
    )
  })
  return { commit }
}

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, String(value))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

const text = () => container.textContent.replace(/\u00a0/g, ' ')

describe('PayslipTab Level 1 route overrun', () => {
  it('keeps hours automatic while allowing the hourly rate to be edited', () => {
    const state = baseState({
      trips: [
        { week: 1, departureAt: '2026-08-20T07:00:00', arrivalAt: '2026-08-20T17:00:00', miles: 200 },
      ],
    })
    renderPayslip(state)

    expect(text()).toContain('+2 h extra')
    expect(text()).toContain('US$ 42,50')

    const rateLabel = [...container.querySelectorAll('label')].find((label) => label.textContent.includes('Valor por hora de Route Overrun'))
    setInputValue(document.getElementById(rateLabel.htmlFor), '30')

    expect(text()).toContain('Inclui 2 h de Route Overrun a US$ 30,00/h: US$ 60,00')
  })

  it('shows ETS2 elapsed time, deducted breaks, worked time and overtime balance', () => {
    const state = baseState({
      currentWeek: 2,
      closedOperationalWeeks: [1],
      trips: [{
        week: 1,
        departureAt: '2026-08-20T07:00:00',
        arrivalAt: '2026-08-20T16:00:00',
        breakMinutes: 45,
        distance: 200,
      }],
    })
    renderPayslip(state, vi.fn(), { gameId: 'ets2', countryCode: 'DE', city: 'Berlin, Alemanha' })

    const day = container.querySelector('.worked-days .lines > div')
    expect(day.textContent).toContain('9 h menos 45 min de pausa')
    expect(day.textContent).toContain('8 h 15 min')
    expect(day.textContent).toContain('+15 min extra')
  })
})

describe('PayslipTab promotion in the middle of the period', () => {
  const trip = (departureDay, arrivalDay, schedule, careerLevel, miles) => ({
    week: 1, departureDay, arrivalDay, departureAt: schedule[0], arrivalAt: schedule[1], miles, type: 'Loaded', payCategory: 'normal', baseSnapshot: { careerLevel },
  })

  it('pays the salary until the promotion and the distance after it', async () => {
    const { commit } = renderPayslip(baseState({
      currentLevel: 2,
      careerLevel: 2,
      trips: [
        trip('monday', 'tuesday', ['2000-01-03T09:00:00', '2000-01-04T15:00:00'], 1, 300),
        trip('wednesday', 'wednesday', ['2000-01-05T08:00:00', '2000-01-05T12:00:00'], 2, 200),
      ],
    }))

    // 850 x 2/5 de salário, 7 h de sobra na segunda e 7 h na terça, e 200 mi a 0,60.
    expect(text()).toContain('Inclui US$ 340,00 de salário do Nível 1, até a promoção')
    expect(text()).toContain('Inclui 14 h de Route Overrun a US$ 21,25/h: US$ 297,50')
    expect(text()).toContain('200 mi pagos')
    expect(text()).toContain('Horas trabalhadas')
    expect(text()).toContain('US$ 757,50')

    await act(async () => [...container.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Gerar holerite e depositar').click())
    await act(async () => {
      document.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })
    const closed = commit.mock.calls[0][0].closedWeeks[0]
    expect(closed).toMatchObject({ level: 2, gross: 757.5, promotionSalary: 340, perDiem: 160, miles: 500 })
    expect(closed.desc).toContain('salário até a promoção e')
  })

  it('records the level of each week closed in a monthly payroll', async () => {
    const { commit } = renderPayslip(baseState({ closedWeekLevels: { 1: 1 }, closedOperationalWeeks: [1], currentWeek: 2 }), vi.fn(), { gameId: 'ets2', countryCode: 'DE', city: 'Berlin, Alemanha' })
    await act(async () => [...container.querySelectorAll('button')].find((button) => button.textContent === 'Encerrar Semana 2').click())
    await act(async () => {
      document.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })
    expect(commit.mock.calls[0][0].closedWeekLevels).toEqual({ 1: 1, 2: 1 })
  })
})

describe('PayslipTab reserve automation', () => {
  it('transfers the configured amount after salary deposit without adding it to payslip lines', async () => {
    const state = baseState()
    const { commit } = renderPayslip(state)

    const checkbox = container.querySelector('.payslip-reserve-auto input[type="checkbox"]')
    act(() => checkbox.click())
    const amountInput = container.querySelector('.payslip-reserve-amount input')
    setInputValue(amountInput, '100')

    const generate = [...container.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Gerar holerite e depositar')
    await act(async () => generate.click())

    expect(commit).not.toHaveBeenCalled()
    const dialog = document.querySelector('[role="alertdialog"]')
    expect(dialog.textContent).toContain('Fechar a Semana 1?')
    await act(async () => {
      dialog.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })

    expect(commit).toHaveBeenCalledTimes(1)
    const nextState = commit.mock.calls[0][0]
    const closedWeek = nextState.closedWeeks[0]
    const interest = weeklyEmergencyReserveYield(1000)

    expect(nextState.currentWeek).toBe(2)
    expect(nextState.autoReserveContribution).toEqual({ enabled: true, amount: 100 })
    expect(nextState.emergencyReserve).toBeCloseTo(1100 + interest, 10)
    expect(nextState.balance).toBeCloseTo(state.balance + closedWeek.deposit - 100, 10)
    expect(nextState.history.some((entry) => entry.desc === 'Aporte automático à reserva — Semana 1')).toBe(true)
    expect(nextState.history.some((entry) => entry.desc === 'Rendimento da reserva — Semana 1')).toBe(true)

    const payslipPreview = container.querySelector('.payslip-preview-card')
    expect(payslipPreview.textContent).not.toContain('Aporte automático')
    expect(payslipPreview.textContent).not.toContain('Rendimento da reserva')
  })

  it('blocks an automatic contribution larger than the weekly deposit and shows an error toast', () => {
    const { commit } = renderPayslip(baseState())
    const checkbox = container.querySelector('.payslip-reserve-auto input[type="checkbox"]')
    act(() => checkbox.click())
    setInputValue(container.querySelector('.payslip-reserve-amount input'), '10000')

    const generate = [...container.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Gerar holerite e depositar')
    act(() => generate.click())

    expect(commit).not.toHaveBeenCalled()
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    const alert = document.querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
    expect(alert.textContent).toContain('aporte automático não pode ser maior')
  })
})

describe('PayslipTab ETS2 monthly payroll', () => {
  it('closes an operational week without depositing salary', async () => {
    const state = baseState({ trips: [{ id: 1, week: 1, distance: 180, type: 'Loaded', payCategory: 'normal' }] })
    const { commit } = renderPayslip(state, vi.fn(), { gameId: 'ets2', countryCode: 'DE', city: 'Berlin, Alemanha' })

    const closeWeek = [...container.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Encerrar Semana 1')
    await act(async () => closeWeek.click())
    const dialog = document.querySelector('[role="alertdialog"]')
    expect(dialog.textContent).toContain('Encerrar a Semana 1?')
    expect(dialog.textContent).toContain('o salário cai no holerite do mês')

    await act(async () => {
      dialog.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })

    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit.mock.calls[0][0]).toMatchObject({
      balance: state.balance,
      currentWeek: 2,
      closedOperationalWeeks: [1],
      closedWeeks: [],
    })
  })

  it('generates one national payslip after four closed weeks and starts the next month', async () => {
    const state = baseState({
      currentWeek: 5,
      currentPayrollMonth: 1,
      payPeriodStartWeek: 1,
      closedOperationalWeeks: [1, 2, 3, 4],
      trips: [{ id: 1, week: 2, distance: 250, type: 'Loaded', payCategory: 'normal' }],
      incidents: [
        { id: 1, week: 2, amount: 100, remaining: 100, chargeMethod: 'payslip', status: 'Pendente' },
        { id: 2, week: 5, amount: 100, remaining: 100, chargeMethod: 'payslip', status: 'Pendente' },
      ],
    })
    const { commit } = renderPayslip(state, vi.fn(), { gameId: 'ets2', countryCode: 'DE', city: 'Berlin, Alemanha' })

    expect(container.textContent).toContain('De onde vêm os impostos Alemanha')
    expect(container.textContent).toContain('Imposto de renda (estimado)')
    const generate = [...container.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Gerar holerite mensal e depositar')
    expect(generate.disabled).toBe(false)
    await act(async () => generate.click())
    const dialog = document.querySelector('[role="alertdialog"]')
    expect(dialog.textContent).toContain('Gerar o holerite do Mês 1?')
    expect(dialog.textContent).toContain('semanas 1, 2, 3, 4')

    await act(async () => {
      dialog.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })

    const nextState = commit.mock.calls[0][0]
    expect(nextState.currentWeek).toBe(5)
    expect(nextState.currentPayrollMonth).toBe(2)
    expect(nextState.payPeriodStartWeek).toBe(5)
    expect(nextState.closedWeeks[0]).toMatchObject({
      periodType: 'month',
      month: 1,
      weeks: [1, 2, 3, 4],
      countryCode: 'DE',
      currency: 'EUR',
      city: 'Berlin, Alemanha',
      cityMarketLabel: 'Capital ou metrópole principal',
      cityCostFactor: 1.10,
      citySalaryFactor: 1.05,
      incidentDeduction: 100,
    })
    expect(nextState.incidents[0].remaining).toBe(0)
    expect(nextState.incidents[1].remaining).toBe(100)
    expect(nextState.balance).toBeCloseTo(state.balance + nextState.closedWeeks[0].deposit)
    expect(nextState.emergencyReserve).toBeCloseTo(state.emergencyReserve + monthlyEmergencyReserveYield(state.emergencyReserve))
    expect(nextState.history.some((entry) => entry.desc.startsWith('Mês 1'))).toBe(true)
  })
})
