import { useEffect, useState } from 'react'
import { financeApi } from '../../lib/financeApi.js'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import { CheckField, Field } from '../ui/Field.jsx'
import MoneyInput from '../ui/MoneyInput.jsx'

export default function ServerAutoReserveControl({ career, disabled = false, onDirtyChange = () => {} }) {
  const game = useGame()
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  function apply(finance) {
    const reserve = finance?.emergencyReserve || {}
    setForm({ enabled: Boolean(reserve.autoContributionEnabled), amount: String(reserve.autoContributionAmount || '') })
    setDirty(false)
    onDirtyChange(false)
  }

  useEffect(() => {
    let active = true
    financeApi.get(game.id, career.serverCareerId)
      .then((finance) => { if (active) apply(finance) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [career.serverCareerId, game.id])

  function update(changes) {
    setForm((current) => ({ ...current, ...changes }))
    setDirty(true)
    onDirtyChange(true)
  }

  async function save() {
    const amount = Math.max(0, Number(form.amount) || 0)
    if (form.enabled && amount <= 0) {
      toast.error('Informe quanto guardar na reserva, ou desligue o aporte automático.')
      return
    }
    setSaving(true)
    try {
      apply(await financeApi.configureAutoReserve(game.id, career.serverCareerId, {
        expectedOperationalWeek: Math.max(1, Number(career?.currentOperationalWeek || 1)),
        expectedPayrollMonth: game.id === 'ets2' ? Math.max(1, Number(career?.currentPayrollMonth || 1)) : null,
        enabled: form.enabled,
        amount,
      }))
      toast.success(form.enabled ? 'A reserva recebe esse valor a cada holerite.' : 'O aporte automático foi desligado.')
    } catch (error) {
      toast.error(error?.message || 'Tente de novo em instantes.', { title: 'O aporte não foi salvo' })
    } finally {
      setSaving(false)
    }
  }

  if (!form) return failed ? <section className="panel"><p className="form-hint">O aporte automático da reserva não carregou. Ele continua valendo como você deixou.</p></section> : null

  return (
    <section className="panel server-reserve-control">
      <CheckField
        label={`Guardar uma parte na reserva a cada ${game.id === 'ets2' ? 'mês' : 'semana'}`}
        checked={form.enabled}
        disabled={disabled || saving}
        onChange={(event) => update({ enabled: event.target.checked })}
      />
      {form.enabled && (
        <Field label="Quanto guardar">
          <MoneyInput aria-label="Valor do aporte automático" value={form.amount} disabled={disabled || saving} onChange={(amount) => update({ amount })} placeholder="0,00" />
        </Field>
      )}
      {dirty && <button className="button secondary" type="button" disabled={disabled || saving} onClick={save}>{saving ? 'Salvando…' : 'Salvar aporte'}</button>}
    </section>
  )
}
