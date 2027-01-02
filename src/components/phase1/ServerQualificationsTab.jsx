import { useEffect, useState } from 'react'
import { careerApi } from '../../lib/careerApi.js'
import { setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { progressionApi } from '../../lib/progressionApi.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import LoadState from '../ui/LoadState.jsx'
import QualificationsView from './QualificationsView.jsx'

export default function ServerQualificationsTab({ career }) {
  const game = useGame()
  const toast = useToast()
  const [progression, setProgression] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    setProgression(await progressionApi.get(game.id, career.serverCareerId))
    setError(null)
  }

  function retry() {
    setLoading(true)
    load().catch(setError).finally(() => setLoading(false))
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    progressionApi.get(game.id, career.serverCareerId)
      .then((next) => { if (active) setProgression(next) })
      .catch((nextError) => { if (active) setError(nextError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [career.serverCareerId, game.id])

  async function refreshCareer() {
    setServerCareerSnapshot(game.id, career.id, await careerApi.get(game.id, career.serverCareerId))
    window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, {
      detail: { careerId: career.id, gameId: game.id, source: 'server-progression' },
    }))
  }

  async function save(request) {
    setBusy(true)
    try {
      setProgression(await request({
        expectedOperationalWeek: Number(career.currentOperationalWeek || 1),
        expectedCurrentLevel: Number(progression.currentLevel || 1),
      }))
    } catch (nextError) {
      toast.error(nextError?.message || 'Tente de novo em instantes.', { title: 'O pagamento não foi concluído' })
      await load().catch(() => {})
      return false
    } finally {
      setBusy(false)
    }
    await refreshCareer().catch(() => toast.warning('Foi salvo, mas o topo da página só atualiza quando você recarregar.'))
    return true
  }

  if (loading || !progression) {
    return <LoadState loading={loading} loadingText="Carregando qualificações…" title="As qualificações não carregaram" error={error} onRetry={retry} />
  }

  const dangerous = progression.dangerousQualification
  return (
    <QualificationsView
      level={Number(progression.currentLevel || 1)}
      distance={Number(progression.totalDistance || 0)}
      balance={Number(progression.balance || 0)}
      promotions={(progression.promotions || []).map((option) => ({
        targetLevel: Number(option.targetLevel),
        module: option.moduleName,
        goal: Number(option.requiredDistance),
        cost: Number(option.feeAmount || 0),
      }))}
      dangerous={dangerous && {
        acquired: Boolean(progression.dangerousGoodsQualified || dangerous.acquired),
        available: Boolean(dangerous.ready),
        minimumLevel: Number(dangerous.minimumLevel || 2),
        cost: Number(dangerous.feeAmount || 0),
      }}
      busy={busy}
      onPromote={({ targetLevel }) => save((expected) => progressionApi.promote(game.id, career.serverCareerId, { ...expected, targetLevel, academyCompleted: true }))}
      onQualify={() => save((expected) => progressionApi.acquireDangerousGoods(game.id, career.serverCareerId, expected))}
    />
  )
}
