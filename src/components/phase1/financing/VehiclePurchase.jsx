import { useState } from 'react'
import { formatCurrency, moneyPayload, parseMoney } from '../../../lib/money.js'
import { vehicleApi } from '../../../lib/vehicleApi.js'
import { useConfirm } from '../../ConfirmProvider.jsx'
import { useGame } from '../../GameContext.jsx'
import { useToast } from '../../ToastProvider.jsx'
import { Field } from '../../ui/Field.jsx'
import { frequencyLabel, percentage } from './labels.js'
import OfferTable from './OfferTable.jsx'

const PHASE2_WARNING = 'A compra encerra a sua fase como empregado. A Fase 2 ainda não tem viagens nem renda, então a carreira fica parada depois do último holerite.'

// O entregador compra um carro, que não muda a fase nem o emprego; o caminhoneiro compra o caminhão que abre a Fase 2.
const COPY = {
  car: {
    noun: 'carro', title: 'Comprar um carro', outcome: 'O seu emprego continua igual.',
    intro: 'Compre no ATS e informe aqui os dados e o preço pago. Com um carro seu, dá para fazer entregas por conta própria.',
    make: 'Ex.: Ford', model: 'Ex.: F-150', price: 'como 28.000,00',
  },
  truck: { noun: 'caminhão', title: 'Comprar o primeiro caminhão', outcome: PHASE2_WARNING, warning: PHASE2_WARNING, price: 'como 125.000,00' },
}

function readOdometer(value) {
  const text = String(value ?? '').trim()
  return /^\d+(?:[.,]\d{1,3})?$/.test(text) ? Number(text.replace(',', '.')).toFixed(3) : null
}

export default function VehiclePurchase({ career, currency, busy, onAcquire }) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const ets2 = game.id === 'ets2'
  const copy = {
    intro: `Compre no ${game.shortName} e informe aqui os dados e o preço pago. Isso abre a Fase 2.`,
    make: ets2 ? 'Ex.: Scania' : 'Ex.: Peterbilt',
    model: ets2 ? 'Ex.: S 770' : 'Ex.: 579',
    ...COPY[game.courier ? 'car' : 'truck'],
  }
  const headquarters = (ets2 ? career.countryCode : career.stateCode) || ''
  const locations = (ets2 ? game.countryOptions : game.stateOptions) || []
  const [truck, setTruck] = useState({
    make: game.courier ? '' : career.defaultTruckMake || '', model: game.courier ? '' : career.defaultTruckModel || '', price: '', year: '', odometer: '0',
    condition: 'NEW', location: headquarters, payment: 'CASH',
  })
  const [offers, setOffers] = useState([])
  const [searching, setSearching] = useState(false)
  const money = (value) => formatCurrency(value, currency)
  const isNew = truck.condition === 'NEW'

  // Mudar o veículo invalida as ofertas calculadas para ele.
  const set = (key) => (event) => {
    setTruck((current) => ({ ...current, [key]: event.target.value }))
    setOffers([])
  }

  function readTruck() {
    const price = moneyPayload(truck.price)
    const odometer = readOdometer(truck.odometer)
    const year = truck.year.trim() ? Number(truck.year) : null
    const problem = !truck.make.trim() || !truck.model.trim()
      ? `Informe a marca e o modelo do ${copy.noun}.`
      : !price || parseMoney(price) <= 0
        ? `Informe o preço de compra, ${copy.price}.`
        : odometer == null
          ? `Informe o odômetro em ${game.distanceUnit}, como 12500.`
          : year != null && (!Number.isInteger(year) || year < 1950 || year > 2100)
            ? 'Informe um ano entre 1950 e 2100, ou deixe em branco.'
            : isNew && !truck.location
              ? `Escolha o ${ets2 ? 'país' : 'estado'} da compra.`
              : null
    if (problem) {
      toast.error(problem)
      return null
    }
    return {
      vehicleCondition: truck.condition,
      ...(isNew ? { [ets2 ? 'purchaseCountryCode' : 'purchaseStateCode']: truck.location } : {}),
      make: truck.make.trim(),
      model: truck.model.trim(),
      modelYear: year,
      initialOdometer: odometer,
      purchasePrice: price,
    }
  }

  async function buy(offer = null) {
    const details = readTruck()
    if (!details) return
    const accepted = await confirm({
      title: offer ? `Financiar este ${copy.noun}?` : `Comprar ${copy.noun} à vista?`,
      message: `${details.make} ${details.model} por ${money(details.purchasePrice)}. ${offer
        ? `Entrada de ${money(offer.downPayment)} e ${offer.termPeriods} parcelas ${frequencyLabel(offer.paymentFrequency)}, a ${percentage(offer.annualInterestRate)} ao ano. `
        : ''}${copy.outcome}`,
      confirmLabel: `${offer ? 'Financiar' : 'Comprar'} ${copy.noun}`,
      tone: 'warning',
    })
    if (accepted) await onAcquire(details, offer)
  }

  async function submit(event) {
    event.preventDefault()
    if (truck.payment === 'CASH') {
      await buy()
      return
    }
    const details = readTruck()
    if (!details) return
    setSearching(true)
    try {
      const next = await vehicleApi.financingOffers(game.id, career.serverCareerId, {
        condition: details.vehicleCondition,
        purchasePrice: details.purchasePrice,
        purchaseCountryCode: details.purchaseCountryCode,
        purchaseStateCode: details.purchaseStateCode,
      })
      setOffers(Array.isArray(next) ? next : [])
      if (!next?.length) toast.info(`Não há financiamento para este ${copy.noun}. Tente outro preço.`)
    } catch (error) {
      toast.error(error?.message || 'Tente de novo em instantes.', { title: 'As ofertas não foram calculadas' })
    } finally {
      setSearching(false)
    }
  }

  return (
    <section className="panel">
      <header className="panel-heading"><h2>{copy.title}</h2><p>{copy.intro}</p></header>
      {copy.warning && <p className="note warning">{copy.warning}</p>}
      <form onSubmit={submit}>
        <fieldset disabled={busy || searching}>
          <div className="field-grid">
            <Field label="Marca"><input name="make" value={truck.make} onChange={set('make')} placeholder={copy.make} required /></Field>
            <Field label="Modelo"><input name="model" value={truck.model} onChange={set('model')} placeholder={copy.model} required /></Field>
            <Field label={`Preço de compra (${currency})`}><input name="price" inputMode="decimal" value={truck.price} onChange={set('price')} placeholder="0,00" required /></Field>
            <Field label="Como vai pagar"><select name="payment" value={truck.payment} onChange={set('payment')}><option value="CASH">À vista</option><option value="FINANCED">Financiado</option></select></Field>
            <Field label="Condição" hint={isNew ? null : `Usado segue as regras da sua sede, ${locations.find((location) => location.code === headquarters)?.name || headquarters}.`}>
              <select name="condition" value={truck.condition} onChange={set('condition')}><option value="NEW">Novo</option><option value="USED">Usado</option></select>
            </Field>
            {isNew && (
              <Field label={ets2 ? 'País da compra' : 'Estado da compra'}>
                <select name="location" value={truck.location} onChange={set('location')} required>
                  <option value="">Escolha</option>
                  {locations.map((location) => <option value={location.code} key={location.code}>{location.flag && ets2 ? `${location.flag} ` : ''}{location.name}</option>)}
                </select>
              </Field>
            )}
            <Field label={`Odômetro (${game.distanceUnit})`}><input name="odometer" inputMode="decimal" value={truck.odometer} onChange={set('odometer')} required /></Field>
            <Field label="Ano (opcional)"><input name="year" inputMode="numeric" value={truck.year} onChange={set('year')} placeholder="2026" /></Field>
          </div>
          <button className="button primary" type="submit">{truck.payment === 'CASH' ? (busy ? 'Comprando…' : 'Comprar à vista') : (searching ? 'Calculando…' : 'Ver financiamentos')}</button>
        </fieldset>
      </form>
      {offers.length > 0 && <OfferTable offers={offers} actionLabel={`Financiar este ${copy.noun}`} disabled={busy} onChoose={buy} />}
    </section>
  )
}
