import { useEffect, useState } from 'react'

const SLOW_AFTER_MS = 5000

// Aparece só quando o pedido demora: o servidor dorme depois de um tempo sem uso.
export default function SlowServerNote({ active }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (!active) return undefined
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [active])
  if (!slow) return null
  return <p className="note" role="status"><strong>O servidor está ligando.</strong> Depois de um tempo parado, ele leva até 3 minutos. Pode deixar esta página aberta.</p>
}
