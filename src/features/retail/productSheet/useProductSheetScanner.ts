import { useRef, useState } from 'react';
import type { ScanLogEntry } from '../../../components/BarcodeCameraModal';
import { nextKey, type Row } from './productSheetHelpers';
import type { ProductSheetProps } from './useProductSheet';
import type { useProductSheetActions } from './useProductSheetActions';
import type { useProductSheetRows } from './useProductSheetRows';

export type ScanField = 'code' | 'displayCode' | 'packCode';

type ScannerModalState =
  | { open: false }
  | { open: true; mode: 'single'; rowKey: string; field: ScanField; label: string }
  | { open: true; mode: 'continuous' };

type ScannerContext = ProductSheetProps &
  ReturnType<typeof useProductSheetRows> &
  ReturnType<typeof useProductSheetActions>;

let logCounter = 0;
const nextLogId = () => `scan-${Date.now()}-${logCounter++}`;
const isBlankRow = (row: Row) => !row.code.trim() && !row.name.trim() && !row.cost.trim() && !row.qty.trim();

/** Manejo de escaneo de códigos por cámara (individual por fila o carga continua). */
export function useProductSheetScanner(ctx: ScannerContext) {
  const { mode, products, rows, setRows, blank, update, remove, table, lookupCode, notify } = ctx;
  const [scanner, setScanner] = useState<ScannerModalState>({ open: false });
  const [scanLog, setScanLog] = useState<ScanLogEntry[]>([]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const findProductConflict = (code: string, ignoreProductId?: string) =>
    products.find(product =>
      product.id !== ignoreProductId &&
      (product.code.trim() === code ||
        (product.display_code || '').trim() === code ||
        (product.pack_code || '').trim() === code),
    );

  const openRowScanner = (row: Row, field: ScanField = 'code') => {
    const label = row.name.trim() || row.code.trim() || 'producto';
    setScanner({ open: true, mode: 'single', rowKey: row.key, field, label });
  };

  const openContinuousScanner = () => {
    setScanLog([]);
    setScanner({ open: true, mode: 'continuous' });
  };

  const focusRowField = (rowKey: string, column: 'name' | 'cost') => {
    requestAnimationFrame(() => {
      const tr = table.current?.querySelector<HTMLElement>(`tr[data-key="${rowKey}"]`);
      const target = tr?.querySelector<HTMLInputElement>(`td[data-col="${column}"] input:not(:disabled)`);
      target?.focus();
    });
  };

  const closeScanner = () => {
    const wasContinuous = scanner.open && scanner.mode === 'continuous';
    const firstAdded = scanLog.slice().reverse().find(item => item.status === 'added' && item.rowKey);
    setScanner({ open: false });
    if (wasContinuous && firstAdded?.rowKey) {
      const row = rowsRef.current.find(item => item.key === firstAdded.rowKey);
      if (row) focusRowField(row.key, row.name.trim() ? 'cost' : 'name');
    }
  };

  const handleSingleScan = (code: string, target: Extract<ScannerModalState, { open: true; mode: 'single' }>) => {
    const currentRow = rowsRef.current.find(item => item.key === target.rowKey);
    if (!currentRow) return;

    const existing = findProductConflict(code, currentRow.original?.id);
    const inSheet = rowsRef.current.find(item =>
      item.key !== target.rowKey &&
      (item.code.trim() === code || item.displayCode.trim() === code || item.packCode.trim() === code),
    );

    if (target.field !== 'code') {
      update(target.rowKey, { [target.field]: code });
      if (existing) {
        const msg = `El código ${code} ya pertenece a "${existing.name}".`;
        setRows(prev => prev.map(item => item.key === target.rowKey ? { ...item, error: msg } : item));
        notify('warning', msg);
      } else if (inSheet) {
        const msg = `El código ${code} ya está usado en otra fila de la planilla.`;
        setRows(prev => prev.map(item => item.key === target.rowKey ? { ...item, error: msg } : item));
        notify('warning', msg);
      }
      return;
    }

    update(target.rowKey, { code });
    if (existing) {
      const msg = `El código ${code} ya es de "${existing.name}".`;
      setRows(prev => prev.map(item => item.key === target.rowKey ? { ...item, error: msg } : item));
      notify('warning', msg);
      return;
    }
    if (inSheet) {
      const msg = `El código ${code} está repetido en la planilla.`;
      setRows(prev => prev.map(item => item.key === target.rowKey ? { ...item, error: msg } : item));
      notify('warning', msg);
      return;
    }

    if (mode === 'new') void lookupCode(target.rowKey, code);
    focusRowField(target.rowKey, currentRow.name.trim() ? 'cost' : 'name');
  };

  const handleContinuousScan = (code: string) => {
    const existing = findProductConflict(code);
    if (existing) {
      setScanLog(prev => [{
        id: nextLogId(),
        code,
        status: 'exists',
        detail: `Ya existe en tu comercio: ${existing.name}`,
      }, ...prev]);
      return;
    }

    const alreadyInSheet = rowsRef.current.some(item =>
      item.code.trim() === code || item.displayCode.trim() === code || item.packCode.trim() === code,
    );
    if (alreadyInSheet) {
      setScanLog(prev => [{
        id: nextLogId(),
        code,
        status: 'duplicate',
        detail: 'Ya está cargado en esta planilla',
      }, ...prev]);
      return;
    }

    const emptyRow = rowsRef.current.find(isBlankRow);
    const targetKey = emptyRow?.key ?? nextKey();
    const freshRow: Row = { ...blank(), key: targetKey, code };

    setRows(previous => {
      let next: Row[];
      if (previous.some(item => item.key === targetKey)) {
        next = previous.map(item => item.key === targetKey ? { ...item, code, error: '' } : item);
      } else {
        const last = previous.at(-1);
        next = last && isBlankRow(last)
          ? [...previous.slice(0, -1), freshRow, last]
          : [...previous, freshRow];
      }
      const tail = next.at(-1);
      if (!tail || !isBlankRow(tail)) next = [...next, blank()];
      return next;
    });

    const entryId = nextLogId();
    setScanLog(prev => [{
      id: entryId,
      code,
      rowKey: targetKey,
      status: 'added',
      detail: 'Buscando en catálogo…',
    }, ...prev]);

    void lookupCode(targetKey, code).then(found => {
      const detail = found?.found && found.name
        ? (found.brand ? `${found.name} · ${found.brand}` : found.name)
        : 'Código nuevo (completá el nombre)';
      setScanLog(prev => prev.map(item => item.id === entryId ? { ...item, detail } : item));
    });
  };

  const handleScan = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code || !scanner.open) return;
    if (scanner.mode === 'single') handleSingleScan(code, scanner);
    else handleContinuousScan(code);
  };

  const undoScannedItem = (entry: ScanLogEntry) => {
    if (entry.rowKey) remove(entry.rowKey);
    setScanLog(prev => prev.filter(item => item.id !== entry.id));
  };

  return {
    scanner,
    scanLog,
    openRowScanner,
    openContinuousScanner,
    closeScanner,
    handleScan,
    undoScannedItem,
  };
}
