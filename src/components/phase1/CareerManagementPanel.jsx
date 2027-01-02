import { useEffect, useMemo, useState } from 'react'
import { describeMarketFactor } from '../../config/cityMarkets.js'
import { COMPANY_CAR_OPTIONS } from '../../config/courier.js'
import { formatMoney, getGame } from '../../config/games.js'
import { ApiProblemError } from '../../lib/authApi.js'
import { careerApi } from '../../lib/careerApi.js'
import { courierEmploymentApi } from '../../lib/courierEmploymentApi.js'
import { quoteEmploymentExit } from '../../lib/employmentExit.js'
import { formatCurrency } from '../../lib/money.js'
import { payrollApi } from '../../lib/payrollApi.js'
import { setServerCareerEvents, setServerCareerSnapshot } from '../../lib/careerServerState.js'
import { CAREER_UPDATED_EVENT } from '../../lib/storage.js'
import { WEEKDAY_OPTIONS, weekdayLabel } from '../../lib/tripWeek.js'
import CityAutocomplete from '../CityAutocomplete.jsx'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import SettlementItems from '../SettlementItems.jsx'
import { useToast } from '../ToastProvider.jsx'
import ChoiceField from '../ui/ChoiceField.jsx'
import { Field } from '../ui/Field.jsx'

const DEFAULT_EFFECTIVE_DAY = WEEKDAY_OPTIONS[0].value

const WEEKDAYS = WEEKDAY_OPTIONS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)

// Mostra, antes da troca, o que a empresa atual paga a quem pede demissão.
function ExitSettlement({ quote, countryCode, cdlDebt }) {
  return (
    <div className="exit-settlement">
      <dl className="lines">
        <SettlementItems items={quote.items} currency={quote.currency} countryCode={countryCode} />
        <div className="total"><dt>Rescisão da {quote.companyName || 'empresa atual'}</dt><dd>{formatCurrency(quote.amount, quote.currency)}</dd></div>
        {cdlDebt > 0 && <div><dt>Devolução do curso de CDL<small>A empresa pagou o curso, e você ainda não chegou ao Nível 2</small></dt><dd className="negative">{formatCurrency(-cdlDebt, quote.currency)}</dd></div>}
      </dl>
      <p className="form-hint">{quote.policySummary} A conta usa os holerites já gerados desde que você entrou na empresa.{quote.policySource && <> <a href={quote.policySource} target="_blank" rel="noreferrer">Ver a regra</a></>}</p>
    </div>
  )
}

export default function CareerManagementPanel({ career, closedWeeks, ownCar = null, weekOpen = false, onUpdateProfile, onChangeEmployer, onChangeBase, onSaved, initialMode = 'driver', lockedMode = false }) {
  const game = useGame()
  const confirm = useConfirm()
  const toast = useToast()
  const currentLocationCode = game.id === 'ets2' ? career.countryCode : career.stateCode
  const serverReady = Boolean(career.serverBacked && career.serverSyncStatus === 'ready' && career.serverVersion != null)
  const [mode, setMode] = useState(initialMode)
  const [driverName, setDriverName] = useState(career.driverName || '')
  const [bio, setBio] = useState(career.bio || career.biography || '')
  const [company, setCompany] = useState('')
  const [companyEffectiveDay, setCompanyEffectiveDay] = useState(DEFAULT_EFFECTIVE_DAY)
  const [baseLocationCode, setBaseLocationCode] = useState(currentLocationCode || '')
  const [baseCity, setBaseCity] = useState(career.city || '')
  const [baseEffectiveDay, setBaseEffectiveDay] = useState(DEFAULT_EFFECTIVE_DAY)
  const [saving, setSaving] = useState(false)
  const [serverQuote, setServerQuote] = useState(null)
  const [carMode, setCarMode] = useState(career.defaultTruckMake ? 'FIXED' : 'POOL')
  const [carMake, setCarMake] = useState(career.defaultTruckMake || '')
  const [carModel, setCarModel] = useState(career.defaultTruckModel || '')
  const cdlDebt = Number(career.cdlSponsorshipDebt || 0)

  useEffect(() => {
    setMode(initialMode)
  }, [initialMode])

  useEffect(() => {
    setDriverName(career.driverName || '')
    setBio(career.bio || career.biography || '')
    setBaseLocationCode(game.id === 'ets2' ? career.countryCode : career.stateCode)
    setBaseCity(career.city || '')
  }, [career, game.id])

  useEffect(() => {
    if (!['employer', 'resign'].includes(mode) || !serverReady) return undefined
    const controller = new AbortController()
    payrollApi.getEmploymentSettlement(game.id, career.serverCareerId, { signal: controller.signal })
      .then((quote) => { if (!controller.signal.aborted) setServerQuote(quote) })
      .catch(() => { /* Sem a prévia, a troca continua possível; quem calcula e paga é o servidor. */ })
    return () => controller.abort()
  }, [career.company, career.serverCareerId, career.serverVersion, game.id, mode, serverReady])

  const exitQuote = useMemo(
    () => career.serverBacked ? serverQuote : quoteEmploymentExit(game, career, closedWeeks),
    [career, closedWeeks, game, serverQuote],
  )

  const baseGame = useMemo(
    () => baseLocationCode
      ? getGame(game.id, baseLocationCode, career.currency, null, null, baseCity)
      : game,
    [baseCity, baseLocationCode, career.currency, game],
  )

  function notifyServerCareerUpdated() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, {
        detail: { careerId: career.id, gameId: game.id, source: 'server' },
      }))
    }
  }

  async function refreshServerCareer(careerResponse = null) {
    const current = careerResponse || await careerApi.get(game.id, career.serverCareerId)
    setServerCareerSnapshot(game.id, career.id, current)
    try {
      const events = await careerApi.events(game.id, career.serverCareerId)
      setServerCareerEvents(game.id, career.id, events)
    } catch {
      // A alteração principal já foi confirmada pelo backend. O histórico será recarregado no próximo sync.
    }
    notifyServerCareerUpdated()
    return current
  }

  async function handleServerError(error) {
    if (error instanceof ApiProblemError && error.code === 'CAREER_VERSION_CONFLICT') {
      try {
        await refreshServerCareer()
      } catch {
        // A mensagem de conflito continua sendo mais útil que uma segunda falha de refresh.
      }
      toast.error('A carreira mudou enquanto esta tela estava aberta. Os dados já foram atualizados; confira e tente de novo.', {
        title: 'Dados atualizados',
      })
      return
    }
    toast.error(error?.message || 'Tente de novo em instantes.', {
      title: 'A alteração não foi salva',
    })
  }

  function requireServerReady() {
    if (!career.serverBacked || serverReady) return true
    toast.error('Os dados da sua conta ainda estão carregando. Espere um instante e tente de novo.', {
      title: 'Carreira carregando',
    })
    return false
  }

  async function submitProfile(event, target) {
    event.preventDefault()
    const currentName = career.driverName || ''
    const currentBio = career.bio || career.biography || ''
    const nextName = target === 'driver' ? driverName.trim() : currentName
    const nextBio = target === 'biography' ? bio.trim() : currentBio

    if (target === 'driver' && nextName.length < 2) {
      toast.error('Informe um nome de motorista com pelo menos 2 caracteres.')
      return
    }
    if (target === 'driver' && nextName === currentName) {
      toast.info('O nome continua o mesmo.')
      return
    }
    if (target === 'biography' && nextBio === currentBio) {
      toast.info('A biografia continua a mesma.')
      return
    }
    if (!career.serverBacked) {
      onUpdateProfile({ driverName: nextName, bio: nextBio, effectiveDate: '' })
      onSaved?.()
      return
    }
    if (!requireServerReady()) return

    setSaving(true)
    try {
      const response = await careerApi.updateProfile(game.id, career.serverCareerId, {
        version: career.serverVersion,
        driverName: nextName,
        biography: nextBio,
      })
      await refreshServerCareer(response)
      toast.success(target === 'driver'
        ? 'Nome atualizado.'
        : 'Biografia atualizada.')
      onSaved?.()
    } catch (error) {
      await handleServerError(error)
    } finally {
      setSaving(false)
    }
  }

  async function submitEmployer(event) {
    event.preventDefault()
    const nextCompany = company.trim()
    if (nextCompany.length < 2) {
      toast.error('Informe o nome da nova empresa.')
      return
    }
    if (nextCompany === career.company) {
      toast.info('Você já trabalha nesta empresa.')
      return
    }
    const effectiveDayLabel = weekdayLabel(companyEffectiveDay)
    const settlement = Number(exitQuote?.amount || 0) > 0 ? formatCurrency(exitQuote.amount, exitQuote.currency) : ''
    const confirmed = await confirm({
      title: 'Confirmar troca de empresa?',
      message: `A partir de ${effectiveDayLabel}, você trabalha na ${nextCompany}. Viagens e holerites antigos continuam com ${career.company || 'a empresa anterior'}${settlement ? `, que paga ${settlement} de rescisão` : ''}.${cdlDebt > 0 ? ` Você devolve ${formatMoney(cdlDebt, game)} do curso de CDL.` : ''}`,
      confirmLabel: 'Trocar empresa',
      tone: 'warning',
    })
    if (!confirmed) return
    if (!career.serverBacked) {
      onChangeEmployer({ company: nextCompany, effectiveDate: companyEffectiveDay, settlement: exitQuote })
      setCompany('')
      setCompanyEffectiveDay(DEFAULT_EFFECTIVE_DAY)
      onSaved?.()
      return
    }
    if (!requireServerReady()) return

    setSaving(true)
    try {
      const response = await careerApi.changeEmployer(game.id, career.serverCareerId, {
        version: career.serverVersion,
        companyName: nextCompany,
        effectiveDay: companyEffectiveDay,
      })
      await refreshServerCareer(response)
      setCompany('')
      setCompanyEffectiveDay(DEFAULT_EFFECTIVE_DAY)
      toast.success(`Agora você trabalha na ${nextCompany}.${settlement ? ` A rescisão de ${settlement} caiu no saldo.` : ''}`)
      onSaved?.()
    } catch (error) {
      await handleServerError(error)
    } finally {
      setSaving(false)
    }
  }

  // Pedir demissão e voltar a ter empresa só existem na Fase 0, que é sempre de uma carreira da conta.
  async function changeEmployment({ send, title, message, confirmLabel, success }) {
    const confirmed = await confirm({ title, message, confirmLabel, tone: 'warning' })
    if (!confirmed || !requireServerReady()) return
    setSaving(true)
    try {
      const result = await send({
        effectiveDay: companyEffectiveDay.toUpperCase(),
        expectedOperationalWeek: Number(career.currentOperationalWeek || 1),
      })
      await refreshServerCareer()
      toast.success(success(result))
      onSaved?.()
    } catch (error) {
      await handleServerError(error)
    } finally {
      setSaving(false)
    }
  }

  function submitResignation(event) {
    event.preventDefault()
    const settlement = Number(exitQuote?.amount || 0)
    return changeEmployment({
      send: (body) => courierEmploymentApi.resign(game.id, career.serverCareerId, body),
      title: 'Pedir demissão?',
      message: `Você sai da ${career.company} e fica sem salário. A renda passa a ser só das entregas com o seu ${ownCar?.make} ${ownCar?.model}.${settlement > 0 ? ` A rescisão de ${formatCurrency(settlement, exitQuote.currency)} cai no saldo.` : ''}`,
      confirmLabel: 'Pedir demissão',
      success: (result) => `Agora você trabalha por conta própria.${Number(result?.settlement || 0) > 0 ? ` A rescisão de ${formatCurrency(result.settlement, result.currency)} caiu no saldo.` : ''}`,
    })
  }

  function submitHiring(event) {
    event.preventDefault()
    const nextCompany = company.trim()
    if (nextCompany.length < 2) {
      toast.error('Informe o nome da empresa.')
      return undefined
    }
    return changeEmployment({
      send: (body) => courierEmploymentApi.hire(game.id, career.serverCareerId, { ...body, companyName: nextCompany }),
      title: `Entrar na ${nextCompany}?`,
      message: `Você volta a receber ${formatMoney(game.level1Gross, game)} brutos por semana. De segunda a sexta, das 7h às 15h30, o seu tempo passa a ser da empresa.`,
      confirmLabel: 'Entrar na empresa',
      success: () => `Agora você trabalha na ${nextCompany}.`,
    })
  }

  async function submitVehicle(event) {
    event.preventDefault()
    const fixed = carMode === 'FIXED'
    if (fixed && (!carMake.trim() || !carModel.trim())) {
      toast.error('Informe a marca e o modelo do carro.')
      return
    }
    if (!requireServerReady()) return
    setSaving(true)
    try {
      await refreshServerCareer(await careerApi.updateDefaultTruck(game.id, career.serverCareerId, {
        defaultTruckMake: fixed ? carMake.trim() : null,
        defaultTruckModel: fixed ? carModel.trim() : null,
      }))
      toast.success(fixed ? `${carMake.trim()} ${carModel.trim()} é o seu carro fixo.` : 'Você usa o carro que vier no trabalho.')
      onSaved?.()
    } catch (error) {
      await handleServerError(error)
    } finally {
      setSaving(false)
    }
  }

  async function submitBase(event) {
    event.preventDefault()
    const nextCity = baseCity.trim()
    if (!baseLocationCode || !nextCity) {
      toast.error(`Escolha o ${game.id === 'ets2' ? 'país' : 'estado'}-sede e informe a nova cidade-base.`)
      return
    }
    const expectedSuffix = game.id === 'ets2' ? `, ${baseGame.countryName}` : `, ${baseGame.stateCode}`
    if (!nextCity.endsWith(expectedSuffix)) {
      toast.error(`A cidade precisa ficar em ${game.id === 'ets2' ? baseGame.countryName : baseGame.stateName}. Para uma cidade de mod, escreva “Cidade${expectedSuffix}”.`)
      return
    }
    if (baseLocationCode === currentLocationCode && nextCity === career.city) {
      toast.info('Esta já é a sua base.')
      return
    }
    const effectiveDayLabel = weekdayLabel(baseEffectiveDay)
    const confirmed = await confirm({
      title: 'Confirmar mudança de base?',
      message: `De ${career.city} para ${nextCity}, a partir de ${effectiveDayLabel}. Impostos, salários e contas passam a seguir a nova cidade. Períodos já fechados não mudam.`,
      confirmLabel: 'Mudar base',
      tone: 'warning',
    })
    if (!confirmed) return
    if (!career.serverBacked) {
      onChangeBase({ locationCode: baseLocationCode, city: nextCity, effectiveDate: baseEffectiveDay, profile: baseGame })
      setBaseEffectiveDay(DEFAULT_EFFECTIVE_DAY)
      onSaved?.()
      return
    }
    if (!requireServerReady()) return

    setSaving(true)
    try {
      const response = await careerApi.changeBase(game.id, career.serverCareerId, {
        version: career.serverVersion,
        effectiveDay: baseEffectiveDay,
        stateCode: game.id === 'ats' ? baseLocationCode : null,
        countryCode: game.id === 'ets2' ? baseLocationCode : null,
        baseCity: nextCity,
        baseCurrency: baseGame.baseCurrency,
        exchangeRate: Number(baseGame.exchangeRate || 1),
        exchangeRateAsOf: baseGame.exchangeRateAsOf || null,
        cityMarketVersion: baseGame.cityMarketVersion || null,
        cityMarketLabel: baseGame.cityMarketLabel || null,
        cityCostFactor: Number(baseGame.cityCostFactor || 1),
        citySalaryFactor: Number(baseGame.citySalaryFactor || 1),
      })
      await refreshServerCareer(response)
      setBaseEffectiveDay(DEFAULT_EFFECTIVE_DAY)
      toast.success(`Sua base agora é ${nextCity}.`)
      onSaved?.()
    } catch (error) {
      await handleServerError(error)
    } finally {
      setSaving(false)
    }
  }

  const titles = { driver: 'Editar nome do motorista', biography: 'Editar biografia', employer: 'Trocar empresa', resign: 'Pedir demissão', hire: 'Entrar em uma empresa', vehicle: 'Com que carro você trabalha', base: 'Mudar base' }
  const blocked = saving || (career.serverBacked && !serverReady)
  const modes = [['driver', 'Nome'], ['biography', 'Biografia'], ['employer', 'Empresa'], ['base', 'Base']]

  return (
    <section className="career-management-panel">
      <header className="panel-heading">
        <h2>{titles[mode]}</h2>
        {mode === 'employer' && <p>Hoje você trabalha na {career.company || 'empresa não informada'}. Viagens e holerites antigos continuam com ela.</p>}
        {mode === 'resign' && <p>Você deixa a {career.company} e vive das entregas com o seu {ownCar?.make} {ownCar?.model}.</p>}
        {mode === 'hire' && <p>Você volta a ter salário. O seu carro continua seu, para entregas fora do horário da empresa.</p>}
        {mode === 'base' && <p>Hoje sua base é {career.city || 'não informada'}. Saldo, viagens e períodos fechados não mudam.</p>}
        {career.serverBacked && !serverReady && <p role="status">Carregando os dados da sua conta…</p>}
      </header>
      {!lockedMode && (
        <div className="phase1-subtabs" role="tablist" aria-label="Alterações da carreira">
          {modes.map(([id, label]) => <button key={id} className={mode === id ? 'active' : ''} type="button" role="tab" aria-selected={mode === id} aria-controls={`career-${id}-editor`} onClick={() => setMode(id)}>{label}</button>)}
        </div>
      )}

      {mode === 'driver' && (
        <form className="career-change-form" id="career-driver-editor" role={lockedMode ? undefined : 'tabpanel'} onSubmit={(event) => submitProfile(event, 'driver')}>
          <Field label="Nome do motorista"><input id="career-edit-driver" value={driverName} maxLength="100" onChange={(event) => setDriverName(event.target.value)} required /></Field>
          <button className="button primary" type="submit" disabled={blocked}>{saving ? 'Salvando…' : 'Salvar nome'}</button>
        </form>
      )}

      {mode === 'biography' && (
        <form className="career-change-form" id="career-biography-editor" role={lockedMode ? undefined : 'tabpanel'} onSubmit={(event) => submitProfile(event, 'biography')}>
          <Field label="Biografia" hint="Deixe em branco para remover."><textarea id="career-edit-bio" value={bio} maxLength="800" onChange={(event) => setBio(event.target.value)} /></Field>
          <button className="button primary" type="submit" disabled={blocked}>{saving ? 'Salvando…' : 'Salvar biografia'}</button>
        </form>
      )}

      {mode === 'employer' && (
        <form className="career-change-form" id="career-employer-editor" role={lockedMode ? undefined : 'tabpanel'} onSubmit={submitEmployer}>
          <Field label="Nova empresa"><input id="career-new-company" value={company} maxLength="140" onChange={(event) => setCompany(event.target.value)} placeholder={`Ex.: ${game.companyPlaceholder}`} required /></Field>
          <Field label="Quando a troca passa a valer?" hint={`O ${game.shortName} não tem calendário, então vale o dia da semana.`}>
            <select id="career-company-day" value={companyEffectiveDay} onChange={(event) => setCompanyEffectiveDay(event.target.value)} required>{WEEKDAYS}</select>
          </Field>
          {exitQuote && <ExitSettlement quote={exitQuote} countryCode={career.countryCode} cdlDebt={cdlDebt} />}
          <button className="button primary" type="submit" disabled={blocked}>{saving ? 'Salvando…' : 'Trocar empresa'}</button>
          {game.courier && (ownCar
            ? <button className="button quiet" type="button" onClick={() => setMode('resign')}>Prefiro trabalhar só por conta própria</button>
            : <p className="form-hint after-action">Para trabalhar só por conta própria, primeiro compre um carro em Financeiro, na aba Carro e empréstimos.</p>)}
        </form>
      )}

      {mode === 'resign' && (
        <form className="career-change-form" id="career-resign-editor" onSubmit={submitResignation}>
          <ul className="bullet-list">
            <li>O salário e o bônus acabam.</li>
            <li>Todos os horários ficam livres para as suas entregas.</li>
            <li>Você pode entrar em outra empresa ou tirar a CDL quando quiser.</li>
          </ul>
          <Field label="Quando a demissão passa a valer?"><select value={companyEffectiveDay} onChange={(event) => setCompanyEffectiveDay(event.target.value)} required>{WEEKDAYS}</select></Field>
          {exitQuote && <ExitSettlement quote={exitQuote} countryCode={career.countryCode} cdlDebt={0} />}
          {weekOpen && <p className="note warning">Gere antes o holerite da semana: ainda há entregas a pagar.</p>}
          <button className="button primary" type="submit" disabled={blocked || weekOpen}>{saving ? 'Salvando…' : 'Pedir demissão'}</button>
        </form>
      )}

      {mode === 'hire' && (
        <form className="career-change-form" id="career-hire-editor" onSubmit={submitHiring}>
          <Field label="Empresa"><input id="career-hiring-company" value={company} maxLength="140" onChange={(event) => setCompany(event.target.value)} placeholder={`Ex.: ${game.companyPlaceholder}`} required /></Field>
          <Field label="Primeiro dia nela"><select value={companyEffectiveDay} onChange={(event) => setCompanyEffectiveDay(event.target.value)} required>{WEEKDAYS}</select></Field>
          {weekOpen && <p className="note warning">Feche antes a semana no Holerite: ainda há entregas a pagar.</p>}
          <button className="button primary" type="submit" disabled={blocked || weekOpen}>{saving ? 'Salvando…' : 'Entrar na empresa'}</button>
        </form>
      )}

      {mode === 'vehicle' && (
        <form className="career-change-form" id="career-vehicle-editor" onSubmit={submitVehicle}>
          <ChoiceField legend="Carro da empresa" name="carMode" value={carMode} onChange={setCarMode} options={COMPANY_CAR_OPTIONS} />
          {carMode === 'FIXED' && (
            <div className="field-grid">
              <Field label="Marca"><input value={carMake} maxLength="80" onChange={(event) => setCarMake(event.target.value)} placeholder="Ex.: Ford" /></Field>
              <Field label="Modelo"><input value={carModel} maxLength="120" onChange={(event) => setCarModel(event.target.value)} placeholder="Ex.: Bronco" /></Field>
            </div>
          )}
          <button className="button primary" type="submit" disabled={blocked}>{saving ? 'Salvando…' : 'Salvar carro'}</button>
        </form>
      )}

      {mode === 'base' && (
        <form className="career-change-form" id="career-base-editor" role={lockedMode ? undefined : 'tabpanel'} onSubmit={submitBase}>
          <div className="field-grid">
            <Field label={game.id === 'ets2' ? 'Novo país-sede' : 'Novo estado-sede'}>
              <select id="career-new-location" value={baseLocationCode} onChange={(event) => { setBaseLocationCode(event.target.value); setBaseCity('') }} required>
                <option value="">Escolha</option>
                {(game.id === 'ets2' ? game.countryOptions : game.stateOptions).map((location) => <option value={location.code} key={location.code}>{game.id === 'ets2' ? `${location.flag} ` : ''}{location.name}</option>)}
              </select>
            </Field>
            <CityAutocomplete value={baseCity} onChange={setBaseCity} label="Nova cidade-base" required cities={baseGame.baseCities || []} disabled={!baseLocationCode} placeholder="Digite para buscar" hint={baseLocationCode ? `${baseGame.cityMarketLabel}: custos ${describeMarketFactor(baseGame.cityCostFactor, game.id)}, salários ${describeMarketFactor(baseGame.citySalaryFactor, game.id)}.` : ''} />
          </div>
          <Field label="Quando a mudança passa a valer?" hint={`O ${game.shortName} não tem calendário, então vale o dia da semana.`}>
            <select id="career-base-day" value={baseEffectiveDay} onChange={(event) => setBaseEffectiveDay(event.target.value)} required>{WEEKDAYS}</select>
          </Field>
          {baseLocationCode && baseGame.currency !== baseGame.baseCurrency && <p className="form-hint">As regras passam a ser calculadas em {baseGame.baseCurrency}. A carreira continua em {baseGame.currency} (1 {baseGame.baseCurrency} = {formatMoney(baseGame.exchangeRate, baseGame)}).</p>}
          <button className="button primary" type="submit" disabled={blocked}>{saving ? 'Salvando…' : 'Mudar base'}</button>
        </form>
      )}
    </section>
  )
}
