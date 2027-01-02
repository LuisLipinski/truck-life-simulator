import { useState } from 'react'
import { formatMoney } from '../../config/games.js'
import { useConfirm } from '../ConfirmProvider.jsx'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import DataTable from '../ui/DataTable.jsx'
import { Field, Stat } from '../ui/Field.jsx'
import MoneyInput from '../ui/MoneyInput.jsx'
import Icon from '../ui/Icon.jsx'

const EMPTY = { type: '', amount: '', routeMode: 'manual', manualRoute: '', description: '', charge: 'balance' }

// Tela de ocorrências, igual para carreiras locais e da conta. Quem usa decide onde gravar:
// `onCreate` recebe a ocorrência validada e devolve false se ela não foi salva.
export default function IncidentsView({ types, rows, pending, trips, balance, busy, onCreate, onRemove }) {
  const game = useGame()
  const toast = useToast()
  const confirm = useConfirm()
  const money = (value) => formatMoney(value, game)
  const [form, setForm] = useState({ ...EMPTY, type: types[0][0] })
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const amount = Number(form.amount)
    if (!form.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Informe o que aconteceu e um valor maior que zero.')
      return
    }
    const nextBalance = Number(balance || 0) - amount
    if (form.charge === 'balance' && nextBalance < 0) {
      const accepted = await confirm({
        title: 'O saldo vai ficar negativo',
        message: `Você tem ${money(balance)}. Depois desta cobrança, o saldo fica em ${money(nextBalance)}. Se preferir, deixe para o próximo holerite.`,
        confirmLabel: 'Descontar mesmo assim',
        tone: 'warning',
      })
      if (!accepted) return
    }
    const trip = form.routeMode === 'manual' ? null : trips.find((item) => String(item.id) === form.routeMode)
    const saved = await onCreate({
      type: form.type,
      amount,
      trip,
      route: trip ? '' : form.manualRoute.trim(),
      description: form.description.trim(),
      charge: form.charge,
    })
    if (saved === false) return
    setForm({ ...EMPTY, type: types[0][0] })
    toast.success(form.charge === 'balance'
      ? `${money(amount)} saíram do saldo.`
      : `${money(amount)} vão sair do próximo holerite.`, { title: 'Ocorrência registrada' })
  }

  async function remove(row) {
    const accepted = await confirm({
      title: 'Excluir ocorrência pendente?',
      message: `“${row.description || row.type}”, de ${money(row.amount)}, não vai mais sair do holerite.`,
      confirmLabel: 'Excluir ocorrência',
      tone: 'danger',
    })
    if (accepted && (await onRemove(row)) !== false) toast.success('Ocorrência excluída.')
  }

  const columns = [
    { key: 'description', label: 'Ocorrência', className: 'main', render: (row) => <><strong>{row.description || '—'}</strong><small>{[row.type, row.route].filter(Boolean).join(', ')}</small></> },
    { key: 'week', label: 'Semana', render: (row) => row.week || '—' },
    { key: 'amount', label: 'Valor', className: 'number', render: (row) => money(row.amount) },
    { key: 'status', label: 'Situação', render: (row) => row.remaining > 0 ? <><span className="status pending">Pendente</span><small>{money(row.remaining)} no holerite</small></> : row.status },
    { key: 'actions', label: '', className: 'actions', render: (row) => row.removable && <button className="button quiet danger compact" type="button" disabled={busy} onClick={() => remove(row)}><Icon name="trash" />Excluir</button> },
  ]

  return (
    <>
      <div className="stat-row">
        <Stat label="Pendente" value={money(pending)} detail="Sai dos próximos holerites" />
        <Stat label="Ocorrências" value={rows.length} detail="Na carreira toda" />
      </div>

      <section className="panel">
        <header className="panel-heading"><h2>Registrar ocorrência</h2><p>Multa, acidente, pedágio ou outra cobrança do motorista.</p></header>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <div className="field-grid">
              <Field label="Tipo"><select value={form.type} onChange={set('type')}>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label={`Valor em ${game.currency}`}><MoneyInput value={form.amount} onChange={(amount) => setForm((current) => ({ ...current, amount }))} placeholder="0,00" required /></Field>
              <Field label="Quando cobrar">
                <select value={form.charge} onChange={set('charge')}>
                  <option value="balance">Descontar do saldo agora</option>
                  <option value="payslip">Descontar no próximo holerite</option>
                </select>
              </Field>
            </div>
            <Field label="O que aconteceu"><textarea rows="2" value={form.description} onChange={set('description')} placeholder="Ex.: excesso de velocidade perto de Bakersfield" required /></Field>
            <div className="field-grid">
              <Field label="Em qual viagem">
                <select value={form.routeMode} onChange={set('routeMode')}>
                  <option value="manual">Outra rota</option>
                  {trips.map((trip) => <option key={trip.id} value={String(trip.id)}>Semana {trip.week || 1}: {trip.origin} → {trip.destination}</option>)}
                </select>
              </Field>
              {form.routeMode === 'manual' && <Field label="Rota (opcional)"><input value={form.manualRoute} onChange={set('manualRoute')} placeholder={game.id === 'ats' ? 'Ex.: I-5, Los Angeles → Bakersfield' : 'Ex.: A2, Berlin → Hannover'} /></Field>}
            </div>
            <div className="button-row form-actions"><button className="button primary" type="submit">{busy ? 'Salvando…' : 'Registrar ocorrência'}</button></div>
          </fieldset>
        </form>
      </section>

      <section className="panel">
        <header className="panel-heading"><h2>Ocorrências registradas</h2></header>
        <DataTable label="Ocorrências registradas" columns={columns} rows={rows} rowKey={(row) => row.id} empty="Nenhuma multa ou acidente até aqui." />
      </section>
    </>
  )
}
