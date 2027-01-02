import { useState } from 'react'
import { financingApi } from '../../../lib/financingApi.js'
import { formatCurrency, moneyPayload, parseMoney } from '../../../lib/money.js'
import { useConfirm } from '../../ConfirmProvider.jsx'
import { useGame } from '../../GameContext.jsx'
import { useToast } from '../../ToastProvider.jsx'
import { Field } from '../../ui/Field.jsx'
import { frequencyLabel, percentage } from './labels.js'
import OfferTable from './OfferTable.jsx'

export default function LoanPanel({ career, currency, busy, onContract }) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const [amount, setAmount] = useState('')
  const [offers, setOffers] = useState([])
  const [refusal, setRefusal] = useState(null)
  const [searching, setSearching] = useState(false)

  async function search(event) {
    event.preventDefault()
    const requested = moneyPayload(amount)
    setRefusal(null)
    setOffers([])
    if (!requested || parseMoney(requested) <= 0) {
      toast.error('Informe quanto você precisa, como 1.500,00.')
      return
    }
    setSearching(true)
    try {
      const next = await financingApi.offers(game.id, career.serverCareerId, 'PERSONAL_LOAN', requested)
      if (next?.length) setOffers(next)
      else setRefusal('Não há oferta para este valor na sua sede. Tente outro.')
    } catch (error) {
      setRefusal(error?.message || 'O servidor não respondeu. Tente de novo em instantes.')
    } finally {
      setSearching(false)
    }
  }

  async function choose(offer) {
    const money = (value) => formatCurrency(value, offer.displayCurrency)
    const accepted = await confirm({
      title: 'Contratar o empréstimo?',
      message: `${money(offer.requestedAmount)} caem no saldo agora. Você paga ${offer.termPeriods} parcelas de ${money(offer.installmentAmount)} ${frequencyLabel(offer.paymentFrequency)}, a ${percentage(offer.annualInterestRate)} ao ano, e ${money(offer.expectedTotalCost)} no total.`,
      confirmLabel: 'Contratar',
      tone: 'warning',
    })
    if (accepted && await onContract(offer)) {
      setOffers([])
      setAmount('')
    }
  }

  return (
    <section className="panel">
      <header className="panel-heading"><h2>Pedir um empréstimo</h2><p>As parcelas podem usar até 30% da sua renda e saem sozinhas a cada holerite.</p></header>
      <form className="inline-form" onSubmit={search}>
        <Field label={`De quanto você precisa (${currency})`}><input name="loanAmount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" required /></Field>
        <button className="button secondary" type="submit" disabled={busy || searching}>{searching ? 'Calculando…' : 'Ver ofertas'}</button>
      </form>
      {refusal && <p className="note warning" role="status">{refusal}</p>}
      {offers.length > 0 && <OfferTable offers={offers} actionLabel="Contratar" disabled={busy} onChoose={choose} />}
    </section>
  )
}
