import { useState } from 'react'
import { ApiProblemError, authApi } from '../../lib/authApi.js'
import AppLink from '../ui/AppLink.jsx'
import { Field } from '../ui/Field.jsx'
import { useAuth } from './AuthProvider.jsx'
import CareerMigrationPanel from './CareerMigrationPanel.jsx'

const PASSWORD_MIN_LENGTH = 12
const PASSWORD_MAX_LENGTH = 128
const EMPTY_PASSWORDS = { currentPassword: '', newPassword: '', confirmation: '' }

function formatDay(value) {
  const date = new Date(value)
  return !value || Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(date)
}

function validPasswordLength(value) {
  const length = Array.from(value).length
  return length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH
}

function passwordErrorMessage(error) {
  if (error instanceof ApiProblemError && error.code === 'CURRENT_PASSWORD_INVALID') return 'A senha atual está incorreta.'
  if (error instanceof ApiProblemError && error.code === 'VALIDATION_FAILED') return 'Confira os campos. As senhas têm entre 12 e 128 caracteres.'
  return 'O servidor não concluiu o pedido. Tente de novo em instantes.'
}

function PasswordForm() {
  const [passwords, setPasswords] = useState(EMPTY_PASSWORDS)
  const [feedback, setFeedback] = useState(null)
  const [saving, setSaving] = useState(false)

  const field = (key, id, label, autoComplete, hint) => (
    <Field label={label} hint={hint}>
      <input
        id={id}
        type="password"
        autoComplete={autoComplete}
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        value={passwords[key]}
        onChange={(event) => { setPasswords((current) => ({ ...current, [key]: event.target.value })); setFeedback(null) }}
        disabled={saving}
        required
      />
    </Field>
  )

  async function submit(event) {
    event.preventDefault()
    const problem = !validPasswordLength(passwords.currentPassword)
      ? 'A senha atual deve ter entre 12 e 128 caracteres.'
      : !validPasswordLength(passwords.newPassword)
        ? 'A nova senha deve ter entre 12 e 128 caracteres.'
        : passwords.newPassword !== passwords.confirmation
          ? 'A confirmação precisa ser igual à nova senha.'
          : null
    if (problem) {
      setFeedback({ type: 'error', message: problem })
      return
    }
    setSaving(true)
    try {
      await authApi.changePassword(passwords.currentPassword, passwords.newPassword)
      setPasswords(EMPTY_PASSWORDS)
      setFeedback({ type: 'success', message: 'Senha alterada. Você continua conectado aqui; da próxima vez, entre com a nova.' })
    } catch (error) {
      setFeedback({ type: 'error', message: passwordErrorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="panel disclosure account-security-panel">
      <summary>Trocar a senha</summary>
      <form className="disclosure-body stack-form account-security-form" onSubmit={submit} noValidate>
        {field('currentPassword', 'account-current-password', 'Senha atual', 'current-password')}
        {field('newPassword', 'account-new-password', 'Nova senha', 'new-password', 'No mínimo 12 caracteres.')}
        {field('confirmation', 'account-confirm-password', 'Repita a nova senha', 'new-password')}
        {feedback && <p className={`note ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
        <button className="button primary" type="submit" disabled={saving}>{saving ? 'Alterando…' : 'Alterar senha'}</button>
      </form>
    </details>
  )
}

export default function AccountPage() {
  const auth = useAuth()
  const [signingOut, setSigningOut] = useState(false)
  const [logoutFailed, setLogoutFailed] = useState(false)
  const since = formatDay(auth.user?.createdAt)

  async function signOut() {
    setSigningOut(true)
    setLogoutFailed(false)
    try {
      await auth.logout()
      window.location.hash = '#/'
    } catch {
      setLogoutFailed(true)
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <main className="page-shell narrow-shell">
      <AppLink className="back-link" to="/">← Início</AppLink>
      <header className="page-heading"><h1>Minha conta</h1></header>

      <section className="panel account-details-panel">
        <header className="panel-heading with-action">
          <div><h2>{auth.user?.displayName || 'Motorista'}</h2><p>{auth.user?.email}{since && `. Conta criada em ${since}`}</p></div>
          <button className="button secondary" type="button" onClick={signOut} disabled={signingOut}>{signingOut ? 'Saindo…' : 'Sair da conta'}</button>
        </header>
        {logoutFailed && <p className="note error" role="alert">Você saiu neste aparelho, mas o servidor não confirmou. Se outra pessoa usa este computador, entre e saia de novo mais tarde.</p>}
      </section>

      <CareerMigrationPanel userId={auth.user?.id} />
      <PasswordForm />
    </main>
  )
}
