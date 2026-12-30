import { hasComposition } from '../../services/productComposition';
import { normalizeSupplierText } from '../../services/supplierMappingService';
import type { Product } from './api';
import { suggestionFor, type PurchaseOrder, type Velocity } from './purchaseOrderApi';

/** Días que tiene que alcanzar algo para no considerarlo «por acabarse». */
const URGENT_DAYS = 3;
/** Un bulto que alcanza para más que esto no se recomienda: sería plata parada. */
const longestCover = (coverDays: number) => Math.max(30, coverDays * 2);

/** 0: se está por acabar. 1: se vende en el plazo. */
type Tier = 0 | 1;
export interface BudgetLine {
  product: Product; stock: number; incoming: number; dailySales: number; pack: number;
  qty: number; cost: number; tier: Tier;
}
export type LeftOutReason = 'budget' | 'no_cost' | 'no_price' | 'no_margin' | 'pack';
export interface LeftOut { product: Product; reason: LeftOutReason; units?: number; cost?: number; days?: number }
export interface BudgetPlan { lines: BudgetLine[]; leftOut: LeftOut[]; needCost: number; withSales: number }
interface Chunk { line: BudgetLine; tier: Tier; packs: number; value: number; packCost: number }

/** Unidades de cada producto que ya están en pedidos abiertos de la sucursal. */
export function incomingUnits(orders: PurchaseOrder[], branchId: string) {
  const units = new Map<string, number>();
  for (const order of orders) if (order.branch_id === branchId && ['draft', 'sent'].includes(order.status))
    for (const line of order.lines) units.set(line.product_id, (units.get(line.product_id) || 0) + line.qty);
  return units;
}

/**
 * Reparte la plata entre lo que se vende: primero lo que está por acabarse y después lo que falta para el plazo.
 * En cada paso va antes lo que más ganancia deja por peso, por bulto entero y sin pasar nunca del presupuesto.
 * No compra de más para llegar al aviso de stock, y lo que no se vendió en el período no se recomienda.
 */
export function planPurchase({ products, velocity, branchId, salesDays, coverDays, budget, incoming, includes }: {
  products: Product[]; velocity: Velocity[]; branchId: string; salesDays: number; coverDays: number; budget: number;
  incoming: Map<string, number>; includes: (supplierKey: string) => boolean;
}): BudgetPlan {
  const leftOut: LeftOut[] = [];
  const chunks: Chunk[] = [];
  const supplies: Chunk[] = [];
  let withSales = 0;
  for (const product of products) {
    if (product.active === false || hasComposition(product) || product.code === 'MANUAL' || !includes(normalizeSupplierText(product.supplier || ''))) continue;
    const { stock, dailySales, pack } = suggestionFor(product, velocity, branchId, salesDays, coverDays);
    if (dailySales <= 0) continue;
    withSales += 1;
    const ordered = incoming.get(product.id) || 0;
    const target = (tier: Tier) => dailySales * (tier === 0 ? Math.min(URGENT_DAYS, coverDays) : coverDays);
    let available = stock + ordered;
    // Media unidad es lo mínimo que justifica comprar, salvo que no quede nada.
    const missing = (tier: Tier) => { const units = target(tier) - available; return units >= 0.5 || (tier === 1 && available < 1 && units > 0) ? units : 0; };
    if (!missing(1)) continue;
    if (!(product.cost > 0)) { leftOut.push({ product, reason: 'no_cost' }); continue; }
    if (product.price_pending) { leftOut.push({ product, reason: 'no_price' }); continue; }
    const supply = product.sellable === false;
    if (!supply && product.price <= product.cost) { leftOut.push({ product, reason: 'no_margin' }); continue; }
    // Si el bulto es demasiado para lo que se vende, se prueba con el display.
    const fits = (size: number) => (available + size) / dailySales <= longestCover(coverDays);
    const display = product.display_size && product.display_size > 1 && product.display_size < pack ? product.display_size : 0;
    const step = fits(pack) ? pack : display && fits(display) ? display : 0;
    if (!step) { leftOut.push({ product, reason: 'pack', units: pack, cost: pack * product.cost, days: Math.round((available + pack) / dailySales) }); continue; }
    const line: BudgetLine = { product, stock, incoming: ordered, dailySales, pack: step, qty: 0, cost: product.cost, tier: 1 };
    const packCost = step * product.cost;
    const margin = product.price - product.cost;
    const add = (tier: Tier, packs: number, usefulUnits: number) => {
      (supply ? supplies : chunks).push({ line, tier, packs, value: supply ? usefulUnits / step : usefulUnits * margin / packCost, packCost });
      available += packs * step;
    };
    for (const tier of [0, 1] as const) {
      const full = Math.floor(missing(tier) / step);
      if (full) add(tier, full, step);
      const rest = missing(tier);
      if (rest && fits(step)) add(tier, 1, Math.min(rest, step));
    }
  }
  // Un insumo no tiene ganancia propia: se ordena con la ganancia promedio de lo que se vende, según cuánto del bulto se usa.
  const average = chunks.length ? chunks.reduce((sum, chunk) => sum + chunk.value, 0) / chunks.length : 1;
  for (const chunk of supplies) chunks.push({ ...chunk, value: average * chunk.value });
  chunks.sort((a, b) => a.tier - b.tier || b.value - a.value || b.line.dailySales - a.line.dailySales || a.line.product.name.localeCompare(b.line.product.name, 'es'));

  let left = budget;
  const short = new Map<BudgetLine, number>();
  for (const { line, tier, packs, packCost } of chunks) {
    // Margen de un centésimo por los decimales de los costos.
    const bought = Math.min(packs, Math.max(0, Math.floor((left + 0.005) / packCost)));
    if (bought) { if (!line.qty) line.tier = tier; line.qty += bought * line.pack; left -= bought * packCost; }
    if (bought < packs) short.set(line, (short.get(line) || 0) + (packs - bought) * line.pack);
  }
  for (const [line, units] of short) leftOut.push({ product: line.product, reason: 'budget', units, cost: units * line.cost });
  return {
    lines: [...new Set(chunks.map(chunk => chunk.line))].filter(line => line.qty > 0),
    leftOut, withSales,
    needCost: chunks.reduce((sum, chunk) => sum + chunk.packs * chunk.packCost, 0),
  };
}
