import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getGame } from '../config/games.js'

export const TUTORIAL_STORAGE_KEY = 'ats_guided_tour_v1'

// Sete paradas, uma por tarefa. O que cada tela faz em detalhe fica na ajuda da própria tela.
export function tutorialStepsForGame(gameId = 'ats') {
  const game = getGame(gameId)
  const monthly = game.payrollPeriod === 'monthly'
  return [
    { id: 'phase-one', route: '/phases', target: 'phase-one', title: 'Você começa como empregado', text: 'Na Fase 1 a empresa fornece o caminhão e paga o seu salário. A Fase 2 abre quando você compra o seu.' },
    { id: 'career-summary', route: '/phase1', tab: 'overview', target: 'career-summary', title: 'Sua situação, sempre no topo', text: `Saldo, distância da semana e quanto falta para a próxima promoção. O caminho vai do Nível 1 ao 3.` },
    { id: 'trip-form', route: '/phase1', tab: 'progress', target: 'trip-form', title: 'Dirigiu? Registre a viagem', text: `Copie do ${game.shortName} as cidades, os horários e a distância. Carga, caminhão e odômetro são opcionais.` },
    {
      id: 'payslip-preview', route: '/phase1', tab: 'payslip', target: 'payslip-preview', title: 'O holerite paga você',
      text: monthly
        ? 'Encerre cada semana quando terminar. Com quatro semanas, gere o holerite do mês: o depósito cai no saldo.'
        : 'Terminou a semana? Gere o holerite: o depósito cai no saldo e a próxima semana começa.',
    },
    { id: 'finance-summary', route: '/phase1', tab: 'finances', target: 'finance-summary', title: 'Morar custa dinheiro', text: 'Aluguel, mercado e outras contas saem do saldo quando você aplica as despesas do mês. Guarde uma parte na reserva.' },
    { id: 'qualifications', route: '/phase1', tab: 'qualifications', target: 'qualifications', title: 'Subir de nível paga mais', text: `Junte a distância, faça o treinamento na Driving Academy do ${game.shortName} e pague a taxa aqui.` },
    { id: 'main-navigation', route: '/phase1', tab: 'overview', target: 'main-navigation', title: 'Pronto para a estrada', text: 'Por aqui você chega a tudo. Em dúvida, abra Regras ou a ajuda no fim de cada tela.' },
  ]
}

const TutorialContext = createContext(null)

function readStoredTour() {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(TUTORIAL_STORAGE_KEY) || 'null')
    const gameId = stored?.gameId || 'ats'
    if (!stored?.careerId || !Number.isInteger(stored.index) || stored.index < 0 || stored.index >= tutorialStepsForGame(gameId).length) return null
    return { ...stored, gameId }
  } catch {
    return null
  }
}

function storeTour(tour) {
  try {
    if (tour) window.sessionStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(tour))
    else window.sessionStorage.removeItem(TUTORIAL_STORAGE_KEY)
  } catch {
    // O tour continua funcionando na memória quando o armazenamento da sessão está indisponível.
  }
}

function stepHash(step, careerId, gameId = 'ats') {
  const game = getGame(gameId)
  const route = step.route === '/phase1' ? game.routes.phase1 : game.routes.phases
  return `#${route}?career=${encodeURIComponent(careerId)}`
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum)
}

function TutorialOverlay({ step, index, totalSteps, onBack, onNext, onExit }) {
  const [spotlight, setSpotlight] = useState(null)
  const [popoverPosition, setPopoverPosition] = useState(null)
  const targetRef = useRef(null)
  const popoverRef = useRef(null)
  const previousFocus = useRef(null)

  useEffect(() => {
    previousFocus.current = document.activeElement
    return () => {
      const element = previousFocus.current
      if (element instanceof HTMLElement && element.isConnected) element.focus()
    }
  }, [])

  useEffect(() => {
    let frame = 0
    let didScroll = false

    function updatePosition() {
      const target = targetRef.current
      if (!target?.isConnected) return
      const rect = target.getBoundingClientRect()
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768
      const edge = 10
      const padding = 7
      const left = clamp(rect.left - padding, edge, Math.max(edge, viewportWidth - edge - 24))
      const top = clamp(rect.top - padding, edge, Math.max(edge, viewportHeight - edge - 24))
      const right = clamp(rect.right + padding, left + 24, viewportWidth - edge)
      const bottom = clamp(rect.bottom + padding, top + 24, viewportHeight - edge)
      const nextSpotlight = { left, top, width: right - left, height: bottom - top }
      setSpotlight(nextSpotlight)

      const popoverWidth = Math.min(390, viewportWidth - 24)
      const popoverHeight = Math.min(popoverRef.current?.getBoundingClientRect().height || 270, viewportHeight - 24)
      const below = bottom + 14
      const above = top - popoverHeight - 14
      let popoverTop
      if (below + popoverHeight <= viewportHeight - 12) popoverTop = below
      else if (above >= 12) popoverTop = above
      else popoverTop = top > viewportHeight / 2 ? 12 : Math.max(12, viewportHeight - popoverHeight - 12)
      const centeredLeft = left + (nextSpotlight.width - popoverWidth) / 2
      setPopoverPosition({ top: popoverTop, left: clamp(centeredLeft, 12, Math.max(12, viewportWidth - popoverWidth - 12)), width: popoverWidth })
    }

    function scheduleUpdate() {
      window.cancelAnimationFrame?.(frame)
      frame = window.requestAnimationFrame ? window.requestAnimationFrame(updatePosition) : window.setTimeout(updatePosition, 0)
    }

    function findTarget() {
      const target = document.querySelector(`[data-tour="${step.target}"]`)
      if (!target) return
      targetRef.current = target
      if (!didScroll) {
        didScroll = true
        try {
          target.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'auto' })
        } catch {
          target.scrollIntoView?.()
        }
      }
      scheduleUpdate()
    }

    setSpotlight(null)
    setPopoverPosition(null)
    targetRef.current = null
    const observer = new MutationObserver(findTarget)
    observer.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', scheduleUpdate)
    window.addEventListener('scroll', scheduleUpdate, true)
    findTarget()

    return () => {
      window.cancelAnimationFrame?.(frame)
      window.clearTimeout(frame)
      observer.disconnect()
      window.removeEventListener('resize', scheduleUpdate)
      window.removeEventListener('scroll', scheduleUpdate, true)
    }
  }, [step.id, step.target])

  useEffect(() => {
    popoverRef.current?.focus()
    const frame = window.requestAnimationFrame ? window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'))
    }) : 0
    return () => window.cancelAnimationFrame?.(frame)
  }, [step.id])

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onExit()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = [...(popoverRef.current?.querySelectorAll('button:not([disabled])') || [])]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onExit])

  const isLast = index === totalSteps - 1
  const progress = ((index + 1) / totalSteps) * 100

  return (
    <div className={`guided-tutorial-layer${spotlight ? '' : ' locating'}`}>
      <div className="guided-tutorial-blocker" aria-hidden="true" onMouseDown={(event) => event.preventDefault()} />
      {spotlight && <div className="guided-tutorial-spotlight" style={spotlight} aria-hidden="true" />}
      <section
        className={`guided-tutorial-popover${popoverPosition ? '' : ' centered'}`}
        style={popoverPosition || undefined}
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-tutorial-title"
        aria-describedby="guided-tutorial-description"
        tabIndex="-1"
      >
        <div className="guided-tutorial-meta">
          <span>Passo {index + 1} de {totalSteps}</span>
        </div>
        <div className="guided-tutorial-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
        <h2 id="guided-tutorial-title">{step.title}</h2>
        <p id="guided-tutorial-description">{step.text}</p>
        <div className="guided-tutorial-actions">
          {!isLast && <button className="guided-tutorial-exit" type="button" onClick={onExit}>Sair do tutorial</button>}
          <div>
            {index > 0 && <button className="button secondary" type="button" onClick={onBack}>Voltar</button>}
            <button className="button primary" type="button" onClick={onNext}>{isLast ? 'Concluir tutorial' : 'Próximo'}</button>
          </div>
        </div>
      </section>
    </div>
  )
}

export function TutorialProvider({ children }) {
  const [tour, setTour] = useState(readStoredTour)
  const steps = useMemo(() => tutorialStepsForGame(tour?.gameId || 'ats'), [tour?.gameId])
  const activeStep = tour ? steps[tour.index] : null

  const startTutorial = useCallback((careerId, gameId = 'ats') => {
    const nextTour = gameId === 'ats'
      ? { careerId: String(careerId), index: 0 }
      : { careerId: String(careerId), gameId, index: 0 }
    storeTour(nextTour)
    setTour(nextTour)
    window.location.hash = stepHash(tutorialStepsForGame(gameId)[0], nextTour.careerId, gameId)
  }, [])

  const exitTutorial = useCallback(() => {
    storeTour(null)
    setTour(null)
  }, [])

  const changeStep = useCallback((direction) => {
    setTour((current) => {
      if (!current) return null
      const nextIndex = current.index + direction
      const currentSteps = tutorialStepsForGame(current.gameId || 'ats')
      if (nextIndex >= currentSteps.length) {
        storeTour(null)
        return null
      }
      const nextTour = { ...current, index: clamp(nextIndex, 0, currentSteps.length - 1) }
      storeTour(nextTour)
      return nextTour
    })
  }, [])

  useEffect(() => {
    if (!tour || !activeStep) return undefined
    const expectedHash = stepHash(activeStep, tour.careerId, tour.gameId)
    const keepTutorialRoute = () => {
      // A Fase 1 acrescenta a aba ao endereço; isso não é sair do tour.
      if (window.location.hash.replace(/&tab=[^&]*/, '') !== expectedHash) window.location.hash = expectedHash
    }
    keepTutorialRoute()
    window.addEventListener('hashchange', keepTutorialRoute)
    return () => window.removeEventListener('hashchange', keepTutorialRoute)
  }, [activeStep, tour])

  const value = useMemo(() => ({
    activeStep,
    isTutorialActive: Boolean(tour),
    startTutorial,
    exitTutorial,
  }), [activeStep, exitTutorial, startTutorial, tour])

  return (
    <TutorialContext.Provider value={value}>
      {children}
      {tour && activeStep && (
        <TutorialOverlay
          step={activeStep}
          index={tour.index}
          totalSteps={steps.length}
          onBack={() => changeStep(-1)}
          onNext={() => changeStep(1)}
          onExit={exitTutorial}
        />
      )}
    </TutorialContext.Provider>
  )
}

export function useTutorial() {
  const context = useContext(TutorialContext)
  if (!context) throw new Error('useTutorial precisa estar dentro de TutorialProvider')
  return context
}
