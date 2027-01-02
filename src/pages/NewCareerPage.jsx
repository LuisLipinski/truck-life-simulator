import { useMemo, useRef, useState } from 'react'
import CityAutocomplete from '../components/CityAutocomplete.jsx'
import { useConfirm } from '../components/ConfirmProvider.jsx'
import { useGame } from '../components/GameContext.jsx'
import { useTutorial } from '../components/GuidedTutorial.jsx'
import { useToast } from '../components/ToastProvider.jsx'
import { useAuth } from '../components/auth/AuthProvider.jsx'
import { useCareerSync } from '../components/auth/CareerServerProvider.jsx'
import AppLink from '../components/ui/AppLink.jsx'
import ChoiceField from '../components/ui/ChoiceField.jsx'
import { CheckField, Field, Stat } from '../components/ui/Field.jsx'
import MoneyInput from '../components/ui/MoneyInput.jsx'
import { convertAtsCurrency } from '../config/atsCurrencies.js'
import { convertEts2Currency, roundCurrency } from '../config/ets2Currencies.js'
import { describeMarketFactor } from '../config/cityMarkets.js'
import { COMPANY_CAR_OPTIONS, courierGame } from '../config/courier.js'
import { formatMoney, getGame } from '../config/games.js'
import { careerApi } from '../lib/careerApi.js'
import { registerCreatedServerCareer } from '../lib/careerServerState.js'
import { CAREER_UPDATED_EVENT, createCareer as createLocalCareer, setActiveCareer } from '../lib/storage.js'

const sumValues = (record) => Object.values(record).reduce((sum, value) => sum + Number(value || 0), 0)

export default function NewCareerPage() {
  const game = useGame()
  const auth = useAuth()
  const { ready: accountReady } = useCareerSync()
  const isEts2 = game.id === 'ets2'
  const toast = useToast()
  const confirm = useConfirm()
  const { startTutorial } = useTutorial()
  const [driverName, setDriverName] = useState('')
  const [locationCode, setLocationCode] = useState('')
  const [currencyCode, setCurrencyCode] = useState('')
  const [city, setCity] = useState('')
  const [company, setCompany] = useState('')
  const [defaultTruckMake, setDefaultTruckMake] = useState('')
  const [defaultTruckModel, setDefaultTruckModel] = useState('')
  const [arrivalBalance, setArrivalBalance] = useState(0)
  const [bio, setBio] = useState('')
  const [costs, setCosts] = useState({})
  // Campos que a pessoa já ajustou: trocar de cidade atualiza só os outros.
  const [edited, setEdited] = useState({})
  const [showTutorial, setShowTutorial] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [startAs, setStartAs] = useState('TRUCKER')
  const [carMode, setCarMode] = useState('POOL')
  const adjustments = useRef(null)
  // A Fase 0 vive no servidor: sem conta, só dá para começar como caminhoneiro.
  const canStartAsCourier = game.id === 'ats' && (auth.isAuthenticated || auth.waitingForAccount)
  const courier = canStartAsCourier && startAs === 'COURIER'
  const gameFor = (startsAsCourier, ...args) => startsAsCourier ? courierGame(getGame(game.id, ...args)) : getGame(game.id, ...args)

  const selectedGame = useMemo(
    () => locationCode ? gameFor(courier, locationCode, currencyCode, null, null, city) : courier ? courierGame(game) : game,
    [city, courier, currencyCode, game, locationCode],
  )
  const locationKind = isEts2 ? 'país' : 'estado'
  const locationName = isEts2 ? selectedGame.countryName : selectedGame.stateName
  const citySuffix = isEts2 ? selectedGame.countryName : selectedGame.stateCode
  const financialProfileReady = Boolean(locationCode && currencyCode)
  const cityMarketReady = Boolean(selectedGame.cityMarketKnown && selectedGame.city === city.trim())
  const totalCosts = useMemo(() => sumValues(costs), [costs])
  const remaining = Number(arrivalBalance || 0) - totalCosts
  const connecting = (auth.waitingForAccount && auth.status === 'loading') || !accountReady
  const money = (value) => formatMoney(value, selectedGame)

  function updateArrivalBalance(value) {
    setArrivalBalance(value)
    setEdited((current) => ({ ...current, arrivalBalance: true }))
  }

  function updateCost(key, value) {
    setCosts((current) => ({ ...current, [key]: value }))
    setEdited((current) => ({ ...current, [key]: true }))
  }

  function restoreCosts() {
    setCosts({ ...selectedGame.setupCosts })
    setEdited((current) => ({ arrivalBalance: current.arrivalBalance }))
  }

  function clearCosts() {
    const keys = Object.keys(selectedGame.setupCosts)
    setCosts(Object.fromEntries(keys.map((key) => [key, 0])))
    setEdited((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, true])) }))
  }

  function changeStart(nextStart) {
    setStartAs(nextStart)
    setDefaultTruckMake('')
    setDefaultTruckModel('')
    if (!locationCode) return
    const nextGame = gameFor(nextStart === 'COURIER', locationCode, currencyCode, null, null, city)
    setCosts((current) => Object.fromEntries(Object.entries(nextGame.setupCosts).map(([key, value]) => [
      key,
      edited[key] && current[key] != null ? current[key] : value,
    ])))
  }

  function changeLocation(nextLocationCode) {
    setLocationCode(nextLocationCode)
    setCity('')
    setEdited({})
    if (!nextLocationCode) {
      setCurrencyCode('')
      setArrivalBalance(0)
      setCosts({})
      return
    }
    const locationGame = gameFor(courier, nextLocationCode)
    setCurrencyCode(locationGame.baseCurrency)
    setArrivalBalance(locationGame.defaultArrivalBalance)
    setCosts({ ...locationGame.setupCosts })
  }

  function changeCurrency(nextCurrencyCode) {
    if (!locationCode || !nextCurrencyCode) return
    const fromCurrency = selectedGame.currency
    const convert = isEts2 ? convertEts2Currency : convertAtsCurrency
    setArrivalBalance(roundCurrency(convert(arrivalBalance, fromCurrency, nextCurrencyCode)))
    setCosts((current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [
      key,
      roundCurrency(convert(value, fromCurrency, nextCurrencyCode)),
    ])))
    setCurrencyCode(nextCurrencyCode)
  }

  function changeCity(nextCity) {
    setCity(nextCity)
    if (!locationCode || !currencyCode) return
    const locationGame = getGame(game.id, locationCode, currencyCode)
    if (!locationGame.baseCities?.includes(String(nextCity || '').trim())) return
    const cityGame = gameFor(courier, locationCode, currencyCode, null, null, nextCity)
    if (!edited.arrivalBalance) setArrivalBalance(cityGame.defaultArrivalBalance)
    setCosts((current) => Object.fromEntries(Object.entries(cityGame.setupCosts).map(([key, value]) => [
      key,
      edited[key] ? current[key] : value,
    ])))
  }

  function openCareer(careerId) {
    if (showTutorial && !courier) startTutorial(careerId, game.id)
    else window.location.hash = `#${game.routes.phases}?career=${encodeURIComponent(careerId)}`
  }

  async function createServerCareer(input) {
    setSubmitting(true)
    try {
      const career = await careerApi.create({
        game: game.id.toUpperCase(),
        driverName: input.driverName,
        companyName: input.company,
        biography: input.bio,
        initialBalance: Number(Number(remaining).toFixed(2)),
        baseCurrency: selectedGame.baseCurrency,
        displayCurrency: selectedGame.currency,
        exchangeRate: selectedGame.exchangeRate,
        exchangeRateAsOf: selectedGame.exchangeRateAsOf,
        stateCode: isEts2 ? null : locationCode,
        countryCode: isEts2 ? locationCode : null,
        baseCity: input.city,
        defaultTruckMake: input.defaultTruckMake || null,
        defaultTruckModel: input.defaultTruckModel || null,
        cityMarketVersion: selectedGame.cityMarketVersion,
        cityMarketLabel: selectedGame.cityMarketLabel,
        cityCostFactor: selectedGame.cityCostFactor,
        citySalaryFactor: selectedGame.citySalaryFactor,
        ...(courier ? { startingPhase: 0 } : {}),
      })
      const careerId = String(career.id)
      registerCreatedServerCareer(game.id, career)
      setActiveCareer(careerId, game.id)
      window.dispatchEvent(new CustomEvent(CAREER_UPDATED_EVENT, {
        detail: { careerId, gameId: game.id, source: 'server-career-created' },
      }))
      toast.success(`A carreira de ${career.driverName} está salva na sua conta.`, { title: 'Carreira criada' })
      openCareer(careerId)
    } catch (error) {
      if (error?.code === 'CAREER_LIMIT_REACHED') {
        toast.info('Seu plano chegou ao limite de carreiras deste jogo.', { title: 'Limite do plano' })
      } else {
        toast.error(error?.message || 'Tente de novo em alguns instantes.', { title: 'A carreira não foi criada' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (!locationCode) {
      toast.error(`Escolha o ${locationKind}-sede antes de criar a carreira.`)
      return
    }
    if (!driverName.trim() || !city.trim() || !company.trim()) {
      toast.error('Preencha nome, empresa e cidade antes de criar a carreira.')
      return
    }
    if (!city.trim().endsWith(`, ${citySuffix}`)) {
      toast.error(`A cidade precisa ficar em ${locationName}. Para uma cidade de mod, escreva “Cidade, ${citySuffix}”.`)
      return
    }
    if (connecting) {
      toast.info('Ainda estamos conectando à sua conta. Tente de novo em instantes.')
      return
    }
    if (auth.waitingForAccount) {
      toast.error('Não deu para falar com o servidor agora. Recarregue a página para criar a carreira na sua conta.')
      return
    }
    const fixedCar = courier && carMode === 'FIXED'
    if (fixedCar && (!defaultTruckMake.trim() || !defaultTruckModel.trim())) {
      toast.error('Informe a marca e o modelo do carro cedido pela empresa.')
      return
    }
    if (courier && !auth.isAuthenticated) {
      toast.error('Para começar como entregador, entre na sua conta.')
      return
    }
    if (remaining < 0) {
      const confirmed = await confirm({
        title: 'Começar no vermelho?',
        message: `Os custos da mudança passam do dinheiro disponível. A carreira começaria com ${money(remaining)}.`,
        confirmLabel: 'Criar mesmo assim',
        tone: 'warning',
      })
      if (!confirmed) return
    }

    const input = {
      driverName: driverName.trim(), city: city.trim(), company: company.trim(), currency: selectedGame.currency,
      countryCode: isEts2 ? locationCode : undefined, countryName: isEts2 ? selectedGame.countryName : undefined,
      stateCode: !isEts2 ? locationCode : undefined, stateName: !isEts2 ? selectedGame.stateName : undefined,
      baseCurrency: selectedGame.baseCurrency,
      exchangeRate: selectedGame.exchangeRate,
      exchangeRateAsOf: selectedGame.exchangeRateAsOf,
      cityMarketVersion: selectedGame.cityMarketVersion,
      cityMarketLabel: selectedGame.cityMarketLabel,
      cityCostFactor: selectedGame.cityCostFactor,
      citySalaryFactor: selectedGame.citySalaryFactor,
      defaultTruckMake: courier && !fixedCar ? '' : defaultTruckMake.trim(),
      defaultTruckModel: courier && !fixedCar ? '' : defaultTruckModel.trim(),
      arrivalBalance: Number(arrivalBalance) || 0,
      setupCosts: Object.fromEntries(Object.entries(costs).map(([key, value]) => [key, Number(value) || 0])),
      setupCostsTotal: totalCosts,
      initialBalance: remaining, currentBalance: remaining, bio: bio.trim(),
    }

    if (auth.isAuthenticated) {
      await createServerCareer(input)
      return
    }
    const career = createLocalCareer(input, game.id)
    toast.success(`A carreira de ${career.driverName} está salva neste navegador.`, { title: 'Carreira criada' })
    openCareer(career.id)
  }

  const cityHint = !financialProfileReady
    ? `Escolha o ${locationKind}-sede para ver as cidades.`
    : cityMarketReady
      ? `${selectedGame.cityMarketLabel}: custos ${describeMarketFactor(selectedGame.cityCostFactor, game.id)}, salários ${describeMarketFactor(selectedGame.citySalaryFactor, game.id)}.`
      : `${selectedGame.baseCities.length} cidades em ${isEts2 ? selectedGame.countryName : `${selectedGame.stateName} (${selectedGame.stateCode})`}. Cidade de mod: escreva “Cidade, ${citySuffix}”.`

  return (
    <main className="page-shell narrow-shell">
      <AppLink className="back-link" to={game.routes.careers}>← Carreiras</AppLink>
      <form className="panel form-panel" onSubmit={submit}>
        <header className="panel-heading">
          <h1>Nova carreira no {game.shortName}</h1>
          <p>Diga quem é o motorista e onde ele mora. Salário, impostos e custo de vida vêm daí; as viagens vão para qualquer lugar do mapa, em {game.distanceName}.</p>
        </header>

        {game.id === 'ats' && (
          <ChoiceField
            legend="Como você começa?"
            name="startAs"
            value={courier ? 'COURIER' : 'TRUCKER'}
            onChange={changeStart}
            options={[
              { value: 'TRUCKER', label: 'Caminhoneiro', hint: 'Já chega com a CDL e começa na Fase 1.' },
              { value: 'COURIER', label: 'Entregador', hint: canStartAsCourier ? 'Chega sem CDL, faz entregas de carro e junta para o curso. Pede uma DLC Road Trip.' : 'Chega sem CDL e faz entregas de carro. Para escolher, entre na sua conta.', disabled: !canStartAsCourier },
            ]}
          />
        )}
        {courier && (
          <>
            <ChoiceField legend="Com que carro você trabalha?" name="carMode" value={carMode} onChange={setCarMode} options={COMPANY_CAR_OPTIONS} />
            {carMode === 'FIXED' && (
              <div className="field-grid">
                <Field label="Marca do carro"><input name="defaultTruckMake" value={defaultTruckMake} onChange={(event) => setDefaultTruckMake(event.target.value)} placeholder="Ex.: Ford" /></Field>
                <Field label="Modelo do carro"><input name="defaultTruckModel" value={defaultTruckModel} onChange={(event) => setDefaultTruckModel(event.target.value)} placeholder="Ex.: Bronco" /></Field>
              </div>
            )}
          </>
        )}

        <div className="field-grid wide">
          <Field label="Nome do motorista">
            <input value={driverName} onChange={(event) => setDriverName(event.target.value)} placeholder="Ex.: Rafael Silva" autoComplete="off" required />
          </Field>
          <Field label="Empresa">
            <input value={company} onChange={(event) => setCompany(event.target.value)} placeholder={`Ex.: ${selectedGame.companyPlaceholder}`} autoComplete="off" required />
          </Field>
          <div data-tour={isEts2 ? 'career-country' : 'career-state'}>
            <Field label={isEts2 ? 'País-sede' : 'Estado-sede'} hint="Define impostos, salário de referência e custos.">
              <select id={isEts2 ? 'career-country' : 'career-state'} value={locationCode} onChange={(event) => changeLocation(event.target.value)} required>
                <option value="">Escolha o {locationKind}</option>
                {(isEts2 ? game.countryOptions : game.stateOptions).map((location) => <option value={location.code} key={location.code}>{isEts2 ? `${location.flag} ${location.name} — ${location.currency}` : location.name}</option>)}
              </select>
            </Field>
          </div>
          <CityAutocomplete value={city} onChange={changeCity} label="Cidade-base" required cities={selectedGame.baseCities || []} disabled={!financialProfileReady} placeholder={financialProfileReady ? 'Digite para buscar' : `Escolha o ${locationKind} primeiro`} hint={cityHint} />
        </div>

        {financialProfileReady && (
          <div className="stat-row career-start-summary" aria-live="polite">
            <Stat label="Saldo inicial" value={money(remaining)} tone={remaining < 0 ? 'negative' : ''} detail={`${money(arrivalBalance)} menos ${money(totalCosts)} da mudança`} />
            <Stat label={isEts2 ? 'Salário mensal' : 'Salário semanal'} value={money(selectedGame.level1Gross)} detail={courier ? 'Como entregador, antes dos descontos' : 'Nível 1, antes dos descontos'} />
            <Stat label="Contas do mês" value={money(sumValues(selectedGame.expenses))} detail={courier ? 'Com quarto em casa dividida' : 'Aluguel, mercado e outras'} />
          </div>
        )}

        <details className="disclosure" ref={adjustments} onInvalidCapture={() => { if (adjustments.current) adjustments.current.open = true }}>
          <summary>Ajustar valores e detalhes <small>{courier ? 'moeda, custos da mudança, biografia' : 'moeda, caminhão, custos da mudança, biografia'}</small></summary>
          <div className="disclosure-body">
            <div data-tour="career-currency">
              <Field label="Moeda da carreira" hint={financialProfileReady && selectedGame.currency !== selectedGame.baseCurrency
                ? `As regras de ${locationName} são calculadas em ${selectedGame.baseCurrency} e convertidas para ${selectedGame.currency}. Cotação fixada em ${selectedGame.exchangeRateAsOf}: 1 ${selectedGame.baseCurrency} = ${money(selectedGame.exchangeRate)}.`
                : 'Aparece em todas as telas e holerites.'}>
                <select id="career-currency" value={currencyCode} onChange={(event) => changeCurrency(event.target.value)} disabled={!locationCode} required>
                  <option value="">Escolha o {locationKind} primeiro</option>
                  {game.currencyOptions.map((currency) => <option value={currency.code} key={currency.code}>{currency.code} — {currency.name} ({currency.symbol})</option>)}
                </select>
              </Field>
            </div>

            {!courier && <div className="field-grid">
              <Field label="Marca do caminhão" hint="Já vem preenchida em cada viagem nova.">
                <input name="defaultTruckMake" value={defaultTruckMake} onChange={(event) => setDefaultTruckMake(event.target.value)} placeholder="Ex.: Volvo, Scania, Kenworth" />
              </Field>
              <Field label="Modelo do caminhão">
                <input name="defaultTruckModel" value={defaultTruckModel} onChange={(event) => setDefaultTruckModel(event.target.value)} placeholder="Ex.: VNL 860, S 770, T680" />
              </Field>
            </div>}

            {financialProfileReady && (
              <fieldset className="setup-costs">
                <legend>Dinheiro e custos da mudança</legend>
                <div className="field-grid narrow">
                  <Field label={selectedGame.arrivalLabel}>
                    <MoneyInput value={arrivalBalance} onChange={updateArrivalBalance} />
                  </Field>
                  {Object.entries(costs).map(([key, value]) => (
                    <Field label={selectedGame.setupLabels[key]} key={key}>
                      <MoneyInput value={value} onChange={(amount) => updateCost(key, amount)} />
                    </Field>
                  ))}
                </div>
                <div className="button-row">
                  <button type="button" className="button secondary compact" onClick={restoreCosts}>Voltar aos valores sugeridos</button>
                  <button type="button" className="button secondary compact" onClick={clearCosts}>Zerar custos</button>
                </div>
              </fieldset>
            )}

            <Field label="Biografia">
              <textarea value={bio} onChange={(event) => setBio(event.target.value)} placeholder={`Ex.: ${selectedGame.bioPlaceholder}`} />
            </Field>
          </div>
        </details>

        {!courier && <CheckField className="tutorial-opt-in" label="Mostrar um tour rápido depois de criar" hint="Sete telas, menos de dois minutos." checked={showTutorial} onChange={(event) => setShowTutorial(event.target.checked)} />}
        <button className="button primary submit-button" type="submit" disabled={submitting || connecting}>
          {submitting ? 'Criando carreira…' : connecting ? 'Conectando à sua conta…' : 'Criar carreira'}
        </button>
      </form>
    </main>
  )
}
