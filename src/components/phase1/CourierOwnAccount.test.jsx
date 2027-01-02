// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { careerApi } from '../../lib/careerApi.js'
import { courierEmploymentApi } from '../../lib/courierEmploymentApi.js'
import { financingApi } from '../../lib/financingApi.js'
import { payrollApi } from '../../lib/payrollApi.js'
import { vehicleApi } from '../../lib/vehicleApi.js'
import { ConfirmProvider } from '../ConfirmProvider.jsx'
import { GameProvider } from '../GameContext.jsx'
import { ToastProvider } from '../ToastProvider.jsx'
import CareerManagementPanel from './CareerManagementPanel.jsx'
import OverviewTab from './OverviewTab.jsx'
import { PayslipLines } from './PayslipParts.jsx'
import ServerFinancingTab from './ServerFinancingTab.jsx'
import TripForm from './TripForm.jsx'

const career = {
  id: 'local-1', serverCareerId: 'server-1', serverVersion: 3, serverBacked: true, serverSyncStatus: 'ready', currentPhase: 0,
  driverName: 'Ana', company: 'Lone Star Courier', city: 'Dallas, TX', stateCode: 'TX', currency: 'USD', currentOperationalWeek: 4, currentBalance: 20000,
}
const ownCar = { make: 'Ford', model: 'F-150', vehicleKind: 'CAR', status: 'ACTIVE' }
const state = { balance: 20000, currentLevel: 1, currentWeek: 4, trips: [], incidents: [], expenses: {}, customExpenses: [], ownCar }
let container
let root
const text = (element = document.body) => element.textContent.replace(/\u00a0/g, ' ')
const button = (label) => [...document.querySelectorAll('button')].find((item) => text(item) === label)
const click = (element) => act(async () => element.click())
const confirmDialog = () => click(document.querySelector('.react-confirm-confirm'))

function render(element) {
  return act(async () => root.render(
    <ToastProvider><ConfirmProvider><GameProvider gameId="ats" stateCode="TX" currencyCode="USD" city="Dallas, TX" courier>{element}</GameProvider></ConfirmProvider></ToastProvider>,
  ))
}

function setValue(element, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value)
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  })
}

const field = (label) => [...container.querySelectorAll('label')].find((item) => item.textContent.startsWith(label)).control

async function fillDelivery(day, departure, arrival) {
  const [origin, destination] = container.querySelectorAll('.trip-stop input:not([type=time])')
  setValue(origin, 'Dallas, TX')
  setValue(destination, 'Austin, TX')
  const [departureTime, arrivalTime] = container.querySelectorAll('input[type=time]')
  setValue(departureTime, departure)
  setValue(arrivalTime, arrival)
  setValue(field('Dia da saída'), day)
  setValue(field('Dia da chegada'), day)
  setValue(field('Distância'), '120')
  await click(container.querySelector('.rating-field input[value="5"]'))
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  vi.spyOn(payrollApi, 'getEmploymentSettlement').mockResolvedValue({ companyName: 'Lone Star Courier', currency: 'USD', amount: 28.28, items: [] })
  vi.spyOn(careerApi, 'get').mockResolvedValue({ id: 'server-1' })
  vi.spyOn(careerApi, 'events').mockResolvedValue([])
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('courier on their own account', () => {
  it('asks who pays only when the courier owns a car and still has a company', async () => {
    const form = (career, state) => <TripForm career={career} state={state} onAdd={vi.fn()} onSaveDraft={vi.fn()} onSaveDefaultTruck={vi.fn()} />
    await render(form(career, { ...state, ownCar: null }))
    expect(text()).not.toContain('Para quem?')
    await render(form(career, state))
    expect(text()).toContain('Para quem?')
    await render(form({ ...career, company: '', selfEmployed: true }, state))
    expect(text()).not.toContain('Para quem?')
    expect(text()).toContain('O cliente paga US$ 1,40 por milha, e o carro custa US$ 0,765.')
  })

  it('keeps the company hours free and sends the own car with the delivery', async () => {
    const onAdd = vi.fn().mockResolvedValue(true)
    await render(<TripForm career={career} state={state} onAdd={onAdd} onSaveDraft={vi.fn()} onSaveDefaultTruck={vi.fn()} />)
    await click(container.querySelector('input[name=payer][value=OWN]'))
    await fillDelivery('tuesday', '14:00', '17:00')
    expect(text()).toContain('Sobram US$ 76,20 antes dos impostos')
    await click(button('Enviar entrega'))
    expect(onAdd).not.toHaveBeenCalled()
    expect(text()).toContain('o seu tempo é da empresa')

    await fillDelivery('saturday', '14:00', '17:00')
    await click(button('Enviar entrega'))
    expect(onAdd.mock.calls[0][0]).toMatchObject({ ownAccount: true, truckMake: 'Ford', truckModel: 'F-150', customerRating: 5 })
  })

  it('buys a car without promising Phase 2', async () => {
    vi.spyOn(financingApi, 'listContracts').mockResolvedValue([])
    vi.spyOn(vehicleApi, 'list').mockResolvedValue([])
    const acquire = vi.spyOn(vehicleApi, 'acquire').mockResolvedValue({})
    await render(<ServerFinancingTab career={career} />)
    expect(text()).toContain('Comprar um carro')
    expect(text()).not.toContain('Fase 2')
    setValue(container.querySelector('[name=make]'), 'Ford')
    setValue(container.querySelector('[name=model]'), 'F-150')
    setValue(container.querySelector('[name=price]'), '9.000,00')
    await click(button('Comprar à vista'))
    expect(text()).toContain('O seu emprego continua igual.')
    await confirmDialog()
    expect(acquire.mock.calls[0][2]).toMatchObject({ vehicleKind: 'CAR', acquisitionType: 'CASH', purchasePrice: '9000.00' })
  })

  it('resigns only with a car and a closed week', async () => {
    const resign = vi.spyOn(courierEmploymentApi, 'resign').mockResolvedValue({ settlement: 28.28, currency: 'USD' })
    const panel = (props) => <CareerManagementPanel career={career} closedWeeks={[]} initialMode="employer" lockedMode onSaved={vi.fn()} {...props} />
    await render(panel({}))
    expect(text()).toContain('primeiro compre um carro')
    await render(panel({ ownCar, weekOpen: true }))
    await click(button('Prefiro trabalhar só por conta própria'))
    expect(button('Pedir demissão').disabled).toBe(true)
    await render(panel({ ownCar }))
    await click(button('Pedir demissão'))
    expect(text()).toContain('A rescisão de US$ 28,28 cai no saldo.')
    await confirmDialog()
    expect(resign).toHaveBeenCalledWith('ats', 'server-1', { effectiveDay: 'MONDAY', expectedOperationalWeek: 4 })
    expect(text()).toContain('Agora você trabalha por conta própria.')
  })

  it('joins a company again', async () => {
    const hire = vi.spyOn(courierEmploymentApi, 'hire').mockResolvedValue({})
    await render(<CareerManagementPanel career={{ ...career, company: '', selfEmployed: true }} closedWeeks={[]} ownCar={ownCar} initialMode="hire" lockedMode onSaved={vi.fn()} />)
    setValue(container.querySelector('#career-hiring-company'), 'Sunset Delivery')
    await click(button('Entrar na empresa'))
    await confirmDialog()
    expect(hire).toHaveBeenCalledWith('ats', 'server-1', { companyName: 'Sunset Delivery', effectiveDay: 'MONDAY', expectedOperationalWeek: 4 })
  })

  it('offers the next step for the car and for the company in the profile', async () => {
    const onEdit = vi.fn()
    const onOpenTab = vi.fn()
    await render(<OverviewTab career={career} state={{ ...state, ownCar: null }} onEdit={onEdit} onOpenTab={onOpenTab} />)
    await click(button('Comprar'))
    expect(onOpenTab).toHaveBeenCalledWith('financing')
    await render(<OverviewTab career={{ ...career, company: '', selfEmployed: true }} state={state} onEdit={onEdit} onOpenTab={onOpenTab} />)
    expect(text()).toContain('Ford F-150')
    await click(button('Entrar em uma'))
    expect(onEdit).toHaveBeenCalledWith('hire')
  })

  it('shows the own deliveries apart from the salary', async () => {
    const ownAccount = { distance: 120, rate: 1.4, income: 168, costRate: 0.765, cost: 91.8, selfEmploymentTax: 10.77, incomeTax: 8.5, net: 56.93 }
    const payslip = { gross: 776.16, taxes: [], benefits: 0, net: 600, perDiem: null, incidents: 0, deposit: 656.93, ownAccount }
    const money = (value) => Number(value).toFixed(2)
    await render(<PayslipLines payslip={payslip} money={money} />)
    expect(text(container)).toContain('Salário líquido600.00')
    expect(text(container)).toContain('120 mi × US$ 1,40')
    expect(text(container)).toContain('Rendimento por conta própria56.93')
    await render(<PayslipLines payslip={{ ...payslip, selfEmployed: true, deposit: 56.93 }} money={money} />)
    expect(text(container)).not.toContain('Salário')
  })
})
