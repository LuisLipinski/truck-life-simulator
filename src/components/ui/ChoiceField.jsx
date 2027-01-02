// Escolha entre poucas opções que precisam de explicação: { value, label, hint, disabled }.
export default function ChoiceField({ legend, name, value, options, onChange }) {
  return (
    <fieldset className="choice-field">
      <legend>{legend}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value} className={value === option.value ? 'selected' : undefined}>
            <input type="radio" name={name} value={option.value} checked={value === option.value} disabled={option.disabled} onChange={() => onChange(option.value)} />
            <span><strong>{option.label}</strong><small>{option.hint}</small></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
