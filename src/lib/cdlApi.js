import { apiRequest } from './authApi.js'

function cdlPath(careerId, gameId) {
  const query = new URLSearchParams({ game: String(gameId || '').toUpperCase() })
  return `/api/v1/careers/${encodeURIComponent(String(careerId || ''))}/cdl?${query}`
}

export const cdlApi = {
  status: (gameId, careerId, options = {}) => apiRequest(cdlPath(careerId, gameId), { auth: true, signal: options.signal }),
  obtain: (gameId, careerId, body, options = {}) => apiRequest(cdlPath(careerId, gameId), {
    auth: true, method: 'POST', body, signal: options.signal,
  }),
}
