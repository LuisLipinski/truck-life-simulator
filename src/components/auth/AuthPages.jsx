import { useState } from 'react'
import { ApiProblemError, authApi } from '../../lib/authApi.js'
import SlowServerNote from '../ui/SlowServerNote.jsx'
import { useAuth } from './AuthProvider.jsx'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VERIFICATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

function HashLink({ to, className = '', children }) {
  return <a className={className} href={`#${to}`}>{children}</a>
}

function AuthLayout({ title, description, children }) {
  return (
    <main className="page-shell auth-shell">
      <HashLink className="back-link" to="/">← Início</HashLink>
      <section className="panel auth-panel">
        <header className="panel-heading"><h1>{title}</h1><p>{description}</p></header>
        {children}
      </section>
    </main>
  )
}

function Feedback({ feedback }) {
  if (!feedback) return null
  return (
    <div className={`note ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
      <strong>{feedback.title}</strong>
      <p>{feedback.message}</p>
    </div>
  )
}

function PasswordField({ id, label, value, onChange, autoComplete, help, disabled = false }) {
  const [visible, setVisible] = useState(false)
  const helpId = help ? `${id}-help` : undefined
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          aria-describedby={helpId}
          minLength="12"
          maxLength="128"
          required
          disabled={disabled}
        />
        <button type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`} disabled={disabled}>
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      {help && <small id={helpId}>{help}</small>}
    </div>
  )
}

function retryText(error) {
  const seconds = Number(error.retryAfter || 0)
  if (!seconds) return 'Aguarde um pouco e tente novamente.'
  if (seconds < 60) return `Tente novamente em aproximadamente ${seconds} segundos.`
  const minutes = Math.ceil(seconds / 60)
  return `Tente novamente em aproximadamente ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`
}

export function authErrorFeedback(error, action) {
  const problem = error instanceof ApiProblemError ? error : new ApiProblemError('', { code: 'UNKNOWN' })
  if (problem.code === 'API_UNAVAILABLE' || problem.status === 0 || problem.status >= 500) {
    return {
      type: 'error',
      title: 'Serviço temporariamente indisponível',
      message: 'O servidor não respondeu. Seus dados digitados foram mantidos; tente de novo em instantes.',
    }
  }
  if (problem.status === 429) {
    return { type: 'error', title: 'Muitas tentativas', message: retryText(problem) }
  }
  if (problem.code === 'EMAIL_NOT_VERIFIED') {
    return { type: 'error', title: 'E-mail ainda não verificado', message: 'Confirme seu e-mail ou solicite uma nova mensagem de verificação.' }
  }
  if (problem.code === 'ACCOUNT_LOCKED' || problem.code === 'ACCOUNT_DISABLED') {
    return { type: 'error', title: 'Conta indisponível', message: 'Esta conta não pode iniciar uma sessão no momento.' }
  }
  if (problem.code === 'EMAIL_VERIFICATION_TOKEN_EXPIRED') {
    return { type: 'error', title: 'Código expirado', message: 'Solicite uma nova mensagem de verificação para continuar.' }
  }
  if (problem.code === 'EMAIL_VERIFICATION_TOKEN_INVALID') {
    return { type: 'error', title: 'Código inválido', message: 'Confira o link recebido ou solicite uma nova mensagem.' }
  }
  if (action === 'login' && (problem.status === 401 || problem.code === 'INVALID_CREDENTIALS')) {
    return { type: 'error', title: 'Não foi possível entrar', message: 'E-mail ou senha inválidos.' }
  }
  if ((action === 'forgot-password' || action === 'reset-password') && (problem.status === 404 || problem.status === 405)) {
    return { type: 'error', title: 'Recuperação de senha indisponível', message: 'Ainda não dá para criar outra senha por aqui. Se você lembrar a atual, entre e troque em Minha conta.' }
  }
  if (problem.status === 400 || problem.code === 'VALIDATION_FAILED') {
    return { type: 'error', title: 'Revise os dados', message: 'Um ou mais campos não foram aceitos. Confira as informações e tente novamente.' }
  }
  return { type: 'error', title: 'Não foi possível concluir', message: 'Tente novamente. Se o problema continuar, aguarde alguns instantes.' }
}

function validateEmail(email) {
  return EMAIL_PATTERN.test(String(email || '').trim())
}

function validatePassword(password, confirmation) {
  if (password.length < 12 || password.length > 128) return 'A senha deve ter entre 12 e 128 caracteres.'
  if (confirmation !== undefined && password !== confirmation) return 'As senhas digitadas não são iguais.'
  return null
}

function safeReturnTo(value) {
  const target = String(value || '').trim()
  if (!target.startsWith('/') || target.startsWith('//')) return null
  if (target === '/login' || target === '/register' || target === '/forgot-password' || target === '/reset-password') return null
  return target
}

export function LoginPage({ params }) {
  const auth = useAuth()
  const registered = params?.get('registered') === '1'
  const [email, setEmail] = useState(params?.get('email') || '')
  const [password, setPassword] = useState('')
  const [feedback, setFeedback] = useState(() => registered ? {
    type: 'success',
    title: 'Conta criada',
    message: 'Entre com o e-mail e a senha que você acabou de cadastrar.',
  } : null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setFeedback(null)
    if (!validateEmail(email) || !password) {
      setFeedback({ type: 'error', title: 'Revise os dados', message: 'Informe um e-mail válido e sua senha.' })
      return
    }
    setSubmitting(true)
    try {
      await auth.login({ email: email.trim(), password })
      setPassword('')
      const destination = safeReturnTo(params?.get('returnTo')) || '/'
      window.location.hash = `#${destination}`
    } catch (error) {
      setFeedback(authErrorFeedback(error, 'login'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Entrar" description="Suas carreiras da conta abrem em qualquer aparelho.">
      <Feedback feedback={feedback} />
      <form className="stack-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="login-email">E-mail</label>
          <input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" inputMode="email" maxLength="320" required disabled={submitting} placeholder="voce@exemplo.com" />
        </div>
        <PasswordField id="login-password" label="Senha" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" disabled={submitting} />
        <div className="form-hint"><HashLink to="/forgot-password">Esqueci minha senha</HashLink></div>
        <button className="button primary" type="submit" disabled={submitting}>{submitting ? 'Entrando…' : 'Entrar'}</button>
        <SlowServerNote active={submitting} />
      </form>
      {feedback?.title === 'E-mail ainda não verificado' && <HashLink className="auth-inline-cta" to={`/verify-email?email=${encodeURIComponent(email.trim())}`}>Verificar ou reenviar e-mail</HashLink>}
      <p className="auth-switch">Ainda não tem conta? <HashLink to="/register">Criar conta</HashLink></p>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const auth = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [alreadyRegistered, setAlreadyRegistered] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Por segurança, a API responde igual para e-mail novo ou repetido. Entrar logo em seguida mostra qual dos dois foi.
  async function enterNewAccount(cleanEmail) {
    try {
      await auth.login({ email: cleanEmail, password })
      window.location.hash = '#/'
    } catch (error) {
      if (error?.code === 'EMAIL_NOT_VERIFIED') {
        window.location.hash = `#/verify-email?email=${encodeURIComponent(cleanEmail)}`
      } else if (error?.code === 'INVALID_CREDENTIALS' || error?.status === 401) {
        setAlreadyRegistered(true)
        setFeedback({ type: 'error', title: 'Este e-mail já tem conta', message: 'A senha digitada é diferente da que está cadastrada. Entre com a senha antiga ou use outro e-mail.' })
      } else {
        window.location.hash = `#/login?registered=1&email=${encodeURIComponent(cleanEmail)}`
      }
    }
  }

  async function submit(event) {
    event.preventDefault()
    setFeedback(null)
    setAlreadyRegistered(false)
    const cleanName = displayName.trim()
    const cleanEmail = email.trim()
    if (cleanName.length < 2 || cleanName.length > 120 || !validateEmail(email)) {
      setFeedback({ type: 'error', title: 'Revise os dados', message: 'Informe um nome com pelo menos 2 letras e um e-mail válido.' })
      return
    }
    const passwordError = validatePassword(password, confirmation)
    if (passwordError) {
      setFeedback({ type: 'error', title: 'Revise a senha', message: passwordError })
      return
    }
    setSubmitting(true)
    try {
      await authApi.register({ displayName: cleanName, email: cleanEmail, password })
      await enterNewAccount(cleanEmail)
    } catch (error) {
      setFeedback(authErrorFeedback(error, 'register'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Criar conta" description="É grátis. As carreiras ficam salvas no servidor, e as deste navegador podem ir junto depois.">
      <Feedback feedback={feedback} />
      <form className="stack-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="register-name">Como quer ser chamado</label>
          <input id="register-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" minLength="2" maxLength="120" required disabled={submitting} placeholder="Ex.: Rafael Silva" />
        </div>
        <div className="field">
          <label htmlFor="register-email">E-mail</label>
          <input id="register-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" inputMode="email" maxLength="320" required disabled={submitting} placeholder="voce@exemplo.com" />
        </div>
        <PasswordField id="register-password" label="Senha" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" disabled={submitting} help="No mínimo 12 caracteres. Uma frase com espaços funciona bem." />
        <PasswordField id="register-confirmation" label="Confirmar senha" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" disabled={submitting} />
        <button className="button primary" type="submit" disabled={submitting}>{submitting ? 'Criando conta…' : 'Criar conta'}</button>
        <SlowServerNote active={submitting} />
      </form>
      {alreadyRegistered && <HashLink className="button secondary" to={`/login?email=${encodeURIComponent(email.trim())}`}>Entrar com este e-mail</HashLink>}
      <p className="auth-switch">Já tem conta? <HashLink to="/login">Entrar</HashLink></p>
    </AuthLayout>
  )
}

export function VerifyEmailPage({ params }) {
  const linkToken = params?.get('token') || ''
  const [token, setToken] = useState(linkToken)
  const [email, setEmail] = useState(params?.get('email') || '')
  const [feedback, setFeedback] = useState(null)
  const [resendFeedback, setResendFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)

  async function verify(event) {
    event.preventDefault()
    setFeedback(null)
    if (!VERIFICATION_TOKEN_PATTERN.test(token.trim())) {
      setFeedback({ type: 'error', title: 'Código incompleto', message: 'Abra novamente o link recebido ou cole o código de verificação completo.' })
      return
    }
    setSubmitting(true)
    try {
      await authApi.verifyEmail(token.trim())
      setToken('')
      setFeedback({ type: 'success', title: 'E-mail verificado', message: 'Sua conta está pronta. Já dá para entrar.' })
    } catch (error) {
      setFeedback(authErrorFeedback(error, 'verify-email'))
    } finally {
      setSubmitting(false)
    }
  }

  async function resend(event) {
    event.preventDefault()
    setResendFeedback(null)
    if (!validateEmail(email)) {
      setResendFeedback({ type: 'error', title: 'E-mail inválido', message: 'Informe o e-mail usado no cadastro.' })
      return
    }
    setResending(true)
    try {
      await authApi.resendVerification(email.trim())
      setResendFeedback({ type: 'success', title: 'Solicitação recebida', message: 'Se houver uma conta aguardando verificação, uma nova mensagem será enviada.' })
    } catch (error) {
      setResendFeedback(authErrorFeedback(error, 'resend-verification'))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout title="Confirmar o e-mail" description="Abra o link que enviamos para você. Ele funciona uma vez só.">
      <Feedback feedback={feedback} />
      <form className="stack-form" onSubmit={verify} noValidate>
        {linkToken ? (
          <p>O código já veio pelo link. Falta só confirmar.</p>
        ) : (
          <div className="field">
            <label htmlFor="verification-token">Código de verificação</label>
            <input id="verification-token" type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" minLength="43" maxLength="43" required disabled={submitting} />
          </div>
        )}
        <button className="button primary" type="submit" disabled={submitting}>{submitting ? 'Verificando…' : 'Verificar e-mail'}</button>
      </form>
      {feedback?.type === 'success' && <HashLink className="button primary" to="/login">Entrar na conta</HashLink>}

      <h2>Não recebeu a mensagem?</h2>
      <Feedback feedback={resendFeedback} />
      <form className="stack-form auth-secondary-form" onSubmit={resend} noValidate>
        <div className="field">
          <label htmlFor="resend-email">E-mail do cadastro</label>
          <input id="resend-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" inputMode="email" maxLength="320" required disabled={resending} placeholder="voce@exemplo.com" />
        </div>
        <button className="button secondary" type="submit" disabled={resending}>{resending ? 'Solicitando…' : 'Reenviar verificação'}</button>
      </form>
      <p className="auth-switch"><HashLink to="/login">Voltar para o login</HashLink></p>
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setFeedback(null)
    if (!validateEmail(email)) {
      setFeedback({ type: 'error', title: 'E-mail inválido', message: 'Informe um e-mail válido para continuar.' })
      return
    }
    setSubmitting(true)
    try {
      await authApi.forgotPassword(email.trim())
      setFeedback({ type: 'success', title: 'Solicitação recebida', message: 'Se o e-mail estiver vinculado a uma conta, enviaremos as instruções para criar uma nova senha.' })
    } catch (error) {
      setFeedback(authErrorFeedback(error, 'forgot-password'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Esqueceu sua senha?" description="Enviamos um link para você criar outra.">
      <Feedback feedback={feedback} />
      <form className="stack-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="forgot-email">E-mail</label>
          <input id="forgot-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" inputMode="email" maxLength="320" required disabled={submitting} placeholder="voce@exemplo.com" />
        </div>
        <button className="button primary" type="submit" disabled={submitting}>{submitting ? 'Enviando…' : 'Enviar instruções'}</button>
      </form>
      <p className="auth-switch"><HashLink to="/login">Voltar para o login</HashLink></p>
    </AuthLayout>
  )
}

export function ResetPasswordPage({ params }) {
  const linkToken = params?.get('token') || ''
  const [token, setToken] = useState(linkToken)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setFeedback(null)
    if (!token.trim() || token.trim().length > 512) {
      setFeedback({ type: 'error', title: 'Código inválido', message: 'Abra novamente o link de recuperação recebido por e-mail.' })
      return
    }
    const passwordError = validatePassword(password, confirmation)
    if (passwordError) {
      setFeedback({ type: 'error', title: 'Revise a senha', message: passwordError })
      return
    }
    setSubmitting(true)
    try {
      await authApi.resetPassword(token.trim(), password)
      setToken('')
      setPassword('')
      setConfirmation('')
      setFeedback({ type: 'success', title: 'Senha redefinida', message: 'Entre com a nova senha.' })
    } catch (error) {
      setFeedback(authErrorFeedback(error, 'reset-password'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Criar nova senha" description="Os outros aparelhos conectados vão precisar entrar de novo.">
      <Feedback feedback={feedback} />
      <form className="stack-form" onSubmit={submit} noValidate>
        {!linkToken && (
          <div className="field">
            <label htmlFor="reset-token">Código de recuperação</label>
            <input id="reset-token" type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" maxLength="512" required disabled={submitting} />
          </div>
        )}
        <PasswordField id="reset-password" label="Nova senha" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" disabled={submitting} help="Use entre 12 e 128 caracteres." />
        <PasswordField id="reset-confirmation" label="Confirmar nova senha" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" disabled={submitting} />
        <button className="button primary" type="submit" disabled={submitting}>{submitting ? 'Redefinindo…' : 'Redefinir senha'}</button>
      </form>
      {feedback?.type === 'success' && <HashLink className="button primary" to="/login">Entrar com a nova senha</HashLink>}
      <p className="auth-switch"><HashLink to="/login">Voltar para o login</HashLink></p>
    </AuthLayout>
  )
}

export default function PublicAuthPage({ path, params }) {
  if (path === '/login') return <LoginPage params={params} />
  if (path === '/register') return <RegisterPage />
  if (path === '/verify-email') return <VerifyEmailPage params={params} />
  if (path === '/forgot-password') return <ForgotPasswordPage />
  if (path === '/reset-password') return <ResetPasswordPage params={params} />
  return null
}

export const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
])
