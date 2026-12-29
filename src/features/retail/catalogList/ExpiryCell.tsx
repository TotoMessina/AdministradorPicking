import { useEffect, useState, type FormEvent } from 'react';
import { retail, type Product } from '../api';
import type { Run } from '../managementTypes';
import { daysToExpiry, expiryText, EXPIRY_WARNING_DAYS } from '../productExpiry';

/** Fecha y aviso de vencimiento. Al revisar los próximos a vencer, la fecha se corrige en la misma fila. */
export function ExpiryCell({ storeId, product, run, busy, editable }: { storeId: string; product: Product; run: Run; busy: boolean; editable: boolean }) {
  const current = product.expiry_date || '';
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [current]);
  const days = daysToExpiry(product);
  const warning = days !== null && days <= EXPIRY_WARNING_DAYS && product.stock > 0
    ? <small className={`expiry-badge ${days < 0 ? 'is-expired' : ''}`}>{expiryText(days)}</small> : null;
  if (!editable) return <>{current ? current.split('-').reverse().join('/') : <span className="text-muted">—</span>}{warning}</>;
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (value !== current) void run(() => retail.saveProductExpiry(storeId, product.id, value || null, product.expiry_date ?? null), value ? 'Vencimiento actualizado' : 'Vencimiento quitado');
  };
  return <form className="expiry-form" onSubmit={save}>
    <input type="date" aria-label={`Vencimiento de ${product.name}`} min="2000-01-01" max="2099-12-31" value={value} disabled={busy} onChange={event => setValue(event.target.value)} />
    {value !== current ? <button type="submit" className="secondary-button" disabled={busy}>{value ? 'Guardar' : 'Quitar fecha'}</button> : warning}
  </form>;
}
