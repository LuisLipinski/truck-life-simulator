const RATINGS = [1, 2, 3, 4, 5]

export const starsLabel = (rating) => `${rating} ${Number(rating) === 1 ? 'estrela' : 'estrelas'}`

// Cinco botões de rádio com cara de estrelas: funcionam com teclado e leitor de tela.
export default function RatingField({ label, value, onChange }) {
  const selected = Number(value) || 0
  return (
    <fieldset className="rating-field">
      <legend>{label}</legend>
      <div>
        {RATINGS.map((rating) => (
          <label key={rating} className={selected >= rating ? 'filled' : undefined}>
            <input type="radio" name="customerRating" value={rating} aria-label={starsLabel(rating)} checked={selected === rating} onChange={() => onChange(String(rating))} />
            <span aria-hidden="true">★</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
