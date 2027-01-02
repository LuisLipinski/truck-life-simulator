import { useState } from 'react'
import { currentSchedule, dueAmount, openInstallments } from '../../../lib/financing.js'
import { formatCurrency } from '../../../lib/money.js'
import { useGame } from '../../GameContext.jsx'
import DataTable from '../../ui/DataTable.jsx'
import { Field } from '../../ui/Field.jsx'
import { CONTRACT_STATUS, dueLabel, frequencyLabel, INSTALLMENT_STATUS, installmentLabel, PAYMENT_TYPE, percentage } from './labels.js'

export default function ContractCard({ contract, period, busy, onPay }) {
  const game = useGame()
  const [extra, setExtra] = useState('')
  const money = (value) => formatCurrency(value, contract.displayCurrency)
  const schedule = currentSchedule(contract)
  const [next] = openInstallments(contract)
  const paid = schedule.filter((item) => item.status === 'PAID').length
  const due = dueAmount(contract, period, game.id)
  const open = !['PAID_OFF', 'DEFAULTED'].includes(contract.status)
  const name = contract.productType === 'VEHICLE_FINANCING' ? 'Financiamento do caminhão' : 'Empréstimo pessoal'

  return (
    <article className="panel contract-card">
      <header className="panel-heading with-action">
        <div><h3>{name}</h3><p>{money(contract.requestedAmount)} em {contract.termPeriods} vezes, {frequencyLabel(contract.paymentFrequency)}, a {percentage(contract.annualInterestRate)} ao ano.</p></div>
        <span className={`status ${contract.status === 'ACTIVE' || contract.status === 'PAID_OFF' ? 'done' : 'pending'}`}>{CONTRACT_STATUS[contract.status] || contract.status}</span>
      </header>
      {open && (
        <>
          <dl className="lines">
            <div><dt>Falta pagar, sem os juros futuros</dt><dd>{money(contract.remainingPrincipal)}</dd></div>
            {next && <div><dt>Próxima parcela<small>Sai sozinha no holerite</small></dt><dd>{installmentLabel(next, contract.displayCurrency)}</dd></div>}
            {due > 0 && <div className="total"><dt>Vence agora</dt><dd>{money(due)}</dd></div>}
          </dl>
          <div className="button-row">
            {due > 0 && <button className="button primary" type="button" disabled={busy} onClick={() => onPay(contract, 'REGULAR')}>Pagar {money(due)}</button>}
            <button className="button secondary" type="button" disabled={busy} onClick={() => onPay(contract, 'PAYOFF')}>Quitar contrato</button>
          </div>
          <details className="disclosure">
            <summary>Pagar um valor extra <small>reduz a dívida e as próximas parcelas</small></summary>
            <form className="disclosure-body inline-form" onSubmit={async (event) => { event.preventDefault(); if (await onPay(contract, 'EXTRA_PRINCIPAL', extra)) setExtra('') }}>
              <Field label="Quanto pagar a mais"><input inputMode="decimal" value={extra} onChange={(event) => setExtra(event.target.value)} placeholder="0,00" disabled={busy} /></Field>
              <button className="button secondary" type="submit" disabled={busy}>Amortizar</button>
            </form>
          </details>
        </>
      )}
      <details className="disclosure">
        <summary>Parcelas e pagamentos <small>{schedule.length > 0 && `${paid} de ${schedule.length} pagas`}</small></summary>
        <div className="disclosure-body">
          <DataTable
            label="Parcelas"
            rows={schedule}
            rowKey={(item) => item.id}
            empty="Sem parcelas em aberto."
            columns={[
              { key: 'number', label: 'Parcela', className: 'main', render: (item) => `${item.installmentNumber}, ${dueLabel(item)}` },
              { key: 'total', label: 'Valor', className: 'number', render: (item) => <>{money(item.scheduledAmount)}<small>{money(item.interestAmount)} de juros</small></> },
              { key: 'status', label: 'Situação', render: (item) => INSTALLMENT_STATUS[item.status] || item.status },
            ]}
          />
          {contract.payments?.length > 0 && (
            <DataTable
              label="Pagamentos feitos"
              rows={contract.payments}
              rowKey={(payment) => payment.id}
              columns={[
                { key: 'type', label: 'Pagamento', className: 'main', render: (payment) => PAYMENT_TYPE[payment.paymentType] || payment.paymentType },
                { key: 'amount', label: 'Valor', className: 'number', render: (payment) => money(payment.amount) },
                { key: 'period', label: 'Quando', render: (payment) => game.id === 'ets2' ? `Mês ${payment.payrollMonth}` : `Semana ${payment.operationalWeek}` },
              ]}
            />
          )}
        </div>
      </details>
    </article>
  )
}
