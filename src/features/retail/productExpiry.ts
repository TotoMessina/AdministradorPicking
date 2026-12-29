import type { Product } from './api';
import { hasComposition } from '../../services/productComposition';
import { day, periodDays } from './reportPeriod';

/** Se avisa desde esta cantidad de días antes del vencimiento, igual que la observación del informe de capital. */
export const EXPIRY_WARNING_DAYS = 30;

export const argentineToday = () => day(new Date());

/** Días hasta el vencimiento en el calendario argentino (negativo si ya venció); null sin fecha. */
export function daysToExpiry(product: Product, today = argentineToday()): number | null {
  if (!product.expiry_date || !/^\d{4}-\d{2}-\d{2}$/.test(product.expiry_date)) return null;
  return periodDays({ from: today, to: product.expiry_date }) - 1;
}

export function expiryText(days: number) {
  if (days < 0) return days === -1 ? 'Venció ayer' : `Venció hace ${-days} días`;
  return days === 0 ? 'Vence hoy' : days === 1 ? 'Vence mañana' : `Vence en ${days} días`;
}

/**
 * Productos vencidos o por vencer, del más urgente al menos urgente. Cuenta el stock total del comercio,
 * con depósito y todas las sucursales: la fecha es una sola por producto. Los combos no tienen stock propio.
 */
export function expiringProducts<T extends Product>(products: T[], today = argentineToday()): { product: T; days: number }[] {
  return products.flatMap(product => {
    const days = product.stock > 0 && !hasComposition(product) ? daysToExpiry(product, today) : null;
    return days !== null && days <= EXPIRY_WARNING_DAYS ? [{ product, days }] : [];
  }).sort((a, b) => a.days - b.days || a.product.name.localeCompare(b.product.name, 'es'));
}
