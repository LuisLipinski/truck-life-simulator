import { useMemo, useState } from 'react'
import { ApiProblemError } from '../../lib/authApi.js'
import { careerImportApi } from '../../lib/careerImportApi.js'
import {
  listCareerImportCandidates,
  markCareerImported,
  markCareerImportRecovered,
  prepareCareerImportPayload,
} from '../../lib/careerMigration.js'
import { formatCurrency } from '../../lib/money.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useToast } from '../ToastProvider.jsx'
import SlowServerNote from '../ui/SlowServerNote.jsx'

const gameLabel = (gameId) => gameId === 'ets2' ? 'ETS2' : 'ATS'
const alreadyThere = (error) => error instanceof ApiProblemError && error.code === 'CAREER_IMPORT_ALREADY_EXISTS'
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

function CandidateSummary({ candidate }) {
  const { summary, career, gameId } = candidate
  return (
    <div>
      <h3>{summary.driverName}</h3>
      <p>{gameLabel(gameId)}, {summary.companyName} em {summary.baseCity}</p>
      <p>Nível {summary.currentLevel}, {formatCurrency(summary.balance, career.currency)}, {plural(summary.trips, 'viagem', 'viagens')} e {plural(summary.closedPeriods, 'holerite', 'holerites')}</p>
    </div>
  )
}

export default function CareerMigrationPanel({ userId }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [busyKey, setBusyKey] = useState(null)
  const [errors, setErrors] = useState({})
  const candidates = useMemo(() => listCareerImportCandidates(userId), [userId, revision])
  const pending = candidates.filter((candidate) => !candidate.imported)
  const imported = candidates.filter((candidate) => candidate.imported)

  if (candidates.length === 0) return null

  // A carreira já foi levada antes e este navegador perdeu a ligação: só refaz a ligação, sem importar de novo.
  async function reconnect(candidate) {
    markCareerImportRecovered(userId, candidate, await careerImportApi.recover(candidate.gameId, candidate.sourceCareerId))
    toast.success(`A carreira de ${candidate.summary.driverName} já estava na sua conta e foi religada.`)
  }

  async function move(candidate) {
    setBusyKey(candidate.key)
    setErrors((current) => ({ ...current, [candidate.key]: null }))
    try {
      const payload = prepareCareerImportPayload(userId, candidate)
      // O servidor confere a carreira inteira antes de gravar qualquer coisa.
      await careerImportApi.validate(payload)
      const accepted = await confirm({
        title: `Levar ${candidate.summary.driverName} para a sua conta?`,
        message: 'A carreira passa a ser salva no servidor e abre em qualquer aparelho. A cópia deste navegador continua guardada como estava.',
        confirmLabel: 'Levar para a conta',
        tone: 'success',
      })
      if (!accepted) return
      markCareerImported(userId, candidate, await careerImportApi.importCareer(payload))
      toast.success(`A carreira de ${candidate.summary.driverName} agora está na sua conta.`)
    } catch (error) {
      try {
        if (!alreadyThere(error)) throw error
        await reconnect(candidate)
      } catch (finalError) {
        setErrors((current) => ({ ...current, [candidate.key]: finalError?.message || 'O servidor não respondeu. Tente de novo em instantes.' }))
      }
    } finally {
      setBusyKey(null)
      setRevision((current) => current + 1)
    }
  }

  return (
    <section className="panel account-migration-panel">
      <header className="panel-heading">
        <h2>Carreiras deste navegador</h2>
        <p>{pending.length > 0 ? 'Leve para a conta as que você quer abrir em outros aparelhos.' : 'Todas já estão na sua conta.'}</p>
      </header>
      <ul className="migration-list">
        {pending.map((candidate) => (
          <li className="career-migration-card" key={candidate.key}>
            <CandidateSummary candidate={candidate} />
            <button className="button primary career-migration-import" type="button" disabled={Boolean(busyKey)} onClick={() => move(candidate)}>{busyKey === candidate.key ? 'Levando…' : 'Levar para a conta'}</button>
            {errors[candidate.key] && <p className="note error" role="alert"><strong>A carreira não foi levada.</strong> {errors[candidate.key]} Ela continua neste navegador.</p>}
          </li>
        ))}
        {imported.map((candidate) => (
          <li className="career-migration-imported" key={candidate.key}>
            <CandidateSummary candidate={candidate} />
            <span className="status done">Na conta</span>
          </li>
        ))}
      </ul>
      <SlowServerNote active={Boolean(busyKey)} />
    </section>
  )
}
