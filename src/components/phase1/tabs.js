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

// Na Fase 0 as viagens são entregas, a qualificação é a CDL e ainda não existe Academy de caminhão.
const COURIER_LABELS = { progress: 'Entregas', qualifications: 'CDL', financing: 'Carro e empréstimos' }
const COURIER_SECTIONS = PHASE1_SECTIONS.map((section) => ({
  ...section,
  tabs: section.tabs.filter((tab) => tab.id !== 'academy').map((tab) => COURIER_LABELS[tab.id] ? { ...tab, label: COURIER_LABELS[tab.id] } : tab),
}))

export function sectionsFor(game) {
  return game.courier ? COURIER_SECTIONS : PHASE1_SECTIONS
}

export function tabIdsFor(game) {
  return sectionsFor(game).flatMap((section) => section.tabs.map((tab) => tab.id))
}

export function sectionOfTab(tabId, game) {
  const sections = sectionsFor(game)
  return sections.find((section) => section.tabs.some((tab) => tab.id === tabId)) || sections[0]
}

const COURIER_HELP = {
  progress: 'Registre cada entrega feita no ATS, com a nota que o cliente deu. Não importa se você usou um trabalho rápido ou um carro da sua conta no jogo. Depois que o holerite fecha a semana, as entregas dela não podem mais ser excluídas.',
  incidents: 'Multas, acidentes e cobranças podem sair do saldo na hora ou ficar para o próximo holerite.',
  payslip: 'Fecha a semana: deposita o salário da empresa e o que você ganhou por conta própria, já sem impostos, custo do carro, parcelas e ocorrências.',
  financing: 'Aqui você compra um carro para trabalhar por conta própria e contrata empréstimos. As ofertas seguem as regras da sua sede, e cada parcela sai sozinha no holerite.',
  qualifications: 'A CDL encerra a Fase 0. Você entra em uma transportadora como caminhoneiro de Nível 1, com o mesmo saldo, contas e dívidas.',
}

export function tabHelp(tabId, game) {
  if (game.courier && COURIER_HELP[tabId]) return COURIER_HELP[tabId]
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
