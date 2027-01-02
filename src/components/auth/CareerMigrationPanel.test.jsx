// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiProblemError } from '../../lib/authApi.js'
import { phase1StorageKey } from '../../lib/phase1.js'
import { getCareerImportRecord } from '../../lib/careerMigration.js'
import { careersStorageKey, saveCareers } from '../../lib/storage.js'
import { ConfirmProvider } from '../ConfirmProvider.jsx'
import { ToastProvider } from '../ToastProvider.jsx'
import CareerMigrationPanel from './CareerMigrationPanel.jsx'

const { validateMock, importMock, recoverMock } = vi.hoisted(() => ({
  validateMock: vi.fn(),
  importMock: vi.fn(),
  recoverMock: vi.fn(),
}))

vi.mock('../../lib/careerImportApi.js', () => ({
  careerImportApi: {
    validate: validateMock,
    importCareer: importMock,
    recover: recoverMock,
  },
}))

let container
let root

function localCareer() {
  return {
    id: 'ats-local-panel',
    gameId: 'ats',
    driverName: 'Driver Migration',
    city: 'Phoenix, AZ',
    company: 'Local Freight',
    stateCode: 'AZ',
    currency: 'USD',
    exchangeRate: 1,
    exchangeRateAsOf: '2026-08-01',
    currentLevel: 2,
    currentBalance: 2500,
  }
}

async function click(selector) {
  await act(async () => {
    container.querySelector(selector).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await Promise.resolve()
    await Promise.resolve()
  })
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  validateMock.mockReset()
  importMock.mockReset()
  recoverMock.mockReset()
  saveCareers([localCareer()], 'ats')
  localStorage.setItem(phase1StorageKey('ats-local-panel', 'ats'), JSON.stringify({
    balance: 2500,
    currentLevel: 2,
    currentWeek: 5,
    trips: [{ id: 1, week: 4, distance: 300, source: 'MANUAL' }],
    closedWeeks: [{ week: 4 }],
    incidents: [],
    history: [],
  }))
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<ToastProvider><ConfirmProvider><CareerMigrationPanel userId="user-panel" /></ConfirmProvider></ToastProvider>))
})

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  localStorage.clear()
  root = null
  container = null
})

async function answerDialog(selector) {
  await act(async () => {
    document.querySelector(`[role="alertdialog"] ${selector}`).click()
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

const localCopyIsIntact = () => {
  expect(localStorage.getItem(careersStorageKey('ats'))).toContain('ats-local-panel')
  expect(localStorage.getItem(phase1StorageKey('ats-local-panel', 'ats'))).toContain('2500')
}

describe('CareerMigrationPanel', () => {
  it('shows the career, validates on the server, asks, and only then imports it', async () => {
    expect(container.textContent).toContain('Driver Migration')
    expect(container.textContent).toContain('ATS, Local Freight em Phoenix, AZ')
    expect(container.textContent).toContain('1 viagem e 1 holerite')
    expect(validateMock).not.toHaveBeenCalled()

    validateMock.mockResolvedValue({ valid: true, persisted: false, summary: {} })
    await click('.career-migration-import')

    const payload = validateMock.mock.calls[0][0]
    expect(payload).toMatchObject({
      sourceCareerId: 'ats-local-panel',
      game: 'ATS',
      sourceVersion: 12,
      state: { balance: 2500, currentWeek: 5 },
    })
    expect(document.querySelector('[role="alertdialog"]').textContent).toContain('Levar Driver Migration para a sua conta?')
    expect(importMock).not.toHaveBeenCalled()

    importMock.mockResolvedValue({ operationId: payload.operationId, careerId: 'server-career-panel', summary: {} })
    await answerDialog('.react-confirm-confirm')

    expect(importMock).toHaveBeenCalledWith(payload)
    expect(getCareerImportRecord('user-panel', 'ats', 'ats-local-panel')).toMatchObject({
      operationId: payload.operationId,
      serverCareerId: 'server-career-panel',
      status: 'COMPLETED',
    })
    expect(container.textContent).toContain('Na conta')
    localCopyIsIntact()
  })

  it('changes nothing when the person cancels', async () => {
    validateMock.mockResolvedValue({ valid: true, persisted: false, summary: {} })
    await click('.career-migration-import')
    await answerDialog('.react-confirm-cancel')

    expect(importMock).not.toHaveBeenCalled()
    expect(container.querySelector('.career-migration-import').disabled).toBe(false)
    localCopyIsIntact()
  })

  it('reconnects a career that was already in the account instead of importing it twice', async () => {
    validateMock.mockRejectedValue(new ApiProblemError('Already imported', { status: 409, code: 'CAREER_IMPORT_ALREADY_EXISTS' }))
    recoverMock.mockResolvedValue({
      operationId: '33333333-3333-4333-8333-333333333333',
      careerId: 'server-career-recovered',
      summary: {},
    })
    await click('.career-migration-import')

    expect(recoverMock).toHaveBeenCalledWith('ats', 'ats-local-panel')
    expect(importMock).not.toHaveBeenCalled()
    expect(getCareerImportRecord('user-panel', 'ats', 'ats-local-panel')).toMatchObject({
      serverCareerId: 'server-career-recovered',
      status: 'COMPLETED',
      recoveredAt: expect.any(String),
    })
    localCopyIsIntact()
  })

  it('explains a refused career and keeps it pending in this browser', async () => {
    validateMock.mockRejectedValue(new ApiProblemError('O servidor recusou os dados desta carreira.', { status: 422, code: 'CAREER_IMPORT_INVALID' }))
    await click('.career-migration-import')

    expect(container.querySelector('[role="alert"]').textContent).toContain('A carreira não foi levada. O servidor recusou os dados desta carreira. Ela continua neste navegador.')
    expect(recoverMock).not.toHaveBeenCalled()
    expect(getCareerImportRecord('user-panel', 'ats', 'ats-local-panel')?.status).not.toBe('COMPLETED')
    localCopyIsIntact()
  })
})
