import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { expiryText } from './productExpiry';
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, ClipboardList, UserRound } from 'lucide-react';

export interface HomeAction { id: string; label: string; hint: string; icon: LucideIcon; onClick: () => void; main?: boolean }

/** Centavos solo cuando los hay. */
const importe = (value: number) => value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });
const pesos = (value: number) => value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

/** Ventas de los últimos 7 días: una sola serie, con el valor al pasar el mouse o al tocar. */
function WeekSales({ days }: { days: { label: string; day: string; total: number }[] }) {
  const top = Math.max(...days.map(day => day.total));
  if (!top) return null;
  return <section className="home-week" aria-label="Ventas de los últimos 7 días">
    <h2>Ventas de la semana</h2>
    <ol className="home-week-bars">
      {days.map(day => <li key={day.day} title={`${day.label}: ${pesos(day.total)}`}>
        <small>{day.total === top ? pesos(day.total) : '\u00a0'}</small>
        <span className="home-week-track"><span className="home-week-bar" style={{ height: `${Math.max(day.total ? 4 : 0, day.total / top * 100)}%` }} /></span>
        <small>{day.label}</small>
        <span className="sr-only">{pesos(day.total)}</span>
      </li>)}
    </ol>
  </section>;
}

/** Primera pantalla: cómo está el comercio y un botón grande por cada tarea diaria. */
export function HomeTab({ place, cashOpen, sold, week, lowStock, remitos, actions, disabled, onLowStock, onRemitos, debtors = [], onCustomers, expiring = [], onExpiring, sponsored }: {
  place: string; cashOpen: boolean; sold: { total: number; tickets: number } | null; week: { label: string; day: string; total: number }[]; lowStock: string[]; remitos: number;
  actions: HomeAction[]; disabled: boolean; onLowStock?: () => void; onRemitos?: () => void;
  debtors?: { id: string; name: string; balance: number }[]; onCustomers?: () => void;
  /** Vencidos o por vencer con stock, del más urgente al menos urgente. */
  expiring?: { product: { id: string; name: string }; days: number }[]; onExpiring?: () => void;
  /** Publicidad al final, después de lo que hay que resolver. */
  sponsored?: ReactNode;
}) {
  const owed = debtors.reduce((sum, debtor) => sum + debtor.balance, 0);
  const expired = expiring.filter(item => item.days < 0).length;
  const soon = expiring.length - expired;
  const expiryTitle = [expired ? `${expired} ${expired === 1 ? 'producto vencido' : 'productos vencidos'}` : '',
    soon ? `${soon}${expired ? '' : soon === 1 ? ' producto' : ' productos'} por vencer` : ''].filter(Boolean).join(' y ');
  const allGood = !lowStock.length && !remitos && !expiring.length;
  return <div className="home-tab">
    <section className={`home-status ${cashOpen ? 'is-open' : ''}`} aria-label="Estado del comercio">
      <div><small>{place}</small><strong>{cashOpen ? 'La caja está abierta' : 'La caja está cerrada'}</strong></div>
      {sold && <div className="home-sold"><small>Vendido hoy</small><strong>{importe(sold.total)}</strong><small>{sold.tickets} {sold.tickets === 1 ? 'venta' : 'ventas'}</small></div>}
    </section>

    <div className="home-actions">
      {actions.map(({ id, label, hint, icon: Icon, onClick, main }) => <button key={id} type="button" className={`home-action ${main ? 'is-main' : ''}`} disabled={disabled} onClick={onClick}>
        <span className="home-action-icon"><Icon size={main ? 28 : 22} aria-hidden="true" /></span>
        <span className="home-action-text"><strong>{label}</strong><small>{hint}</small></span>
        {main && <ChevronRight size={24} aria-hidden="true" />}
      </button>)}
    </div>

    <div className="home-detail">
    <section className="home-alerts" aria-label="Avisos">
      {allGood && <p className="home-alert is-good"><CheckCircle2 size={20} aria-hidden="true" /><span><strong>Todo en orden</strong><small>No hay nada para resolver ahora.</small></span></p>}
      {expiring.length > 0 && <button type="button" className={`home-alert ${expired ? 'is-danger' : 'is-warning'}`} disabled={disabled || !onExpiring} onClick={onExpiring}>
        <CalendarClock size={20} aria-hidden="true" />
        <span><strong>{expiryTitle}</strong><small>{expiring.slice(0, 3).map(({ product, days }) => `${product.name}: ${expiryText(days).toLowerCase()}`).join(' · ')}{expiring.length > 3 ? ` y ${expiring.length - 3} más` : ''}</small></span>
        {onExpiring && <ChevronRight size={18} aria-hidden="true" />}
      </button>}
      {lowStock.length > 0 && <button type="button" className="home-alert is-warning" disabled={disabled || !onLowStock} onClick={onLowStock}>
        <AlertTriangle size={20} aria-hidden="true" />
        <span><strong>{lowStock.length === 1 ? 'Queda poco de 1 producto' : `Queda poco de ${lowStock.length} productos`}</strong><small>{lowStock.slice(0, 3).join(', ')}{lowStock.length > 3 ? '…' : ''}</small></span>
        {onLowStock && <ChevronRight size={18} aria-hidden="true" />}
      </button>}
      {remitos > 0 && <button type="button" className="home-alert" disabled={disabled || !onRemitos} onClick={onRemitos}>
        <ClipboardList size={20} aria-hidden="true" />
        <span><strong>{remitos === 1 ? '1 remito para revisar' : `${remitos} remitos para revisar`}</strong><small>Mercadería cargada que espera tu aprobación.</small></span>
        {onRemitos && <ChevronRight size={18} aria-hidden="true" />}
      </button>}
      {debtors.length > 0 && <button type="button" className="home-alert" disabled={disabled || !onCustomers} onClick={onCustomers}>
        <UserRound size={20} aria-hidden="true" />
        <span><strong>Clientes que me deben: {pesos(owed)}</strong><small>{[...debtors].sort((a, b) => b.balance - a.balance).slice(0, 3).map(debtor => `${debtor.name} ${pesos(debtor.balance)}`).join(' · ')}{debtors.length > 3 ? ` y ${debtors.length - 3} más` : ''}</small></span>
        {onCustomers && <ChevronRight size={18} aria-hidden="true" />}
      </button>}
    </section>
    {week.length > 0 && <WeekSales days={week} />}
    </div>
    {sponsored}
  </div>;
}
