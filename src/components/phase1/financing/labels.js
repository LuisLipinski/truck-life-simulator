import { installmentOutstanding } from '../../../lib/financing.js'
import { formatCurrency } from '../../../lib/money.js'

const FREQUENCY = { WEEKLY: 'por semana', BIWEEKLY: 'a cada 2 semanas', MONTHLY: 'por mês' }

export const CONTRACT_STATUS = { ACTIVE: 'Em dia', DELINQUENT: 'Em atraso', DEFAULTED: 'Inadimplente', PAID_OFF: 'Quitado' }
export const INSTALLMENT_STATUS = { SCHEDULED: 'A vencer', PARTIALLY_PAID: 'Paga em parte', PAID: 'Paga', OVERDUE: 'Vencida' }
export const PAYMENT_TYPE = { REGULAR: 'Parcela', AUTO: 'Parcela no holerite', EXTRA_PRINCIPAL: 'Amortização', PAYOFF: 'Quitação' }

export const frequencyLabel = (frequency) => FREQUENCY[frequency] || ''

export function percentage(value) {
  return value == null || value === '' ? '—' : `${(Number(value) * 100).toFixed(2).replace('.', ',')}%`
}

export function dueLabel(installment) {
  return installment.duePayrollMonth != null ? `mês ${installment.duePayrollMonth}` : `semana ${installment.dueOperationalWeek}`
}

export function installmentLabel(installment, currency) {
  return `${formatCurrency(installmentOutstanding(installment), currency)} na ${dueLabel(installment)}`.replace('na mês', 'no mês')
}
