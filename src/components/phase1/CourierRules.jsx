import { CDL_SPONSORSHIP, COURIER_BONUS, COURIER_SALARY_SHARE, formatRating } from '../../config/courier.js'
import { formatMoney } from '../../config/games.js'
import { useGame } from '../GameContext.jsx'
import { Rule, TaxesRule } from './RulesTab.jsx'

export default function CourierRules() {
  const game = useGame()
  const price = formatMoney(game.cdlPrice, game)
  return (
    <div className="rules" data-tour="rules">
      <section className="panel">
        <header className="panel-heading">
          <h2>Como a Fase 0 funciona</h2>
          <p>Você é entregador e trabalha com o carro da empresa. Combustível, conserto e seguro são por conta dela. O dinheiro que aparece no ATS não conta aqui.</p>
        </header>
        <ol className="steps">
          <li>Dirija no modo carro do ATS e registre as entregas da semana, com a nota do cliente.</li>
          <li>Gere o holerite: o salário cai e a próxima semana começa.</li>
          <li>Quando o mês virar na sua simulação, aplique as contas.</li>
          <li>Tire a CDL e comece a Fase 1 como caminhoneiro.</li>
        </ol>
      </section>

      <Rule title="De quem é o carro" hint="você escolhe, não importa o que aparece no jogo" open>
        <ul>
          <li>O que vier no trabalho: use o carro de cada trabalho rápido, sempre para a mesma empresa.</li>
          <li>Fixo, cedido pela empresa: pode ser um carro da sua conta no jogo. Na história, ele é da empresa.</li>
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

      <Rule title="CDL" hint={`curso de ${price}`} open>
        <ul>
          <li>Você paga: {price} saem do saldo. Vale dinheiro guardado ou empréstimo.</li>
          <li>A transportadora paga: ela pede {CDL_SPONSORSHIP.deliveries} entregas e nota média de {formatRating(CDL_SPONSORSHIP.rating)} ou mais. Você fica nela até o Nível 2; se sair antes, devolve o valor.</li>
          <li>Antes de tirar a CDL, feche o holerite da semana. A empresa de entregas paga a rescisão do estado.</li>
          <li>As milhas de entrega não contam para subir de nível no caminhão.</li>
        </ul>
      </Rule>

      {game.stateCode && <TaxesRule />}
    </div>
  )
}
