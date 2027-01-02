import { formatCurrency } from '../lib/money.js'

const LABELS = {
  UNUSED_LEAVE: 'Férias não tiradas',
  EXTRA_MONTHLY_PAY: '13º e 14º proporcionais',
  HOLIDAY_ALLOWANCE: 'Adicional de férias',
  SEVERANCE_FUND: 'Fundo de rescisão (TFR)',
}

// A Itália tem só o 13º; os outros países com salário extra têm os dois.
function labelOf(code, countryCode) {
  if (code === 'EXTRA_MONTHLY_PAY' && countryCode === 'IT') return '13º proporcional'
  return LABELS[code] || 'Outros valores'
}

// Linhas da rescisão, para usar dentro de um <dl className="lines">.
export default function SettlementItems({ items, currency, countryCode }) {
  const money = (value) => formatCurrency(value, currency)
  return (Array.isArray(items) ? items : []).map((item) => (
    <div key={item.code}>
      <dt>{labelOf(item.code, countryCode)}{Number(item.grossAmount) > Number(item.amount) && <small>{money(item.grossAmount)} menos impostos</small>}</dt>
      <dd>{money(item.amount)}</dd>
    </div>
  ))
}
