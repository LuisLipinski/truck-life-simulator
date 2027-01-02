import { useEffect, useState } from 'react'
import { formatMoney } from '../../config/games.js'
import { fromCents, moneyInput, toCents } from '../../lib/money.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import DataTable from '../ui/DataTable.jsx'
import { CheckField, Field, Stat } from '../ui/Field.jsx'
import Icon from '../ui/Icon.jsx'

const INVALID = 'Use um valor com no máximo duas casas decimais, como 1.250,00.'

function MoneyField({ value, onSave, label, disabled }) {
  const [text, setText] = useState(() => moneyInput(value))
  useEffect(() => setText(moneyInput(value)), [value])
  return (
    <Field label={label}>
      <input
        inputMode="decimal"
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={async () => {
          if (toCents(text) === toCents(value) || (await onSave(text)) === false) setText(moneyInput(value))
        }}
      />
    </Field>
  )
}

// Saldo, contas e reserva, iguais para carreiras locais e da conta.
// Cada `on…` recebe valores já validados, grava e devolve false se não deu certo.
export default function FinancesView({
  balance, reserve, annualRate, netWorth, expenses, custom, monthlyTotal, lastApplied, busy = false,
  onAdjustBalance, onDeposit, onWithdraw, onUpdateExpense, onAddCustom, onToggleCustom, onRemoveCustom, onApply,
}) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const monthly = game.payrollPeriod === 'monthly'
  const money = (value) => formatMoney(value, game)
  const balanceCents = toCents(balance) || 0
  const reserveCents = Math.max(0, toCents(reserve) || 0)
  const [newBalance, setNewBalance] = useState(() => moneyInput(balance))
  const [deposit, setDeposit] = useState('')
  const [withdrawal, setWithdrawal] = useState({ amount: '', reason: '' })
  const [customExpense, setCustomExpense] = useState({ name: '', amount: '', included: true })

  useEffect(() => setNewBalance(moneyInput(balance)), [balance])

  function readAmount(text) {
    const cents = toCents(text)
    if (!Number.isFinite(cents) || cents <= 0) {
      toast.error(INVALID)
      return null
    }
    return cents
  }

  async function adjustBalance(event) {
    event.preventDefault()
    const cents = toCents(newBalance)
    if (!Number.isFinite(cents)) return toast.error(INVALID)
    if (cents === balanceCents) return toast.info('O saldo já é este.')
    if ((await onAdjustBalance(fromCents(cents))) !== false) toast.success(`O saldo agora é ${money(fromCents(cents))}.`)
  }

  async function addToReserve(event) {
    event.preventDefault()
    const cents = readAmount(deposit)
    if (cents == null) return
    if (cents > balanceCents) return toast.error(`O aporte é maior que o saldo de ${money(balance)}.`)
    if ((await onDeposit(fromCents(cents))) === false) return
    setDeposit('')
    toast.success(`${money(fromCents(cents))} guardados na reserva.`)
  }

  async function useReserve(event) {
    event.preventDefault()
    const cents = readAmount(withdrawal.amount)
    const reason = withdrawal.reason.trim()
    if (cents == null) return
    if (!reason) return toast.error('Diga para que é o dinheiro. O motivo aparece no histórico.')
    if (cents > reserveCents) return toast.error(`O valor é maior que a reserva disponível, de ${money(reserve)}.`)
    if ((await onWithdraw(fromCents(cents), reason)) === false) return
    setWithdrawal({ amount: '', reason: '' })
    toast.success(`${money(fromCents(cents))} voltaram da reserva para o saldo.`)
  }

  async function updateExpense(item, text) {
    const cents = toCents(text)
    if (!Number.isFinite(cents) || cents < 0) {
      toast.error(INVALID)
      return false
    }
    return onUpdateExpense(item, fromCents(cents))
  }

  async function addCustom(event) {
    event.preventDefault()
    const cents = toCents(customExpense.amount)
    const name = customExpense.name.trim()
    if (!name || !Number.isFinite(cents) || cents < 0) return toast.error(`Informe o nome e o valor da conta. ${INVALID}`)
    if ((await onAddCustom({ name, amount: fromCents(cents), included: customExpense.included })) === false) return
    setCustomExpense({ name: '', amount: '', included: true })
    toast.success(`${name} entrou nas suas contas.`)
  }

  async function removeCustom(item) {
    const accepted = await confirm({ title: `Excluir “${item.name}”?`, message: 'A conta sai da lista. O que já foi pago continua no histórico.', confirmLabel: 'Excluir conta', tone: 'danger' })
    if (accepted && (await onRemoveCustom(item)) !== false) toast.success(`${item.name} saiu das suas contas.`)
  }

  async function applyMonthly() {
    const nextBalance = fromCents(balanceCents - (toCents(monthlyTotal) || 0))
    const accepted = await confirm({
      title: 'Aplicar despesas mensais?',
      message: `${money(monthlyTotal)} saem do saldo, que fica em ${money(nextBalance)}. ${lastApplied ? `A última vez foi ${lastApplied}. ` : ''}A reserva não muda.`,
      confirmLabel: 'Aplicar despesas',
      tone: 'warning',
    })
    if (accepted && (await onApply()) !== false) toast.success(`${money(monthlyTotal)} em contas pagos.`)
  }

  return (
    <>
      <div className="stat-row" data-tour="finance-summary">
        <Stat label="Saldo" value={money(balance)} tone={balanceCents < 0 ? 'negative' : ''} detail="Livre para gastar" />
        <Stat label="Reserva" value={money(reserve)} detail={`Rende ${(annualRate * 100).toFixed(2).replace('.', ',')}% ao ano`} />
        <Stat label="Patrimônio" value={netWorth ? money(netWorth.total) : '—'} detail={netWorth?.detail || 'Não carregou'} />
      </div>

      <section className="panel" data-tour="monthly-expenses">
        <header className="panel-heading with-action">
          <div><h2>Contas do mês: {money(monthlyTotal)}</h2><p>{lastApplied ? `Pagas pela última vez ${lastApplied}.` : 'Ainda não foram pagas nesta carreira.'} Aplique quando o mês virar na sua simulação.</p></div>
          <button className="button primary" type="button" disabled={busy} onClick={applyMonthly}>Aplicar despesas mensais</button>
        </header>
        <div className="field-grid narrow">
          {expenses.map((item) => <MoneyField key={item.id} label={item.label} value={item.amount} disabled={busy} onSave={(text) => updateExpense(item, text)} />)}
        </div>

        {custom.length > 0 && (
          <DataTable
            label="Outras contas"
            rows={custom}
            rowKey={(item) => item.id}
            columns={[
              { key: 'name', label: 'Outra conta', className: 'main', render: (item) => item.name },
              { key: 'amount', label: 'Valor', className: 'number', render: (item) => money(item.amount) },
              { key: 'included', label: 'Todo mês', render: (item) => <input type="checkbox" aria-label={`Pagar ${item.name} todo mês`} checked={Boolean(item.included)} disabled={busy} onChange={(event) => onToggleCustom(item, event.target.checked)} /> },
              { key: 'actions', label: '', className: 'actions', render: (item) => <button className="button quiet danger compact" type="button" disabled={busy} onClick={() => removeCustom(item)}><Icon name="trash" />Excluir</button> },
            ]}
          />
        )}

        <details className="disclosure">
          <summary>Adicionar outra conta <small>academia, lavanderia, assinatura</small></summary>
          <form className="disclosure-body" onSubmit={addCustom}>
            <div className="field-grid">
              <Field label="Nome"><input value={customExpense.name} onChange={(event) => setCustomExpense((current) => ({ ...current, name: event.target.value }))} placeholder="Ex.: Academia" /></Field>
              <Field label="Valor"><input inputMode="decimal" value={customExpense.amount} onChange={(event) => setCustomExpense((current) => ({ ...current, amount: event.target.value }))} placeholder="0,00" /></Field>
            </div>
            <CheckField label="Pagar todo mês" hint="Desmarcada, ela fica na lista sem entrar no total." checked={customExpense.included} onChange={(event) => setCustomExpense((current) => ({ ...current, included: event.target.checked }))} />
            <button className="button secondary" type="submit" disabled={busy}>Adicionar conta</button>
          </form>
        </details>
      </section>

      <section className="panel">
        <header className="panel-heading"><h2>Reserva de emergência</h2><p>Dinheiro guardado, fora do saldo. O rendimento entra quando você fecha {monthly ? 'o mês' : 'a semana'}.</p></header>
        <div className="reserve-forms">
          <form onSubmit={addToReserve}>
            <Field label="Guardar"><input inputMode="decimal" value={deposit} onChange={(event) => setDeposit(event.target.value)} placeholder="0,00" name="reserveDeposit" /></Field>
            <button className="button secondary" type="submit" disabled={busy}>Adicionar</button>
          </form>
          <form onSubmit={useReserve}>
            <Field label="Retirar"><input inputMode="decimal" value={withdrawal.amount} onChange={(event) => setWithdrawal((current) => ({ ...current, amount: event.target.value }))} placeholder="0,00" name="reserveWithdrawal" /></Field>
            <Field label="Para quê"><input value={withdrawal.reason} onChange={(event) => setWithdrawal((current) => ({ ...current, reason: event.target.value }))} placeholder="Ex.: conserto do carro" name="reserveReason" /></Field>
            <button className="button secondary" type="submit" disabled={busy || reserveCents === 0}>Usar reserva</button>
          </form>
        </div>
      </section>

      <details className="panel disclosure">
        <summary>Corrigir o saldo <small>só para acertar a simulação</small></summary>
        <form className="disclosure-body inline-form" onSubmit={adjustBalance}>
          <Field label="Saldo correto" hint="A diferença fica registrada no histórico."><input inputMode="decimal" value={newBalance} onChange={(event) => setNewBalance(event.target.value)} name="manualBalance" /></Field>
          <button className="button secondary" type="submit" disabled={busy}>Atualizar saldo</button>
        </form>
      </details>
    </>
  )
}
