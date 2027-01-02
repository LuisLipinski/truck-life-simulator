import { formatCurrency } from './money.js'

const RELOAD = 'Os dados mudaram no servidor. Recarregue a página e tente de novo.'

// A API responde em inglês, para quem integra com ela. Aqui fica o que a pessoa lê na tela.
const MESSAGES = {
  VEHICLE_CASH_BALANCE_INSUFFICIENT: 'Seu saldo não cobre o preço do caminhão à vista. Junte mais dinheiro ou consulte o financiamento.',
  FINANCING_DOWN_PAYMENT_INSUFFICIENT: 'Seu saldo não cobre a entrada do financiamento.',
  FINANCING_PAYMENT_INSUFFICIENT: 'Seu saldo não cobre este pagamento.',
  FINANCING_NOTHING_DUE: 'Não há parcela a pagar neste período.',
  FINANCING_PAYMENT_EXCEEDS_DUE: 'O valor é maior que o total das parcelas deste período.',
  FINANCING_EXTRA_PRINCIPAL_TOO_HIGH: 'O valor é maior que a dívida. Para encerrar o contrato, use Quitar.',
  FINANCING_DUE_INSTALLMENT_PENDING: 'Pague primeiro a parcela deste período.',
  FINANCING_ALREADY_PAID_OFF: 'Este contrato já está quitado.',
  FINANCING_POLICY_UNAVAILABLE: 'Não há oferta para este valor nesta sede.',
  FINANCING_AMOUNT_INVALID: 'Use um valor com até duas casas decimais.',
  FINANCING_PAYMENT_AMOUNT_INVALID: 'Informe um valor maior que zero.',
  FIRST_TRUCK_ALREADY_ACQUIRED: 'Esta carreira já tem um caminhão próprio.',
  MONTHLY_EXPENSE_BALANCE_INSUFFICIENT: 'Seu saldo não cobre as despesas mensais.',
  RESERVE_BALANCE_INSUFFICIENT: 'Seu saldo não cobre este aporte.',
  RESERVE_FUNDS_INSUFFICIENT: 'A reserva não tem esse valor.',
  RESERVE_CONTRIBUTION_EXCEEDS_PAYSLIP: 'O aporte automático é maior que o depósito do holerite. Diminua o aporte para fechar o período.',
  PROGRESSION_BALANCE_INSUFFICIENT: 'Seu saldo não cobre esta taxa.',
  PROMOTION_DISTANCE_REQUIRED: 'Ainda falta distância para esta promoção.',
  PHASE1_EMPLOYMENT_ENDED: 'Sua fase como empregado terminou. Não há mais viagens nem holerites de empregado nesta carreira.',
  PHASE0_WEEK_OPEN: 'Feche a semana no Holerite antes: ainda há entregas a pagar.',
  PHASE0_CAR_REQUIRED: 'Para trabalhar por conta própria, primeiro compre um carro.',
  PHASE0_CAR_UNAVAILABLE: 'O carro próprio só existe na Fase 0, para entregas por conta própria.',
  PHASE0_CAR_ALREADY_ACQUIRED: 'Você já tem um carro próprio. Trocar de carro ainda não está disponível.',
  PHASE0_WORK_HOURS: 'De segunda a sexta, das 7h às 15h30, o seu tempo é da empresa. Faça as entregas por conta própria fora desse horário.',
  PHASE0_NO_EMPLOYER: 'Você não tem empresa. Registre a entrega por conta própria.',
  PHASE0_SELF_EMPLOYED: 'Você já trabalha por conta própria.',
  PHASE0_ALREADY_EMPLOYED: 'Você já trabalha em uma empresa.',
  PHASE0_COMPANY_REQUIRED: 'Informe a empresa que vai contratar você.',
  PHASE0_BALANCE_INSUFFICIENT: 'Seu saldo não cobre o curso de CDL.',
  PHASE0_SPONSORSHIP_UNAVAILABLE: 'A transportadora só paga o curso de quem já tem as entregas e a nota pedidas.',
  PHASE0_CARRIER_INVALID: 'Escolha uma transportadora diferente da empresa de entregas.',
  PHASE0_CARRIER_REQUIRED: 'Informe a transportadora que vai contratar você.',
  PHASE0_CAREER_CHANGED: RELOAD,
  PHASE0_TRUCK_UNAVAILABLE: 'Para comprar um caminhão, primeiro tire a CDL.',
  TRIP_DELIVERY_INVALID: 'Informe o que você levou e a nota do cliente.',
  CAREER_STARTING_PHASE_INVALID: 'Só dá para começar como entregador no ATS.',
  TRIP_SCHEDULE_INVALID: 'A chegada precisa ser depois da saída. Se a viagem virar o dia, escolha o dia seguinte.',
  TRIP_SCHEDULE_OVERLAP: 'Você já tem uma viagem nesse horário. Mude o horário ou, se a viagem é da semana seguinte, feche esta no Holerite.',
  TRIP_BREAK_INVALID: 'A pausa precisa ser menor que a duração da viagem.',
  TRIP_ODOMETER_INVALID: 'Confira o odômetro: a leitura final não pode ser menor que a inicial.',
  TRIP_PAYMENT_CATEGORY_INVALID: 'Esta categoria de pagamento não está liberada para o seu nível.',
  TRIP_QUALIFICATION_REQUIRED: 'Esta carga exige uma qualificação que você ainda não tem.',
  TRIP_LEVEL_REQUIRED: 'Esta categoria só é liberada no Nível 3.',
  TRIP_WEEK_LOCKED: 'Esta viagem é de uma semana já fechada e não pode ser excluída.',
  PAYROLL_MONTH_WEEK_LIMIT_REACHED: 'O mês já tem o máximo de semanas. Gere o holerite para continuar.',
  PAYSLIP_ETS2_PERIODS_INSUFFICIENT: 'Encerre pelo menos quatro semanas antes de gerar o holerite do mês.',
  PAYROLL_SETTINGS_MONTH_STARTED: 'O mês já tem semana encerrada. Os valores podem ser ajustados no próximo mês.',
  CAREER_IMPORT_INVALID: 'O servidor recusou os dados desta carreira.',
  CAREER_IMPORT_IN_PROGRESS: 'Esta carreira já está sendo levada. Espere um minuto e recarregue a página.',
  LEDGER_ADJUSTMENT_NO_CHANGE: 'O saldo informado é igual ao atual.',
  QUALIFICATION_LEVEL_REQUIRED: 'Esta qualificação só é liberada no Nível 2.',
  ACADEMY_CONFIRMATION_REQUIRED: 'Confirme que você concluiu o módulo da Driving Academy.',
  RATE_LIMIT_EXCEEDED: 'Foram muitas tentativas seguidas. Espere um minuto e tente de novo.',
  CAREER_LIMIT_REACHED: 'Você atingiu o limite de carreiras do seu plano para este jogo.',
  AUTHENTICATION_REQUIRED: 'Sua sessão terminou. Entre de novo para continuar.',
  INTERNAL_ERROR: 'O servidor falhou ao atender este pedido. Tente de novo em instantes.',
}

// Códigos sem frase própria caem no primeiro padrão que servir.
const PATTERNS = [
  [/_CONFLICT$|_WEEK_STALE$/, RELOAD],
  [/_NOT_FOUND$/, 'Este item não existe mais no servidor. Recarregue a página.'],
  [/^(REFRESH_TOKEN|CSRF_TOKEN|SESSION)_/, 'Sua sessão terminou. Entre de novo para continuar.'],
  [/_TOKEN_(INVALID|EXPIRED)$/, 'Este link não vale mais. Peça um novo.'],
  [/_ALREADY_|_COMPLETED$/, 'Isso já foi feito. Recarregue a página para ver como ficou.'],
  [/_POLICY_UNAVAILABLE$/, 'O servidor ainda não tem as regras desta sede.'],
  [/_(REQUIRED|INVALID)$|^(VALIDATION_ERROR|MALFORMED_REQUEST)$/, 'Confira os campos e tente de novo.'],
]

export function apiMessage(payload, fallback = 'Não foi possível concluir o pedido.') {
  const code = payload?.code
  if (code === 'PERSONAL_LOAN_LIMIT_EXCEEDED') {
    const maximum = Number(payload.maximumAmount || 0)
    return maximum > 0
      ? `Este valor passa do seu limite. Hoje você consegue até ${formatCurrency(maximum, payload.currency)}: as parcelas podem usar 30% da sua renda.`
      : 'As parcelas que você já paga usam todo o limite de 30% da sua renda. Quite uma parte antes de pedir outro empréstimo.'
  }
  if (code === 'TRIP_DISTANCE_IMPOSSIBLE') {
    return 'Essa distância não cabe no tempo informado. Confira os horários e a distância.'
  }
  if (MESSAGES[code]) return MESSAGES[code]
  if (!code) return fallback
  const match = PATTERNS.find(([pattern]) => pattern.test(code))
  return match ? match[1] : `${fallback} Código: ${code}.`
}
