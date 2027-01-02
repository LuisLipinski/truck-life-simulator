import { useState } from 'react'
import { formatDistance, formatMoney } from '../../config/games.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import { CheckField, Stat } from '../ui/Field.jsx'

function Progress({ value, goal, label }) {
  const percentage = Math.min(100, Math.max(0, value / goal * 100))
  return <div className="progress" role="progressbar" aria-label={label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(percentage)}><span style={{ width: `${percentage}%` }} /></div>
}

// Promoções e qualificação de carga perigosa. `onPromote` e `onQualify` gravam e devolvem false se não deu certo.
export default function QualificationsView({ level, distance, balance, promotions, dangerous, busy, onPromote, onQualify }) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const [trained, setTrained] = useState({})
  const money = (value) => formatMoney(value, game)
  const dangerousName = game.dangerousQualification.name

  async function pay({ cost, title, message, confirmLabel, save, success }) {
    if (Number(balance || 0) < cost) {
      toast.error(`A taxa é de ${money(cost)} e você tem ${money(balance)}.`, { title: 'Saldo insuficiente' })
      return
    }
    const accepted = await confirm({ title, message: `${message} ${money(cost)} saem do saldo, que fica em ${money(balance - cost)}.`, confirmLabel, tone: 'success' })
    if (accepted && (await save()) !== false) toast.success(success)
  }

  return (
    <>
      <div className="stat-row">
        <Stat label="Nível atual" value={`Nível ${level}`} detail={game.levelRoles[level - 1]} />
        <Stat label="Distância na carreira" value={formatDistance(distance, game)} detail="Viagens com e sem carga" />
        <Stat label="Saldo" value={money(balance)} detail="As taxas saem daqui" />
      </div>

      <section className="card-grid" data-tour="qualifications" aria-label="Promoções e qualificações">
        {promotions.map((promotion) => {
          const { targetLevel, module, goal, cost } = promotion
          const done = level >= targetLevel
          const previousMissing = level < targetLevel - 1
          const reached = distance >= goal
          const available = !done && !previousMissing && reached
          return (
            <article className={`panel qualification-card${done ? ' completed' : available ? ' ready' : ''}`} key={targetLevel}>
              <h2>Nível {targetLevel}</h2>
              <p>{game.levelRoles[targetLevel - 1]}</p>
              {done ? <p className="status done">Concluído</p> : (
                <>
                  <Progress value={distance} goal={goal} label={`Distância para o Nível ${targetLevel}`} />
                  <ul className="checklist">
                    <li className={reached ? 'done' : ''}>{formatDistance(goal, game)}{!reached && <small>Faltam {formatDistance(goal - distance, game)}</small>}</li>
                    <li className={trained[targetLevel] ? 'done' : ''}>{module}<small>Treinamento da Driving Academy</small></li>
                    <li>Taxa de {money(cost)}</li>
                  </ul>
                  {available && <CheckField label={`Concluí ${module} no ${game.shortName}`} checked={Boolean(trained[targetLevel])} disabled={busy} onChange={(event) => setTrained((current) => ({ ...current, [targetLevel]: event.target.checked }))} />}
                  <button
                    className="button primary"
                    type="button"
                    disabled={busy || !available || !trained[targetLevel]}
                    onClick={() => pay({
                      cost,
                      title: `Subir para o Nível ${targetLevel}?`,
                      message: 'A taxa paga a avaliação da Academy.',
                      confirmLabel: 'Pagar e subir de nível',
                      save: () => onPromote(promotion),
                      success: `Bem-vindo ao Nível ${targetLevel}: ${game.levelRoles[targetLevel - 1]}!`,
                    })}
                  >
                    {previousMissing ? `Conclua antes o Nível ${targetLevel - 1}` : !reached ? 'Distância incompleta' : `Pagar ${money(cost)} e subir`}
                  </button>
                </>
              )}
            </article>
          )
        })}

        {dangerous && (
          <article className={`panel qualification-card${dangerous.acquired ? ' completed' : dangerous.available ? ' ready' : ''}`}>
            <h2>{dangerousName}</h2>
            <p>Opcional. {game.dangerousQualification.description}</p>
            <dl className="lines">
              <div><dt>{game.payLabels.hazmat}</dt><dd>{money(game.payRates.hazmat)}/{game.distanceUnit}</dd></div>
              <div><dt>{game.payLabels.hazmat_doubles}<small>No Nível 3</small></dt><dd>{money(game.payRates.hazmat_doubles)}/{game.distanceUnit}</dd></div>
              {!dangerous.acquired && <div><dt>Taxa</dt><dd>{money(dangerous.cost)}</dd></div>}
            </dl>
            {dangerous.acquired ? <p className="status done">{game.dangerousQualification.activeText}</p> : (
              <button
                className="button primary"
                type="button"
                disabled={busy || !dangerous.available}
                onClick={() => pay({
                  cost: dangerous.cost,
                  title: `Obter ${dangerousName}?`,
                  message: game.dangerousQualification.description,
                  confirmLabel: 'Pagar e qualificar',
                  save: onQualify,
                  success: `${dangerousName} liberado. As categorias já aparecem no registro de viagens.`,
                })}
              >
                {dangerous.available ? `Pagar ${money(dangerous.cost)} e obter` : `Disponível no Nível ${dangerous.minimumLevel}`}
              </button>
            )}
          </article>
        )}
      </section>
    </>
  )
}
