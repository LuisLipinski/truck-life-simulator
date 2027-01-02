// Lê valores digitados por pessoas: 1234,56 · 1.234,56 · 1,234.56 · 1 234,56 · US$ 1.234,56.
// Devolve NaN quando o texto não é um valor com até duas casas decimais.
export function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN
  const text = String(value ?? '').replace(/[^\d.,-]/g, '')
  const negative = text.startsWith('-')
  const digits = negative ? text.slice(1) : text
  if (!/^\d[\d.,]*$/.test(digits)) return NaN

  const separators = digits.replace(/\d/g, '')
  const last = separators.at(-1)
  let integer = digits
  let decimals = ''
  if (last) {
    const position = digits.lastIndexOf(last)
    const tail = digits.slice(position + 1)
    const repeated = separators.split(last).length - 1 > 1
    // Um separador seguido de três dígitos agrupa milhares; com um ou dois dígitos, abre os centavos.
    if (repeated || (tail.length === 3 && separators.length === 1)) {
      integer = digits
    } else {
      if (tail.length === 0 || tail.length > 2) return NaN
      integer = digits.slice(0, position)
      decimals = tail
    }
  }
  if (/[.,]/.test(integer)) {
    const group = integer.match(/[.,]/)[0]
    const pattern = group === '.' ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/
    if (!pattern.test(integer)) return NaN
  }
  const number = Number(`${integer.replace(/[.,]/g, '')}.${decimals || '0'}`)
  if (!Number.isFinite(number)) return NaN
  return negative ? -number : number
}

export function toCents(value) {
  const number = parseMoney(value)
  return Number.isFinite(number) ? Math.round((number + Number.EPSILON) * 100) : NaN
}

export function fromCents(value) {
  return Number(value || 0) / 100
}

// Texto que volta para um campo editável: 1234.5 → "1.234,50".
export function moneyInput(value) {
  const cents = toCents(value)
  if (!Number.isFinite(cents)) return ''
  return fromCents(cents).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// Valor no formato que a API espera: "1234.50". Devolve null se o texto não for válido.
export function moneyPayload(value) {
  const cents = toCents(value)
  return Number.isFinite(cents) ? fromCents(cents).toFixed(2) : null
}

export function formatCurrency(value, currency = 'USD') {
  const amount = Number(value || 0)
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency || 'USD' })
      .format(Number.isFinite(amount) ? amount : 0)
  } catch {
    return `${currency || ''} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`.trim()
  }
}
