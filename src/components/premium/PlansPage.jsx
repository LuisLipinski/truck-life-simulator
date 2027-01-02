import { useAuth } from '../auth/AuthProvider.jsx'
import AppLink from '../ui/AppLink.jsx'
import LoadState from '../ui/LoadState.jsx'
import { useEntitlements } from './EntitlementProvider.jsx'

const FEATURES = [
  ['MAX_ATS_CAREERS', 'Carreiras ATS na conta'],
  ['MAX_ETS2_CAREERS', 'Carreiras ETS2 na conta'],
  ['ADVANCED_CHARTS', 'Gráficos'],
  ['FULL_HISTORY', 'Histórico completo'],
  ['BATCH_EXPORT', 'Exportar várias carreiras de uma vez'],
  ['XLSX_EXPORT', 'Exportar para Excel'],
]

function featureValue(code, feature) {
  if (!feature?.enabled) return 'Não incluído'
  if (code.startsWith('MAX_')) return feature.limit == null ? 'Ilimitadas' : String(feature.limit)
  return 'Incluído'
}

function planPrice(plan) {
  if (plan.code === 'FREE') return 'Grátis'
  if (plan.priceCents == null) return 'Preço ainda não definido'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: plan.currency || 'BRL' }).format(Number(plan.priceCents) / 100)
}

export default function PlansPage() {
  const auth = useAuth()
  const entitlements = useEntitlements()
  const currentPlan = auth.isAuthenticated ? entitlements.entitlements?.plan : 'GUEST'

  if (entitlements.status === 'ready' && entitlements.premiumRestrictionsEnabled === false) return null

  return (
    <main className="page-shell">
      <AppLink className="back-link" to="/">← Início</AppLink>
      <header className="page-heading">
        <h1>Planos</h1>
        <p>A carreira inteira é grátis: viagens, promoções, holerites, contas, empréstimos e financiamentos. O Premium aumenta os limites e traz gráficos e exportações.</p>
      </header>

      {entitlements.plans.length === 0 && entitlements.status !== 'ready' && (
        <LoadState loading={entitlements.status === 'loading'} loadingText="Carregando planos…" title="Os planos não carregaram" error={entitlements.error} onRetry={() => entitlements.refresh()} />
      )}

      {entitlements.plans.length > 0 && (
        <section className="card-grid premium-plan-grid" aria-label="Comparação de planos">
          {entitlements.plans.map((plan) => (
            <article className="panel premium-plan-card" key={plan.code}>
              <header className="panel-heading with-action">
                <div><h2>{plan.name}</h2><p>{planPrice(plan)}</p></div>
                {auth.isAuthenticated && currentPlan === plan.code && <span className="status done">Seu plano</span>}
              </header>
              <dl className="lines">
                {FEATURES.map(([code, label]) => <div key={code}><dt>{label}</dt><dd className={plan.features?.[code]?.enabled ? undefined : 'muted'}>{featureValue(code, plan.features?.[code])}</dd></div>)}
              </dl>
              {plan.code === 'PREMIUM' && <p className="form-hint">Ainda não dá para assinar.</p>}
            </article>
          ))}
        </section>
      )}

      <p className="form-hint">Se um Premium terminar, nenhuma carreira é apagada: só a criação de novas espera até você voltar ao limite.</p>
    </main>
  )
}
