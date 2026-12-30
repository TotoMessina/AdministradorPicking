import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Calculator, Save } from 'lucide-react';
import { NumberInput } from '../../components/NumberInput';
import { askConfirm } from '../../components/ConfirmHost';
import { randomUUID } from '../../utils/uuid';
import { normalizeSupplierText } from '../../services/supplierMappingService';
import type { Product, Store, Supplier } from './api';
import type { Run } from './managementTypes';
import { incomingUnits, planPurchase, type BudgetLine, type BudgetPlan, type LeftOut } from './purchaseBudget';
import { purchaseOrders, supplierGroup, type PurchaseOrder, type Velocity } from './purchaseOrderApi';

const money = (value: number) => value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });
const amount = (value: number) => value.toLocaleString('es-AR', { maximumFractionDigits: 1 });
const plural = (count: number, one: string, many: string) => `${count.toLocaleString('es-AR')} ${count === 1 ? one : many}`;
const lasts = (units: number, dailySales: number) => { const days = Math.floor(units / dailySales); return days < 1 ? 'menos de un día' : plural(days, 'día', 'días'); };

function why(line: BudgetLine) {
  const have = line.stock + line.incoming;
  if (have <= 0) return 'No queda y se vende';
  return line.tier === 0 ? `Se está por acabar: alcanza para ${lasts(have, line.dailySales)}` : `Alcanza para ${lasts(have, line.dailySales)}`;
}
function whyNot({ reason, units, cost, days }: LeftOut) {
  if (reason === 'budget') return `No entró en el presupuesto: ${(units || 0).toLocaleString('es-AR')} u. (${money(cost || 0)})`;
  if (reason === 'no_cost') return 'Falta cargar el costo';
  if (reason === 'no_price') return 'Falta cargar el precio de venta';
  if (reason === 'no_margin') return 'Se vende al costo o por menos: revisá el precio';
  return `Un bulto de ${units} (${money(cost || 0)}) te duraría ${days} días`;
}

/** Los datos con los que se armó: los números no cambian solos mientras se revisa. */
interface Built { plan: BudgetPlan; budget: number; key: string; coverDays: number }

/** Compra con presupuesto: reparte la plata según ventas, stock y costos, y la guarda como un pedido por proveedor. */
export function BudgetPurchase({ store, branchId, branchName, products, suppliers, supplierOptions, velocity, orders, salesDays, coverDays, run, disabled, onSaved }: {
  store: Store; branchId: string; branchName: string; products: Product[]; suppliers: Supplier[]; supplierOptions: { key: string; name: string }[];
  velocity: Velocity[]; orders: PurchaseOrder[]; salesDays: number; coverDays: number; run: Run; disabled: boolean; onSaved: () => Promise<void>;
}) {
  const [budget, setBudget] = useState('');
  const [excluded, setExcluded] = useState<string[]>([]);
  const [countIncoming, setCountIncoming] = useState(true);
  const [built, setBuilt] = useState<Built | null>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [supplierName, setSupplierName] = useState('');
  const [error, setError] = useState('');
  // Reintentar un guardado repite el mismo pedido, no crea otro ni suma dos veces.
  const requests = useRef(new Map<string, { signature: string; id: string; order: Parameters<typeof purchaseOrders.save>[2] }>());
  const openOrders = orders.filter(order => order.branch_id === branchId && ['draft', 'sent'].includes(order.status));
  const key = JSON.stringify([budget, branchId, salesDays, coverDays, excluded, countIncoming]);
  const options = [...supplierOptions, { key: '', name: 'Productos sin proveedor' }];

  const build = (event: FormEvent) => {
    event.preventDefault();
    setError(''); setQuantities({}); requests.current.clear();
    setBuilt({ key, budget: Number(budget), coverDays, plan: planPurchase({
      products, velocity, branchId, salesDays, coverDays, budget: Number(budget),
      incoming: countIncoming ? incomingUnits(orders, branchId) : new Map(), includes: supplier => !excluded.includes(supplier),
    }) });
  };
  const groups = useMemo(() => {
    const found = new Map<string, { key: string; name: string; supplier: Supplier | null; lines: BudgetLine[] }>();
    for (const line of built?.plan.lines || []) {
      const supplier = normalizeSupplierText(line.product.supplier || '');
      const group = found.get(supplier) || { ...(supplier ? supplierGroup(supplier, line.product.supplier!.trim(), suppliers) : { key: '', name: 'Sin proveedor', supplier: null }), lines: [] };
      group.lines.push(line); found.set(supplier, group);
    }
    return [...found.values()].sort((a, b) => (a.key ? 0 : 1) - (b.key ? 0 : 1) || a.name.localeCompare(b.name, 'es'));
  }, [built, suppliers]);
  const qtyOf = (line: BudgetLine) => Math.max(0, Math.round(Number(quantities[line.product.id] ?? line.qty) || 0));
  const costOf = (lines: BudgetLine[]) => lines.reduce((sum, line) => sum + qtyOf(line) * line.cost, 0);
  const lines = built?.plan.lines || [];
  const total = costOf(lines);
  const left = (built?.budget || 0) - total;
  const profit = lines.reduce((sum, line) => sum + (line.product.sellable === false ? 0 : qtyOf(line) * (line.product.price - line.cost)), 0);
  const stale = !!built && built.key !== key;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const pending = groups.map(group => {
      const name = group.key ? group.name : supplierName.trim();
      const target = group.key ? group : supplierGroup(normalizeSupplierText(name), name, suppliers);
      return { groupKey: group.key, name: target.name, supplier: target.supplier, lines: group.lines.map(line => ({ product_id: line.product.id, qty: qtyOf(line), suggested: line.qty })).filter(line => line.qty > 0) };
    }).filter(group => group.lines.length);
    if (!pending.length) { setError('Poné al menos una cantidad para guardar el pedido.'); return; }
    // El nombre escrito puede ser el de un proveedor que ya está en la compra: va todo en el mismo pedido.
    const merged = new Map<string, typeof pending[number]>();
    for (const group of pending) {
      const id = normalizeSupplierText(group.name);
      const same = merged.get(id);
      merged.set(id, same ? { ...same, lines: [...same.lines, ...group.lines] } : group);
    }
    const work = [...merged].map(([id, group]) => ({ id, ...group, draft: openOrders.find(order => order.status === 'draft' && normalizeSupplierText(order.supplier_name) === id) }));
    const joined = work.filter(group => group.draft && !requests.current.has(group.id)).map(group => group.name);
    if (joined.length && !await askConfirm(`Ya hay un pedido guardado sin enviar a ${joined.join(', ')}. ¿Sumarle estas cantidades?`)) return;
    setError('');
    const saved: string[] = [];
    const ok = await run(async () => {
      for (const group of work) {
        const signature = JSON.stringify(group.lines);
        let request = requests.current.get(group.id);
        if (!request || request.signature !== signature) {
          const quantitiesById = new Map((group.draft?.lines || []).map(line => [line.product_id, { product_id: line.product_id, qty: line.qty, suggested: line.suggested ?? undefined }]));
          for (const line of group.lines) { const before = quantitiesById.get(line.product_id); quantitiesById.set(line.product_id, { ...line, qty: line.qty + (before?.qty || 0) }); }
          request = { signature, id: group.draft?.id || randomUUID(), order: { supplier_id: group.supplier?.id || null, supplier_name: group.name, branch_id: branchId, notes: group.draft?.notes || '', lines: [...quantitiesById.values()] } };
          requests.current.set(group.id, request);
        }
        await purchaseOrders.save(store.id, request.id, request.order);
        saved.push(group.id);
      }
    }, work.length === 1 ? 'Pedido guardado' : `${work.length} pedidos guardados`);
    if (ok) { setBuilt(null); setQuantities({}); setSupplierName(''); requests.current.clear(); }
    else if (saved.length) {
      // Lo que ya se guardó sale de la compra; queda solo lo que falta.
      setBuilt(current => current && { ...current, plan: { ...current.plan, lines: current.plan.lines.filter(line => !saved.includes(normalizeSupplierText(line.product.supplier?.trim() || supplierName))) } });
      setError('Una parte se guardó y está en Pedidos guardados. Acá quedó lo que falta guardar.');
    }
    if (ok || saved.length) await onSaved();
  };

  return <div className="budget-purchase">
    <form className="budget-purchase-form" onSubmit={build}>
      <label>¿Cuánta plata tenés para comprar?<NumberInput required min={1} step={1} value={budget} disabled={disabled} placeholder="Ej.: 300.000" onValueChange={setBudget} /></label>
      <button type="submit" className="primary-button" disabled={disabled}><Calculator size={16} /> {built ? 'Volver a armar' : 'Armar compra'}</button>
      <details><summary>{excluded.length ? `Proveedores: ${options.length - excluded.length} de ${options.length}` : 'Proveedores: todos'}</summary>
        <fieldset disabled={disabled}><legend>¿A quiénes les podés comprar ahora?</legend>
          {options.map(option => <label key={option.key || 'none'}><input type="checkbox" checked={!excluded.includes(option.key)}
            onChange={event => setExcluded(previous => event.target.checked ? previous.filter(item => item !== option.key) : [...previous, option.key])} /> {option.name}</label>)}
        </fieldset></details>
      {openOrders.length > 0 && <label className="budget-purchase-check"><input type="checkbox" checked={countIncoming} disabled={disabled} onChange={event => setCountIncoming(event.target.checked)} />
        <span>Contar como si ya hubiera llegado lo de {plural(openOrders.length, 'pedido abierto', 'pedidos abiertos')}</span></label>}
    </form>
    <small className="purchase-orders-help">Primero lo que se está por acabar; después, lo que más ganancia deja por peso para cubrir {plural(coverDays, 'día', 'días')}. Usa el último costo cargado: confirmá los precios antes de comprar.</small>
    {stale && <p role="status" className="budget-purchase-note">Cambiaste los datos. Tocá «Volver a armar» para actualizar la compra.</p>}
    {error && <p role="alert" className="error-banner">{error}</p>}

    {built && !lines.length && <p className="purchase-orders-empty">{!built.plan.withSales ? `No hay ventas de estos productos en ${branchName} en los últimos ${plural(salesDays, 'día', 'días')}. Sin ventas no se puede recomendar qué comprar.`
      : built.plan.leftOut.some(item => item.reason === 'budget') ? 'El presupuesto no alcanza para ningún bulto de lo que hace falta.'
        : built.plan.leftOut.length ? 'No hay nada para recomendar. Mirá abajo lo que quedó afuera.' : `Ya tenés stock para ${plural(built.coverDays, 'día', 'días')}. No hace falta comprar.`}</p>}
    {built && lines.length > 0 && <form onSubmit={event => void save(event)} className="budget-purchase-result">
      <dl className="budget-purchase-totals" aria-live="polite">
        <div><dt>Comprás</dt><dd>{money(total)}</dd></div>
        <div className={left < -0.005 ? 'is-over' : undefined}><dt>{left < -0.005 ? 'Te pasás por' : 'Te sobran'}</dt><dd>{money(Math.abs(left) < 0.005 ? 0 : Math.abs(left))}</dd></div>
        <div><dt>Ganancia si vendés todo</dt><dd>{money(profit)}</dd></div>
        <div><dt>Para cubrir {plural(built.coverDays, 'día', 'días')}</dt><dd>{money(built.plan.needCost)}</dd></div>
      </dl>
      {groups.map(group => <article key={group.key || 'none'} className="purchase-orders-group">
        <div className="purchase-orders-group-head"><div><h3>{group.name}</h3><small>{plural(group.lines.length, 'producto', 'productos')}</small></div><strong>{money(costOf(group.lines))}</strong></div>
        {!group.key && <label className="budget-purchase-supplier">¿A quién se lo vas a comprar?<input value={supplierName} required={group.lines.some(line => qtyOf(line) > 0)} maxLength={120} disabled={disabled} list="budget-purchase-suppliers" placeholder="Ej.: Mayorista"
          onChange={event => setSupplierName(event.target.value)} /><datalist id="budget-purchase-suppliers">{supplierOptions.map(option => <option key={option.key} value={option.name} />)}</datalist></label>}
        <div className="location-transfer-sheet" role="region" aria-label={`Compra a ${group.name}`} tabIndex={0}>
          <table><thead><tr><th scope="col"><span className="purchase-orders-head">Producto</span></th>{['Hay', 'Vende/día', 'Costo', 'Subtotal', 'Comprar'].map(title => <th key={title} scope="col" className="is-number"><span className="purchase-orders-head">{title}</span></th>)}</tr></thead>
            <tbody>{group.lines.map(line => { const qty = qtyOf(line); return <tr key={line.product.id}>
              <th scope="row">{line.product.name}<small className="purchase-orders-meta">{why(line)}. {qty > 0 ? `Con esto, ${lasts(line.stock + line.incoming + qty, line.dailySales)}.` : 'No lo comprás.'}{line.incoming > 0 ? ` Ya pediste ${line.incoming.toLocaleString('es-AR')}.` : ''}{line.pack > 1 ? ` De a ${line.pack}.` : ''}</small></th>
              <td className="is-number" data-label="Hay">{line.stock.toLocaleString('es-AR')}</td>
              <td className="is-number" data-label="Por día">{amount(line.dailySales) === '0' ? '<0,1' : amount(line.dailySales)}</td>
              <td className="is-number" data-label="Costo">{money(line.cost)}</td>
              <td className="is-number" data-label="Subtotal">{money(qty * line.cost)}</td>
              <td className="location-transfer-qty" data-label="Comprar"><NumberInput min={0} step={1} value={quantities[line.product.id] ?? String(line.qty)} disabled={disabled} aria-label={`Unidades a comprar de ${line.product.name}`}
                onFocus={event => event.currentTarget.select()} onValueChange={value => setQuantities(previous => ({ ...previous, [line.product.id]: value }))} /></td>
            </tr>; })}</tbody></table>
        </div>
      </article>)}
      <div className="location-transfer-actions"><button type="submit" className="primary-button" disabled={disabled || stale}><Save size={15} /> {groups.length === 1 ? 'Guardar pedido' : 'Guardar un pedido por proveedor'}</button></div>
    </form>}
    {built && built.plan.leftOut.length > 0 && <details className="budget-purchase-out"><summary>Quedó afuera: {plural(built.plan.leftOut.length, 'producto', 'productos')}</summary>
      <ul>{built.plan.leftOut.map(item => <li key={`${item.product.id}-${item.reason}`}><strong>{item.product.name}</strong><small>{whyNot(item)}</small></li>)}</ul></details>}
  </div>;
}
