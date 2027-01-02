import { financeApi } from './financeApi.js'
import { incidentApi } from './incidentApi.js'
import { payrollApi } from './payrollApi.js'
import { progressionApi } from './progressionApi.js'
import { tripApi } from './tripApi.js'
import { vehicleApi } from './vehicleApi.js'
import { activeVehicle } from './vehicles.js'

const INCIDENT_TYPES = { INFRACTION: 'Infração', ACCIDENT: 'Acidente', TOLL_CHARGE: 'Pedágio / cobrança', OTHER: 'Outra ocorrência' }
const INCIDENT_STATUS = { PAID_BALANCE: 'Pago pelo saldo', PENDING_PAYSLIP: 'Pendente no holerite', PARTIALLY_DEDUCTED: 'Parcialmente descontado', DEDUCTED_PAYSLIP: 'Descontado no holerite' }

const list = (value) => Array.isArray(value) ? value : []

function expensesFromServer(finance) {
  const expenses = list(finance?.expenses)
  return {
    expenses: Object.fromEntries(expenses
      .filter((item) => item?.type === 'STANDARD')
      .map((item) => [item.category, Number(item.amount || 0)])),
    customExpenses: expenses
      .filter((item) => item?.type === 'CUSTOM')
      .map((item) => ({
        id: item.id,
        name: item.name || item.category || 'Gasto',
        value: Number(item.amount || 0),
        monthly: Boolean(item.included),
      })),
  }
}

function payslipsFromServer(payslips, monthlyPayroll) {
  return list(payslips).map((payslip) => {
    const start = Math.max(1, Number(payslip?.startOperationalWeek || payslip?.operationalWeek || 1))
    const end = Math.max(start, Number(payslip?.endOperationalWeek || payslip?.operationalWeek || start))
    return {
      id: payslip?.id,
      periodType: monthlyPayroll ? 'month' : 'week',
      month: payslip?.payrollMonth == null ? undefined : Number(payslip.payrollMonth),
      week: payslip?.operationalWeek == null ? end : Number(payslip.operationalWeek),
      weeks: Array.from({ length: end - start + 1 }, (_, index) => start + index),
      gross: Number(payslip?.grossAmount || 0),
      perDiem: Number(payslip?.perDiemAmount || 0),
      incidentDeduction: Number(payslip?.incidentDeductionAmount || 0),
      net: Number(payslip?.depositAmount || payslip?.balanceCreditAmount || 0),
    }
  }).sort((first, second) => first.weeks.at(-1) - second.weeks.at(-1))
}

// A API devolve o lançamento mais novo primeiro; o histórico da carreira é sempre cronológico.
function ledgerFromServer(entries) {
  return list(entries).map((entry) => {
    const description = entry?.description || entry?.type || 'Movimentação'
    const amount = Number(entry?.balanceDelta ?? entry?.amount ?? 0)
    return {
      id: entry?.id,
      type: entry?.type,
      desc: description,
      description,
      amount,
      value: amount,
      balance: Number(entry?.balanceAfter || 0),
      operationalWeek: Number(entry?.operationalWeek || 0),
    }
  }).reverse()
}

function incidentsFromServer(incidents) {
  return list(incidents)
    .filter((incident) => incident?.status !== 'CANCELLED')
    .map((incident) => ({
      id: incident?.id,
      week: Number(incident?.operationalWeek || 1),
      type: INCIDENT_TYPES[incident?.type] || 'Outra ocorrência',
      amount: Number(incident?.amount || 0),
      remaining: Number(incident?.remainingAmount || 0),
      route: incident?.route || '',
      description: incident?.description || '',
      chargeMethod: incident?.chargeMethod === 'PAYSLIP' ? 'payslip' : 'balance',
      status: INCIDENT_STATUS[incident?.status] || 'Pendente no holerite',
      createdAt: incident?.recordedAt || '',
    }))
}

// Junta o que o servidor guarda em partes (finanças, holerites, ocorrências…) no formato usado pelas telas.
// Uma parte que falha não derruba as outras: `apply` preserva o que já estava na tela.
export async function fetchServerGameplay(game, career, options = {}) {
  const id = career.serverCareerId
  const monthlyPayroll = game.payrollPeriod === 'monthly'
  const results = await Promise.allSettled([
    progressionApi.get(game.id, id, options),
    financeApi.get(game.id, id, options),
    financeApi.listLedger(game.id, id, 100, options),
    payrollApi.listPayslips(game.id, id, options),
    incidentApi.list(game.id, id, options),
    tripApi.getDraft(game.id, id, options),
    // Só o entregador usa carro próprio; o caminhão abre a Fase 2 e tem a tela dele.
    game.courier ? vehicleApi.list(game.id, id, options) : null,
  ])
  const [progression, finance, ledger, payslips, incidents, draft, vehicles] = results.map((result) => (
    result.status === 'fulfilled' ? { value: result.value } : null
  ))

  return {
    complete: results.every((result) => result.status === 'fulfilled'),
    draft: draft?.value || null,
    apply(current) {
      const next = { ...current }
      if (progression) {
        const value = progression.value || {}
        const level = Math.max(1, Number(value.currentLevel || career.currentLevel || 1))
        const trainedFor = (target) => level >= target || list(value.academyProgress).some((item) => Number(item?.targetLevel) === target)
        next.currentLevel = level
        next.careerLevel = level
        next.balance = Number(value.balance ?? career.currentBalance ?? next.balance ?? 0)
        next.dangerousGoodsQualified = Boolean(value.dangerousGoodsQualified)
        next.hazmatQualified = next.dangerousGoodsQualified
        next.academy = { level2: trainedFor(2), level3: trainedFor(3) }
      }
      if (finance) {
        const value = finance.value || {}
        next.balance = Number(value.balance ?? next.balance ?? 0)
        next.emergencyReserve = Number(value.emergencyReserve?.balance || 0)
        Object.assign(next, expensesFromServer(value))
      }
      if (ledger) next.history = ledgerFromServer(ledger.value)
      if (payslips) {
        next.closedWeeks = payslipsFromServer(payslips.value, monthlyPayroll)
        const currentWeek = Math.max(1, Number(career.currentOperationalWeek || next.currentWeek || 1))
        next.closedOperationalWeeks = Array.from({ length: currentWeek - 1 }, (_, index) => index + 1)
        next.payPeriodStartWeek = (next.closedWeeks.at(-1)?.weeks.at(-1) || 0) + 1
      }
      if (vehicles) next.ownCar = activeVehicle(vehicles.value, 'CAR')
      if (incidents) next.incidents = incidentsFromServer(incidents.value)
      if (draft) {
        const data = draft.value?.data
        next.tripDraft = data && Object.keys(data).length > 0 ? data : null
      }
      return next
    },
  }
}
