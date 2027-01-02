import { useEffect, useMemo, useState } from 'react'
import { careerApi } from '../../lib/careerApi.js'
import { setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { incidentApi } from '../../lib/incidentApi.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import LoadState from '../ui/LoadState.jsx'
import IncidentsView from './IncidentsView.jsx'

const TYPES = [
  ['INFRACTION', 'Infração'],
  ['ACCIDENT', 'Acidente'],
  ['TOLL_CHARGE', 'Pedágio / cobrança'],
  ['OTHER', 'Outra ocorrência'],
]
const TYPE_LABEL = Object.fromEntries(TYPES)
const STATUS_LABEL = { CANCELLED: 'Cancelada', PAID_BALANCE: 'Pago pelo saldo', DEDUCTED_PAYSLIP: 'Descontado no holerite' }

export default function ServerIncidentsTab({ career, state }) {
  const game = useGame()
  const toast = useToast()
  const [incidents, setIncidents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const trips = useMemo(() => [...(state?.trips || [])].reverse(), [state?.trips])

  async function load() {
    const next = await incidentApi.list(game.id, career.serverCareerId)
    setIncidents(Array.isArray(next) ? next : [])
    setError(null)
  }

  function retry() {
    setLoading(true)
    load().catch(setError).finally(() => setLoading(false))
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    incidentApi.list(game.id, career.serverCareerId)
      .then((next) => { if (active) setIncidents(Array.isArray(next) ? next : []) })
      .catch((nextError) => { if (active) setError(nextError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [career.serverCareerId, game.id])

  async function refreshCareer() {
    setServerCareerSnapshot(game.id, career.id, await careerApi.get(game.id, career.serverCareerId))
    window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, {
      detail: { careerId: career.id, gameId: game.id, source: 'server-incidents' },
    }))
  }

  async function create({ type, amount, trip, route, description, charge }) {
    setBusy(true)
    try {
      const created = await incidentApi.create(game.id, career.serverCareerId, {
        expectedOperationalWeek: Number(career.currentOperationalWeek || state?.currentWeek || 1),
        type,
        amount: amount.toFixed(2),
        relatedTripId: trip ? String(trip.serverTripId || trip.id) : null,
        route: trip ? null : route || null,
        description,
        chargeMethod: charge === 'balance' ? 'BALANCE' : 'PAYSLIP',
      })
      setIncidents((current) => [created, ...current.filter((item) => item.id !== created.id)])
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: 'Ocorrência não registrada' })
      await load().catch(() => {})
      return false
    } finally {
      setBusy(false)
    }
    await refreshCareer().catch(() => toast.warning('A ocorrência foi salva, mas o saldo no topo só atualiza quando você recarregar a página.'))
    return true
  }

  async function remove(row) {
    setBusy(true)
    try {
      await incidentApi.cancel(game.id, career.serverCareerId, row.id)
      await load()
      return true
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: 'Ocorrência não excluída' })
      await load().catch(() => {})
      return false
    } finally {
      setBusy(false)
    }
  }

  if (loading || (error && incidents.length === 0)) {
    return <LoadState loading={loading} loadingText="Carregando ocorrências…" title="As ocorrências não carregaram" error={error} onRetry={retry} />
  }

  const rows = incidents.map((incident) => {
    const remaining = incident.status === 'CANCELLED' ? 0 : Number(incident.remainingAmount || 0)
    return {
      id: incident.id,
      week: incident.operationalWeek,
      type: TYPE_LABEL[incident.type] || incident.type,
      route: incident.route,
      description: incident.description,
      amount: incident.amount,
      remaining,
      status: STATUS_LABEL[incident.status] || 'Pago',
      removable: incident.chargeMethod === 'PAYSLIP' && incident.status === 'PENDING_PAYSLIP' && remaining >= Number(incident.amount || 0),
    }
  })

  return (
    <IncidentsView
      types={TYPES}
      rows={rows}
      pending={rows.reduce((total, row) => total + row.remaining, 0)}
      trips={trips}
      balance={career.currentBalance ?? state?.balance}
      busy={busy}
      onCreate={create}
      onRemove={remove}
    />
  )
}
