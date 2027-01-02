import { apiRequest } from './authApi.js'

function employmentPath(careerId, gameId, action) {
  const query = new URLSearchParams({ game: String(gameId || '').toUpperCase() })
  return `/api/v1/careers/${encodeURIComponent(String(careerId || ''))}/courier-employment/${action}?${query}`
}

// Os dias vão em maiúsculas: effectiveDay: 'MONDAY'.
export const courierEmploymentApi = {
  resign: (gameId, careerId, body) => apiRequest(employmentPath(careerId, gameId, 'resignation'), { auth: true, method: 'POST', body }),
  hire: (gameId, careerId, body) => apiRequest(employmentPath(careerId, gameId, 'hiring'), { auth: true, method: 'POST', body }),
}
