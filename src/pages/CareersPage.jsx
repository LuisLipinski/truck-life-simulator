import { useMemo, useRef, useState } from 'react'
import { useConfirm } from '../components/ConfirmProvider.jsx'
import { useGame } from '../components/GameContext.jsx'
import { useCareerSync } from '../components/auth/CareerServerProvider.jsx'
import { useToast } from '../components/ToastProvider.jsx'
import { useEntitlements } from '../components/premium/EntitlementProvider.jsx'
import PremiumGate from '../components/premium/PremiumGate.jsx'
import AppLink from '../components/ui/AppLink.jsx'
import Icon from '../components/ui/Icon.jsx'
import LoadState from '../components/ui/LoadState.jsx'
import { isCourierCareer } from '../config/courier.js'
import { formatMoney, getGameForCareer } from '../config/games.js'
import { downloadCSVTemplate, downloadExcelTemplate, exportCareersCSV, importCareerFile } from '../lib/csv.js'
import { loadPhase1State } from '../lib/phase1.js'
import { fetchServerGameplay } from '../lib/serverGameplay.js'
import { activeCareerStorageKey, deleteCareer, loadCareers, setActiveCareer } from '../lib/storage.js'

const ACCEPTED_FILES = '.csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function sameCareer(first, second) {
  return ['driverName', 'company', 'city'].every((field) => String(first[field] || '').trim().toLowerCase() === String(second[field] || '').trim().toLowerCase())
}

// Nas carreiras locais, saldo e nível vivos ficam no progresso da Fase 1, não no cadastro.
function currentProgress(career, gameId) {
  if (career.serverBacked) return { balance: career.currentBalance ?? career.initialBalance, level: career.currentLevel || 1 }
  const state = loadPhase1State(career.id, gameId)
  return { balance: state.balance, level: state.currentLevel || career.currentLevel || 1 }
}

function ImportHelp({ game }) {
  return (
    <details className="disclosure panel import-help">
      <summary>Como montar o arquivo de importação</summary>
      <div className="disclosure-body">
        <p>Uma carreira exportada por aqui já está no formato certo: basta importar. Para montar um arquivo do zero, baixe um modelo e preencha uma carreira por linha.</p>
        <ul>
          <li>Os campos com <code>*</code> são obrigatórios.</li>
          <li>A sede financeira é a sigla {game.id === 'ets2' ? <>do país, como <code>DE</code> ou <code>GB</code></> : <>do estado, como <code>CA</code> ou <code>TX</code></>}.</li>
          <li>No CSV, use ponto nas casas decimais e nada de separador de milhar ou símbolo de moeda: <code>1602.63</code>. No Excel, use células numéricas normais.</li>
          <li>Não mude os títulos nem as colunas marcadas com “não editar”. No modelo novo elas ficam vazias.</li>
        </ul>
        <div className="button-row">
          <button className="button secondary compact" type="button" onClick={() => downloadExcelTemplate('xlsx', game.id)}>Baixar modelo XLSX</button>
          <button className="button secondary compact" type="button" onClick={() => downloadCSVTemplate(game.id)}>Baixar modelo CSV</button>
          <button className="button secondary compact" type="button" onClick={() => downloadExcelTemplate('xls', game.id)}>Baixar modelo XLS</button>
        </div>
      </div>
    </details>
  )
}

function CareerCard({ career, game, selecting, selected, onToggle, onOpen, onRemove }) {
  const careerGame = getGameForCareer(career, game.id)
  const progress = currentProgress(career, game.id)
  const location = game.id === 'ets2' ? `${careerGame.countryFlag} ${careerGame.countryName}` : careerGame.stateName
  return (
    <article className={`panel career-card${selecting ? ' career-card-selecting' : ''}${selected ? ' career-card-selected' : ''}`}>
      <div className="career-card-heading">
        <h2>{career.driverName}</h2>
        {selecting
          ? <input className="career-select-checkbox" type="checkbox" checked={selected} aria-label={`Selecionar carreira ${career.driverName}`} onChange={onToggle} />
          : !career.serverBacked && <button className="icon-button danger career-delete-icon" type="button" aria-label={`Excluir carreira ${career.driverName}`} onClick={onRemove}><Icon name="trash" /></button>}
      </div>
      <p className="career-card-place">{career.company || (career.selfEmployed ? 'Por conta própria' : 'Sem empresa')} em {career.city || 'cidade não informada'}</p>
      <dl className="facts">
        <div><dt>Saldo</dt><dd>{formatMoney(progress.balance, careerGame)}</dd></div>
        {careerGame.courier ? <div><dt>Fase 0</dt><dd>Entregador</dd></div> : <div><dt>Nível</dt><dd>{progress.level}</dd></div>}
        <div><dt>Sede</dt><dd>{location}</dd></div>
        <div><dt>Salva em</dt><dd>{career.serverBacked ? 'Sua conta' : 'Este navegador'}</dd></div>
      </dl>
      {!selecting && <AppLink className="career-card-link" to={`${game.routes.phases}?career=${encodeURIComponent(career.id)}`} aria-label={`Abrir carreira ${career.driverName}`} onClick={onOpen}><span aria-hidden="true">Continuar carreira</span></AppLink>}
    </article>
  )
}

export default function CareersPage() {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const entitlements = useEntitlements()
  const { account, failedGames, retry } = useCareerSync()
  const accountListFailed = failedGames.includes(game.id)
  const [retrying, setRetrying] = useState(false)
  const [careers, setCareers] = useState(() => loadCareers(game.id))
  const [selectingForExport, setSelectingForExport] = useState(false)
  const [selectedCareerIds, setSelectedCareerIds] = useState([])
  const [exporting, setExporting] = useState(false)
  const fileInput = useRef(null)
  const selectedCareers = useMemo(
    () => careers.filter((career) => selectedCareerIds.includes(career.id)),
    [careers, selectedCareerIds],
  )
  const allCareersSelected = careers.length > 0 && selectedCareers.length === careers.length
  const careerLimitFeature = game.id === 'ets2' ? 'MAX_ETS2_CAREERS' : 'MAX_ATS_CAREERS'
  const careerLimit = entitlements.featureLimit(careerLimitFeature)
  const serverCareerCount = careers.filter((career) => career.serverBacked).length
  const careerLimitReached = entitlements.status === 'ready'
    && careerLimit != null
    && serverCareerCount >= Number(careerLimit)

  async function reloadAccountCareers() {
    setRetrying(true)
    await retry()
    setRetrying(false)
  }

  async function removeCareer(career) {
    const confirmed = await confirm({
      title: 'Excluir carreira?',
      message: `A carreira de ${career.driverName} em ${game.shortName} será removida deste navegador, com viagens e holerites. Não dá para desfazer.`,
      confirmLabel: 'Excluir carreira',
      tone: 'danger',
    })
    if (!confirmed) return
    deleteCareer(career.id, game.id)
    setCareers(loadCareers(game.id))
    setSelectedCareerIds((current) => current.filter((id) => id !== career.id))
    toast.success(`A carreira de ${career.driverName} foi excluída.`)
  }

  function toggleCareerSelection(careerId) {
    setSelectedCareerIds((current) => current.includes(careerId)
      ? current.filter((id) => id !== careerId)
      : [...current, careerId])
  }

  function closeExportSelection() {
    setSelectingForExport(false)
    setSelectedCareerIds([])
  }

  // O navegador guarda só parte de uma carreira da conta; o resto vem do servidor na hora de exportar.
  async function exportEntry(career) {
    const state = loadPhase1State(career.id, game.id)
    if (!career.serverBacked) return { career, state }
    if (isCourierCareer(career)) throw new Error(`${career.driverName} ainda está na Fase 0, que só existe na conta. Tire essa carreira da seleção.`)
    if (career.serverTripsStatus !== 'ready') throw new Error(`As viagens de ${career.driverName} ainda não carregaram. Tente de novo em instantes.`)
    const gameplay = await fetchServerGameplay(getGameForCareer(career, game.id), career)
    if (!gameplay.complete) throw new Error(`Parte dos dados de ${career.driverName} não chegou do servidor. Tente de novo em instantes.`)
    return { career, state: gameplay.apply(state) }
  }

  async function exportSelectedCareers() {
    setExporting(true)
    try {
      exportCareersCSV(await Promise.all(selectedCareers.map(exportEntry)), game.id)
      toast.success(`${selectedCareers.length} ${selectedCareers.length === 1 ? 'carreira exportada' : 'carreiras exportadas'} em um arquivo CSV.`, { title: 'Exportação concluída' })
      closeExportSelection()
    } catch (error) {
      toast.error(error.message, { title: 'Erro ao exportar carreiras' })
    } finally {
      setExporting(false)
    }
  }

  function undoImport(imported, previousActiveId) {
    imported.forEach((career) => deleteCareer(career.id, game.id))
    if (previousActiveId) setActiveCareer(previousActiveId, game.id)
    else localStorage.removeItem(activeCareerStorageKey(game.id))
  }

  async function importBackup(event) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    const existing = loadCareers(game.id)
    const previousActiveId = localStorage.getItem(activeCareerStorageKey(game.id))
    try {
      const result = await importCareerFile(file, game.id)
      const imported = result.careers || [result.career]
      const repeated = imported.filter((career) => existing.some((saved) => sameCareer(saved, career)))
      if (repeated.length > 0) {
        const names = repeated.map((career) => career.driverName).join(', ')
        const keep = await confirm({
          title: 'Você já tem esta carreira',
          message: `${names} já ${repeated.length === 1 ? 'aparece' : 'aparecem'} na sua lista com a mesma empresa e cidade. Importar de novo cria uma cópia separada.`,
          confirmLabel: 'Importar como cópia',
          tone: 'warning',
        })
        if (!keep) {
          undoImport(imported, previousActiveId)
          return
        }
      }
      toast.success(imported.length === 1
        ? `A carreira de ${imported[0].driverName} foi importada.`
        : `${imported.length} carreiras foram importadas.`, { title: 'Importação concluída' })
    } catch (error) {
      toast.error(error.message, { title: 'Não foi possível importar o arquivo' })
    } finally {
      setCareers(loadCareers(game.id))
      input.value = ''
    }
  }

  const createButton = careerLimitReached ? (
    <PremiumGate feature={careerLimitFeature} variant="control" locked>
      <button className="button primary" type="button">+ Criar nova carreira</button>
    </PremiumGate>
  ) : (
    <AppLink className="button primary" to={game.routes.new}>+ Criar nova carreira</AppLink>
  )

  return (
    <main className="page-shell">
      <AppLink className="back-link" to="/">← Jogos</AppLink>
      <header className="page-heading careers-heading">
        <div>
          <h1>Carreiras de {game.shortName}</h1>
          <p>{careers.length > 0 ? 'Escolha uma carreira para continuar.' : game.name}</p>
        </div>
        {careers.length > 0 && createButton}
      </header>

      {selectingForExport && careers.length > 0 && (
        <section className="panel career-export-bar" aria-label="Selecionar carreiras para exportação">
          <strong aria-live="polite">{selectedCareers.length} de {careers.length} {careers.length === 1 ? 'carreira selecionada' : 'carreiras selecionadas'}</strong>
          <div className="button-row">
            <PremiumGate feature="BATCH_EXPORT" variant="control">
              <button className="button primary compact" type="button" disabled={selectedCareers.length === 0 || exporting} onClick={exportSelectedCareers}>{exporting ? 'Exportando…' : 'Exportar selecionadas'}</button>
            </PremiumGate>
            <button className="button secondary compact" type="button" onClick={() => setSelectedCareerIds(allCareersSelected ? [] : careers.map((career) => career.id))}>{allCareersSelected ? 'Limpar seleção' : 'Selecionar todas'}</button>
            <button className="button quiet compact" type="button" onClick={closeExportSelection}>Cancelar</button>
          </div>
        </section>
      )}

      {accountListFailed && (
        <section className="note warning with-action" role="alert">
          <div><strong>As carreiras da sua conta não carregaram</strong><p>O servidor não respondeu. Elas continuam salvas lá.</p></div>
          <button className="button secondary compact" type="button" disabled={retrying} onClick={reloadAccountCareers}>{retrying ? 'Carregando…' : 'Tentar novamente'}</button>
        </section>
      )}

      {account && (
        <LoadState
          loading={account === 'connecting'}
          loadingText="Carregando as carreiras da sua conta…"
          title="As carreiras da sua conta não carregaram"
          onRetry={() => window.location.reload()}
        />
      )}

      {careers.length === 0 && (account || accountListFailed) ? null : careers.length === 0 ? (
        <div className="empty-state">
          <h2>Nenhuma carreira por aqui ainda</h2>
          <p>Crie seu motorista em menos de um minuto. Se já tem um arquivo exportado, importe abaixo.</p>
          {createButton}
        </div>
      ) : (
        <section className="career-grid" aria-label="Suas carreiras">
          {careers.map((career) => (
            <CareerCard
              key={career.id}
              career={career}
              game={game}
              selecting={selectingForExport}
              selected={selectedCareerIds.includes(career.id)}
              onToggle={() => toggleCareerSelection(career.id)}
              onOpen={() => setActiveCareer(career.id, game.id)}
              onRemove={() => removeCareer(career)}
            />
          ))}
        </section>
      )}

      <section className="careers-tools" aria-label="Arquivos de carreira">
        <div className="button-row">
          <button className="button secondary" type="button" onClick={() => fileInput.current?.click()}>Importar carreira</button>
          {careers.length > 0 && !selectingForExport && (
            <PremiumGate feature="BATCH_EXPORT" variant="control">
              <button className="button secondary" type="button" onClick={() => { setSelectingForExport(true); setSelectedCareerIds([]) }}>Exportar carreiras</button>
            </PremiumGate>
          )}
          <input ref={fileInput} type="file" accept={ACCEPTED_FILES} hidden onChange={importBackup} />
        </div>
        <ImportHelp game={game} />
        <p className="game-resource-links">
          {game.shortName} na internet: <a href={game.officialUrl} target="_blank" rel="noreferrer">site oficial</a>, <a href={game.storeUrl} target="_blank" rel="noreferrer">Steam</a> e <a href={game.workshopUrl} target="_blank" rel="noreferrer">Workshop</a>.
        </p>
      </section>
    </main>
  )
}
