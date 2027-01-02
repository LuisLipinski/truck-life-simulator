import { createContext, useContext, useMemo } from 'react'
import { courierGame } from '../config/courier.js'
import { getGame } from '../config/games.js'

const GameContext = createContext(getGame('ats'))

export function GameProvider({ gameId = 'ats', countryCode = null, stateCode = null, currencyCode = null, exchangeRate = null, exchangeRateAsOf = null, city = '', cityCostFactor = null, citySalaryFactor = null, cityMarketLabel = null, courier = false, children }) {
  const value = useMemo(
    () => {
      const game = getGame(gameId, gameId === 'ets2' ? countryCode : stateCode, currencyCode, exchangeRate, exchangeRateAsOf, city, cityCostFactor, citySalaryFactor, cityMarketLabel)
      return courier ? courierGame(game) : game
    },
    [city, cityCostFactor, cityMarketLabel, citySalaryFactor, countryCode, courier, currencyCode, exchangeRate, exchangeRateAsOf, gameId, stateCode],
  )
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGame() {
  return useContext(GameContext)
}
