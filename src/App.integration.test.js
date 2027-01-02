// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'
import { ConfirmProvider } from './components/ConfirmProvider.jsx'
import { TUTORIAL_STORAGE_KEY, TutorialProvider, tutorialStepsForGame } from './components/GuidedTutorial.jsx'
import { ToastProvider } from './components/ToastProvider.jsx'
import { createCareerTableRows } from './lib/csv.js'
import { loadPhase1State } from './lib/phase1.js'
import { ACTIVE_CAREER_KEY, CAREERS_KEY, createCareer, ETS2_CAREERS_KEY } from './lib/storage.js'

const premiumMocks = vi.hoisted(() => ({
  entitlements: null,
}))

vi.mock('./components/premium/EntitlementProvider.jsx', () => ({
  useEntitlements: () => premiumMocks.entitlements,
  EntitlementProvider: ({ children }) => children,
}))

let root

function seedCareer() {
  const career = {
    id: 'career_test_1',
    driverName: 'Test Driver',
    city: 'Los Angeles, CA',
    company: 'Pacific Horizon Logistics',
    currentLevel: 1,
    initialBalance: 793,
    currentBalance: 793,
    bio: 'Carreira de teste',
  }
  localStorage.setItem(CAREERS_KEY, JSON.stringify([career]))
  return career
}

async function renderCareers() {
  window.location.hash = '#/ats'
  await act(async () => {
    root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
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

function setSelectValue(select, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
  act(() => {
    setter.call(select, String(value))
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('career card navigation', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    premiumMocks.entitlements = {
      status: 'ready',
      premium: true,
      entitlements: { plan: 'PREMIUM', premium: true },
      hasFeature: () => true,
      featureLimit: () => null,
    }
    localStorage.clear()
    sessionStorage.clear()
    document.body.innerHTML = '<div id="root"></div>'
    root = createRoot(document.getElementById('root'))
  })

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount())
    }
    vi.restoreAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('opens the career when the card itself is clicked and has no Continue button', async () => {
    const career = seedCareer()
    await renderCareers()

    expect(document.querySelector('.career-card .button.primary')).toBeNull()
    const card = document.querySelector(`[aria-label="Abrir carreira ${career.driverName}"]`)
    expect(card).not.toBeNull()

    await act(async () => {
      card.click()
      await new Promise((resolve) => window.setTimeout(resolve, 0))
    })

    expect(localStorage.getItem(ACTIVE_CAREER_KEY)).toBe(career.id)
    expect(window.location.hash).toBe(`#/phases?career=${career.id}`)
  })

  it('uses a real link for the career card, so keyboard and new tabs work', async () => {
    const career = seedCareer()
    await renderCareers()
    const card = document.querySelector(`[aria-label="Abrir carreira ${career.driverName}"]`)

    expect(card.tagName).toBe('A')
    expect(card.getAttribute('href')).toBe(`#/phases?career=${career.id}`)
    card.focus()
    expect(document.activeElement).toBe(card)
  })

  it('keeps Phase 2 blocked before the first owned truck is acquired', async () => {
    const career = seedCareer()
    window.location.hash = `#/phases?career=${career.id}`
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    const phaseCards = [...document.querySelectorAll('.phase-card')]
    const phase2 = phaseCards.find((card) => card.textContent.includes('Fase 2 — Caminhão próprio'))

    expect(phase2?.classList.contains('disabled')).toBe(true)
    expect(phase2?.textContent).toContain('Bloqueada')
    expect(phase2?.textContent).toContain('Adquira seu primeiro caminhão')
  })

  it('unlocks the Phase 2 navigation when the career has an owned truck progression flag', async () => {
    const career = { ...seedCareer(), currentPhase: 2 }
    localStorage.setItem(CAREERS_KEY, JSON.stringify([career]))
    window.location.hash = `#/phases?career=${career.id}`
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    const phase2 = [...document.querySelectorAll('.phase-card')].find((card) => card.textContent.includes('Fase 2 — Caminhão próprio'))

    expect(phase2?.tagName).toBe('A')
    expect(phase2?.getAttribute('href')).toContain(`#/phase2?career=${career.id}`)
    expect(phase2?.textContent).toContain('Fase ativa')
    expect(phase2?.textContent).toContain('Abrir')
  })

  it('deletes from the small trash button without opening the career', async () => {
    const career = seedCareer()
    await renderCareers()

    const trash = document.querySelector(`[aria-label="Excluir carreira ${career.driverName}"]`)
    expect(trash).not.toBeNull()

    await act(async () => {
      trash.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Excluir carreira?')
    expect(document.querySelector(`[aria-label="Abrir carreira ${career.driverName}"]`)).not.toBeNull()

    await act(async () => {
      document.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })

    expect(window.location.hash).toBe('#/ats')
    expect(localStorage.getItem(ACTIVE_CAREER_KEY)).toBeNull()
    expect(JSON.parse(localStorage.getItem(CAREERS_KEY) || '[]')).toEqual([])
    expect(document.querySelector(`[aria-label="Abrir carreira ${career.driverName}"]`)).toBeNull()
  })

  it('selects multiple careers for a single export from the careers page', async () => {
    const first = seedCareer()
    const second = { ...first, id: 'career_test_2', driverName: 'Second Driver', city: 'Dallas, TX' }
    localStorage.setItem(CAREERS_KEY, JSON.stringify([first, second]))
    await renderCareers()

    const exportButton = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Exportar carreiras')
    await act(async () => exportButton.click())

    expect(document.querySelector('.career-export-bar')?.textContent).toContain('0 de 2 carreiras selecionadas')
    const selectAllButton = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Selecionar todas')
    await act(async () => selectAllButton.click())

    expect(document.querySelector('.career-export-bar')?.textContent).toContain('2 de 2 carreiras selecionadas')
    expect(document.querySelectorAll('.career-card-selected')).toHaveLength(2)
    expect(document.querySelectorAll('.career-select-checkbox:checked')).toHaveLength(2)
  })

  it('shows the same Premium lock on batch export and career creation after the Free limit', async () => {
    premiumMocks.entitlements = {
      status: 'ready',
      premium: false,
      entitlements: { plan: 'FREE', premium: false },
      hasFeature: (feature) => feature === 'MAX_ATS_CAREERS' || feature === 'MAX_ETS2_CAREERS',
      featureLimit: (feature) => feature === 'MAX_ATS_CAREERS' ? 2 : feature === 'MAX_ETS2_CAREERS' ? 2 : null,
    }

    const first = { ...seedCareer(), serverBacked: true }
    const second = { ...first, id: 'career_test_2', driverName: 'Second Driver', serverBacked: true }
    localStorage.setItem(CAREERS_KEY, JSON.stringify([first, second]))
    await renderCareers()

    const createButton = [...document.querySelectorAll('button')].find((button) => button.textContent === '+ Criar nova carreira')
    const exportButton = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Exportar carreiras')
    const locks = [...document.querySelectorAll('.premium-lock-control')]

    expect(createButton?.disabled).toBe(true)
    expect(exportButton?.disabled).toBe(true)
    expect(locks).toHaveLength(2)
    expect(locks.every((lock) => lock.textContent.includes('Premium'))).toBe(true)
    expect(locks.every((lock) => lock.textContent.includes('Disponível apenas no Premium'))).toBe(true)
  })

  it('starts the guided tutorial when the option is checked during career creation', async () => {
    window.location.hash = '#/new'
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    setSelectValue(document.querySelector('#career-state'), 'CA')
    setInputValue(document.querySelector('input[placeholder="Ex.: Rafael Silva"]'), 'Tutorial Driver')
    setInputValue(document.querySelector('.react-city-autocomplete input'), 'Los Angeles, CA')
    setInputValue(document.querySelector('input[placeholder="Ex.: Pacific Horizon Logistics"]'), 'Tour Logistics')
    await act(async () => document.querySelector('.tutorial-opt-in input').click())

    await act(async () => {
      document.querySelector('.form-panel').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    expect(window.location.hash).toContain('#/phases?career=')
    expect(document.querySelector('.guided-tutorial-popover')?.textContent).toContain('Você começa como empregado')
    expect(JSON.parse(sessionStorage.getItem(TUTORIAL_STORAGE_KEY))).toMatchObject({ index: 0 })
    expect(JSON.parse(localStorage.getItem(CAREERS_KEY))).toHaveLength(1)
  })

  it('keeps the values already edited when the city changes', async () => {
    window.location.hash = '#/new'
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })
    const field = (text) => document.getElementById([...document.querySelectorAll('.setup-costs label')].find((label) => label.textContent.includes(text)).htmlFor)

    setSelectValue(document.querySelector('#career-state'), 'TX')
    setInputValue(document.querySelector('.react-city-autocomplete input'), 'Dallas, TX')
    const rentInDallas = field('Primeiro mês de aluguel').value
    setInputValue(field('Dinheiro ao chegar'), '9.000,00')
    setInputValue(document.querySelector('.react-city-autocomplete input'), 'Dalhart, TX')

    expect(field('Dinheiro ao chegar').value).toBe('9.000,00')
    expect(field('Primeiro mês de aluguel').value).not.toBe(rentInDallas)
  })

  it('asks before importing a career that is already on the list', async () => {
    const career = seedCareer()
    await renderCareers()
    const csv = createCareerTableRows([{ career: { ...career, gameId: 'ats', stateCode: 'CA', stateName: 'California', currency: 'USD' }, state: loadPhase1State(career.id) }], 'ats')
      .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const file = Object.assign(new File([csv], 'carreira.csv'), { text: async () => csv })
    const input = document.querySelector('input[type="file"]')
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise((resolve) => window.setTimeout(resolve, 50))
    })

    const dialog = document.querySelector('[role="alertdialog"]')
    expect(dialog.textContent).toContain('Você já tem esta carreira')
    await act(async () => dialog.querySelector('.react-confirm-cancel').click())
    expect(JSON.parse(localStorage.getItem(CAREERS_KEY))).toHaveLength(1)
  })

  it('creates an ATS career with state-filtered city and euro display currency', async () => {
    window.location.hash = '#/new'
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    expect(document.querySelectorAll('#career-state option')).toHaveLength(21)
    setSelectValue(document.querySelector('#career-state'), 'TX')
    expect(document.querySelector('#career-currency').value).toBe('USD')
    expect(document.querySelector('.city-field')?.textContent).toContain('Texas (TX)')
    setSelectValue(document.querySelector('#career-currency'), 'EUR')
    setInputValue(document.querySelector('input[placeholder="Ex.: Rafael Silva"]'), 'Euro Texas Driver')
    setInputValue(document.querySelector('.react-city-autocomplete input'), 'Dallas, TX')
    setInputValue(document.querySelector('input[placeholder="Ex.: Pacific Horizon Logistics"]'), 'Lone Star Logistics')

    await act(async () => {
      document.querySelector('.form-panel').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    const [career] = JSON.parse(localStorage.getItem(CAREERS_KEY) || '[]')
    expect(career).toMatchObject({ stateCode: 'TX', stateName: 'Texas', currency: 'EUR', baseCurrency: 'USD', city: 'Dallas, TX', cityMarketLabel: 'Metrópole principal', cityCostFactor: 1.10, citySalaryFactor: 1.05 })
    expect(career.exchangeRate).toBeCloseTo(1 / 1.1681)
  })

  it('creates an independent ETS2 career with European city, euro and kilometer copy', async () => {
    window.location.hash = '#/ets2/new'
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    expect(document.querySelector('.form-panel')?.textContent).toContain('quilômetros')
    expect(document.querySelector('.form-panel')?.textContent).toContain('€')
    setSelectValue(document.querySelector('#career-country'), 'DE')
    setInputValue(document.querySelector('input[placeholder="Ex.: Rafael Silva"]'), 'Euro Driver')
    setInputValue(document.querySelector('.react-city-autocomplete input'), 'Berlin, Alemanha')
    setInputValue(document.querySelector('input[placeholder="Ex.: Euro Horizon Logistics"]'), 'Euro Logistics')

    await act(async () => {
      document.querySelector('.form-panel').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    expect(window.location.hash).toContain('#/ets2/phases?career=')
    expect(JSON.parse(localStorage.getItem(ETS2_CAREERS_KEY) || '[]')).toMatchObject([{ driverName: 'Euro Driver', city: 'Berlin, Alemanha', gameId: 'ets2', countryCode: 'DE', countryName: 'Alemanha', currency: 'EUR', cityMarketLabel: 'Capital ou metrópole principal', cityCostFactor: 1.10, citySalaryFactor: 1.05 }])
    expect(localStorage.getItem(CAREERS_KEY)).toBeNull()
  })

  it('creates a London career with British fiscal rules displayed in euro', async () => {
    window.location.hash = '#/ets2/new'
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    setSelectValue(document.querySelector('#career-country'), 'GB')
    expect(document.querySelector('#career-currency').value).toBe('GBP')
    setSelectValue(document.querySelector('#career-currency'), 'EUR')
    expect(document.querySelector('[data-tour="career-currency"]')?.textContent).toContain('calculadas em GBP e convertidas para EUR')
    setInputValue(document.querySelector('input[placeholder="Ex.: Rafael Silva"]'), 'London Euro Driver')
    setInputValue(document.querySelector('.react-city-autocomplete input'), 'Londres, Reino Unido')
    setInputValue(document.querySelector('input[placeholder="Ex.: Euro Horizon Logistics"]'), 'Euro Logistics')

    await act(async () => {
      document.querySelector('.form-panel').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    const [career] = JSON.parse(localStorage.getItem(ETS2_CAREERS_KEY) || '[]')
    expect(career).toMatchObject({ countryCode: 'GB', countryName: 'Reino Unido', currency: 'EUR', baseCurrency: 'GBP', exchangeRateAsOf: '2026-08-20', cityMarketLabel: 'Capital de custo excepcional', cityCostFactor: 1.28, citySalaryFactor: 1.10 })
    expect(career.exchangeRate).toBeGreaterThan(1)
    expect(career.setupCosts.rent).toBeCloseTo(1493.15)
  })

  it('shows ETS2 qualifications and a European payslip without ATS fiscal copy', async () => {
    const career = createCareer({
      driverName: 'European Driver', city: 'Berlin, Alemanha', company: 'Euro Logistics', initialBalance: 1200, currentBalance: 1200,
    }, 'ets2')
    window.location.hash = `#/ets2/phase1?career=${career.id}`
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    expect(document.querySelector('.phase1-header')?.textContent).toContain('ETS2')
    expect(document.querySelector('.phase1-header')?.textContent).toContain('km')
    const journal = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Diário de Bordo')
    await act(async () => journal.click())
    const qualifications = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Qualificações')
    await act(async () => qualifications.click())
    expect(document.body.textContent).toContain('ADR')
    expect(document.body.textContent).toContain('Euro Combi')
    expect(document.body.textContent).toContain('16.000 km')

    const financial = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Financeiro')
    await act(async () => financial.click())
    const payslip = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Holerite')
    await act(async () => payslip.click())
    expect(document.body.textContent).toContain('Imposto de renda (estimado)')
    expect(document.body.textContent).toContain('Gerar holerite mensal')
    expect(document.body.textContent).not.toContain('California Income Tax')
    expect(document.body.textContent).not.toContain('Social Security')
  })

  it('refreshes the active career immediately after a profile correction', async () => {
    const career = seedCareer()
    window.location.hash = `#/phase1?career=${career.id}`
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    await act(async () => document.querySelector('button[aria-label="Editar nome do motorista"]').click())
    setInputValue(document.querySelector('#career-edit-driver'), 'Corrected Driver')
    await act(async () => {
      document.querySelector('#career-driver-editor').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    expect(document.querySelector('.phase1-driver-block h1')?.textContent).toBe('Corrected Driver')
    expect(JSON.parse(localStorage.getItem(CAREERS_KEY))[0].events[0]).toMatchObject({ type: 'PROFILE_UPDATED' })
  })

  it('remounts the financial context immediately after a confirmed base change', async () => {
    const career = seedCareer()
    window.location.hash = `#/phase1?career=${career.id}`
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    const baseEdit = document.querySelector('button[aria-label="Editar base"]')
    await act(async () => baseEdit.click())
    setSelectValue(document.querySelector('#career-new-location'), 'TX')
    setInputValue(document.querySelector('#career-base-editor .react-city-autocomplete input'), 'Dallas, TX')
    await act(async () => {
      document.querySelector('#career-base-editor').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    await act(async () => {
      document.querySelector('.react-confirm-confirm').click()
      await Promise.resolve()
    })

    expect(document.querySelector('.phase1-driver-block')?.textContent).toContain('Dallas, TX')
    expect(document.querySelector('[data-tour="career-profile"]')?.textContent).toContain('Texas (TX)')
    expect(JSON.parse(localStorage.getItem(CAREERS_KEY))[0]).toMatchObject({ city: 'Dallas, TX', stateCode: 'TX' })
  })

  it('walks through every tutorial step and reaches each screen target', async () => {
    const career = seedCareer()
    sessionStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify({ careerId: career.id, index: 0 }))
    window.location.hash = `#/phases?career=${career.id}`
    await act(async () => {
      root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(TutorialProvider, null, createElement(App)))))
    })

    const steps = tutorialStepsForGame('ats')
    for (let index = 0; index < steps.length; index += 1) {
      const step = steps[index]
      await act(async () => {
        await Promise.resolve()
        await new Promise((resolve) => window.setTimeout(resolve, 0))
      })

      const dialog = document.querySelector('.guided-tutorial-popover')
      expect(dialog?.textContent, `conteúdo da etapa ${step.id}`).toContain(step.title)
      expect(document.querySelector(`[data-tour="${step.target}"]`), `alvo da etapa ${step.id}`).not.toBeNull()

      const actionLabel = index === steps.length - 1 ? 'Concluir tutorial' : 'Próximo'
      const action = [...dialog.querySelectorAll('button')].find((button) => button.textContent === actionLabel)
      await act(async () => {
        action.click()
        await Promise.resolve()
      })
    }

    expect(document.querySelector('.guided-tutorial-popover')).toBeNull()
    expect(sessionStorage.getItem(TUTORIAL_STORAGE_KEY)).toBeNull()
  })
},15_000)
