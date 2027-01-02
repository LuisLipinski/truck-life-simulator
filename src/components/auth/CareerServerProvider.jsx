import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { careerApi } from '../../lib/careerApi.js'
import {
  CAREER_IMPORT_ASSOCIATION_UPDATED_EVENT,
  listCompletedCareerImportAssociations,
} from '../../lib/careerMigration.js'
import {
  clearServerCareerState,
  markServerCareerTripDraftUnavailable,
  markServerCareerTripsUnavailable,
  markServerCareerUnavailable,
  replaceServerCareerBindings,
  setServerCareerEvents,
  setServerCareerSnapshot,
  setServerCareerTripDraft,
  setServerCareerTrips,
} from '../../lib/careerServerState.js'
import { tripApi } from '../../lib/tripApi.js'
import { CAREER_UPDATED_EVENT, getActiveCareerId } from '../../lib/storage.js'
import LoadState from '../ui/LoadState.jsx'
import { useAuth } from './AuthProvider.jsx'

const CareerSyncContext = createContext({ ready: true, revision: 0, account: null, failedGames: [], retry: () => {} })

// Identifica o que precisa estar carregado: a conta e as carreiras deste navegador ligadas a ela.
function syncKeyFor(userId) {
  const bindings = listCompletedCareerImportAssociations(userId)
    .map((association) => `${association.gameId}:${association.sourceCareerId}:${association.serverCareerId}`)
    .sort()
  return [userId, ...bindings].join('|')
}

function mergeServerAssociations(localAssociations, careersByGame) {
  const associatedServerIds = new Set(localAssociations.map((association) => (
    `${association.gameId}:${association.serverCareerId}`
  )))
  const discovered = Object.entries(careersByGame).flatMap(([gameId, careers]) => (
    (Array.isArray(careers) ? careers : [])
      .filter((career) => career?.id && !associatedServerIds.has(`${gameId}:${career.id}`))
      .map((career) => ({
        gameId,
        sourceCareerId: String(career.id),
        serverCareerId: String(career.id),
        discoveredCareer: career,
      }))
  ))
  return [...localAssociations, ...discovered]
}

// `account` diz se as carreiras da conta ainda estão a caminho ('connecting') ou se o servidor não respondeu ('unreachable').
// `failedGames` diz de quais jogos a lista da conta não chegou: sem isso, a tela pareceria vazia.
export const useCareerSync = () => useContext(CareerSyncContext)

// Envolve as telas de carreira: elas só abrem quando as carreiras da conta chegaram do servidor.
export function CareerSyncGate({ children }) {
  const { ready, revision } = useContext(CareerSyncContext)
  if (!ready) return <main className="page-shell narrow-shell"><LoadState loading loadingText="Carregando as carreiras da sua conta…" /></main>
  return <Fragment key={revision}>{children}</Fragment>
}

export default function CareerServerProvider({ children }) {
  const auth = useAuth()
  const [revision, setRevision] = useState(0)
  const [readyKey, setReadyKey] = useState(null)
  const [failedGames, setFailedGames] = useState([])

  const userId = auth.isAuthenticated && auth.user?.id ? String(auth.user.id) : ''
  const ready = !userId || readyKey === syncKeyFor(userId)

  const sync = useCallback(async () => {
    if (!userId) {
      clearServerCareerState()
      setReadyKey(null)
      setFailedGames([])
      setRevision((value) => value + 1)
      return
    }

    const syncKey = syncKeyFor(userId)
    const localAssociations = listCompletedCareerImportAssociations(userId)
    const careersByGame = {}
    const failed = []
    await Promise.all(['ats', 'ets2'].map(async (gameId) => {
      try {
        careersByGame[gameId] = await careerApi.list(gameId)
      } catch {
        careersByGame[gameId] = []
        failed.push(gameId)
      }
    }))
    const associations = mergeServerAssociations(localAssociations, careersByGame)
    replaceServerCareerBindings(associations)
    getActiveCareerId('ats')
    getActiveCareerId('ets2')

    await Promise.all(associations.map(async (association) => {
      try {
        const career = association.discoveredCareer
          || await careerApi.get(association.gameId, association.serverCareerId)
        setServerCareerSnapshot(association.gameId, association.sourceCareerId, career)

        try {
          const trips = await tripApi.list(association.gameId, association.serverCareerId)
          setServerCareerTrips(association.gameId, association.sourceCareerId, trips)
        } catch {
          markServerCareerTripsUnavailable(association.gameId, association.sourceCareerId)
        }

        try {
          const draft = await tripApi.getDraft(association.gameId, association.serverCareerId)
          setServerCareerTripDraft(association.gameId, association.sourceCareerId, draft)
        } catch {
          markServerCareerTripDraftUnavailable(association.gameId, association.sourceCareerId)
        }

        try {
          const events = await careerApi.events(association.gameId, association.serverCareerId)
          setServerCareerEvents(association.gameId, association.sourceCareerId, events)
        } catch {
          // O perfil server-side continua válido; o histórico será tentado novamente no próximo sync.
        }
      } catch {
        markServerCareerUnavailable(association.gameId, association.sourceCareerId)
      }
    }))

    setReadyKey(syncKey)
    setFailedGames(failed)
    setRevision((value) => value + 1)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, { detail: { source: 'server-sync' } }))
    }
  }, [userId])

  useEffect(() => {
    sync()
  }, [sync])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onAssociationUpdated = (event) => {
      if (String(event.detail?.userId || '') === userId) sync()
    }
    window.addEventListener(CAREER_IMPORT_ASSOCIATION_UPDATED_EVENT, onAssociationUpdated)
    return () => window.removeEventListener(CAREER_IMPORT_ASSOCIATION_UPDATED_EVENT, onAssociationUpdated)
  }, [sync, userId])

  let account = ready ? null : 'connecting'
  if (auth.waitingForAccount) account = auth.status === 'error' ? 'unreachable' : 'connecting'
  const value = useMemo(() => ({ ready, revision, account, failedGames, retry: sync }), [account, failedGames, ready, revision, sync])
  return <CareerSyncContext.Provider value={value}>{children}</CareerSyncContext.Provider>
}
