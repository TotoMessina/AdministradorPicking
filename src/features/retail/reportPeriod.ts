/** Períodos de los informes, siempre en hora argentina. */
const zone = 'America/Argentina/Buenos_Aires';
export const day = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export const shiftDay = (date: string, days: number) => { const value = new Date(`${date}T12:00:00-03:00`); value.setUTCDate(value.getUTCDate() + days); return day(value); };
export type Preset = 'today' | 'week' | 'last_30' | 'month' | 'last_month' | 'custom';
export interface Period { from: string; to: string }
export function periodRange(preset: Preset, custom: Period): Period {
  const today = day(new Date());
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'week') return { from: shiftDay(today, -6), to: today };
  if (preset === 'last_30') return { from: shiftDay(today, -29), to: today };
  if (preset === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  if (preset === 'last_month') { const end = shiftDay(`${today.slice(0, 7)}-01`, -1); return { from: `${end.slice(0, 7)}-01`, to: end }; }
  return custom;
}
/** Días del período, contando el primero y el último. */
export const periodDays = ({ from, to }: Period) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000) + 1;
