import { useState } from 'react'
import { moneyInput, moneyPayload, toCents } from '../../lib/money.js'

// Campo de dinheiro no formato brasileiro. Recebe número ou texto e devolve "1234.50" (ou '' se vazio).
export default function MoneyInput({ value, onChange, onFocus, onBlur, ...props }) {
  const [text, setText] = useState(null)

  function change(event) {
    const typed = event.target.value
    const empty = typed.trim() === ''
    const valid = empty || toCents(typed) >= 0
    event.target.setCustomValidity(valid ? '' : 'Use um valor com no máximo duas casas decimais, como 1.250,00.')
    setText(typed)
    if (valid) onChange(empty ? '' : moneyPayload(typed))
  }

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text ?? (value === '' || value == null ? '' : moneyInput(value))}
      onChange={change}
      onFocus={onFocus}
      onBlur={(event) => {
        event.target.setCustomValidity('')
        setText(null)
        onBlur?.(event)
      }}
    />
  )
}
