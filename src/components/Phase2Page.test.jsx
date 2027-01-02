// @vitest-environment jsdom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  vehicles: { list: vi.fn() },
  phase2: { transition: vi.fn(), completeTransition: vi.fn() },
  careerGet: vi.fn(),
  setSnapshot: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

vi.mock('../lib/vehicleApi.js', () => ({ vehicleApi: mocks.vehicles }))
vi.mock('../lib/phase2Api.js', () => ({ phase2Api: mocks.phase2 }))
vi.mock('../lib/careerApi.js', () => ({ careerApi: { get: mocks.careerGet } }))
vi.mock('../lib/careerServerState.js', () => ({ setServerCareerSnapshot: mocks.setSnapshot }))
vi.mock('../lib/storage.js', () => ({ CAREER_UPDATED_EVENT: 'truck-life-career-updated' }))
vi.mock('./ToastProvider.jsx', () => ({ useToast: () => mocks.toast }))
vi.mock('./GameContext.jsx', () => ({
  useGame: () => ({
    id: 'ats',
    shortName: 'ATS',
    distanceUnit: 'mi',
    companyPlaceholder: 'Pacific Horizon Logistics',
    routes: { phase1: '/phase1' },
    stateOptions: [
      { code: 'AZ', name: 'Arizona' },
      { code: 'TX', name: 'Texas' },
    ],
    countryOptions: [],
  }),
}))

import Phase2Page from './Phase2Page.jsx'

let root
let container

const career = {
  id: 'career-local',
  serverCareerId: 'career-server',
  serverBacked: true,
  currentPhase: 2,
  currentBalance: 10000,
  balance: 10000,
  companyName: 'Road Logistics',
  stateCode: 'AZ',
  countryCode: null,
}

const vehicle = {
  id: 'truck-1',
  make: 'Kenworth',
  model: 'T680',
  modelYear: 2026,
  initialOdometer: 0,
  purchasePrice: 100000,
  displayCurrency: 'USD',
  vehicleCondition: 'NEW',
  purchaseCountryCode: 'US',
  purchaseStateCode: 'TX',
  acquisitionType: 'FINANCED',
  status: 'ACTIVE',
  acquiredOperationalWeek: 5,
  financingContractId: 'finance-1',
}

const pending = {
  id: 'transition-1',
  status: 'PENDING',
  previousCompanyName: 'Road Logistics',
  terminationReason: 'VOLUNTARY_PHASE2_TRANSITION',
  terminationCountryCode: 'US',
  terminationStateCode: 'AZ',
  employmentStartOperationalWeek: 1,
  terminationOperationalWeek: 5,
  terminationEffectiveDay: null,
  statutorySettlementAmount: 0,
  displayCurrency: 'USD',
  policyVersion: 'phase2-voluntary-exit-2026-v1',
  policySource: 'https://www.dol.gov/general/topic/benefits-other/severancepay',
  policySummary: 'Saída voluntária sem severance pay estatutário.',
  selectedAffiliation: null,
  completedAt: null,
  carrierContract: null,
  currentBalance: 10000,
  replay: false,
}

function completed(overrides = {}) {
  return {
    ...pending,
    status: 'COMPLETED',
    selectedAffiliation: 'CURRENT_COMPANY',
    terminationEffectiveDay: 'MONDAY',
    completedAt: '2026-11-28T12:00:00Z',
    carrierContract: {
      id: 'carrier-1',
      status: 'ACTIVE',
      carrierName: 'Road Logistics',
      affiliationOrigin: 'CURRENT_COMPANY',
      jurisdictionCountryCode: 'US',
      jurisdictionStateCode: 'AZ',
      compensationRuleKey: 'ATS:AZ',
      compensationPolicyStatus: 'JURISDICTION_SELECTED',
      startedOperationalWeek: 5,
      startedEffectiveDay: 'MONDAY',
    },
    ...overrides,
  }
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

function setInput(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, String(value))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function setSelect(select, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
  act(() => {
    setter.call(select, value)
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function render() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(<Phase2Page career={career} onBack={vi.fn()} />)
  })
  await flush()
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  mocks.vehicles.list.mockReset().mockResolvedValue([vehicle])
  mocks.phase2.transition.mockReset().mockResolvedValue(pending)
  mocks.phase2.completeTransition.mockReset()
  mocks.careerGet.mockReset().mockResolvedValue({
    id: 'career-server',
    currentPhase: 2,
    balance: 10000,
    companyName: 'Road Logistics',
  })
  mocks.setSnapshot.mockReset()
  Object.values(mocks.toast).forEach((fn) => fn.mockReset())
})

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = null
  container = null
  document.body.style.overflow = ''
  vi.restoreAllMocks()
})

const field = (name) => container.querySelector(`[name="${name}"]`)

async function submitTransition() {
  await act(async () => {
    container.querySelector('.phase2-transition form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await Promise.resolve()
  })
  await flush()
}

describe('Phase2Page transition', () => {
  it('asks for the carrier before Phase 2 starts and shows the settlement with the old company', async () => {
    await render()

    const section = container.querySelector('.phase2-transition')
    expect(section.textContent).toContain('Falta combinar com quem você vai rodar')
    expect(section.textContent).toContain('Rescisão da Road LogisticsArizona, semana 5')
    expect(section.textContent).toContain('Saída voluntária sem severance pay estatutário.')
    expect(section.querySelector('a[href*="tab=payslip"]').textContent).toBe('gere o holerite')
    expect(container.textContent).not.toContain('A Fase 2 ainda está em construção')
  })

  it('lists each part of the settlement and what was withheld', async () => {
    mocks.phase2.transition.mockResolvedValue({
      ...pending,
      terminationCountryCode: 'IT',
      terminationStateCode: null,
      displayCurrency: 'EUR',
      statutorySettlementAmount: 591.5,
      settlementItems: [
        { code: 'UNUSED_LEAVE', grossAmount: 207.69, amount: 166.15 },
        { code: 'EXTRA_MONTHLY_PAY', grossAmount: 225, amount: 180 },
        { code: 'SEVERANCE_FUND', grossAmount: 200, amount: 200 },
      ],
    })
    await render()

    const rows = [...container.querySelectorAll('.phase2-transition .lines > div')].map((row) => row.textContent.replace(/\u00a0/g, ' '))
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatch(/^Férias não tiradas.*207,69 menos impostos.*166,15/)
    expect(rows[1]).toMatch(/^13º proporcional.*180,00/)
    expect(rows[2]).toMatch(/^Fundo de rescisão \(TFR\)(?!.*menos impostos).*200,00/)
    expect(rows[3]).toMatch(/^Rescisão da Road Logistics.*591,50/)
  })

  it('leaves the way back open, without trapping the person on the form', async () => {
    await render()

    expect(container.querySelector('.back-link')).not.toBeNull()
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('explains what is missing instead of sending an incomplete form', async () => {
    await render()
    await submitTransition()

    expect(container.querySelector('[role="alert"]').textContent).toBe('Escolha o dia em que a mudança passa a valer.')
    expect(mocks.phase2.completeTransition).not.toHaveBeenCalled()
  })

  it('continues with the current company', async () => {
    mocks.phase2.completeTransition.mockResolvedValue(completed())
    await render()
    setSelect(field('effectiveDay'), 'MONDAY')
    await submitTransition()

    expect(mocks.phase2.completeTransition).toHaveBeenCalledTimes(1)
    expect(mocks.phase2.completeTransition).toHaveBeenCalledWith(
      'ats',
      'career-server',
      expect.objectContaining({
        affiliation: 'CURRENT_COMPANY',
        effectiveDay: 'MONDAY',
        expectedBalance: '10000.00',
      }),
    )
    const body = mocks.phase2.completeTransition.mock.calls[0][2]
    expect(body.operationId).toEqual(expect.any(String))
    expect(body).not.toHaveProperty('carrierName')
    expect(body).not.toHaveProperty('carrierStateCode')
    expect(container.querySelector('.phase2-transition')).toBeNull()
    expect(container.textContent).toContain('Agregado da Road Logistics')
    expect(container.textContent).toContain('A Fase 2 ainda está em construção')
    expect(mocks.careerGet).toHaveBeenCalledWith('ats', 'career-server')
    expect(mocks.setSnapshot).toHaveBeenCalled()
  })

  it('requires name and state for a different carrier and sends that jurisdiction to the backend', async () => {
    mocks.phase2.completeTransition.mockResolvedValue(completed({
      selectedAffiliation: 'OTHER_COMPANY',
      carrierContract: {
        ...completed().carrierContract,
        carrierName: 'Texas Haul',
        affiliationOrigin: 'OTHER_COMPANY',
        jurisdictionStateCode: 'TX',
        startedEffectiveDay: 'TUESDAY',
      },
    }))
    await render()
    setSelect(field('affiliation'), 'OTHER_COMPANY')
    setInput(field('carrierName'), 'Texas Haul')
    setSelect(field('carrierLocation'), 'TX')
    setSelect(field('effectiveDay'), 'TUESDAY')
    await submitTransition()

    expect(mocks.phase2.completeTransition).toHaveBeenCalledWith(
      'ats',
      'career-server',
      expect.objectContaining({
        affiliation: 'OTHER_COMPANY',
        carrierName: 'Texas Haul',
        carrierStateCode: 'TX',
        effectiveDay: 'TUESDAY',
        expectedBalance: '10000.00',
      }),
    )
    expect(container.textContent).toContain('Agregado da Texas Haul')
    expect(container.textContent).toContain('Semana 5, terça-feira')
  })

  it('repeats a request without answer under the same operation number', async () => {
    mocks.phase2.completeTransition
      .mockRejectedValueOnce(new Error('O servidor não respondeu.'))
      .mockResolvedValueOnce(completed())
    await render()
    setSelect(field('effectiveDay'), 'MONDAY')
    await submitTransition()
    expect(container.querySelector('[role="alert"]').textContent).toContain('O servidor não respondeu.')
    await submitTransition()

    const [first, second] = mocks.phase2.completeTransition.mock.calls.map((call) => call[2].operationId)
    expect(second).toBe(first)
  })
})
