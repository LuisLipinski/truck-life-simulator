// O que aparece no lugar de uma seção enquanto ela carrega ou quando o servidor não respondeu.
export default function LoadState({ loading, loadingText, title, error, onRetry }) {
  if (loading) return <section className="panel load-state" role="status"><p>{loadingText}</p></section>
  return (
    <section className="panel load-state" role="alert">
      <h2>{title}</h2>
      <p>{error?.message || 'O servidor não respondeu. Tente de novo em instantes.'}</p>
      <button className="button primary" type="button" onClick={onRetry}>Tentar novamente</button>
    </section>
  )
}
