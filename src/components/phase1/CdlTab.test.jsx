// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { careerApi } from '../../lib/careerApi.js'
import { cdlApi } from '../../lib/cdlApi.js'
import { payrollApi } from '../../lib/payrollApi.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { ConfirmProvider } from '../ConfirmProvider.jsx'
import { GameProvider } from '../GameContext.jsx'
import { ToastProvider } from '../ToastProvider.jsx'
import CdlTab from './CdlTab.jsx'

const career = { id: 'local-1', serverCareerId: 'server-1', serverVersion: 3, serverBacked: true, currentPhase: 0, company: 'Lone Star Courier', currentOperationalWeek: 4 }
const status = {
  currentPhase: 0, companyName: 'Lone Star Courier', balance: 1200, currency: 'USD', schoolPrice: 5000, deliveries: 11,
  averageRating: 4.2, requiredDeliveries: 10, requiredRating: 4, sponsorshipAvailable: true, weekOpen: false,
}
let container
let root
const text = () => container.textContent.replace(/\u00a0/g, ' ')
const button = (label) => [...document.querySelectorAll('button')].find((item) => item.textContent.replace(/\u00a0/g, ' ') === label)
const click = (element) => act(async () => element.click())

async function render(nextStatus, props = {}) {
  vi.spyOn(payrollApi, 'getEmploymentSettlement').mockResolvedValue({ amount: 28.28 })
  vi.spyOn(cdlApi, 'status').mockResolvedValue({ ...status, ...nextStatus })
  await act(async () => root.render(
    <ToastProvider><ConfirmProvider><GameProvider gameId="ats" stateCode="TX" currencyCode="USD" city="Dallas, TX" courier>
      <CdlTab career={career} onOpenTab={vi.fn()} onObtained={vi.fn()} {...props} />
    </GameProvider></ConfirmProvider></ToastProvider>,
  ))
}

function typeCarrier(value) {
  const input = container.querySelector('#cdl-carrier')
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('CdlTab', () => {
  it('shows what is missing for each way of paying the school', async () => {
    await render({ deliveries: 3, averageRating: 3.5, sponsorshipAvailable: false })
    expect(text()).toContain('Faltam US$ 3.800,00')
    expect(text()).toContain('10 entregasFaltam 7')
    expect(text()).toContain('Hoje está em 3,5')
    expect(button('Saldo insuficiente').disabled).toBe(true)
    expect(button('Ainda não disponível').disabled).toBe(true)
  })

  it('asks for the payslip before the CDL when the week is open', async () => {
    const onOpenTab = vi.fn()
    await render({ balance: 9000, weekOpen: true }, { onOpenTab })
    expect(button('Pagar US$ 5.000,00').disabled).toBe(true)
    expect(button('Aceitar o curso').disabled).toBe(true)
    await click(button('Abrir o holerite'))
    expect(onOpenTab).toHaveBeenCalledWith('payslip')
  })

  it('lets a carrier pay the school and moves the career to Phase 1', async () => {
    const obtain = vi.spyOn(cdlApi, 'obtain').mockResolvedValue({ currentPhase: 1 })
    vi.spyOn(careerApi, 'get').mockResolvedValue({ id: 'server-1', currentPhase: 1 })
    vi.spyOn(careerApi, 'events').mockResolvedValue([])
    const onObtained = vi.fn()
    const updated = vi.fn()
    window.addEventListener(CAREER_UPDATED_EVENT, updated)
    await render({}, { onObtained })

    await click(button('Aceitar o curso'))
    expect(obtain).not.toHaveBeenCalled()
    typeCarrier('Pacific Horizon')
    await click(button('Aceitar o curso'))
    expect(document.body.textContent.replace(/\u00a0/g, ' ')).toContain('Se sair antes, devolve US$ 5.000,00')
    expect(document.body.textContent.replace(/\u00a0/g, ' ')).toContain('A rescisão de US$ 28,28 cai no saldo.')
    await click(button('Tirar a CDL'))

    expect(obtain).toHaveBeenCalledWith('ats', 'server-1', {
      funding: 'CARRIER', carrierName: 'Pacific Horizon', effectiveDay: 'MONDAY', expectedOperationalWeek: 4, expectedBalance: '1200.00',
    })
    expect(onObtained).toHaveBeenCalled()
    expect(updated).toHaveBeenCalled()
    window.removeEventListener(CAREER_UPDATED_EVENT, updated)
  })
})
