import { formatDistance, formatMoney } from '../../config/games.js'
import { useGame } from '../GameContext.jsx'

export default function AcademyGuideTab({ onOpenQualifications }) {
  const game = useGame()
  return (
    <>
      <section className="panel" data-tour="academy">
        <header className="panel-heading">
          <h2>Driving Academy: a prova antes da promoção</h2>
          <p>É um modo do {game.shortName} com cenários de direção e manobra, separado dos fretes. Cada promoção da carreira pede um módulo dele.</p>
        </header>
        <ol className="steps">
          <li>No menu principal do {game.shortName}, abra <strong>Driving Academy</strong>.</li>
          <li>Escolha o módulo da sua promoção e conclua os cenários.</li>
          <li>Volte aqui, confirme em Qualificações e pague a taxa.</li>
        </ol>
        <button className="button primary" type="button" onClick={onOpenQualifications}>Abrir Qualificações</button>
      </section>

      <section className="card-grid" aria-label="Módulos da Academy">
        {game.academyModules.map((module) => (
          <article className="panel" key={module.level}>
            <h3>{module.level}: {module.title}</h3>
            <p>{module.text}</p>
            <dl className="lines">
              <div><dt>Distância</dt><dd>{formatDistance(module.goal, game)}</dd></div>
              <div><dt>Taxa na carreira</dt><dd>{formatMoney(module.cost, game)}</dd></div>
            </dl>
            <p className="form-hint">{module.version}. <a href={module.official} target="_blank" rel="noreferrer">Ver o anúncio da SCS</a></p>
          </article>
        ))}
      </section>
    </>
  )
}
