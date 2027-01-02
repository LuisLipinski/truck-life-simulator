import { formatDistance } from '../../config/games.js'
import { useGame } from '../GameContext.jsx'
import Modal from '../ui/Modal.jsx'

export default function PromotionModal({ level, onClose, onPromotion, onGuide }) {
  const game = useGame()
  if (!level) return null
  const step = level - 2
  return (
    <Modal className="promotion-modal" aria-labelledby="promotion-modal-title" onClose={onClose}>
      <img src={game.image} alt="" onError={(event) => { event.currentTarget.hidden = true }} />
      <div className="promotion-modal-copy">
        <h2 id="promotion-modal-title">Você chegou aos {formatDistance(game.promotionGoals[step], game, true)} do Nível {level}</h2>
        <p>{game.promotionSubtitles[step]}</p>
        <p>Agora conclua <strong>{game.promotionModules[step]}</strong> na Driving Academy do {game.shortName} e volte para liberar o nível.</p>
        <div className="button-row">
          <button className="button primary" type="button" onClick={onPromotion}>Ir para a promoção</button>
          <button className="button secondary" type="button" onClick={onGuide}>Entender o Driving Academy</button>
          <button className="button quiet" type="button" onClick={onClose}>Agora não</button>
        </div>
      </div>
    </Modal>
  )
}
