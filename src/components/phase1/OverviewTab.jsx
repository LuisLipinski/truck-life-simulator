import { useState } from 'react'
import { averageRating, CDL_SPONSORSHIP, isDelivery } from '../../config/courier.js'
import { formatDistance, formatMoney } from '../../config/games.js'
import { exportCareerCSV, exportCareerExcel } from '../../lib/csv.js'
import { currentWeekMiles, currentWeekTrips, getPromotionStatus, monthlyExpenseTotal, payrollWeeks, pendingIncidentTotal } from '../../lib/phase1.js'
import { fetchServerGameplay } from '../../lib/serverGameplay.js'
import { useGame } from '../GameContext.jsx'
import { useToast } from '../ToastProvider.jsx'
import PremiumGate from '../premium/PremiumGate.jsx'
import AppLink from '../ui/AppLink.jsx'
import Icon from '../ui/Icon.jsx'

function courierNextStep({ state, game }) {
  const trips = currentWeekTrips(state).length
  const deliveries = (state.trips || []).filter(isDelivery)
  const canPay = Number(state.balance || 0) >= game.cdlPrice
  const sponsored = deliveries.length >= CDL_SPONSORSHIP.deliveries && averageRating(deliveries) >= CDL_SPONSORSHIP.rating
  if (trips === 0 && (canPay || sponsored)) {
    return {
      title: 'Você já pode tirar a CDL',
      text: canPay ? `Seu saldo cobre o curso de ${formatMoney(game.cdlPrice, game)}. Depois dele, você vira caminhoneiro.` : 'Com as suas entregas e a sua nota, uma transportadora paga o curso.',
      action: 'Ver a CDL', tab: 'qualifications', highlight: true,
      secondary: { action: 'Registrar entrega', tab: 'progress' },
    }
  }
  if (trips === 0) return { title: `A semana ${state.currentWeek} ainda não tem entregas`, text: 'Dirija no ATS e registre a entrega aqui.', action: 'Registrar entrega', tab: 'progress' }
  return {
    title: `${trips} ${trips === 1 ? 'entrega' : 'entregas'} na semana ${state.currentWeek}`,
    text: `${formatDistance(currentWeekMiles(state), game)} rodados. Terminou a semana? Feche para receber.`,
    action: 'Registrar outra entrega',
    tab: 'progress',
    secondary: { action: 'Fechar a semana', tab: 'payslip' },
  }
}

// A primeira situação que vale é o próximo passo da pessoa.
function nextStep({ career, state, game, phase1Ended }) {
  if (game.courier) return courierNextStep({ state, game })
  const monthly = game.payrollPeriod === 'monthly'
  const trips = currentWeekTrips(state).length
  const promotion = getPromotionStatus(state, game)
  const closedWeeks = monthly ? payrollWeeks(state, game).length : 0
  if (phase1Ended) {
    return {
      title: 'Sua fase como empregado terminou',
      text: trips > 0 ? 'Falta fechar o último holerite com as viagens já registradas.' : 'O caminhão já é seu. A carreira continua na Fase 2.',
      ...(trips > 0 ? { action: 'Fechar o último holerite', tab: 'payslip' } : { action: 'Abrir a Fase 2', to: `${game.routes.phase2}?career=${encodeURIComponent(career.id)}` }),
    }
  }
  if (promotion.ready) return { title: promotion.title, text: `Conclua ${game.promotionModules[promotion.nextLevel - 2]} na Driving Academy e pague ${formatMoney(game.promotionCosts[promotion.nextLevel - 2], game)}.`, action: 'Ver a promoção', tab: 'qualifications', highlight: true }
  if (monthly && closedWeeks >= game.maxWeeksPerPayroll) return { title: 'O mês está completo', text: `${closedWeeks} semanas encerradas. Gere o holerite para receber o salário.`, action: 'Gerar holerite', tab: 'payslip' }
  if (trips === 0) return { title: `A semana ${state.currentWeek} ainda não tem viagens`, text: `Dirija no ${game.shortName} e registre a viagem aqui.`, action: 'Registrar viagem', tab: 'progress' }
  return {
    title: `${trips} ${trips === 1 ? 'viagem' : 'viagens'} na semana ${state.currentWeek}`,
    text: `${formatDistance(currentWeekMiles(state), game)} rodados. Terminou a semana? ${monthly ? 'Encerre para abrir a próxima.' : 'Feche o holerite para receber.'}`,
    action: 'Registrar outra viagem',
    tab: 'progress',
    secondary: { action: monthly ? 'Encerrar a semana' : 'Fechar holerite', tab: 'payslip' },
  }
}

function ProfileRow({ label, children, editLabel, onEdit, actionLabel }) {
  return (
    <div className="profile-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
      {onEdit && actionLabel && <button className="button secondary compact" type="button" onClick={onEdit}>{actionLabel}</button>}
      {onEdit && !actionLabel && <button className="icon-button" type="button" aria-label={editLabel} title={editLabel} onClick={onEdit}><Icon name="edit" /></button>}
    </div>
  )
}

function BackupPanel({ career, state }) {
  const game = useGame()
  const toast = useToast()
  const [exporting, setExporting] = useState(false)

  async function exportAs(format) {
    setExporting(true)
    try {
      let complete = state
      if (career.serverBacked) {
        const gameplay = await fetchServerGameplay(game, career)
        if (!gameplay.complete) throw new Error('Parte dos dados não chegou do servidor. Tente de novo em instantes.')
        complete = gameplay.apply(state)
      }
      if (format === 'csv') exportCareerCSV(career, complete, game.id)
      else exportCareerExcel(career, complete, format, game.id)
    } catch (error) {
      toast.error(error.message, { title: 'A carreira não foi exportada' })
    } finally {
      setExporting(false)
    }
  }

  return (
    <details className="panel disclosure">
      <summary>Exportar esta carreira <small>cópia em arquivo, com viagens, holerites e contas</small></summary>
      <div className="disclosure-body">
        <p>{career.serverBacked
          ? 'A carreira já fica salva na sua conta. O arquivo serve como cópia: ao importar, ele vira uma carreira separada neste navegador.'
          : 'A carreira existe só neste navegador. Guarde uma cópia para não perder tudo se limpar os dados dele. Para trazer de volta, use Importar carreira na lista.'}</p>
        <div className="button-row">
          <button className="button secondary compact" type="button" disabled={exporting} onClick={() => exportAs('csv')}>{exporting ? 'Exportando…' : 'Exportar CSV'}</button>
          <PremiumGate feature="XLSX_EXPORT" variant="control">
            <button className="button secondary compact" type="button" disabled={exporting} onClick={() => exportAs('xlsx')}>Exportar XLSX</button>
          </PremiumGate>
          <PremiumGate feature="XLSX_EXPORT" variant="control">
            <button className="button secondary compact" type="button" disabled={exporting} onClick={() => exportAs('xls')}>Exportar XLS</button>
          </PremiumGate>
        </div>
      </div>
    </details>
  )
}

export default function OverviewTab({ career, state, phase1Ended, onOpenTab, onEdit }) {
  const game = useGame()
  const monthly = game.payrollPeriod === 'monthly'
  const step = nextStep({ career, state, game, phase1Ended })
  const pendingIncidents = pendingIncidentTotal(state)
  const closedWeeks = monthly ? payrollWeeks(state, game).length : 0

  return (
    <>
      <section className={`panel next-step${step.highlight ? ' highlight' : ''}`} aria-label="Próximo passo" data-tour="next-step">
        <div><h2>{step.title}</h2><p>{step.text}</p></div>
        <div className="button-row">
          {step.to
            ? <AppLink className="button primary" to={step.to}>{step.action}</AppLink>
            : <button className="button primary" type="button" onClick={() => onOpenTab(step.tab)}>{step.action}</button>}
          {step.secondary && <button className="button secondary" type="button" onClick={() => onOpenTab(step.secondary.tab)}>{step.secondary.action}</button>}
        </div>
      </section>

      <section className="shortcut-grid" aria-label="Situação da carreira">
        <button className="panel shortcut" type="button" onClick={() => onOpenTab('finances')}>
          <span>Contas do mês</span><strong>{formatMoney(monthlyExpenseTotal(state), game)}</strong><small>Ver saldo e contas</small>
        </button>
        <button className="panel shortcut" type="button" onClick={() => onOpenTab('payslip')}>
          <span>{monthly ? `Mês ${state.currentPayrollMonth}` : `${career.selfEmployed ? 'Fechamento' : 'Holerite'} da semana ${state.currentWeek}`}</span>
          <strong>{monthly ? `${closedWeeks} de ${game.minWeeksPerPayroll} semanas` : currentWeekTrips(state).length > 0 ? 'Pronto para conferir' : game.courier ? 'Sem entregas ainda' : 'Sem viagens ainda'}</strong>
          <small>Ver holerite</small>
        </button>
        <button className="panel shortcut" type="button" onClick={() => onOpenTab('incidents')}>
          <span>Ocorrências pendentes</span><strong>{formatMoney(pendingIncidents, game)}</strong><small>{pendingIncidents > 0 ? 'Saem do próximo holerite' : 'Nada a descontar'}</small>
        </button>
      </section>

      <section className="panel profile-panel" data-tour="career-profile">
        <header className="panel-heading"><h2>Perfil</h2></header>
        <dl>
          <ProfileRow label="Motorista" editLabel="Editar nome do motorista" onEdit={() => onEdit('driver')}>{career.driverName}</ProfileRow>
          {career.selfEmployed
            ? <ProfileRow label="Empresa" actionLabel="Entrar em uma" onEdit={() => onEdit('hire')}>Nenhuma<small>Por conta própria</small></ProfileRow>
            : <ProfileRow label="Empresa" editLabel="Editar empresa" onEdit={phase1Ended ? null : () => onEdit('employer')}>{career.company || 'Não informada'}{Number(career.cdlSponsorshipDebt || 0) > 0 && !phase1Ended && <small>Pagou sua CDL. Se sair antes do Nível 2, você devolve {formatMoney(career.cdlSponsorshipDebt, game)}</small>}</ProfileRow>}
          {game.courier && !career.selfEmployed && <ProfileRow label="Carro do trabalho" editLabel="Editar carro" onEdit={() => onEdit('vehicle')}>{career.defaultTruckMake ? `${career.defaultTruckMake} ${career.defaultTruckModel}` : 'O que vier no trabalho'}<small>{career.defaultTruckMake ? 'Fixo, cedido pela empresa' : 'Da empresa'}</small></ProfileRow>}
          {game.courier && (state.ownCar
            ? <ProfileRow label="Seu carro">{state.ownCar.make} {state.ownCar.model}<small>Para entregas por conta própria</small></ProfileRow>
            : <ProfileRow label="Seu carro" actionLabel="Comprar" onEdit={() => onOpenTab('financing')}>Ainda não tem<small>Serve para trabalhar por conta própria</small></ProfileRow>)}
          <ProfileRow label="Base" editLabel="Editar base" onEdit={() => onEdit('base')}>{career.city || 'Não informada'}<small>{game.cityMarketLabel}</small></ProfileRow>
          <ProfileRow label={game.id === 'ets2' ? 'País-sede' : 'Estado-sede'}>{game.id === 'ets2' ? `${game.countryFlag} ${game.countryName}` : `${game.stateName} (${game.stateCode})`}<small>Define impostos e salário de referência</small></ProfileRow>
          <ProfileRow label="Moeda">{game.currency}{game.currency !== game.baseCurrency && <small>Regras calculadas em {game.baseCurrency}</small>}</ProfileRow>
          <ProfileRow label="Biografia" editLabel="Editar biografia" onEdit={() => onEdit('biography')}>{career.bio || career.biography || 'Ainda sem biografia'}</ProfileRow>
        </dl>
      </section>

      {!game.courier && <BackupPanel career={career} state={state} />}
    </>
  )
}
