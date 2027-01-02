import { Children, cloneElement, useId } from 'react'

// Rótulo, controle e ajuda sempre ligados: tocar no rótulo seleciona o campo e leitores de tela leem os dois.
export function Field({ label, hint, className = '', children }) {
  const generatedId = useId()
  const hintId = useId()
  const control = Children.only(children)
  const id = control.props.id || generatedId
  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(control, { id, 'aria-describedby': hint ? hintId : control.props['aria-describedby'] })}
      {hint && <small id={hintId}>{hint}</small>}
    </div>
  )
}

export function CheckField({ label, hint, className = '', ...inputProps }) {
  return (
    <label className={`check-field ${className}`.trim()}>
      <input type="checkbox" {...inputProps} />
      <span><span>{label}</span>{hint && <small>{hint}</small>}</span>
    </label>
  )
}

export function Stat({ label, value, detail, tone = '' }) {
  return (
    <div className={`stat ${tone}`.trim()}>
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  )
}
