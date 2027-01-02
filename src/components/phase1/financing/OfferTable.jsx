import { Fragment } from 'react'
import { formatCurrency } from '../../../lib/money.js'
import DataTable from '../../ui/DataTable.jsx'
import { frequencyLabel, percentage } from './labels.js'

// Ofertas lado a lado: a mesma coluna em todas permite comparar parcela e custo total.
export default function OfferTable({ offers, actionLabel, disabled, onChoose }) {
  const first = offers[0]
  const withDownPayment = offers.some((offer) => Number(offer.downPayment || 0) > 0)
  const rules = [...new Set([first.jurisdictionRuleSummary, first.prepaymentRuleSummary, first.latePaymentRuleSummary].filter(Boolean))]
  const sources = [['taxa de mercado', first.policySource], ['regra local', first.jurisdictionRuleSource]].filter(([, url]) => url)
  return (
    <div className="offers">
      <DataTable
        label="Ofertas"
        rows={offers}
        rowKey={(offer) => offer.termPeriods}
        columns={[
          { key: 'installment', label: 'Parcela', className: 'main', render: (offer) => <><strong>{formatCurrency(offer.installmentAmount, offer.displayCurrency)}</strong><small>{offer.termPeriods} vezes, {frequencyLabel(offer.paymentFrequency)}</small></> },
          { key: 'rate', label: 'Juros ao ano', className: 'number', render: (offer) => percentage(offer.annualInterestRate) },
          withDownPayment && { key: 'down', label: 'Entrada', className: 'number', render: (offer) => formatCurrency(offer.downPayment, offer.displayCurrency) },
          { key: 'total', label: 'Custo total', className: 'number', render: (offer) => formatCurrency(offer.expectedTotalCost, offer.displayCurrency) },
          { key: 'action', label: '', className: 'actions', render: (offer) => <button className="button primary compact" type="button" disabled={disabled} onClick={() => onChoose(offer)}>{actionLabel}</button> },
        ]}
      />
      {(rules.length > 0 || sources.length > 0) && (
        <details className="disclosure">
          <summary>Regras e fontes <small>{first.jurisdictionCity}</small></summary>
          <div className="disclosure-body">
            <ul>{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
            {sources.length > 0 && <p className="form-hint">Fontes: {sources.map(([label, url], index) => <Fragment key={label}>{index > 0 && ', '}<a href={url} target="_blank" rel="noreferrer">{label}</a></Fragment>)}</p>}
          </div>
        </details>
      )}
    </div>
  )
}
