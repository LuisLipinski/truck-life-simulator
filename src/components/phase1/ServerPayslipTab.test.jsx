// @vitest-environment jsdom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmProvider } from '../ConfirmProvider.jsx'
import { GameProvider } from '../GameContext.jsx'
import { ToastProvider } from '../ToastProvider.jsx'

const mocks = vi.hoisted(() => ({
  listPeriods: vi.fn(),
  closeOperationalWeek: vi.fn(),
  listPayslips: vi.fn(),
  generatePayslip: vi.fn(),
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  getPreview: vi.fn(),
  getCareer: vi.fn(),
  setServerCareerSnapshot: vi.fn(),
  getFinance: vi.fn(),
  configureAutoReserve: vi.fn(),
  listContracts: vi.fn(),
}))

vi.mock('../../lib/payrollApi.js', () => ({
  payrollApi: {
    listPeriods: mocks.listPeriods,
    closeOperationalWeek: mocks.closeOperationalWeek,
    listPayslips: mocks.listPayslips,
    generatePayslip: mocks.generatePayslip,
    getSettings: mocks.getSettings,
    updateSettings: mocks.updateSettings,
    getPreview: mocks.getPreview,
  },
}))
vi.mock('../../lib/financeApi.js', () => ({
  financeApi: {
    get: mocks.getFinance,
    configureAutoReserve: mocks.configureAutoReserve,
  },
}))
vi.mock('../../lib/financingApi.js', () => ({ financingApi: { listContracts: mocks.listContracts } }))
vi.mock('../../lib/careerApi.js', () => ({ careerApi: { get: mocks.getCareer } }))
vi.mock('../../lib/careerServerState.js', () => ({ setServerCareerSnapshot: mocks.setServerCareerSnapshot }))

import ServerPayslipTab from './ServerPayslipTab.jsx'

let root
let container

function career(overrides = {}) {
  return {
    id: 'local-1',
    serverCareerId: 'server-1',
    serverBacked: true,
    currentOperationalWeek: 4,
    currentPayrollMonth: 1,
    currentLevel: 1,
    ...overrides,
  }
}

function finance(overrides = {}) {
  return {
    careerId: 'server-1',
    displayCurrency: 'USD',
    currentOperationalWeek: 4,
    currentPayrollMonth: 1,
    emergencyReserve: {
      balance: 0,
      annualYieldRate: 0.04,
      autoContributionEnabled: false,
      autoContributionAmount: 0,
    },
    ...overrides,
  }
}

function payslip(overrides = {}) {
  return {
    id: 'pay-1',
    operationalWeek: 4,
    payrollMonth: null,
    startOperationalWeek: 4,
    endOperationalWeek: 4,
    level: 1,
    displayCurrency: 'USD',
    grossAmount: 850,
    taxAmount: 150,
    benefitsAmount: 36,
    netSalaryAmount: 664,
    perDiemAmount: 0,
    incidentDeductionAmount: 0,
    depositAmount: 664,
    reserveContributionAmount: 0,
    balanceCreditAmount: 664,
    totalDistance: 120,
    generatedAt: '2026-08-30T20:00:00Z',
    lines: [],
    ...overrides,
  }
}

function preview(overrides = {}) {
  return {
    ready: true,
    operationalWeek: 4,
    payrollMonth: null,
    level: 1,
    displayCurrency: 'USD',
    grossAmount: 850,
    taxAmount: 150,
    benefitsAmount: 36,
    netSalaryAmount: 664,
    perDiemAmount: 0,
    incidentDeductionAmount: 0,
    depositAmount: 664,
    totalDistance: 120,
    elapsedMinutes: 419,
    breakMinutes: 0,
    workedMinutes: 419,
    overrunMinutes: 0,
    dailyWorkBreakdown: [
      { operationalWeek: 4, day: 'MONDAY', elapsedMinutes: 419, breakMinutes: 0, workedMinutes: 419, overrunMinutes: 0 },
    ],
    contextSnapshot: { stateCode: 'CA', baseCity: 'Los Angeles, CA', cityMarketLabel: 'Metro' },
    lines: [
      { code: 'FEDERAL_TAX', label: 'Federal Income Tax', type: 'DEDUCTION', amount: 80 },
      { code: 'SOCIAL_SECURITY', label: 'Social Security', type: 'DEDUCTION', amount: 52 },
      { code: 'MEDICARE', label: 'Medicare', type: 'DEDUCTION', amount: 12 },
      { code: 'STATE_INCOME_TAX', label: 'State Income Tax', type: 'DEDUCTION', amount: 6 },
      { code: 'BENEFITS', label: 'Benefits', type: 'DEDUCTION', amount: 36 },
    ],
    ...overrides,
  }
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, String(value))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function render(gameId = 'ats', careerOverrides = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(
      <ToastProvider>
        <ConfirmProvider>
          <GameProvider gameId={gameId} countryCode={gameId === 'ets2' ? 'DE' : null} stateCode={gameId === 'ats' ? 'CA' : null} city={gameId === 'ets2' ? 'Berlin, Alemanha' : 'Los Angeles, CA'}>
            <ServerPayslipTab career={career(careerOverrides)} />
          </GameProvider>
        </ConfirmProvider>
      </ToastProvider>,
    )
  })
  await flush()
}

const text = () => container.textContent.replace(/\u00a0/g, ' ')

async function confirmDialog() {
  const dialog = document.querySelector('[role="alertdialog"]')
  expect(dialog).not.toBeNull()
  await act(async () => {
    dialog.querySelector('.react-confirm-confirm').click()
    await Promise.resolve()
  })
}

function generateButton() {
  return [...container.querySelectorAll('button')].find((button) => button.textContent.includes('Gerar holerite e depositar'))
}

beforeEach(() => {
  mocks.listPeriods.mockReset().mockResolvedValue([])
  mocks.closeOperationalWeek.mockReset()
  mocks.listPayslips.mockReset().mockResolvedValue([])
  mocks.generatePayslip.mockReset()
  mocks.getSettings.mockReset().mockResolvedValue({
    editable: true,
    currentLevel: 1,
    level1Gross: 850,
    routeOverrunRate: 21.25,
    benefits: 36,
    perDiemRate: 80,
    displayCurrency: 'USD',
  })
  mocks.updateSettings.mockReset()
  mocks.getPreview.mockReset().mockResolvedValue(preview())
  mocks.getCareer.mockReset().mockResolvedValue({ id: 'server-1', currentOperationalWeek: 5, currentPayrollMonth: 1, version: 2 })
  mocks.setServerCareerSnapshot.mockReset()
  mocks.listContracts.mockReset().mockResolvedValue([])
  mocks.getFinance.mockReset().mockResolvedValue(finance())
  mocks.configureAutoReserve.mockReset().mockResolvedValue(finance({
    emergencyReserve: {
      balance: 0,
      annualYieldRate: 0.04,
      autoContributionEnabled: true,
      autoContributionAmount: 75,
    },
  }))
})

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  document.querySelectorAll('[role="alert"], [role="alertdialog"]').forEach((node) => node.remove())
  root = null
  container = null
  vi.restoreAllMocks()
})

describe('ServerPayslipTab confirmation safety', () => {
  it('shows the salary until the promotion next to the distance paid after it', async () => {
    mocks.getSettings.mockResolvedValue({ editable: true, currentLevel: 2, level1Gross: 966, routeOverrunRate: 24.15, benefits: 36, perDiemRate: 80, displayCurrency: 'USD' })
    mocks.getPreview.mockResolvedValue(preview({
      level: 2,
      grossAmount: 501.4,
      totalDistance: 300,
      lines: [
        { code: 'BASE_SALARY', label: 'Weekly salary', type: 'EARNING', amount: 386.4, quantity: 0.4, rate: 966 },
        { code: 'MILEAGE_NORMAL', label: 'Normal', type: 'EARNING', amount: 115, quantity: 200, rate: 0.575 },
      ],
    }))
    await render()

    expect(text()).toContain('Inclui US$ 386,40 de salário do Nível 1, até a promoção')
    expect(text()).toContain('Horas trabalhadas')
    expect(text()).toContain('200 mi pagos')
  })

  it('does not show overtime for long days paid by distance', async () => {
    mocks.listPayslips.mockResolvedValue([payslip({ level: 2, overrunMinutes: 60, lines: [{ code: 'MILEAGE_NORMAL', label: 'Normal', type: 'EARNING', amount: 315, quantity: 500, rate: 0.63 }] })])
    await render()

    expect(text()).toContain('Semana 4')
    expect(text()).not.toContain('Route Overrun a US$')
  })

  it('does not call a regular Level 1 salary a promotion', async () => {
    mocks.getPreview.mockResolvedValue(preview({ lines: [{ code: 'BASE_SALARY', label: 'Weekly salary', type: 'EARNING', amount: 850, quantity: null, rate: null }] }))
    await render()

    expect(text()).not.toContain('até a promoção')
    expect(text()).not.toContain('mi pagos')
  })

  it('renders the payslip from the authoritative backend preview', async () => {
    await render('ats')

    expect(container.textContent).toContain('Gerar holerite')
    const day = container.querySelector('.worked-days .lines > div')
    expect(day.textContent).toBe('Segunda-feiraSemana 46 h 59 min')
    expect(container.textContent).toContain('Federal Income Tax')
    expect(container.textContent).toContain('Social Security')
    expect(container.textContent).toContain('Salário líquido')
    expect(text()).toContain('DepósitoUS$ 664,00')
    expect(container.textContent).toContain('Semanas fechadas')
    expect(container.textContent).toContain('Guardar uma parte na reserva a cada semana')
    expect(mocks.getFinance).toHaveBeenCalledWith('ats', 'server-1')
  })

  it('persists payroll preferences and refreshes the authoritative preview', async () => {
    mocks.updateSettings.mockResolvedValue({
      editable: true,
      currentLevel: 1,
      level1Gross: 1000,
      routeOverrunRate: 30,
      benefits: 50,
      perDiemRate: 90,
      displayCurrency: 'USD',
    })
    mocks.getPreview
      .mockResolvedValueOnce(preview())
      .mockResolvedValueOnce(preview({ grossAmount: 1000, netSalaryAmount: 800, depositAmount: 800 }))

    await render('ats')
    setInputValue(container.querySelector('input[aria-label="Salário N1"]'), '1000')
    const save = [...container.querySelectorAll('button')].find((button) => button.textContent.includes('Salvar valores'))
    expect(save).not.toBeUndefined()
    await act(async () => save.click())
    await flush()

    expect(mocks.updateSettings).toHaveBeenCalledWith('ats', 'server-1', expect.objectContaining({
      expectedOperationalWeek: 4,
      expectedPayrollMonth: null,
    }))
    expect(mocks.updateSettings.mock.calls[0][2]).toMatchObject({ level1Gross: 1000 })
    expect(text()).toContain('DepósitoUS$ 800,00')
  })

  it('persists automatic reserve configuration in the finance backend before generation', async () => {
    await render('ats')
    const checkbox = container.querySelector('.server-reserve-control input[type="checkbox"]')
    act(() => checkbox.click())

    const amount = container.querySelector('input[aria-label="Valor do aporte automático"]')
    setInputValue(amount, '75')
    const save = [...container.querySelectorAll('button')].find((button) => button.textContent.includes('Salvar aporte'))
    expect(save).not.toBeUndefined()
    await act(async () => save.click())
    await flush()

    expect(mocks.configureAutoReserve).toHaveBeenCalledWith('ats', 'server-1', {
      expectedOperationalWeek: 4,
      expectedPayrollMonth: null,
      enabled: true,
      amount: 75,
    })
    expect(generateButton().disabled).toBe(false)
  })

  it('never falls back to local payroll history when the server history cannot be loaded', async () => {
    mocks.listPeriods.mockRejectedValue(new Error('offline'))
    mocks.listPayslips.mockRejectedValue(new Error('offline'))

    await render('ats')

    expect(container.querySelector('[role="alert"]').textContent).toContain('O holerite não carregou')
    expect(container.textContent).not.toContain('Semanas fechadas')
    expect(generateButton()).toBeUndefined()
  })

  it('does not show success while the payslip POST is still pending', async () => {
    let resolvePost
    mocks.generatePayslip.mockImplementation(() => new Promise((resolve) => { resolvePost = resolve }))

    await render('ats')
    await act(async () => generateButton().click())
    await confirmDialog()

    expect(container.textContent).toContain('Gerando holerite…')
    expect(document.body.textContent).not.toContain('depositados')

    await act(async () => {
      resolvePost(payslip())
      await Promise.resolve()
      await Promise.resolve()
    })

    await flush()
    expect(document.body.textContent).toContain('Semana 4 fechada')
    expect(document.body.textContent).toContain('depositados')
  })

  it('keeps the operation unconfirmed after POST failure when GET reconciliation finds nothing', async () => {
    mocks.generatePayslip.mockRejectedValue(new Error('A API não pôde ser acessada.'))
    mocks.listPayslips.mockResolvedValueOnce([]).mockResolvedValueOnce([])

    await render('ats')
    await act(async () => generateButton().click())
    await confirmDialog()
    await flush()

    expect(document.body.textContent).not.toContain('depositados')
    expect(container.querySelector('.note.warning').textContent).toContain('O servidor não confirmou a última operação')
    expect(generateButton().disabled).toBe(true)
    expect(mocks.setServerCareerSnapshot).not.toHaveBeenCalled()
  })

  it('accepts success after a lost POST response only when GET confirms the exact ATS period', async () => {
    const persisted = payslip()
    mocks.generatePayslip.mockRejectedValue(new Error('connection lost'))
    mocks.listPayslips.mockResolvedValueOnce([]).mockResolvedValueOnce([persisted])

    await render('ats')
    await act(async () => generateButton().click())
    await confirmDialog()
    await flush()

    await flush()
    expect(document.body.textContent).toContain('Semana 4 fechada')
    expect(container.textContent).not.toContain('O servidor não confirmou a última operação')
    expect(mocks.getCareer).toHaveBeenCalledWith('ats', 'server-1')
  })

  it('sends only the expected period in the final generation call', async () => {
    mocks.generatePayslip.mockResolvedValue(payslip())

    await render('ats')
    await act(async () => generateButton().click())
    await confirmDialog()
    await flush()

    expect(mocks.generatePayslip).toHaveBeenCalledWith('ats', 'server-1', {
      expectedOperationalWeek: 4,
      expectedPayrollMonth: 1,
    })
  })

  it('reconciles an ETS2 week close only when the closed week exists on the server', async () => {
    const period = { id: 'period-4', operationalWeek: 4, payrollMonth: 1, closedAt: '2026-08-30T20:00:00Z' }
    mocks.closeOperationalWeek.mockRejectedValue(new Error('connection lost'))
    mocks.listPeriods.mockResolvedValueOnce([]).mockResolvedValueOnce([period])

    await render('ets2', { currentOperationalWeek: 4, currentPayrollMonth: 1 })
    const close = [...container.querySelectorAll('button')].find((button) => button.textContent.includes('Encerrar Semana 4'))
    await act(async () => close.click())
    await confirmDialog()
    await flush()

    await flush()
    expect(document.body.textContent).toContain('Semana 4 encerrada')
    expect(mocks.getCareer).toHaveBeenCalledWith('ets2', 'server-1')
  })

  it('keeps the screen usable when the server refuses the payslip', async () => {
    mocks.generatePayslip.mockRejectedValue(Object.assign(new Error('O aporte é maior que o depósito.'), { status: 422 }))

    await render('ats')
    await act(async () => generateButton().click())
    await confirmDialog()
    await flush()

    expect(document.body.textContent).toContain('O holerite não foi gerado')
    expect(container.querySelector('.note.warning')).toBeNull()
    expect(generateButton().disabled).toBe(false)
  })

  it('warns about the installments that leave the balance with this payslip', async () => {
    mocks.listContracts.mockResolvedValue([{
      id: 'loan-1',
      status: 'ACTIVE',
      currentScheduleVersion: 1,
      installments: [{ id: 'i-1', scheduleVersion: 1, installmentNumber: 1, dueOperationalWeek: 4, scheduledAmount: 61.25, paidAmount: 0, status: 'SCHEDULED' }],
    }])

    await render('ats')

    expect(text()).toContain('Parcelas de US$ 61,25 vencem agora.')
  })

  it('shows European taxes in Portuguese', async () => {
    mocks.getPreview.mockResolvedValue(preview({
      displayCurrency: 'EUR',
      lines: [{ code: 'INCOME_TAX', label: 'Income Tax', type: 'DEDUCTION', amount: 80 }, { code: 'PENSION_INSURANCE', label: 'Pension insurance', type: 'DEDUCTION', amount: 52 }],
    }))

    await render('ets2')

    expect(text()).toContain('Imposto de renda')
    expect(text()).toContain('Previdência')
    expect(text()).not.toContain('Pension insurance')
  })
})
