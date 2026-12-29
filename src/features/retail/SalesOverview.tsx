import { Fragment, useEffect, useState } from 'react';
import type { KioscoSale } from '../../types/kiosco';
import { retail, errorMessage, type Branch, type Register, type Shift, type SalesLedger, type Product, type Store } from './api';
import type { Run } from './Management';
import { salesCsv } from './pricing';
import { summarizeMargins } from './marginAnalytics';
import { MarginSummary } from './MarginSummary';
import { SaleLedgerControl } from './SaleLedgerControl';
import { BillingStatusBadge } from './BillingStatus';
import { SaleReceptorPicker } from './SaleReceptorPicker';
import { retrySaleBilling } from '../../services/billingService';
import { SaleReturn, SaleReturnBadge, saleNet } from './SaleReturn';

const money = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function SalesOverview({ storeId, store, branches, registers, shifts, ledgers, products = [], revision, run, busy, onTicket, onSaleMoved, canManage = true, canAttachInvoice = canManage, canMoveSale, canRefund = false, refundShift }: { storeId: string; store?: Store; branches: Branch[]; registers: Register[]; shifts: Shift[]; ledgers: SalesLedger[]; products?: Product[]; revision: number; run: Run; busy: boolean; onTicket: (s: KioscoSale) => void; onSaleMoved?: (s: KioscoSale) => void; canManage?: boolean; canAttachInvoice?: boolean; canMoveSale?: (s: KioscoSale) => boolean; canRefund?: boolean; refundShift?: string }) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [period, setPeriod] = useState({ from: today(), to: today() });
  const [branch, setBranch] = useState('');
  const [ledger, setLedger] = useState('');
  const [invoice, setInvoice] = useState('');
  const [billingFilter, setBillingFilter] = useState('');
  const [rows, setRows] = useState<KioscoSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(50);
  useEffect(() => {
    let active = true; setLoading(true); setError(''); setRows([]); setLimit(50);
    const end = new Date(`${period.to}T00:00:00-03:00`); end.setTime(end.getTime() + 86400000);
    retail.reportSales(storeId, new Date(`${period.from}T00:00:00-03:00`).toISOString(), end.toISOString())
      .then(data => { if (active) setRows(data); })
      .catch(e => { if (active) setError(errorMessage(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [storeId, period, revision]);
  const visible = rows.filter(s =>
    (!branch || s.branchId === branch) &&
    (!ledger || s.ledgerId === ledger) &&
    (!invoice || (invoice === 'yes') === !!s.invoiceReference) &&
    (!billingFilter || (billingFilter === 'pending'
      ? (s.billingStatus === 'pending' || s.billingStatus === 'retry')
      : (s.billingStatus || 'none') === billingFilter))
  );
  const authorizedSales = rows.filter(s => s.billingStatus === 'authorized');
  const pendingSales = rows.filter(s => s.billingStatus === 'pending' || s.billingStatus === 'retry');
  const errorSales = rows.filter(s => s.billingStatus === 'error');
  const hasFiscalActivity = store?.billing_enabled || authorizedSales.length > 0 || pendingSales.length > 0 || errorSales.length > 0;
  const exportAll = () => {
    const url = URL.createObjectURL(new Blob([salesCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `ventas-${canManage ? 'completas' : 'disponibles'}-${period.from}-${period.to}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="retail-panel sales-overview"><h2>{canManage ? 'Resumen del comercio' : 'Ventas disponibles'}</h2>
    <p>{canManage ? 'Consultá todas las sucursales y los registros de ventas. El archivo incluye todas las operaciones del período, con su estado de comprobante.' : 'Consultá las ventas que tus permisos y asignaciones permiten ver, incluida tu actividad propia. El archivo incluye esas ventas del período; no representa necesariamente todo el comercio.'}</p>
    <form className="business-controls" onSubmit={e => { e.preventDefault(); if (from <= to) setPeriod({ from, to }); }}>
      <label>Desde<input type="date" required value={from} max={to} onChange={e => setFrom(e.target.value)} /></label>
      <label>Hasta<input type="date" required value={to} min={from} onChange={e => setTo(e.target.value)} /></label>
      <button className="secondary-button" disabled={loading || busy}>Consultar</button>
      <button type="button" className="secondary-button" disabled={loading || !!error || !rows.length || busy} onClick={exportAll}>{canManage ? 'Exportar período completo (CSV)' : 'Exportar ventas disponibles (CSV)'}</button>
    </form>
    <p>Período consultado: {period.from} al {period.to} · Hora de Argentina.</p>
    {loading ? <p role="status">Cargando todas las ventas del período…</p> : error ? <p role="alert">{error}</p> : <>
      <div className="cash-metrics">
        <div><small>{canManage ? 'Total del comercio' : 'Total de ventas disponibles'}</small><strong>{money(rows.reduce((n, s) => n + saleNet(s), 0))}</strong></div>
        {hasFiscalActivity && (
          <div>
            <small>Facturado con CAE (ARCA)</small>
            <strong style={{ color: '#15803d' }}>
              {money(authorizedSales.reduce((n, s) => n + s.total, 0))}
              <span style={{ fontSize: '12px', fontWeight: 'normal', color: 'var(--tone-muted)', marginLeft: '6px' }}>
                ({authorizedSales.length} {authorizedSales.length === 1 ? 'cbte' : 'cbtes'})
              </span>
            </strong>
          </div>
        )}
        {hasFiscalActivity && (pendingSales.length > 0 || errorSales.length > 0) && (
          <div>
            <small>Pendientes / Errores ARCA</small>
            <strong style={{ color: errorSales.length > 0 ? '#b91c1c' : '#d97706' }}>
              {pendingSales.length > 0 && `${pendingSales.length} pend.`}
              {pendingSales.length > 0 && errorSales.length > 0 && ' · '}
              {errorSales.length > 0 && `${errorSales.length} con error`}
            </strong>
          </div>
        )}
        <div><small>Con comprobante asociado</small><strong>{money(rows.filter(s => s.invoiceReference).reduce((n, s) => n + saleNet(s), 0))}</strong></div>
        <div><small>Sin comprobante asociado</small><strong>{money(rows.filter(s => !s.invoiceReference).reduce((n, s) => n + saleNet(s), 0))}</strong></div>
      </div>
      <MarginSummary summary={summarizeMargins(rows, products)} />
      <div className="table-scroll"><table className="stack-table"><thead><tr><th>Sucursal</th><th>Cajas activas</th><th>Cajas abiertas</th><th>Ventas del período</th></tr></thead><tbody>{branches.map(b => <Fragment key={b.id}><tr><td>{b.name}</td><td data-label="Cajas activas">{registers.filter(r => r.branch_id === b.id && r.active).length}</td><td data-label="Cajas abiertas">{shifts.filter(s => !s.closed_at && registers.some(r => r.id === s.register_id && r.branch_id === b.id)).length}</td><td data-label="Ventas del período">{money(rows.filter(s => s.branchId === b.id).reduce((n, s) => n + s.total, 0))}</td></tr><tr><td colSpan={3}>Ventas excluyendo bajo margen · {b.name}</td><td data-label="Total">{money(summarizeMargins(rows.filter(s => s.branchId === b.id), products).standard.revenue)}</td></tr></Fragment>)}</tbody></table></div>
      {shifts.some(s => s.closed_at) && (
        <details className="retail-details" style={{ marginTop: '20px', marginBottom: '20px' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, padding: '10px 0', fontSize: '15px' }}>
            🔒 Cierres de caja y diferencias ({shifts.filter(s => s.closed_at).length} cierres)
          </summary>
          <div style={{ marginTop: '12px' }}>
            <p style={{ fontSize: '13px', color: 'var(--tone-muted)' }}>
              Registro exclusivo de administración: Comparativa de arqueos a ciegas declarados por cajeros contra el efectivo teórico esperado por el sistema.
            </p>
            <div className="table-scroll">
              <table className="stack-table">
                <thead>
                  <tr>
                    <th>Fecha de cierre</th>
                    <th>Sucursal / Caja</th>
                    <th>Efectivo esperado</th>
                    <th>Efectivo declarado</th>
                    <th>Diferencia</th>
                    <th>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {shifts
                    .filter(s => s.closed_at)
                    .map(s => {
                      const reg = registers.find(r => r.id === s.register_id);
                      const br = branches.find(b => b.id === reg?.branch_id);
                      const diff = Number(s.counted_cash ?? 0) - Number(s.expected_cash ?? 0);
                      return (
                        <tr key={s.id}>
                          <td>{new Date(s.closed_at!).toLocaleString('es-AR')}</td>
                          <td data-label="Sucursal / caja">
                            {br?.name || 'Sucursal'} <small>{reg?.name || 'Caja'}</small>
                          </td>
                          <td data-label="Esperado">{money(s.expected_cash || 0)}</td>
                          <td data-label="Declarado">{money(s.counted_cash || 0)}</td>
                          <td data-label="Diferencia">
                            {diff === 0 ? (
                              <span className="diff-badge-exact">$0</span>
                            ) : diff > 0 ? (
                              <span className="diff-badge-surplus">+{money(diff)}</span>
                            ) : (
                              <span className="diff-badge-deficit">{money(diff)}</span>
                            )}
                          </td>
                          <td data-label="Resultado">
                            {diff === 0 ? (
                              <strong style={{ color: '#15803d', fontSize: '12px' }}>Exacto</strong>
                            ) : diff > 0 ? (
                              <strong style={{ color: '#1d4ed8', fontSize: '12px' }}>Sobrante</strong>
                            ) : (
                              <strong style={{ color: '#b91c1c', fontSize: '12px' }}>Faltante</strong>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      )}
      <div className="business-controls">
        <label>Sucursal del informe<select value={branch} onChange={e => { setBranch(e.target.value); setLimit(50); }}><option value="">Todas las sucursales</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label>Registro del informe<select value={ledger} onChange={e => { setLedger(e.target.value); setLimit(50); }}><option value="">Todos los registros</option>{ledgers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label>Comprobante<select value={invoice} onChange={e => { setInvoice(e.target.value); setLimit(50); }}><option value="">Todos los estados</option><option value="yes">Con comprobante asociado</option><option value="no">Sin comprobante asociado</option></select></label>
        {hasFiscalActivity && (
          <label>Facturación ARCA<select value={billingFilter} onChange={e => { setBillingFilter(e.target.value); setLimit(50); }}>
            <option value="">Todos los estados fiscales</option>
            <option value="authorized">Autorizadas con CAE</option>
            <option value="pending">Pendientes de CAE</option>
            <option value="error">Con error en ARCA</option>
            <option value="none">Sin comprobante fiscal (No fiscal)</option>
          </select></label>
        )}
      </div>
      {canManage && errorSales.length > 0 && store && (
        <div style={{ margin: '12px 0', padding: '10px 14px', background: 'rgba(220, 38, 38, 0.08)', borderRadius: '8px', border: '1px solid rgba(220, 38, 38, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: '13px', color: '#b91c1c' }}>
            <strong>⚠️ Hay {errorSales.length} {errorSales.length === 1 ? 'venta' : 'ventas'} con error de autorización en ARCA.</strong>
          </div>
          <button
            className="secondary-button"
            disabled={busy}
            onClick={async () => {
              await run(async () => {
                let successCount = 0;
                for (const saleToRetry of errorSales) {
                  try {
                    const res = await retrySaleBilling(store, saleToRetry);
                    if (res.billingStatus === 'authorized') {
                      setRows(prev => prev.map(r => r.id === saleToRetry.id ? { ...r, ...res } : r));
                      successCount++;
                    }
                  } catch {
                    // Sigue con la siguiente venta
                  }
                }
                if (successCount === 0) {
                  throw new Error('No se pudo autorizar ninguna venta en ARCA. Verificá la conexión y el servicio de ARCA.');
                }
              }, 'Reintento completado.');
            }}
          >
            Reintentar facturación de ventas con error ({errorSales.length})
          </button>
        </div>
      )}
      <p>{visible.length} ventas en la consulta · {money(visible.reduce((n, s) => n + saleNet(s), 0))}</p>
      <div className="table-scroll"><table className="stack-table"><thead><tr><th>Venta</th><th>Sucursal / caja</th><th>Lista / registro</th><th>Total</th><th>Comprobante externo</th></tr></thead><tbody>
        {visible.slice(0, limit).map(s => <tr key={s.id}>
          <td>
            <button className="text-button" onClick={() => onTicket(s)}>{s.ticketNumber}</button>
            <small>{s.date} {s.timestamp}</small>
            <SaleReturnBadge sale={s} />
            <BillingStatusBadge
              sale={s}
              puntoVenta={store?.punto_venta_afip || 1}
              disabled={busy}
              onRetry={canManage && store ? async (saleToRetry) => {
                await run(async () => {
                  const res = await retrySaleBilling(store, saleToRetry);
                  if (res.billingStatus === 'authorized') {
                    setRows(prev => prev.map(r => r.id === saleToRetry.id ? { ...r, ...res } : r));
                  } else {
                    throw new Error(res.billingError || 'Error al procesar comprobante en ARCA');
                  }
                }, 'Comprobante fiscal autorizado en ARCA.');
              } : undefined}
            />
            {canManage && store && <SaleReceptorPicker store={store} sale={s} run={run} busy={busy}
              onBilled={res => setRows(prev => prev.map(r => r.id === s.id ? { ...r, ...res } : r))} />}
          </td>
          <td data-label="Sucursal / caja">{s.branchName}<small>{s.registerName}</small></td>
          <td data-label="Lista / registro">{s.priceListName}<SaleLedgerControl storeId={storeId} sale={s} ledgers={ledgers} disabled={busy} showHistory={canManage || !!canMoveSale?.(s)} canMove={canMoveSale ? canMoveSale(s) : canManage}
            onMoved={saved => {
              setRows(previous => previous.map(sale => sale.id === saved.id ? { ...sale, ledgerId: saved.ledgerId, ledgerName: saved.ledgerName } : sale));
              onSaleMoved?.(saved);
            }} /></td>
          <td data-label="Total">{money(saleNet(s))}{!!s.returnedTotal && <small className="sale-amount-original">{money(s.total)}</small>}
            <SaleReturn storeId={storeId} sale={s} shiftId={refundShift} canRefund={canRefund} run={run} busy={busy}
              onReturned={saved => setRows(previous => previous.map(row => row.id === saved.id ? { ...row, returnedTotal: saved.returnedTotal, returnStatus: saved.returnStatus } : row))} /></td>
          <td data-label="Comprobante externo">{s.invoiceReference || (canAttachInvoice ? <details><summary>Sin comprobante · Asociar</summary><form className="retail-form" onSubmit={e => { e.preventDefault(); const reference = String(new FormData(e.currentTarget).get('reference')); void run(() => retail.attachInvoice(s.id, reference), 'Comprobante asociado'); }}><label>Referencia del comprobante ya emitido<input name="reference" required maxLength={120} placeholder="Tipo, punto de venta y número" /></label><p>Se guarda la referencia y quién la asoció. Esta acción no emite ni valida una factura.</p><button className="secondary-button" disabled={busy}>Asociar comprobante</button></form></details> : 'Sin comprobante asociado')}</td>
        </tr>)}
        {!visible.length && <tr><td colSpan={5}>No hay ventas para esta consulta.</td></tr>}
      </tbody></table></div>
      {visible.length > limit && <button className="secondary-button" onClick={() => setLimit(n => n + 50)}>Ver más ventas</button>}
    </>}
  </section>;
}
