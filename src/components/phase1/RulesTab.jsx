import { Fragment } from 'react'
import { describeMarketFactor } from '../../config/cityMarkets.js'
import { formatDistance, formatMoney } from '../../config/games.js'
import { useGame } from '../GameContext.jsx'

function levelsFor(game) {
  const [level2Goal, level3Goal] = game.promotionGoals
  const [level2Cost, level3Cost] = game.promotionCosts
  const qualification = game.dangerousQualification
  const rate = (category) => `${formatMoney(game.payRates[category], game)}/${game.distanceUnit}`
  const ets2 = game.id === 'ets2'
  return [
    [
      `Salário fixo de ${formatMoney(game.level1Gross, game)} por ${ets2 ? 'mês' : 'semana'}, antes dos descontos.`,
      `Rotas locais e regionais; em geral, você volta para a base no mesmo dia.`,
      ets2
        ? `Passou de 8 horas líquidas no dia, conta hora extra de ${formatMoney(game.routeOverrunRate, game)}/h. Pausas não entram.`
        : `Jornada de segunda a sexta, das 7h às 15h30, com 30 min de refeição. Passou disso, o ${game.overtimeLabel} paga ${formatMoney(game.routeOverrunRate, game)}/h.`,
      ets2
        ? `Ainda sem ${game.perDiemLabel.toLowerCase()}, ${qualification.name} ou Euro Combi.`
        : `${game.perDiemLabel} de ${formatMoney(game.perDiemRate, game)} por dia quando a viagem passa a noite fora. Ainda sem ${qualification.name} ou Doubles.`,
      `Para subir: ${formatDistance(level2Goal, game)}, ${game.promotionModules[0]} e ${formatMoney(level2Cost, game)}.`,
    ],
    [
      `Pagamento por distância: ${rate('normal')} com carga e ${rate('deadhead')} sem carga.`,
      `A promoção vale dali em diante: as viagens que você já tinha feito no período continuam pagas pelo salário do Nível 1.`,
      ets2 ? 'Viagens internacionais, de vários dias, com cabine leito.' : 'Viagens interestaduais, de vários dias, com cabine leito.',
      `${game.perDiemLabel} de ${formatMoney(game.perDiemRate, game)} por dia quando a viagem passa a noite fora.`,
      ets2
        ? 'Referência de direção: até 4h30 seguidas, depois 45 min de pausa, e 9 horas por dia.'
        : 'Referência de direção: até 11 horas dentro de uma janela de 14, depois 10 horas de descanso.',
      `${qualification.name} é opcional: custa ${formatMoney(qualification.cost, game)} e paga ${rate('hazmat')}.`,
      `Para subir: ${formatDistance(level3Goal, game)} no total, ${game.promotionModules[1]} e ${formatMoney(level3Cost, game)}.`,
    ],
    [
      `${game.payLabels.doubles} liberado: ${rate('doubles')}.`,
      `Com ${qualification.name}, a combinação paga ${rate('hazmat_doubles')}.`,
      `Com carga comum, ${rate('normal')}; sem carga, ${rate('deadhead')}.`,
      ets2 ? 'Combinações duplas só onde o mapa e as regras do país permitem.' : 'Você continua empregado da transportadora.',
    ],
  ]
}

function SourceLinks({ label, sources }) {
  if (!sources?.length) return null
  return (
    <p className="form-hint">{label}: {sources.map(([name, url], index) => <Fragment key={url}>{index > 0 && ', '}<a href={url} target="_blank" rel="noreferrer">{name}</a></Fragment>)}</p>
  )
}

export function Rule({ title, hint, open, children }) {
  return (
    <details className="panel disclosure" open={open}>
      <summary>{title}{hint && <small>{hint}</small>}</summary>
      <div className="disclosure-body">{children}</div>
    </details>
  )
}

export function TaxesRule() {
  const game = useGame()
  return (
    <Rule title="Impostos e custo de vida" hint={`${game.countryName || game.stateName}, ${game.cityMarketLabel?.toLowerCase() || 'referência da sede'}`}>
      <ul>
        <li>Impostos e contribuições vêm de {game.countryName || `${game.stateName} (${game.stateCode})`}. O destino das viagens não muda isso.</li>
        <li>{game.city ? `Em ${game.city}, aluguel` : 'Aluguel'} e contas ficam {describeMarketFactor(game.cityCostFactor, game.id)}, e os salários, {describeMarketFactor(game.citySalaryFactor, game.id)}.</li>
        {game.currency !== game.baseCurrency && <li>As contas são feitas em {game.baseCurrency} e convertidas para {game.currency} pela cotação de {game.exchangeRateAsOf}.</li>}
        <li>São estimativas para a simulação, não uma folha de pagamento oficial.</li>
      </ul>
      {game.taxAssumptions && <p>{game.taxAssumptions}</p>}
      <SourceLinks label="Fontes de impostos e salários" sources={game.financeSources} />
      <SourceLinks label="Fontes das cidades" sources={game.cityMarketSources} />
      {game.currency !== game.baseCurrency && <SourceLinks label="Fontes do câmbio" sources={game.exchangeRateSources} />}
    </Rule>
  )
}

export default function RulesTab({ level = 1 }) {
  const game = useGame()
  const monthly = game.payrollPeriod === 'monthly'
  const workflow = monthly ? [
    `Dirija no ${game.shortName} e registre as viagens da semana.`,
    'Registre multas e acidentes, se houver, e encerre a semana. Ainda não cai salário.',
    `Repita até fechar de ${game.minWeeksPerPayroll} a ${game.maxWeeksPerPayroll} semanas.`,
    'Gere o holerite do mês para receber.',
    'Aplique as contas do mês.',
  ] : [
    `Dirija no ${game.shortName} e registre as viagens da semana.`,
    'Registre multas e acidentes, se houver.',
    'Gere o holerite: o salário cai e a próxima semana começa.',
    'Quando o mês virar na sua simulação, aplique as contas.',
  ]

  return (
    <div className="rules" data-tour="rules">
      <section className="panel">
        <header className="panel-heading">
          <h2>Como a carreira funciona</h2>
          <p>Você é empregado e dirige o caminhão da empresa. Diesel, manutenção, seguro e pedágio são por conta dela. O dinheiro que aparece no {game.shortName} não conta aqui.</p>
        </header>
        <ol className="steps">{workflow.map((item) => <li key={item}>{item}</li>)}</ol>
      </section>

      {levelsFor(game).map((rules, index) => (
        <Rule key={game.levelRoles[index]} title={`Nível ${index + 1}`} hint={`${game.levelRoles[index]}${level === index + 1 ? ', o seu nível' : ''}`} open={level === index + 1}>
          <ul>{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </Rule>
      ))}

      <Rule title="Viagens" hint="distância, volta e semanas fechadas">
        <ul>
          <li>Viagens com e sem carga contam para a promoção.</li>
          <li>Uma viagem só pode começar depois que a outra termina, mesmo que a outra tenha saído na semana passada.</li>
          <li>As cargas saem de uma filial da sua empresa. Sem carga de volta, volte vazio ou vá até outra filial.</li>
          <li>Depois que a semana fecha, as viagens dela não podem mais ser excluídas{monthly ? ', mesmo antes do holerite do mês' : ''}.</li>
          <li>Trocar de empresa ou de base vale dali em diante. Viagens e holerites antigos não mudam.</li>
          <li>Nas habilidades do {game.shortName}, comece por economia de combustível; no Nível 2, siga para longa distância, carga frágil, urgente e {game.dangerousQualification.name}. É só uma sugestão.</li>
        </ul>
      </Rule>

      <Rule title="Dinheiro" hint="reserva, multas e acidentes">
        <ul>
          <li>A reserva de emergência fica separada do saldo e rende 3,25% ao ano, aos poucos, a cada {monthly ? 'mês' : 'semana'} fechad{monthly ? 'o' : 'a'}.</li>
          <li>Multas e acidentes podem sair do saldo na hora ou do próximo holerite. Se o holerite não cobrir tudo, o resto fica para o seguinte.</li>
          <li>Trocar de empresa ou comprar o caminhão é pedir demissão. A empresa paga o que {game.countryName || game.stateName || 'a sede'} manda pagar nesse caso, como férias não tiradas, e você vê o valor antes de confirmar.</li>
        </ul>
      </Rule>

      {(game.countryCode || game.stateCode) && <TaxesRule />}

      {game.id === 'ets2' && (
        <Rule title="Pausas e horas extras" hint="a regra europeia, igual em todas as cidades">
          <ul>
            <li>Depois de 4h30 dirigindo, pare 45 minutos. Dá para dividir em 15 e depois 30.</li>
            <li>Em dias de 6 a 9 horas de trabalho, a pausa mínima soma 30 minutos; acima de 9 horas, 45.</li>
            <li>Na viagem, informe só a pausa feita entre a saída e a chegada. Em branco, o app calcula pelos blocos de 4h30.</li>
            <li>No Nível 1, hora extra é o que passa de 8 horas líquidas no mesmo dia.</li>
          </ul>
          <SourceLinks label="Fontes" sources={[
            ['Comissão Europeia, condução e descanso', 'https://transport.ec.europa.eu/transport-modes/road/social-provisions/driving-time-and-rest-periods_en'],
            ['Diretiva 2002/15/CE', 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A32002L0015'],
          ]} />
        </Rule>
      )}
    </div>
  )
}
