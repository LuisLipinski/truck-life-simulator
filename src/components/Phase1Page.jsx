import { useEffect, useMemo, useState } from 'react'
import { formatDistance, formatMoney } from '../config/games.js'
import { ApiProblemError } from '../lib/authApi.js'
import { careerApi } from '../lib/careerApi.js'
import {
  CAREER_EVENT_TYPES,
  careerBaseSnapshot,
  createCareerEvent,
  preserveHistoricalCareerContext,
} from '../lib/careerEvents.js'
import {
  markServerCareerTripsUnavailable,
  setServerCareerSnapshot,
  setServerCareerTripDraft,
  setServerCareerTrips,
  serverTripToPhase1Trip,
} from '../lib/careerServerState.js'
import { belongsToCurrentEmployment } from '../lib/employmentExit.js'
import { currentWeekTrips, isTripWeekLocked, loadPhase1State, savePhase1State, totalMiles, tripDistance } from '../lib/phase1.js'
import { fetchServerGameplay } from '../lib/serverGameplay.js'
import { CAREER_UPDATED_EVENT, getCareer, setActiveCareer, updateCareer } from '../lib/storage.js'
import { tripApi } from '../lib/tripApi.js'
import { useConfirm } from './ConfirmProvider.jsx'
import { useGame } from './GameContext.jsx'
import MissingCareer from './MissingCareer.jsx'
import { useTutorial } from './GuidedTutorial.jsx'
import { useToast } from './ToastProvider.jsx'
import AcademyGuideTab from './phase1/AcademyGuideTab.jsx'
import CareerHeader from './phase1/CareerHeader.jsx'
import CareerManagementPanel from './phase1/CareerManagementPanel.jsx'
import CdlTab from './phase1/CdlTab.jsx'
import CourierRules from './phase1/CourierRules.jsx'
import FinancesTab from './phase1/FinancesTab.jsx'
import HistoryTab from './phase1/HistoryTab.jsx'
import IncidentsTab from './phase1/IncidentsTab.jsx'
import ModsTab from './phase1/ModsTab.jsx'
import OverviewTab from './phase1/OverviewTab.jsx'
import PayslipTab from './phase1/PayslipTab.jsx'
import PromotionModal from './phase1/PromotionModal.jsx'
import QualificationsTab from './phase1/QualificationsTab.jsx'
import RulesTab from './phase1/RulesTab.jsx'
import ServerFinancesTab from './phase1/ServerFinancesTab.jsx'
import ServerFinancingTab from './phase1/ServerFinancingTab.jsx'
import ServerIncidentsTab from './phase1/ServerIncidentsTab.jsx'
import ServerPayslipTab from './phase1/ServerPayslipTab.jsx'
import ServerQualificationsTab from './phase1/ServerQualificationsTab.jsx'
import TripsTab from './phase1/TripsTab.jsx'
import { sectionOfTab, sectionsFor, tabHelp, tabIdsFor } from './phase1/tabs.js'
import AppLink from './ui/AppLink.jsx'
import Icon from './ui/Icon.jsx'
import Modal from './ui/Modal.jsx'

// A aba fica no endereço: recarregar a página ou guardar o link volta para o mesmo lugar.
function readTabFromAddress(game) {
  const tab = new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab')
  return tabIdsFor(game).includes(tab) ? tab : 'overview'
}

function writeTabToAddress(tab, route) {
  const [path, query = ''] = window.location.hash.replace(/^#/, '').split('?')
  if (path !== route) return
  const params = new URLSearchParams(query)
  if (tab === 'overview') params.delete('tab')
  else params.set('tab', tab)
  window.history.replaceState(window.history.state, '', `#${path}?${params}`)
}

// Nas carreiras da conta, semana, mês, nível e saldo valem sempre como estão no servidor.
function withServerProgress(state, career) {
  if (!career?.serverBacked) return state
  const currentLevel = Number(career.currentLevel || state.currentLevel || 1)
  return {
    ...state,
    currentLevel,
    careerLevel: currentLevel,
    currentWeek: Number(career.currentOperationalWeek || state.currentWeek || 1),
    currentPayrollMonth: Number(career.currentPayrollMonth || state.currentPayrollMonth || 1),
    balance: career.currentBalance == null ? state.balance : Number(career.currentBalance),
  }
}

function AccountRequired() {
  const game = useGame()
  return (
    <section className="panel">
      <header className="panel-heading">
        <h2>Empréstimos precisam de uma conta</h2>
        <p>As ofertas e os contratos são calculados no servidor, pelas regras do seu {game.id === 'ets2' ? 'país' : 'estado'}. Entre na sua conta e leve esta carreira para ela, em Minha conta.</p>
      </header>
      <AppLink className="button primary" to="/account">Ir para Minha conta</AppLink>
    </section>
  )
}

export default function Phase1Page({ careerId, onBack }) {
  const game = useGame()
  const confirm = useConfirm()
  const { activeStep } = useTutorial()
  const toast = useToast()
  const career = getCareer(careerId, game.id)
  const [savedState, setState] = useState(() => loadPhase1State(careerId, game.id))
  const [activeTab, setActiveTab] = useState(() => readTabFromAddress(game))
  const [promotionLevel, setPromotionLevel] = useState(null)
  const [careerEditorMode, setCareerEditorMode] = useState(null)
  const [serverDataRevision, setServerDataRevision] = useState(0)
  const state = useMemo(
    () => withServerProgress(savedState, career),
    [savedState, career?.serverBacked, career?.currentLevel, career?.currentOperationalWeek, career?.currentPayrollMonth, career?.currentBalance],
  )
  const activeSection = sectionOfTab(activeTab, game)
  const phase1Ended = Boolean(career?.serverBacked && Number(career.currentPhase || 1) >= 2)

  function goToTab(id) {
    setPromotionLevel(null)
    setActiveTab(id)
    document.documentElement.scrollTop = 0
  }

  useEffect(() => {
    writeTabToAddress(activeTab, game.routes.phase1)
  }, [activeTab, game.routes.phase1])

  useEffect(() => {
    if (career?.id) setActiveCareer(career.id, game.id)
  }, [career?.id, game.id])

  useEffect(() => {
    if (activeStep?.route === '/phase1' && activeStep.tab) setActiveTab(activeStep.tab)
  }, [activeStep?.id, activeStep?.route, activeStep?.tab])

  useEffect(() => {
    if (!career?.serverBacked || typeof window === 'undefined') return undefined
    const onCareerUpdated = (event) => {
      if (event.detail?.careerId && String(event.detail.careerId) !== String(career.id)) return
      if (event.detail?.gameId && String(event.detail.gameId) !== String(game.id)) return
      setServerDataRevision((value) => value + 1)
    }
    window.addEventListener(CAREER_UPDATED_EVENT, onCareerUpdated)
    return () => window.removeEventListener(CAREER_UPDATED_EVENT, onCareerUpdated)
  }, [career?.id, career?.serverBacked, game.id])

  useEffect(() => {
    if (!career?.serverBacked || !career.serverCareerId || career.serverTripsStatus !== 'ready') return undefined
    const controller = new AbortController()
    fetchServerGameplay(game, career, { signal: controller.signal }).then((gameplay) => {
      if (controller.signal.aborted) return
      if (gameplay.draft) setServerCareerTripDraft(game.id, career.id, gameplay.draft)
      setState(gameplay.apply)
      if (!gameplay.complete) toast.warning('Parte dos dados da carreira não carregou. Recarregue a página se algum valor parecer faltar.')
    })
    return () => controller.abort()
  }, [
    career?.id,
    career?.serverBacked,
    career?.serverCareerId,
    career?.serverTripsStatus,
    career?.serverVersion,
    serverDataRevision,
    game,
    toast,
  ])

  if (!career) {
    return <MissingCareer />
  }
  if (career.serverBacked && career.serverTripsStatus !== 'ready') {
    const failed = career.serverTripsStatus === 'error'
    return (
      <main className="page-shell narrow-shell">
        <div className="empty-state" role={failed ? 'alert' : 'status'}>
          <h2>{failed ? 'As viagens não carregaram' : 'Carregando a carreira…'}</h2>
          <p>{failed ? 'O servidor não respondeu. Nada foi perdido; tente de novo.' : 'Buscando viagens e saldo na sua conta.'}</p>
          {failed && <button className="button primary" type="button" onClick={() => window.location.reload()}>Tentar novamente</button>}
        </div>
      </main>
    )
  }

  function commit(nextState) {
    const normalized = { ...nextState, currentLevel: Number(nextState.currentLevel || nextState.careerLevel || 1), careerLevel: Number(nextState.currentLevel || nextState.careerLevel || 1) }
    setState(normalized)
    savePhase1State(career.id, normalized, game.id)
  }

  async function saveTripDraft(draft) {
    if (!career.serverBacked) {
      commit({ ...state, tripDraft: draft })
      toast.success('Rascunho salvo. Você pode continuar depois.')
      return true
    }

    try {
      const response = await tripApi.saveDraft(
        game.id,
        career.serverCareerId,
        state.currentWeek,
        draft,
      )
      setServerCareerTripDraft(game.id, career.id, response)
      const data = response?.data && Object.keys(response.data).length > 0 ? response.data : null
      setState((current) => ({ ...current, tripDraft: data }))
      toast.success('Rascunho salvo. Você pode continuar depois.')
      return true
    } catch (error) {
      toast.error(error?.message || 'O rascunho não foi salvo.')
      return false
    }
  }

  async function saveDefaultTruck({ truckMake, truckModel }) {
    const defaultTruckMake = String(truckMake || '').trim()
    const defaultTruckModel = String(truckModel || '').trim()
    if (!career.serverBacked) {
      updateCareer(career.id, { defaultTruckMake, defaultTruckModel }, game.id)
      return true
    }

    try {
      const response = await careerApi.updateDefaultTruck(game.id, career.serverCareerId, {
        defaultTruckMake,
        defaultTruckModel,
      })
      setServerCareerSnapshot(game.id, career.id, response)
      window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, {
        detail: { careerId: career.id, gameId: game.id, source: 'server-default-truck' },
      }))
      return true
    } catch (error) {
      toast.error(error?.message || 'A viagem foi registrada, mas o caminhão padrão não foi salvo.')
      return false
    }
  }

  function celebrateMilestone(beforeDistance, afterDistance) {
    if (game.courier) return
    const goal = game.promotionGoals[state.currentLevel - 1]
    if (state.currentLevel < 3 && beforeDistance < goal && afterDistance >= goal) setPromotionLevel(state.currentLevel + 1)
  }

  async function refreshServerTrips() {
    const trips = await tripApi.list(game.id, career.serverCareerId)
    setServerCareerTrips(game.id, career.id, trips)
    // Só as viagens mudaram: contas, histórico e carro já carregados continuam na tela.
    const refreshed = { ...state, trips: loadPhase1State(career.id, game.id).trips }
    setState(refreshed)
    return refreshed
  }

  async function addTrip(trip) {
    const beforeDistance = totalMiles(state)
    const addedDistance = tripDistance(trip)

    if (!career.serverBacked) {
      const afterDistance = beforeDistance + addedDistance
      const contextualTrip = {
        ...trip,
        employer: career.company || '',
        baseSnapshot: { ...careerBaseSnapshot(career), careerLevel: state.currentLevel },
      }
      commit({ ...state, tripDraft: null, trips: [...state.trips, contextualTrip] })
      toast.success(`Viagem registrada: ${formatDistance(addedDistance, game)} adicionados à carreira.`)
      celebrateMilestone(beforeDistance, afterDistance)
      return true
    }

    try {
      const created = await tripApi.create(game.id, career.serverCareerId, trip)
      setServerCareerTripDraft(game.id, career.id, { data: {} })
      try {
        const refreshed = await refreshServerTrips()
        const withoutDraft = { ...refreshed, tripDraft: null }
        setState(withoutDraft)
        const afterDistance = totalMiles(refreshed)
        const registered = formatDistance(tripDistance(serverTripToPhase1Trip(created, game.id)), game)
        toast.success(game.courier ? `Entrega registrada: ${registered}.` : `Viagem registrada: ${registered} adicionados à carreira.`)
        celebrateMilestone(beforeDistance, afterDistance)
      } catch {
        markServerCareerTripsUnavailable(game.id, career.id)
        const createdTrip = serverTripToPhase1Trip(created, game.id)
        const visibleState = { ...state, tripDraft: null, trips: [...state.trips, createdTrip] }
        setState(visibleState)
        toast.info('A viagem foi salva, mas a lista não atualizou. Recarregue a página antes de continuar.')
      }
      return true
    } catch (error) {
      toast.error(error?.message || 'Tente de novo em instantes.', { title: game.courier ? 'Entrega não registrada' : 'Viagem não registrada' })
      return false
    }
  }

  function updateProfile({ driverName, bio, effectiveDate }) {
    const currentName = career.driverName || ''
    const currentBio = career.bio || career.biography || ''
    const changes = {}
    if (driverName !== currentName) changes.driverName = { previous: currentName, next: driverName }
    if (bio !== currentBio) changes.bio = { previous: currentBio, next: bio }
    if (!Object.keys(changes).length) {
      toast.info('Nenhuma alteração de perfil para salvar.')
      return
    }
    const event = createCareerEvent({ type: CAREER_EVENT_TYPES.PROFILE_UPDATED, effectiveDate, changes })
    updateCareer(career.id, {
      driverName,
      bio,
      biography: undefined,
      events: [...(career.events || []), event],
    }, game.id)
    toast.success(changes.driverName ? 'Nome do motorista atualizado.' : 'Biografia atualizada.')
  }

  function changeEmployer({ company, effectiveDate, settlement }) {
    const historicalState = preserveHistoricalCareerContext(state, career)
    const amount = Number(settlement?.amount || 0)
    const balance = Number(state.balance || 0) + amount
    commit({
      ...historicalState,
      balance,
      // Cada holerite entra em uma única rescisão.
      closedWeeks: historicalState.closedWeeks.map((period) => belongsToCurrentEmployment(period, career) ? { ...period, exitSettled: true } : period),
      history: amount > 0
        ? [...(state.history || []), { date: new Date().toLocaleString('pt-BR'), week: state.currentWeek, type: 'Rescisão', desc: `Rescisão da ${career.company || 'empresa anterior'}`, value: amount, amount, balance }]
        : historicalState.history,
    })
    const event = createCareerEvent({
      type: CAREER_EVENT_TYPES.EMPLOYER_CHANGED,
      effectiveDate,
      changes: {
        company: { previous: career.company || '', next: company },
        ...(amount > 0 ? { settlement: { amount, currency: settlement.currency, items: settlement.items } } : {}),
      },
    })
    updateCareer(career.id, { company, events: [...(career.events || []), event] }, game.id)
    toast.success(`Agora você trabalha na ${company}.${amount > 0 ? ` A rescisão de ${formatMoney(amount, game)} caiu no saldo.` : ''}`)
  }

  function changeBase({ city, effectiveDate, profile }) {
    const previousBase = careerBaseSnapshot(career)
    const nextCareerFields = {
      city,
      countryCode: game.id === 'ets2' ? profile.countryCode : '',
      countryName: game.id === 'ets2' ? profile.countryName : '',
      stateCode: game.id === 'ats' ? profile.stateCode : '',
      stateName: game.id === 'ats' ? profile.stateName : '',
      currency: profile.currency,
      baseCurrency: profile.baseCurrency,
      exchangeRate: profile.exchangeRate,
      exchangeRateAsOf: profile.exchangeRateAsOf,
      cityMarketVersion: profile.cityMarketVersion,
      cityMarketLabel: profile.cityMarketLabel,
      cityCostFactor: profile.cityCostFactor,
      citySalaryFactor: profile.citySalaryFactor,
    }
    const historicalState = preserveHistoricalCareerContext(state, career)
    commit({ ...historicalState, expenses: { ...profile.expenses } })
    const event = createCareerEvent({
      type: CAREER_EVENT_TYPES.BASE_CHANGED,
      effectiveDate,
      changes: { base: { previous: previousBase, next: careerBaseSnapshot({ ...career, ...nextCareerFields }) } },
    })
    updateCareer(career.id, { ...nextCareerFields, events: [...(career.events || []), event] }, game.id)
    toast.success(`Base alterada para ${city}. As novas regras financeiras passam a valer nos próximos cálculos.`)
  }

  async function deleteTrip(trip) {
    if (!career.serverBacked) {
      const weekClosed = isTripWeekLocked(state, trip.week, game)
      if (weekClosed) {
        toast.error('Esta viagem é de uma semana já fechada e não pode ser excluída.')
        return
      }
    } else if (Number(trip.week || 1) !== Number(state.currentWeek)) {
      toast.error('Esta viagem é de uma semana já fechada e não pode ser excluída.')
      return
    }

    const confirmed = await confirm({
      title: game.courier ? 'Excluir entrega?' : 'Excluir viagem?',
      message: `O trecho ${trip.origin || 'Origem não informada'} → ${trip.destination || 'Destino não informado'} sai do diário, junto com a distância dele.`,
      confirmLabel: game.courier ? 'Excluir entrega' : 'Excluir viagem',
      tone: 'danger',
    })
    if (!confirmed) return

    if (!career.serverBacked) {
      commit({ ...state, trips: state.trips.filter((item) => String(item.id) !== String(trip.id)) })
      toast.success(game.courier ? 'Entrega excluída.' : 'Viagem excluída.')
      return
    }

    try {
      await tripApi.delete(game.id, career.serverCareerId, trip.serverTripId || trip.id)
    } catch (error) {
      if (error instanceof ApiProblemError && error.code === 'TRIP_WEEK_LOCKED') {
        toast.error('A semana desta viagem já foi fechada. Ela não pode mais ser excluída.')
        try { await refreshServerTrips() } catch { /* mantém a mensagem principal */ }
        return
      }
      toast.error(error?.message || 'Tente de novo em instantes.', { title: 'Viagem não excluída' })
      return
    }

    try {
      await refreshServerTrips()
      toast.success(game.courier ? 'Entrega excluída.' : 'Viagem excluída.')
    } catch {
      markServerCareerTripsUnavailable(game.id, career.id)
      setState((current) => ({
        ...current,
        trips: current.trips.filter((item) => String(item.serverTripId || item.id) !== String(trip.serverTripId || trip.id)),
      }))
      toast.info('A viagem foi excluída, mas a lista não atualizou. Recarregue a página antes de continuar.')
    }
  }

  const help = tabHelp(activeTab, game)

  return (
    <div className="phase1-app">
      <PromotionModal
        level={promotionLevel}
        onClose={() => setPromotionLevel(null)}
        onPromotion={() => goToTab('qualifications')}
        onGuide={() => goToTab('academy')}
      />
      {careerEditorMode && (
        <Modal className="career-editor-modal" aria-label="Editar dados da carreira" onClose={() => setCareerEditorMode(null)}>
          <button className="modal-close" type="button" aria-label="Fechar edição" onClick={() => setCareerEditorMode(null)}>×</button>
          <CareerManagementPanel
            career={career}
            closedWeeks={state.closedWeeks}
            ownCar={state.ownCar}
            weekOpen={currentWeekTrips(state).length > 0}
            onUpdateProfile={updateProfile}
            onChangeEmployer={changeEmployer}
            onChangeBase={changeBase}
            onSaved={() => setCareerEditorMode(null)}
            initialMode={careerEditorMode}
            lockedMode
          />
        </Modal>
      )}
      <CareerHeader career={career} state={state} phase1Ended={phase1Ended} onBack={onBack} />
      <nav className="phase1-tabs" aria-label={game.courier ? 'Seções da Fase 0' : 'Seções da Fase 1'} data-tour="main-navigation">
        {sectionsFor(game).map((section) => (
          <button key={section.id} type="button" className={activeSection.id === section.id ? 'active' : ''} aria-current={activeSection.id === section.id ? 'page' : undefined} onClick={() => goToTab(section.tabs[0].id)}>
            <Icon name={section.icon} />{section.label}
          </button>
        ))}
      </nav>
      <main className="phase1-content">
        {activeSection.tabs.length > 1 && (
          <nav className="phase1-subtabs" data-tour={activeSection.tour} aria-label={`Seções de ${activeSection.label}`}>
            {activeSection.tabs.map((tab) => <button key={tab.id} type="button" className={activeTab === tab.id ? 'active' : ''} aria-current={activeTab === tab.id ? 'page' : undefined} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}
          </nav>
        )}
        {activeTab === 'overview' && <OverviewTab career={career} state={state} phase1Ended={phase1Ended} onOpenTab={goToTab} onEdit={setCareerEditorMode} />}
        {activeTab === 'finances' && (career.serverBacked
          ? <ServerFinancesTab career={career} state={state} />
          : <FinancesTab state={state} commit={commit} />)}
        {activeTab === 'payslip' && (career.serverBacked
          ? <ServerPayslipTab career={career} state={state} phase1Ended={phase1Ended} />
          : <PayslipTab career={career} state={state} commit={commit} />)}
        {activeTab === 'financing' && (career.serverBacked ? <ServerFinancingTab career={career} /> : <AccountRequired />)}
        {activeTab === 'progress' && <TripsTab career={career} state={state} phase1Ended={phase1Ended} onAddTrip={addTrip} onSaveTripDraft={saveTripDraft} onSaveDefaultTruck={saveDefaultTruck} onDeleteTrip={deleteTrip} />}
        {activeTab === 'incidents' && (career.serverBacked
          ? <ServerIncidentsTab career={career} state={state} />
          : <IncidentsTab state={state} commit={commit} />)}
        {activeTab === 'qualifications' && game.courier && <CdlTab career={career} onOpenTab={goToTab} onObtained={() => writeTabToAddress('overview', game.routes.phase1)} />}
        {activeTab === 'qualifications' && !game.courier && (career.serverBacked
          ? <ServerQualificationsTab career={career} />
          : <QualificationsTab state={state} commit={commit} />)}
        {activeTab === 'academy' && <AcademyGuideTab onOpenQualifications={() => goToTab('qualifications')} />}
        {activeTab === 'rules' && (game.courier ? <CourierRules /> : <RulesTab level={state.currentLevel} />)}
        {activeTab === 'mods' && <ModsTab />}
        {activeTab === 'history' && <HistoryTab career={career} state={state} />}
        {help && <details className="tab-help"><summary>Para que serve esta tela</summary><p>{help}</p></details>}
      </main>
    </div>
  )
}
