// Cronograma de empréstimos e financiamentos como o servidor cobra: ATS por semana, ETS2 por mês.
const OPEN_INSTALLMENTS = ['SCHEDULED', 'PARTIALLY_PAID', 'OVERDUE']

export function installmentOutstanding(installment) {
  return Math.max(0, Number(installment?.scheduledAmount || 0) - Number(installment?.paidAmount || 0))
}

export function currentSchedule(contract) {
  const version = Number(contract?.currentScheduleVersion || 1)
  return (contract?.installments || [])
    .filter((item) => Number(item.scheduleVersion) === version && item.status !== 'SUPERSEDED')
    .sort((a, b) => Number(a.installmentNumber || 0) - Number(b.installmentNumber || 0))
}

export function openInstallments(contract) {
  return currentSchedule(contract).filter((item) => OPEN_INSTALLMENTS.includes(item.status))
}

export function dueAmount(contract, { week, month }, gameId) {
  const due = gameId === 'ets2'
    ? (item) => item.duePayrollMonth != null && Number(item.duePayrollMonth) <= Number(month || 1)
    : (item) => item.dueOperationalWeek != null && Number(item.dueOperationalWeek) <= Number(week || 1)
  return openInstallments(contract).filter(due).reduce((total, item) => total + installmentOutstanding(item), 0)
}
