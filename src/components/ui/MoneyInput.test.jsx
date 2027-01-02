// @vitest-environment jsdom
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MoneyInput from './MoneyInput.jsx'

let root
let container
const onChange = vi.fn()

function Harness({ initial }) {
  const [value, setValue] = useState(initial)
  return <MoneyInput value={value} onChange={(next) => { onChange(next); setValue(next) }} />
}

function type(text) {
  const input = container.querySelector('input')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}

const leave = () => act(() => container.querySelector('input').dispatchEvent(new FocusEvent('focusout', { bubbles: true })))

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  onChange.mockReset()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('MoneyInput', () => {
  it('shows numbers in the Brazilian format', () => {
    act(() => root.render(<Harness initial={1016.4} />))
    expect(container.querySelector('input').value).toBe('1.016,40')
  })

  it('keeps what is being typed and formats it when the person leaves the field', () => {
    act(() => root.render(<Harness initial={0} />))
    expect(type('2500,5').value).toBe('2500,5')
    expect(onChange).toHaveBeenLastCalledWith('2500.50')
    leave()
    expect(container.querySelector('input').value).toBe('2.500,50')
  })

  it('does not pass invalid or negative text on and goes back to the last valid value', () => {
    act(() => root.render(<Harness initial={80} />))
    expect(type('80,999,1').checkValidity()).toBe(false)
    type('-5')
    expect(onChange).not.toHaveBeenCalled()
    leave()
    expect(container.querySelector('input').value).toBe('80,00')
    expect(container.querySelector('input').checkValidity()).toBe(true)
  })

  it('lets the field be empty', () => {
    act(() => root.render(<Harness initial={80} />))
    type('')
    leave()
    expect(onChange).toHaveBeenLastCalledWith('')
    expect(container.querySelector('input').value).toBe('')
  })
})
