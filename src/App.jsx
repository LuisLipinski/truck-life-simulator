import { Fragment, useEffect, useState } from 'react'
import { isCourierCareer } from './config/courier.js'
import { gameIdFromPath, getGame } from './config/games.js'
import { CAREER_UPDATED_EVENT, getActiveCareerId, getCareer } from './lib/storage.js'
import Phase1Page from './components/Phase1Page.jsx'
import Phase2Page from './components/Phase2Page.jsx'
import PublicAuthPage, { PUBLIC_AUTH_PATHS } from './components/auth/AuthPages.jsx'
import { CareerSyncGate } from './components/auth/CareerServerProvider.jsx'
import { GameProvider } from './components/GameContext.jsx'
import CareersPage from './pages/CareersPage.jsx'
import HomePage from './pages/HomePage.jsx'
import NewCareerPage from './pages/NewCareerPage.jsx'
import PhasesPage from './pages/PhasesPage.jsx'

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash || '#/')
  const [, setCareerRevision] = useState(0)
  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash || '#/')
    const onCareerUpdated = () => setCareerRevision((revision) => revision + 1)
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener(CAREER_UPDATED_EVENT, onCareerUpdated)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener(CAREER_UPDATED_EVENT, onCareerUpdated)
    }
  }, [])
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  return { path: path || '/', params: new URLSearchParams(query) }
}

export default function App() {
  const { path, params } = useHashRoute()
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [path])
  if (PUBLIC_AUTH_PATHS.has(path)) return <PublicAuthPage path={path} params={params} />
  if (path === '/') return <HomePage />

  const gameId = gameIdFromPath(path)
  const game = getGame(gameId)
  let career = null
  let page = null
  if (path === game.routes.careers) page = <CareersPage />
  else if (path === game.routes.new) page = <NewCareerPage />
  else if (path === game.routes.phases) {
    const careerId = params.get('career') || getActiveCareerId(game.id)
    career = getCareer(careerId, game.id)
    page = <PhasesPage careerId={careerId} />
  }
  else if (path === game.routes.phase1) {
    const careerId = params.get('career') || getActiveCareerId(game.id)
    career = getCareer(careerId, game.id)
    page = <Phase1Page gameId={game.id} careerId={careerId} onBack={() => { window.location.hash = `#${game.routes.phases}?career=${encodeURIComponent(careerId || '')}` }} />
  }
  else if (path === game.routes.phase2) {
    const careerId = params.get('career') || getActiveCareerId(game.id)
    career = getCareer(careerId, game.id)
    page = <Phase2Page career={career} onBack={() => { window.location.hash = `#${game.routes.phases}?career=${encodeURIComponent(careerId || '')}` }} />
  }

  if (!page) return <HomePage />
  // A nova carreira não depende da lista da conta: esperar por ela apagaria o que já foi digitado.
  const Gate = path === game.routes.new ? Fragment : CareerSyncGate
  return (
    <Gate>
      <GameProvider
        key={`${game.id}:${path}:${career?.countryCode || career?.stateCode || ''}:${career?.city || ''}:${career?.currency || ''}:${career?.exchangeRate || ''}:${isCourierCareer(career) ? 'courier' : ''}`}
        gameId={game.id}
        countryCode={career?.countryCode || null}
        stateCode={career?.stateCode || null}
        currencyCode={career?.currency || null}
        exchangeRate={career?.exchangeRate || null}
        exchangeRateAsOf={career?.exchangeRateAsOf || null}
        city={career?.city || ''}
        cityCostFactor={career?.cityCostFactor || null}
        citySalaryFactor={career?.citySalaryFactor || null}
        cityMarketLabel={career?.cityMarketLabel || null}
        courier={isCourierCareer(career)}
      >
        {page}
      </GameProvider>
    </Gate>
  )
}
