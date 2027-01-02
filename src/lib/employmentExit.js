// O que a empresa deve a quem pede demissão, conforme a sede. Espelha EmploymentExitRules e
// EmploymentSettlementPolicy do servidor, para as carreiras salvas só neste navegador.
const WEEKS_PER_YEAR = 52
const US_SURVEY = 'https://www.justia.com/employment/employment-laws-50-state-surveys/vacation-time-laws-for-employees-50-state-survey/'
const EU_LEAVE = 'https://fra.europa.eu/en/caselaw-reference/cjeu-case-c-23320-judgment'
const LEAVE_GUIDE = 'https://support.remote.com/hc/en-us/articles/48312016005901-Guide-annual-leave-by-country'
const EXTRA_PAY_GUIDE = 'https://boundlesshq.com/blog/14-installment-salary-system/'

const STATES_THAT_PAY_VACATION = ['CA', 'CO', 'IL', 'LA', 'MT', 'NE', 'NM']

// leaveWeeks: semanas de férias por ano; leaveShare: férias como parte do salário;
// extraMonths: 13º e 14º; allowance: adicional de férias; fund: TFR; minimumWeeks: carência.
const COUNTRIES = {
  ...Object.fromEntries(['BE', 'BG', 'CZ', 'DE', 'EE', 'HR', 'HU', 'LT', 'LV', 'PL', 'RO', 'SI', 'SK'].map((code) => [code, { leaveWeeks: 4, source: EU_LEAVE }])),
  ...Object.fromEntries(['AT', 'FI', 'FR', 'SE'].map((code) => [code, { leaveWeeks: 5, source: EU_LEAVE }])),
  ...Object.fromEntries(['CH', 'AL', 'BA', 'ME', 'MK', 'RS', 'XK'].map((code) => [code, { leaveWeeks: 4, source: LEAVE_GUIDE }])),
  LU: { leaveWeeks: 5.2, source: EU_LEAVE },
  GB: { leaveWeeks: 5.6, source: 'https://www.gov.uk/holiday-entitlement-rights' },
  ES: { leaveWeeks: 4.2857, extraMonths: 2, source: EXTRA_PAY_GUIDE },
  PT: { leaveWeeks: 4.4, extraMonths: 2, source: EXTRA_PAY_GUIDE },
  GR: { leaveWeeks: 4, extraMonths: 2, source: EXTRA_PAY_GUIDE },
  IT: { leaveWeeks: 4, extraMonths: 1, fund: true, source: 'https://www.lavoro.gov.it/temi-e-priorita-rapporti-di-lavoro-e-relazioni-industriali/focus/disciplina-del-rapporto-di-lavoro-triennio-2020-2022' },
  NL: { leaveWeeks: 4, allowance: 0.08, source: 'https://business.gov.nl/regulations/holiday-allowance/' },
  DK: { leaveShare: 0.125, source: 'https://lifeindenmark.borger.dk/holiday-allowance' },
  NO: { leaveShare: 0.102, source: 'https://www.arbeidstilsynet.no/en/working-conditions/holiday/holiday-pay/' },
  TR: { leaveWeeks: 2.3333, minimumWeeks: 52, source: 'https://www.cottgroup.com/tr/blog/item/details-regarding-the-annual-leave' },
}

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100
const sumOf = (periods, key) => periods.reduce((total, period) => total + Number(period[key] || 0), 0)
const endWeekOf = (period) => Number(period.endWeek ?? period.weeks?.at(-1) ?? period.week ?? 0)
const weeksOf = (period) => Array.isArray(period.weeks) && period.weeks.length > 0 ? period.weeks.length : 1

function ruleFor(game, career) {
  if (game.id === 'ets2') return COUNTRIES[career.countryCode || game.countryCode] || { source: LEAVE_GUIDE }
  return STATES_THAT_PAY_VACATION.includes(career.stateCode || game.stateCode) ? { leaveWeeks: 2, source: US_SURVEY } : { source: US_SURVEY }
}

function summaryFor(game, rule, weeksWorked) {
  if (game.id !== 'ets2') {
    return rule.leaveWeeks
      ? 'Este estado trata as férias acumuladas como salário: elas são pagas mesmo em um pedido de demissão. O simulador considera duas semanas de férias por ano.'
      : 'Neste estado, as férias acumuladas só são pagas quando a empresa promete isso. O simulador considera que ela não promete.'
  }
  if (weeksWorked < (rule.minimumWeeks || 0)) return 'Neste país, as férias só passam a ser devidas depois de um ano de trabalho.'
  return 'Quem pede demissão não recebe indenização, mas recebe as férias não tiradas e os salários proporcionais previstos no país.'
}

// Holerites pagos pela empresa atual que ainda não entraram em uma rescisão.
export function belongsToCurrentEmployment(period, career) {
  if (period?.exitSettled) return false
  const employer = String(period?.employer || '').trim()
  return !employer || employer === String(career?.company || '').trim()
}

export function quoteEmploymentExit(game, career, closedWeeks) {
  const rule = ruleFor(game, career)
  const employment = (closedWeeks || []).filter((period) => belongsToCurrentEmployment(period, career))
  const weeksWorked = employment.reduce((total, period) => total + weeksOf(period), 0)
  const lastWeek = Math.max(0, ...employment.map(endWeekOf))
  // Férias e proporcionais são acertados todo ano, então só o último ainda está em aberto.
  const lastYear = employment.filter((period) => endWeekOf(period) > lastWeek - WEEKS_PER_YEAR)
  const yearGross = sumOf(lastYear, 'gross')
  const netRatio = yearGross > 0 ? Math.max(0, 1 - (sumOf(lastYear, 'taxes') / yearGross)) : 1

  const items = []
  const add = (code, share, ratio = netRatio, base = yearGross) => {
    const grossAmount = round2(base * share)
    if (grossAmount > 0) items.push({ code, grossAmount, amount: round2(grossAmount * ratio) })
  }
  if (weeksWorked >= (rule.minimumWeeks || 0)) add('UNUSED_LEAVE', rule.leaveShare ?? (rule.leaveWeeks || 0) / WEEKS_PER_YEAR)
  add('EXTRA_MONTHLY_PAY', (rule.extraMonths || 0) / 12)
  add('HOLIDAY_ALLOWANCE', rule.allowance || 0)
  if (rule.fund) add('SEVERANCE_FUND', 1 / 13.5, 1, sumOf(employment, 'gross'))

  return {
    companyName: career.company || '',
    amount: round2(items.reduce((total, item) => total + item.amount, 0)),
    currency: game.currency,
    items,
    policySource: rule.source,
    policySummary: summaryFor(game, rule, weeksWorked),
  }
}
