import { buildWeeklyDateTimeRange } from './tripWeek.js'

const bindings = new Map()
const snapshots = new Map()
const activeIds = new Map()

const cacheKey = (gameId, localCareerId) => `${String(gameId || '').toLowerCase()}:${String(localCareerId || '')}`

function numberOr(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function clockMinute(value) {
  const match = /^(\d{2}):(\d{2})/.exec(String(value || ''))
  if (!match) return ''
  return `${match[1]}:${match[2]}`
}

function eventFromServer(event) {
  return {
    ...event,
    id: String(event?.id || ''),
    effectiveDate: event?.effectiveDay || '',
    operationalWeek: Number(event?.operationalWeek || 0),
    serverBacked: true,
  }
}

export function serverTripToPhase1Trip(trip, gameId = 'ats') {
  const game = String(gameId || '').toLowerCase()
  const departureDay = String(trip?.departureDay || '').toLowerCase()
  const departureTime = clockMinute(trip?.departureTime)
  const arrivalDay = String(trip?.arrivalDay || '').toLowerCase()
  const arrivalTime = clockMinute(trip?.arrivalTime)
  const type = String(trip?.type || '').toUpperCase() === 'DEADHEAD' ? 'Deadhead' : 'Loaded'
  const paymentCategory = type === 'Deadhead'
    ? 'deadhead'
    : String(trip?.paymentCategory || 'NORMAL').toLowerCase()
  const officialDistance = numberOr(trip?.officialDistance, 0)

  let schedule = {}
  try {
    schedule = buildWeeklyDateTimeRange(departureDay, departureTime, arrivalDay, arrivalTime) || {}
  } catch {
    // Datas sintéticas existem apenas em memória para cálculos legados de duração.
  }

  const mapped = {
    id: String(trip?.id || ''),
    serverTripId: String(trip?.id || ''),
    serverBacked: true,
    version: numberOr(trip?.version, 0),
    week: Math.max(1, numberOr(trip?.operationalWeek, 1)),
    departureDay,
    departureTime,
    arrivalDay,
    arrivalTime,
    ...schedule,
    origin: trip?.originCity || '',
    originCompany: trip?.originCompany || '',
    destination: trip?.destinationCity || '',
    destinationCompany: trip?.destinationCompany || '',
    cargo: trip?.cargo || '',
    type,
    payCategory: paymentCategory,
    source: String(trip?.source || 'IMPORT').toUpperCase(),
    careerPhase: numberOr(trip?.careerPhase, 1),
    ...(trip?.courierCargo ? { courierCargo: trip.courierCargo, customerRating: numberOr(trip.customerRating, 0), ownAccount: Boolean(trip.ownAccount) } : {}),
    employer: trip?.employerSnapshot?.companyName || '',
    baseSnapshot: trip?.baseSnapshot || {},
    createdAt: trip?.createdAt || '',
    updatedAt: trip?.updatedAt || '',
  }

  if (game === 'ats') mapped.miles = officialDistance
  else mapped.distance = officialDistance

  for (const key of ['breakMinutes', 'odometerStart', 'odometerEnd']) {
    if (trip?.[key] != null && Number.isFinite(Number(trip[key]))) mapped[key] = Number(trip[key])
  }
  for (const key of ['truckMake', 'truckModel']) {
    const value = String(trip?.[key] || '').trim()
    if (value) mapped[key] = value
  }

  return mapped
}

export function registerCreatedServerCareer(gameId, career) {
  if (!career?.id) return false
  const game = String(gameId || '').toLowerCase()
  const id = String(career.id)
  const key = cacheKey(game, id)
  bindings.set(key, {
    gameId: game,
    sourceCareerId: id,
    serverCareerId: id,
  })
  snapshots.set(key, {
    career,
    events: [],
    trips: [],
    tripsStatus: 'ready',
    tripDraft: null,
    tripDraftStatus: 'ready',
    unavailable: false,
  })
  return true
}

export function replaceServerCareerBindings(records = []) {
  const next = new Map()
  for (const record of records) {
    if (!record?.gameId || !record?.sourceCareerId || !record?.serverCareerId) continue
    const binding = {
      gameId: String(record.gameId).toLowerCase(),
      sourceCareerId: String(record.sourceCareerId),
      serverCareerId: String(record.serverCareerId),
    }
    next.set(cacheKey(binding.gameId, binding.sourceCareerId), binding)
  }
  for (const [existingKey, existingBinding] of bindings) {
    const nextBinding = next.get(existingKey)
    if (!nextBinding || nextBinding.serverCareerId !== existingBinding.serverCareerId) snapshots.delete(existingKey)
  }
  bindings.clear()
  for (const [key, value] of next) bindings.set(key, value)
}

export function clearServerCareerState() {
  bindings.clear()
  snapshots.clear()
  activeIds.clear()
}

export function getServerCareerBinding(gameId, localCareerId) {
  return bindings.get(cacheKey(gameId, localCareerId)) || null
}

export function listServerOnlyCareerShells(gameId = 'ats') {
  const game = String(gameId || '').toLowerCase()
  return [...bindings.values()]
    .filter((binding) => binding.gameId === game && binding.sourceCareerId === binding.serverCareerId)
    .map((binding) => ({
      id: binding.sourceCareerId,
      gameId: game,
      events: [],
      serverOnly: true,
    }))
}

export function setServerCareerSnapshot(gameId, localCareerId, career, events) {
  const key = cacheKey(gameId, localCareerId)
  const binding = bindings.get(key)
  if (!binding || !career || String(career.id) !== binding.serverCareerId) return false
  const previous = snapshots.get(key) || {}
  snapshots.set(key, {
    ...previous,
    career,
    events: events === undefined ? (previous.events || []) : (Array.isArray(events) ? events : []),
    unavailable: false,
  })
  return true
}

export function setServerCareerEvents(gameId, localCareerId, events) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return false
  snapshots.set(key, { ...(snapshots.get(key) || {}), events: Array.isArray(events) ? events : [] })
  return true
}

export function setServerCareerTrips(gameId, localCareerId, trips) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return false
  snapshots.set(key, {
    ...(snapshots.get(key) || {}),
    trips: Array.isArray(trips) ? trips.map((trip) => serverTripToPhase1Trip(trip, gameId)) : [],
    tripsStatus: 'ready',
  })
  return true
}

export function setServerCareerTripDraft(gameId, localCareerId, draft) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return false
  const data = draft?.data && Object.keys(draft.data).length > 0 ? { ...draft.data } : null
  snapshots.set(key, {
    ...(snapshots.get(key) || {}),
    tripDraft: data,
    tripDraftStatus: 'ready',
  })
  return true
}

export function markServerCareerTripDraftUnavailable(gameId, localCareerId) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return false
  snapshots.set(key, {
    ...(snapshots.get(key) || {}),
    tripDraft: null,
    tripDraftStatus: 'error',
  })
  return true
}

export function markServerCareerTripsUnavailable(gameId, localCareerId) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return false
  snapshots.set(key, { ...(snapshots.get(key) || {}), tripsStatus: 'error' })
  return true
}

export function getServerCareerTrips(gameId, localCareerId) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return { status: 'local', trips: null }
  const snapshot = snapshots.get(key) || {}
  const status = snapshot.tripsStatus || 'loading'
  return {
    status,
    trips: status === 'ready' ? [...(snapshot.trips || [])] : null,
  }
}

export function getServerCareerTripDraft(gameId, localCareerId) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return { status: 'local', draft: null }
  const snapshot = snapshots.get(key) || {}
  const status = snapshot.tripDraftStatus || 'loading'
  return {
    status,
    draft: status === 'ready' && snapshot.tripDraft ? { ...snapshot.tripDraft } : null,
  }
}

export function applyServerTripsToPhase1State(state, career, gameId = 'ats') {
  if (!career?.serverBacked || !career?.id) return state
  const serverTrips = getServerCareerTrips(gameId, career.id)
  if (serverTrips.status !== 'ready') return state
  const level = Math.max(1, numberOr(career.currentLevel, 1))
  const serverDraft = getServerCareerTripDraft(gameId, career.id)
  return {
    ...state,
    balance: numberOr(career.currentBalance, 0),
    currentLevel: level,
    careerLevel: level,
    currentWeek: Math.max(1, numberOr(career.currentOperationalWeek, 1)),
    currentPayrollMonth: career.currentPayrollMonth == null
      ? Math.max(1, numberOr(state?.currentPayrollMonth, 1))
      : Math.max(1, numberOr(career.currentPayrollMonth, 1)),
    trips: serverTrips.trips,
    tripDraft: serverDraft.status === 'ready' ? serverDraft.draft : null,
    history: [],
    closedWeeks: [],
    closedOperationalWeeks: [],
    incidents: [],
    expenses: {},
    customExpenses: [],
    emergencyReserve: 0,
    dangerousGoodsQualified: false,
    hazmatQualified: false,
    academy: { level2: false, level3: false },
  }
}

export function markServerCareerUnavailable(gameId, localCareerId) {
  const key = cacheKey(gameId, localCareerId)
  if (!bindings.has(key)) return false
  snapshots.set(key, { ...(snapshots.get(key) || {}), unavailable: true, tripsStatus: 'error' })
  return true
}

export function getServerCareerOverlay(localCareer, gameId = 'ats') {
  if (!localCareer?.id) return localCareer
  const key = cacheKey(gameId, localCareer.id)
  const binding = bindings.get(key)
  if (!binding) return localCareer
  const snapshot = snapshots.get(key) || {}
  const server = snapshot.career
  const serverTripsStatus = snapshot.tripsStatus || (snapshot.unavailable ? 'error' : 'loading')
  if (!server) {
    return {
      ...localCareer,
      serverBacked: true,
      serverCareerId: binding.serverCareerId,
      serverVersion: null,
      serverSyncStatus: snapshot.unavailable ? 'error' : 'loading',
      serverTripsStatus,
    }
  }
  return {
    ...localCareer,
    driverName: server.driverName,
    company: server.companyName || '',
    bio: server.biography || '',
    biography: server.biography || '',
    currentLevel: numberOr(server.currentLevel, localCareer.currentLevel || 1),
    currentPhase: numberOr(server.currentPhase, localCareer.currentPhase ?? 1),
    startingPhase: numberOr(server.startingPhase, 1),
    cdlSponsorshipDebt: numberOr(server.cdlSponsorshipDebt, 0),
    selfEmployed: Boolean(server.selfEmployed),
    currentBalance: numberOr(server.balance, localCareer.currentBalance),
    baseCurrency: server.baseCurrency || localCareer.baseCurrency,
    currency: server.displayCurrency || localCareer.currency,
    exchangeRate: numberOr(server.exchangeRate, localCareer.exchangeRate || 1),
    exchangeRateAsOf: server.exchangeRateAsOf || localCareer.exchangeRateAsOf,
    stateCode: server.stateCode || localCareer.stateCode,
    countryCode: server.countryCode || localCareer.countryCode,
    city: server.baseCity || localCareer.city,
    cityMarketVersion: server.cityMarketVersion || localCareer.cityMarketVersion,
    cityMarketLabel: server.cityMarketLabel || localCareer.cityMarketLabel,
    cityCostFactor: numberOr(server.cityCostFactor, localCareer.cityCostFactor || 1),
    citySalaryFactor: numberOr(server.citySalaryFactor, localCareer.citySalaryFactor || 1),
    currentOperationalWeek: numberOr(server.currentOperationalWeek, localCareer.currentOperationalWeek || 1),
    currentPayrollMonth: server.currentPayrollMonth == null ? localCareer.currentPayrollMonth : Number(server.currentPayrollMonth),
    defaultTruckMake: server.defaultTruckMake || '',
    defaultTruckModel: server.defaultTruckModel || '',
    events: (snapshot.events || []).map(eventFromServer),
    serverBacked: true,
    serverCareerId: binding.serverCareerId,
    serverVersion: numberOr(server.version, 0),
    serverSyncStatus: 'ready',
    serverTripsStatus,
  }
}

export function setActiveServerCareerForLocal(gameId, localCareerId) {
  const game = String(gameId || '').toLowerCase()
  const binding = getServerCareerBinding(game, localCareerId)
  if (binding) activeIds.set(game, binding.serverCareerId)
  else activeIds.delete(game)
}

export function getActiveServerCareerId(gameId = 'ats') {
  return activeIds.get(String(gameId).toLowerCase()) || null
}
