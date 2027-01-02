import { useEffect, useState } from 'react'
import { subscribeBackendActivity } from '../lib/backendActivity.js'
import BackendLoadingRetryFallback from './BackendLoadingRetryFallback.jsx'
import { useAuth } from './auth/AuthProvider.jsx'

// Abrir a sessão lembrada bloqueia logo; uma ação comum só mostra a barra, a não ser que demore.
const SHOW_DELAY_MS = 700
const SLOW_ACTION_DELAY_MS = 6000
const MESSAGE_INTERVAL_MS = 2400

const LOADING_MESSAGES = [
  'Carregando os reservatórios de ar…',
  'Aquecendo o motor para pegar a estrada…',
  'Conferindo os pneus antes da saída…',
  'Ajustando os retrovisores…',
  'Engatando a carreta…',
  'Conferindo as luzes da carreta…',
  'Organizando os documentos da viagem…',
  'Calculando a melhor rota…',
  'Conferindo o peso da carga…',
  'Fechando as portas do baú…',
  'Ajustando a quinta roda…',
  'Conferindo o nível de combustível…',
  'Preparando o diário de bordo…',
  'Aguardando a liberação da carga…',
  'Posicionando o caminhão no pátio…',
  'Revisando a rota no GPS…',
  'Prendendo a carga para a viagem…',
  'Conferindo os freios da carreta…',
  'Fazendo a inspeção pré-viagem…',
  'Ajustando o banco do motorista…',
  'Ligando os faróis para a saída…',
  'Conferindo o manifesto da carga…',
  'Preparando a cabine para a estrada…',
  'Organizando as paradas da viagem…',
  'Conferindo os eixos da carreta…',
  'Ajustando a pressão dos pneus…',
  'Preparando a saída do terminal…',
  'Esperando o sinal verde no pátio…',
  'Fazendo a última checagem da carga…',
  'Tudo quase pronto para seguir viagem…',
]

function randomMessageIndex() {
  return Math.floor(Math.random() * LOADING_MESSAGES.length)
}

// Páginas que funcionam sem o servidor nunca são cobertas.
function needsServer() {
  const path = String(window.location.hash || '#/').replace(/^#/, '').split('?')[0] || '/'
  return !['/', '/login', '/register', '/verify-email', '/forgot-password', '/reset-password', '/pricing'].includes(path)
}

function LoadingAnimation() {
  return (
    <div className="backend-loading-stage" aria-hidden="true">
      <img className="backend-loading-gif" src={`${import.meta.env.BASE_URL}loading/truck-loading.gif`} alt="" draggable="false" />
    </div>
  )
}

export default function BackendLoadingOverlay() {
  const auth = useAuth()
  const [active, setActive] = useState(false)
  const [elapsed, setElapsed] = useState(false)
  const [onServerPage, setOnServerPage] = useState(needsServer)
  const [messageIndex, setMessageIndex] = useState(randomMessageIndex)
  const usesAccount = auth.isAuthenticated || auth.waitingForAccount
  const visible = active && elapsed && usesAccount && onServerPage

  useEffect(() => subscribeBackendActivity((count) => setActive(count > 0)), [])

  useEffect(() => {
    const onHashChange = () => setOnServerPage(needsServer())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    setElapsed(false)
    if (!active) return undefined
    const timer = window.setTimeout(() => {
      setMessageIndex(randomMessageIndex())
      setElapsed(true)
    }, auth.waitingForAccount ? SHOW_DELAY_MS : SLOW_ACTION_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [active, auth.waitingForAccount])

  useEffect(() => {
    if (!visible) return undefined
    const timer = window.setInterval(() => {
      setMessageIndex((current) => (current + 1) % LOADING_MESSAGES.length)
    }, MESSAGE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [visible])

  if (!visible) return active && usesAccount ? <div className="backend-progress" role="progressbar" aria-label="Falando com o servidor" /> : null

  return (
    <div className="backend-loading-overlay" role="status" aria-live="polite" aria-label="Carregando">
      <div className="backend-loading-card">
        <LoadingAnimation />
        <h2>Ligando o servidor</h2>
        <p key={messageIndex} className="backend-loading-message">{LOADING_MESSAGES[messageIndex]}</p>
        <small>Depois de um tempo parado, ele leva até 3 minutos para responder.</small>
        <BackendLoadingRetryFallback />
      </div>
    </div>
  )
}

export { LOADING_MESSAGES, MESSAGE_INTERVAL_MS, SHOW_DELAY_MS, SLOW_ACTION_DELAY_MS }
