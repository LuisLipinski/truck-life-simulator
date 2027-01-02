// @vitest-environment jsdom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { careerApi } from '../../lib/careerApi.js'
import { payrollApi } from '../../lib/payrollApi.js'
import CareerManagementPanel from './CareerManagementPanel.jsx'
import { ConfirmProvider } from '../ConfirmProvider.jsx'
import { GameProvider } from '../GameContext.jsx'
import { ToastProvider } from '../ToastProvider.jsx'

let root
let container

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = null
  container = null
  vi.restoreAllMocks()
})

function render(career, callbacks = {}, panelProps = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root.render(
      <ToastProvider>
        <ConfirmProvider>
          <GameProvider gameId="ats" stateCode="CA" currencyCode="USD" city="Los Angeles, CA">
            <CareerManagementPanel
              career={career}
              onUpdateProfile={callbacks.onUpdateProfile || vi.fn()}
              onChangeEmployer={callbacks.onChangeEmployer || vi.fn()}
              onChangeBase={callbacks.onChangeBase || vi.fn()}
              {...panelProps}
            />
          </GameProvider>
        </ConfirmProvider>
      </ToastProvider>,
    )
  })
  return container
}

function setControlledValue(element, value) {
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')
  descriptor.set.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

function serverCareer(overrides = {}) {
  return {
    id: 'local-1',
    driverName: 'Driver',
    bio: '',
    company: 'Old Logistics',
    city: 'Los Angeles, CA',
    stateCode: 'CA',
    currency: 'USD',
    baseCurrency: 'USD',
    exchangeRate: 1,
    serverBacked: true,
    serverCareerId: 'server-1',
    serverVersion: 4,
    serverSyncStatus: 'ready',
    ...overrides,
  }
}

describe('CareerManagementPanel server source', () => {
  it('updates a migrated driver name through the backend without invoking the local write callback', async () => {
    const localUpdate = vi.fn()
    vi.spyOn(careerApi, 'updateProfile').mockResolvedValue({
      id: 'server-1',
      driverName: 'Server Driver',
      companyName: 'Old Logistics',
      biography: '',
      version: 5,
    })
    vi.spyOn(careerApi, 'events').mockResolvedValue([])

    render(serverCareer(), { onUpdateProfile: localUpdate })
    const name = container.querySelector('#career-edit-driver')
    expect(container.querySelector('#career-edit-bio')).toBeNull()
    await act(async () => {
      setControlledValue(name, 'Server Driver')
    })
    await act(async () => {
      container.querySelector('#career-driver-editor').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(careerApi.updateProfile).toHaveBeenCalledWith('ats', 'server-1', {
      version: 4,
      driverName: 'Server Driver',
      biography: '',
    })
    expect(localUpdate).not.toHaveBeenCalled()
  })

  it('updates a migrated biography independently while preserving the current driver name', async () => {
    const localUpdate = vi.fn()
    vi.spyOn(careerApi, 'updateProfile').mockResolvedValue({
      id: 'server-1',
      driverName: 'Driver',
      companyName: 'Old Logistics',
      biography: 'Server bio',
      version: 5,
    })
    vi.spyOn(careerApi, 'events').mockResolvedValue([])

    render(serverCareer(), { onUpdateProfile: localUpdate }, { initialMode: 'biography' })
    expect(container.querySelector('#career-edit-driver')).toBeNull()
    const bio = container.querySelector('#career-edit-bio')
    await act(async () => {
      setControlledValue(bio, 'Server bio')
    })
    await act(async () => {
      container.querySelector('#career-biography-editor').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(careerApi.updateProfile).toHaveBeenCalledWith('ats', 'server-1', {
      version: 4,
      driverName: 'Driver',
      biography: 'Server bio',
    })
    expect(localUpdate).not.toHaveBeenCalled()
  })

  it('keeps the existing local callback for a career that has not been migrated', async () => {
    const localUpdate = vi.fn()
    const apiSpy = vi.spyOn(careerApi, 'updateProfile')
    render(serverCareer({ serverBacked: false, serverCareerId: undefined, serverVersion: undefined, serverSyncStatus: undefined }), {
      onUpdateProfile: localUpdate,
    })

    const name = container.querySelector('#career-edit-driver')
    await act(async () => {
      setControlledValue(name, 'Local Driver')
    })
    await act(async () => {
      container.querySelector('#career-driver-editor').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(localUpdate).toHaveBeenCalledWith({ driverName: 'Local Driver', bio: '', effectiveDate: '' })
    expect(apiSpy).not.toHaveBeenCalled()
  })

  it('shows the settlement of the current company before the change and after it', async () => {
    vi.spyOn(payrollApi, 'getEmploymentSettlement').mockResolvedValue({
      companyName: 'Old Logistics',
      amount: 37.5,
      currency: 'USD',
      items: [{ code: 'UNUSED_LEAVE', grossAmount: 50, amount: 37.5 }],
      policySource: 'https://example.test/rule',
      policySummary: 'Este estado trata as férias acumuladas como salário.',
    })
    vi.spyOn(careerApi, 'changeEmployer').mockResolvedValue({ id: 'server-1', driverName: 'Driver', companyName: 'New Haul', version: 5 })
    vi.spyOn(careerApi, 'events').mockResolvedValue([])
    await act(async () => { render(serverCareer(), {}, { initialMode: 'employer' }) })

    const text = () => document.body.textContent.replace(/\u00a0/g, ' ')
    expect(text()).toContain('Férias não tiradasUS$ 50,00 menos impostosUS$ 37,50')
    expect(text()).toContain('Rescisão da Old LogisticsUS$ 37,50')

    await act(async () => { setControlledValue(container.querySelector('#career-new-company'), 'New Haul') })
    await act(async () => { container.querySelector('#career-employer-editor').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(document.querySelector('[role="alertdialog"]').textContent.replace(/\u00a0/g, ' ')).toContain('Old Logistics, que paga US$ 37,50 de rescisão.')
    await act(async () => {
      document.querySelector('.react-confirm-confirm').click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(careerApi.changeEmployer).toHaveBeenCalledWith('ats', 'server-1', expect.objectContaining({ version: 4, companyName: 'New Haul' }))
    expect(text()).toContain('Agora você trabalha na New Haul. A rescisão de US$ 37,50 caiu no saldo.')
  })

  it('still lets the driver change company when the settlement does not load', async () => {
    vi.spyOn(payrollApi, 'getEmploymentSettlement').mockRejectedValue(new Error('offline'))
    await act(async () => { render(serverCareer(), {}, { initialMode: 'employer' }) })

    expect(container.querySelector('.exit-settlement')).toBeNull()
    expect(container.querySelector('#career-employer-editor button[type="submit"]').disabled).toBe(false)
  })

  it('blocks writes while an associated server career has not finished loading', () => {
    render(serverCareer({ serverVersion: null, serverSyncStatus: 'loading' }))
    expect(container.querySelector('#career-driver-editor button[type="submit"]').disabled).toBe(true)
    expect(container.textContent).toContain('Carregando os dados da sua conta…')
  })
})
