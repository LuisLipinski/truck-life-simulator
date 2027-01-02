// Fase 0, só no ATS: o motorista começa como entregador e vira caminhoneiro quando tira a CDL.
// Os mesmos números valem no servidor, que é quem calcula o holerite e cobra o curso.
export const COURIER_SALARY_SHARE = 0.77
export const COURIER_RENT_SHARE = 0.5
export const COURIER_BONUS = { share: 0.05, rating: 4.5, deliveries: 3 }
export const CDL_SCHOOL_PRICE_USD = 5000
export const CDL_SPONSORSHIP = { deliveries: 10, rating: 4 }

export const COURIER_CARGOS = [
  { value: 'PACKAGE', label: 'Encomenda' },
  { value: 'DOCUMENTS', label: 'Documentos' },
  { value: 'DEALER_CAR', label: 'Carro de concessionária' },
]

// De quem é o carro é uma escolha da história; o que aparece na conta do jogo não importa.
export const COMPANY_CAR_OPTIONS = [
  { value: 'POOL', label: 'O que vier no trabalho', hint: 'Você usa trabalhos rápidos, sempre para a mesma empresa.' },
  { value: 'FIXED', label: 'Um carro fixo, cedido pela empresa', hint: 'Pode ser um carro da sua conta no jogo. Na história, é da empresa.' },
]

const COURIER_SOURCES = [
  ['BLS — motoristas de veículo leve', 'https://www.bls.gov/ooh/transportation-and-material-moving/delivery-truck-drivers-and-driver-sales-workers.htm'],
  ['BLS — motoristas de caminhão pesado', 'https://www.bls.gov/ooh/transportation-and-material-moving/heavy-and-tractor-trailer-truck-drivers.htm'],
]

const cents = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100

export function courierCargoLabel(value) {
  return COURIER_CARGOS.find((cargo) => cargo.value === value)?.label || 'Entrega'
}

// A Fase 0 depende do servidor, como a Fase 2: carreira só do navegador nunca está nela.
export function isCourierCareer(career) {
  return Boolean(career?.serverBacked) && Number(career.currentPhase ?? 1) === 0
}

export function isDelivery(trip) {
  return Number(trip?.careerPhase ?? 1) === 0
}

export function averageRating(trips) {
  const ratings = (trips || []).map((trip) => Number(trip?.customerRating)).filter((rating) => rating >= 1)
  return ratings.length === 0 ? 0 : Math.round(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length * 100) / 100
}

export function formatRating(value) {
  return Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}

export function earnsCourierBonus(trips) {
  return (trips || []).length >= COURIER_BONUS.deliveries && averageRating(trips) >= COURIER_BONUS.rating
}

// As regras do estado e da cidade continuam; mudam o salário, o aluguel e os nomes na tela.
export function courierGame(game) {
  if (game.id !== 'ats' || game.courier) return game
  const { license, ...setupCosts } = game.setupCosts
  return {
    ...game,
    courier: true,
    cdlPrice: cents(CDL_SCHOOL_PRICE_USD * Number(game.exchangeRate || 1)),
    level1Gross: cents(game.level1Gross * COURIER_SALARY_SHARE),
    routeOverrunRate: cents(game.routeOverrunRate * COURIER_SALARY_SHARE),
    setupCosts: { ...setupCosts, rent: cents(setupCosts.rent * COURIER_RENT_SHARE), deposit: cents(setupCosts.deposit * COURIER_RENT_SHARE) },
    expenses: { ...game.expenses, rent: cents(game.expenses.rent * COURIER_RENT_SHARE) },
    levelRoles: ['Entregador', 'Entregador', 'Entregador'],
    overtimeLabel: 'Hora extra',
    companyPlaceholder: 'Lone Star Courier',
    bioPlaceholder: 'Chegou aos EUA sem CDL e começou entregando encomendas.',
    financeSources: [...(game.financeSources || []), ...COURIER_SOURCES],
  }
}
