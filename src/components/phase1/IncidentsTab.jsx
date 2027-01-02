import { useMemo } from 'react'
import { pendingIncidentTotal } from '../../lib/phase1.js'
import IncidentsView from './IncidentsView.jsx'

const TYPES = ['Infração', 'Acidente', 'Pedágio / cobrança', 'Outra ocorrência'].map((type) => [type, type])

export default function IncidentsTab({ state, commit }) {
  const incidents = state.incidents || []
  const trips = useMemo(() => [...(state.trips || [])].reverse(), [state.trips])
  const rows = [...incidents].reverse().map((incident) => ({
    id: incident.id,
    week: incident.week,
    type: incident.type,
    route: incident.route,
    description: incident.description,
    amount: incident.amount,
    remaining: Number(incident.remaining || 0),
    status: incident.status || 'Pago',
    // O que já saiu do saldo ou de um holerite fica: apagar deixaria o dinheiro sem explicação.
    removable: incident.chargeMethod !== 'balance' && Number(incident.remaining || 0) >= Number(incident.amount || 0),
  }))

  function create({ type, amount, trip, route, description, charge }) {
    const fromBalance = charge === 'balance'
    const now = new Date().toLocaleString('pt-BR')
    const routeLabel = trip ? `${trip.origin} → ${trip.destination}` : route
    const incident = {
      id: Date.now(),
      type,
      amount,
      route: routeLabel,
      week: Number((trip ? trip.week : state.currentWeek) || 1),
      description,
      chargeMethod: charge,
      status: fromBalance ? 'Pago pelo saldo' : 'Pendente no holerite',
      remaining: fromBalance ? 0 : amount,
      createdAt: now,
    }
    const balance = Number(state.balance || 0) - (fromBalance ? amount : 0)
    commit({
      ...state,
      balance,
      incidents: [...incidents, incident],
      history: fromBalance
        ? [...(state.history || []), { date: now, type, desc: [type, description, routeLabel].filter(Boolean).join(', '), value: -amount, amount: -amount, balance }]
        : state.history || [],
    })
    return true
  }

  function remove(row) {
    commit({ ...state, incidents: incidents.filter((incident) => String(incident.id) !== String(row.id)) })
    return true
  }

  return <IncidentsView types={TYPES} rows={rows} pending={pendingIncidentTotal(state)} trips={trips} balance={state.balance} busy={false} onCreate={create} onRemove={remove} />
}
