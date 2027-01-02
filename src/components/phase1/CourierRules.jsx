import { CAR_COST_PER_MILE_USD, CDL_SPONSORSHIP, COURIER_BONUS, COURIER_SALARY_SHARE, formatRating, OWN_RATE_PER_MILE_USD, perMile } from '../../config/courier.js'
import { formatMoney } from '../../config/games.js'
import { useGame } from '../GameContext.jsx'
import { Rule, TaxesRule } from './RulesTab.jsx'

export default function CourierRules() {
  const game = useGame()
  const price = formatMoney(game.cdlPrice, game)
  const rate = Number(game.exchangeRate || 1)
  return (
    <div className="rules" data-tour="rules">
      <section className="panel">
        <header className="panel-heading">
          <h2>Como a Fase 0 funciona</h2>
          <p>Você é entregador. Para a empresa, usa o carro dela e recebe salário. Com um carro seu, também trabalha por conta própria. O dinheiro que aparece no ATS não conta aqui.</p>
        </header>
        <ol className="steps">
          <li>Dirija no modo carro do ATS e registre as entregas da semana, com a nota do cliente.</li>
          <li>Gere o holerite: o salário cai e a próxima semana começa.</li>
          <li>Quando o mês virar na sua simulação, aplique as contas.</li>
          <li>Tire a CDL e comece a Fase 1 como caminhoneiro.</li>
        </ol>
      </section>

      <Rule title="De quem é o carro do trabalho" hint="você escolhe, não importa o que aparece no jogo" open>
        <ul>
          <li>O que vier no trabalho: use o carro de cada trabalho rápido, sempre para a mesma empresa.</li>
          <li>Fixo, cedido pela empresa: pode ser um carro da sua conta no jogo. Na história, ele é da empresa.</li>
          <li>Combustível, conserto e seguro são da empresa.</li>
          <li>Dá para trocar de um para o outro no Perfil, na Visão Geral.</li>
        </ul>
      </Rule>

      <Rule title="Salário e bônus" hint={`${formatMoney(game.level1Gross, game)} por semana`} open>
        <ul>
          <li>O salário é {Math.round(COURIER_SALARY_SHARE * 100)}% do que um caminhoneiro de Nível 1 ganha na mesma cidade. É a proporção entre as duas profissões nos Estados Unidos.</li>
          <li>Passou de 8 horas no dia, a hora extra paga {formatMoney(game.routeOverrunRate, game)}/h.</li>
          <li>Com {COURIER_BONUS.deliveries} entregas ou mais na semana e nota média a partir de {formatRating(COURIER_BONUS.rating)}, você ganha {COURIER_BONUS.share * 100}% a mais.</li>
          <li>O aluguel começa pela metade, de um quarto em casa dividida. Você pode mudar o valor em Saldo e contas.</li>
        </ul>
      </Rule>

      <Rule title="Por conta própria" hint={`${perMile(OWN_RATE_PER_MILE_USD * rate, game)} por milha`} open>
        <ul>
          <li>Primeiro compre um carro em Financeiro, na aba Carro e empréstimos. Pode ser à vista ou financiado.</li>
          <li>O cliente paga {perMile(OWN_RATE_PER_MILE_USD * rate, game)} por milha. Saem {perMile(CAR_COST_PER_MILE_USD * rate, game)} de custo do carro, o imposto de autônomo e o imposto de renda.</li>
          <li>Quem tem empresa só faz bico fora do horário dela: segunda a sexta, das 7h às 15h30.</li>
          <li>Pedindo demissão, você perde o salário, recebe a rescisão do estado e fica com todos os horários livres. Dá para entrar em outra empresa depois.</li>
        </ul>
      </Rule>

      <Rule title="CDL" hint={`curso de ${price}`} open>
        <ul>
          <li>Você paga: {price} saem do saldo. Vale dinheiro guardado ou empréstimo.</li>
          <li>A transportadora paga: ela pede {CDL_SPONSORSHIP.deliveries} entregas e nota média de {formatRating(CDL_SPONSORSHIP.rating)} ou mais. Você fica nela até o Nível 2; se sair antes, devolve o valor.</li>
          <li>Antes de tirar a CDL, feche o holerite da semana. Se você tem empresa, ela paga a rescisão do estado.</li>
          <li>As milhas de entrega não contam para subir de nível no caminhão.</li>
        </ul>
      </Rule>

      {game.stateCode && <TaxesRule />}
    </div>
  )
}
