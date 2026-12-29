import { supabase } from '../../lib/supabase';
import type { KioscoSale } from '../../types/kiosco';
import type { Product } from './api';
import { allRows } from './api/request';
import { shiftDay, type Period } from './reportPeriod';

type Item = KioscoSale['items'][number];
export interface ReportSale { id: string; branch_id: string; created_at: string; total: number | string; returned_total: number | string | null; return_status: string | null; items: Item[] | null }
export interface ReportReturn { sale_id: string; items: { index: number; qty: number; subtotal: number }[] | null }
export interface ReportData { sales: ReportSale[]; returns: ReportReturn[] }
export interface ProductSales { key: string; name: string; units: number; revenue: number; /** Null: algún renglón se vendió sin costo cargado. */ profit: number | null }
export interface HourSales { hour: number; tickets: number; revenue: number }
export interface IdleProduct { id: string; name: string; stock: number; /** Null: sin costo cargado. */ value: number | null; restockedAt: string | null; supply: boolean }

const startOf = (date: string) => new Date(`${date}T00:00:00-03:00`).toISOString();

/** Solo lectura: ventas del período y las devoluciones que las corrigen. RLS limita lo que se ve. */
export async function loadSalesReport(store: string, period: Period): Promise<ReportData> {
  const start = startOf(period.from), end = startOf(shiftDay(period.to, 1));
  const [sales, returns] = await Promise.all([
    allRows<ReportSale>((from, to) => supabase.from('retail_sales').select('id,branch_id,created_at,total,returned_total,return_status,items')
      .eq('store_id', store).gte('created_at', start).lt('created_at', end).order('created_at').order('id').range(from, to)),
    // Una venta del período puede devolverse después: se leen desde el inicio, sin tope.
    allRows<ReportReturn>((from, to) => supabase.from('retail_sale_returns').select('sale_id,items')
      .eq('store_id', store).gte('created_at', start).order('created_at').order('id').range(from, to)),
  ]);
  return { sales, returns };
}

const cents = (value: number) => Math.round(value * 100);
const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Más vendidos, ventas por hora y productos sin movimiento. Las ventas anuladas no cuentan y lo devuelto se resta
 * de la venta original, renglón por renglón. Un combo figura como combo, pero también mueve sus componentes.
 */
export function buildSalesReport({ sales, returns }: ReportData, products: Product[], branchId: string) {
  const byId = new Map(products.map(product => [product.id, product]));
  const returned = new Map<string, { qty: number; subtotal: number }>();
  for (const row of returns) for (const item of row.items ?? []) {
    const key = `${row.sale_id}|${item.index}`, previous = returned.get(key);
    returned.set(key, { qty: (previous?.qty ?? 0) + Number(item.qty), subtotal: (previous?.subtotal ?? 0) + cents(Number(item.subtotal)) });
  }
  const sold = new Map<string, { name: string; units: number; revenue: number; cost: number; uncosted: boolean }>();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, tickets: 0, revenue: 0 }));
  const moved = new Set<string>();
  let tickets = 0, revenue = 0;
  for (const sale of sales) {
    if (sale.return_status === 'voided' || (branchId && sale.branch_id !== branchId)) continue;
    const net = cents(Number(sale.total)) - cents(Number(sale.returned_total ?? 0));
    tickets++; revenue += net;
    // Argentina no cambia la hora: siempre UTC−3.
    const hour = hours[(new Date(sale.created_at).getUTCHours() + 21) % 24];
    hour.tickets++; hour.revenue += net;
    (Array.isArray(sale.items) ? sale.items : []).forEach((item, index) => {
      const back = returned.get(`${sale.id}|${index}`);
      const units = Number(item.qty) - (back?.qty ?? 0);
      if (!(units > 0)) return;
      const product = item.productId ? byId.get(item.productId) : undefined;
      if (item.productId) moved.add(item.productId);
      for (const part of item.stockComponents ?? []) moved.add(part.product_id);
      const key = item.productId || `name:${nameKey(item.name || '')}`;
      const row = sold.get(key) ?? { name: product?.name || item.name || 'Sin nombre', units: 0, revenue: 0, cost: 0, uncosted: false };
      row.units += units;
      row.revenue += cents(Number(item.subtotal ?? item.qty * item.unitPrice)) - (back?.subtotal ?? 0);
      const unitCost = Number(item.unitCost ?? 0);
      if (unitCost > 0) row.cost += cents(unitCost * units); else row.uncosted = true;
      sold.set(key, row);
    });
  }
  const top: ProductSales[] = [...sold].map(([key, row]) => ({ key, name: row.name, units: row.units, revenue: row.revenue / 100, profit: row.uncosted ? null : (row.revenue - row.cost) / 100 }));
  const idle: IdleProduct[] = products.flatMap(product => {
    // Los combos no tienen stock propio: se miran sus componentes.
    if (!product.active || product.stock_components?.length || moved.has(product.id)) return [];
    const stock = Number(branchId && product.branchStocks ? product.branchStocks[branchId] ?? 0 : product.stock);
    if (!(stock > 0)) return [];
    return [{ id: product.id, name: product.name, stock, value: product.cost > 0 ? stock * product.cost : null, restockedAt: product.last_restocked_at ?? null, supply: product.sellable === false }];
  }).sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.name.localeCompare(b.name, 'es'));
  return { tickets, revenue: revenue / 100, top, hours: hours.map(row => ({ ...row, revenue: row.revenue / 100 })) as HourSales[], idle };
}
