// Seções da Fase 1. `help` responde "para que serve esta tela" e fica recolhido no fim dela.
export const PHASE1_SECTIONS = [
  { id: 'overview', label: 'Visão Geral', icon: 'overview', tabs: [{ id: 'overview' }] },
  {
    id: 'journal', label: 'Diário de Bordo', icon: 'journal', tour: 'journal-navigation',
    tabs: [
      { id: 'progress', label: 'Viagens' },
      { id: 'incidents', label: 'Ocorrências' },
      { id: 'qualifications', label: 'Qualificações' },
      { id: 'academy', label: 'Academy' },
    ],
  },
  {
    id: 'financial', label: 'Financeiro', icon: 'financial', tour: 'finance-navigation',
    tabs: [
      { id: 'finances', label: 'Saldo e contas' },
      { id: 'payslip', label: 'Holerite' },
      { id: 'financing', label: 'Empréstimos' },
      { id: 'history', label: 'Histórico' },
    ],
  },
  { id: 'rules', label: 'Regras', icon: 'rules', tabs: [{ id: 'rules' }] },
  { id: 'mods', label: 'Mods', icon: 'mods', tabs: [{ id: 'mods' }] },
]

export const PHASE1_TAB_IDS = PHASE1_SECTIONS.flatMap((section) => section.tabs.map((tab) => tab.id))

export function sectionOfTab(tabId) {
  return PHASE1_SECTIONS.find((section) => section.tabs.some((tab) => tab.id === tabId)) || PHASE1_SECTIONS[0]
}

export function tabHelp(tabId, game) {
  const period = game.payrollPeriod === 'monthly' ? 'mês' : 'semana'
  return ({
    overview: 'É o resumo da carreira e o atalho para o próximo passo. Nome, empresa, base e biografia são editados aqui.',
    progress: `Registre cada viagem feita no ${game.shortName}. Viagens com carga e sem carga contam para a promoção. Depois que o holerite fecha a semana, as viagens dela não podem mais ser excluídas.`,
    incidents: 'Multas, acidentes e cobranças podem sair do saldo na hora ou ficar para o próximo holerite. Elas não impedem promoções.',
    qualifications: `Cada promoção pede a distância mínima, o treinamento na Driving Academy do ${game.shortName} e o pagamento da taxa.`,
    academy: `Mostra qual treinamento do ${game.shortName} corresponde a cada promoção e onde ele fica no jogo.`,
    finances: 'É o dinheiro pessoal do motorista, separado do dinheiro do jogo. Aplique as despesas quando o mês virar; a reserva rende enquanto fica guardada.',
    payslip: `O holerite fecha ${period === 'mês' ? 'o mês' : 'a semana'}: soma o salário, desconta impostos, parcelas e ocorrências e deposita o resto no saldo.`,
    financing: 'As ofertas seguem as regras da sua sede. As condições ficam travadas no contrato, e cada parcela sai sozinha no holerite.',
    history: 'Tudo que mexeu no saldo, os períodos fechados e as mudanças de empresa ou base. Serve para conferir; nada é editado aqui.',
  })[tabId] || null
}
