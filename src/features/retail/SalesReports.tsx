import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { errorMessage, type Branch, type Product } from './api';
import { DataTable } from './DataTable';
import { day, periodDays, periodRange, shiftDay, type Preset } from './reportPeriod';
import { buildSalesReport, loadSalesReport, type ProductSales, type ReportData } from './salesReportData';
import './sales-reports.css';

const money = (value: number) => value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const units = (value: number) => value.toLocaleString('es-AR', { maximumFractionDigits: 1 });
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')} h`;
const PAGE = 20;
const MAX_DAYS = 92;
type Order = 'units' | 'revenue' | 'profit';
const orders: Record<Order, (row: ProductSales) => number> = { units: row => row.units, revenue: row => row.revenue, profit: row => row.profit ?? -Infinity };

/** Más vendidos, ventas por hora y productos sin movimiento. Solo consulta: no usa IA ni modifica ventas. */
export function SalesReports({ storeId, branches, products, active }: { storeId: string; branches: Branch[]; products: Product[]; active: boolean }) {
  const [preset, setPreset] = useState<Preset>('last_30');
  const [custom, setCustom] = useState(() => ({ from: shiftDay(day(new Date()), -29), to: day(new Date()) }));
  const [branch, setBranch] = useState('');
  const [order, setOrder] = useState<Order>('units');
  const [topLimit, setTopLimit] = useState(PAGE);
  const [idleLimit, setIdleLimit] = useState(PAGE);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const { from, to } = periodRange(preset, custom);

  const load = useCallback(async () => {
    const current = ++request.current;
    const invalid = !from || !to || to < from ? 'Revisá las fechas: «Hasta» no puede ser anterior a «Desde».'
      : periodDays({ from, to }) > MAX_DAYS ? `Elegí un período de hasta ${MAX_DAYS} días.` : '';
    // Nunca se deja a la vista el resultado de otro período.
    setData(null); setError(invalid); setLoading(!invalid); setTopLimit(PAGE); setIdleLimit(PAGE);
    if (invalid) return;
    try {
      const loaded = await loadSalesReport(storeId, { from, to });
      if (current === request.current) setData(loaded);
    } catch (e) {
      if (current === request.current) setError(errorMessage(e));
    } finally { if (current === request.current) setLoading(false); }
  }, [storeId, from, to]);
  useEffect(() => { if (active) void load(); }, [active, load]);

  const report = useMemo(() => data && buildSalesReport(data, products, branch), [data, products, branch]);
  const top = useMemo(() => report ? [...report.top].sort((a, b) => orders[order](b) - orders[order](a) || b.revenue - a.revenue) : [], [report, order]);
  const used = report ? report.hours.filter(row => row.tickets > 0) : [];
  const hours = report && used.length ? report.hours.slice(used[0].hour, used[used.length - 1].hour + 1) : [];
  const peak = used.reduce((best, row) => !best || row.revenue > best.revenue ? row : best, used[0]);
  const idleValue = report ? report.idle.reduce((sum, row) => sum + (row.value ?? 0), 0) : 0;
  const idleUncosted = report ? report.idle.filter(row => row.value === null).length : 0;
  const sharedStock = !!branch && !products.some(product => product.branchStocks);

  return <div className="finance-tab sales-reports">
    <section className="retail-panel finance-panel">
      <div className="finance-panel-heading"><h2>Qué se vende</h2>
        <button type="button" className="secondary-button" disabled={loading || !active} onClick={() => void load()}><RefreshCw size={15} aria-hidden="true" /> Actualizar</button></div>
      <div className="sales-reports-filters">
        <label>Período<select value={preset} onChange={event => setPreset(event.target.value as Preset)}>
          <option value="today">Hoy</option><option value="week">Últimos 7 días</option><option value="last_30">Últimos 30 días</option><option value="month">Este mes</option><option value="last_month">Mes anterior</option><option value="custom">Elegir fechas</option>
        </select></label>
        {preset === 'custom' && <>
          <label>Desde<input type="date" value={custom.from} max={custom.to} onChange={event => setCustom(previous => ({ ...previous, from: event.target.value }))} /></label>
          <label>Hasta<input type="date" value={custom.to} min={custom.from} onChange={event => setCustom(previous => ({ ...previous, to: event.target.value }))} /></label>
        </>}
        {branches.length > 1 && <label>Sucursal<select value={branch} onChange={event => { setBranch(event.target.value); setTopLimit(PAGE); setIdleLimit(PAGE); }}><option value="">Todas</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      </div>
      {error && <p role="alert" className="error-banner">{error}</p>}
      {loading && <p role="status" className="finance-hint"><Loader2 size={15} className="spin" aria-hidden="true" /> Leyendo las ventas…</p>}
      {report && <p className="finance-hint">{report.tickets} {report.tickets === 1 ? 'venta' : 'ventas'} por {money(report.revenue)}. No cuenta lo anulado ni lo devuelto, ni las ventas sin sincronizar.</p>}
    </section>

    {report && <section className="retail-panel finance-panel" aria-labelledby="sales-reports-top">
      <div className="finance-panel-heading"><h3 id="sales-reports-top">Más vendidos</h3>
        {top.length > 1 && <label className="sales-reports-order">Ordenar por<select value={order} onChange={event => setOrder(event.target.value as Order)}><option value="units">Unidades</option><option value="revenue">Plata vendida</option><option value="profit">Ganancia</option></select></label>}</div>
      <DataTable label="Productos más vendidos" rows={top.slice(0, topLimit)} rowKey={row => row.key} empty="No hay ventas en este período." columns={[
        { id: 'name', label: 'Producto', cell: row => row.name },
        { id: 'units', label: 'Unidades', num: true, cell: row => units(row.units) },
        { id: 'revenue', label: 'Vendido', num: true, cell: row => money(row.revenue) },
        { id: 'profit', label: 'Ganancia', num: true, cell: row => row.profit === null ? <span className="sales-reports-muted">Falta costo</span> : money(row.profit) },
      ]} />
      {top.length > topLimit && <button type="button" className="secondary-button sales-reports-more" onClick={() => setTopLimit(limit => limit + PAGE)}>Ver más ({top.length - topLimit})</button>}
      {top.length > 0 && <p className="finance-hint">La ganancia usa el costo guardado en cada ticket, sin restar gastos.</p>}
    </section>}

    {report && <section className="retail-panel finance-panel" aria-labelledby="sales-reports-hours">
      <h3 id="sales-reports-hours">Ventas por hora</h3>
      {!hours.length ? <p className="finance-hint">No hay ventas en este período.</p> : <>
        <p className="finance-hint">Se vende más de <strong>{hourLabel(peak.hour)} a {hourLabel((peak.hour + 1) % 24)}</strong>. Suma todos los días del período.</p>
        <ol className="sales-reports-hours">{hours.map(row => <li key={row.hour} className={row === peak ? 'is-peak' : undefined}>
          <span>{hourLabel(row.hour)}</span>
          <span className="sales-reports-track" aria-hidden="true"><span style={{ width: `${peak.revenue > 0 ? Math.max(0, row.revenue) / peak.revenue * 100 : 0}%` }} /></span>
          <strong>{money(row.revenue)}</strong>
          <small>{row.tickets} {row.tickets === 1 ? 'venta' : 'ventas'}</small>
        </li>)}</ol>
      </>}
    </section>}

    {report && <section className="retail-panel finance-panel" aria-labelledby="sales-reports-idle">
      <h3 id="sales-reports-idle">Productos sin movimiento</h3>
      <p className="finance-hint">{report.idle.length
        ? <>{report.idle.length} {report.idle.length === 1 ? 'producto tiene' : 'productos tienen'} stock y no se {report.idle.length === 1 ? 'vendió' : 'vendieron'} en el período{idleValue > 0 && <>: <strong>{money(idleValue)}</strong> parados, a precio de costo</>}.{idleUncosted > 0 && ` ${idleUncosted} sin costo cargado no ${idleUncosted === 1 ? 'suma' : 'suman'}.`} Puede incluir productos recién cargados.</>
        : 'No hay productos con stock que hayan quedado sin venderse en el período.'}{sharedStock && ' El stock es el de todo el comercio.'}</p>
      {report.idle.length > 0 && <DataTable label="Productos sin movimiento" rows={report.idle.slice(0, idleLimit)} rowKey={row => row.id} columns={[
        { id: 'name', label: 'Producto', cell: row => <>{row.name}{row.supply && <small>Insumo</small>}</> },
        { id: 'stock', label: 'Stock', num: true, cell: row => units(row.stock) },
        { id: 'value', label: 'Plata parada', num: true, cell: row => row.value === null ? <span className="sales-reports-muted">Falta costo</span> : money(row.value) },
        { id: 'restocked', label: 'Última reposición', num: true, cell: row => row.restockedAt ? new Date(row.restockedAt).toLocaleDateString('es-AR') : '—' },
      ]} />}
      {report.idle.length > idleLimit && <button type="button" className="secondary-button sales-reports-more" onClick={() => setIdleLimit(limit => limit + PAGE)}>Ver más ({report.idle.length - idleLimit})</button>}
    </section>}
  </div>;
}
