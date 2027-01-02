import { useGame } from '../GameContext.jsx'

export default function ModsTab() {
  const game = useGame()
  return (
    <section className="panel">
      <header className="panel-heading">
        <h2>Mods que combinam com a carreira</h2>
        <p>São opcionais e só mudam imagem e som. Evite mods que mexem em pagamento ou XP: o dinheiro da carreira já é calculado aqui.</p>
      </header>
      <ol className="mod-list">
        {game.mods.map(([title, text, url]) => (
          <li key={title}>
            <div><h3>{title}</h3><p>{text}</p></div>
            <a className="button secondary compact" href={url} target="_blank" rel="noreferrer" aria-label={`Ver ${title} no Workshop`}>Ver no Workshop</a>
          </li>
        ))}
      </ol>
      <div className="note">
        <strong>Ao instalar</strong>
        <p>A lista já está na ordem sugerida do Mod Manager. Use um mod por assunto, confira na página dele se funciona na sua versão do {game.shortName} e faça uma cópia do perfil do jogo antes de mapas novos.</p>
      </div>
    </section>
  )
}
