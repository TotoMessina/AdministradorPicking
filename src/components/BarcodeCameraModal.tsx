import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, Flashlight, FlashlightOff, Info, Loader2, Trash2, X } from 'lucide-react';
import { useDialogFocus } from '../features/retail/useDialogFocus';
import {
  createFrameBarcodeDecoder,
  openRearCameraStream,
  setStreamTorch,
  stopCameraStream,
  streamSupportsTorch,
} from '../services/barcodeScanner';
import { playScannerBeep } from '../utils/audio';

export interface ScanLogEntry {
  id: string;
  code: string;
  rowKey?: string;
  status: 'added' | 'exists' | 'duplicate';
  detail: string;
}

interface BarcodeCameraModalProps {
  open: boolean;
  mode: 'single' | 'continuous';
  title: string;
  subtitle?: string;
  scanLog?: ScanLogEntry[];
  onUndoEntry?: (entry: ScanLogEntry) => void;
  onScan: (code: string) => void;
  onClose: () => void;
}

const FRAME_INTERVAL_MS = 110;
const CONFIRM_WINDOW_MS = 1200;
const CONTINUOUS_COOLDOWN_MS = 2200;

export function BarcodeCameraModal({
  open,
  mode,
  title,
  subtitle,
  scanLog = [],
  onUndoEntry,
  onScan,
  onClose,
}: BarcodeCameraModalProps) {
  const dialogRef = useDialogFocus(open, onClose);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  const modeRef = useRef(mode);

  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [flashCode, setFlashCode] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => { onScanRef.current = onScan; }, [onScan]);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => { modeRef.current = mode; }, [mode]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let timerId: number | undefined;
    let flashTimer: number | undefined;
    let frameCount = 0;
    let candidate: { code: string; at: number } | null = null;
    const recentAccepted = new Map<string, number>();

    const cropCanvas = document.createElement('canvas');
    const rotatedCanvas = document.createElement('canvas');

    const cleanup = () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (flashTimer !== undefined) window.clearTimeout(flashTimer);
      stopCameraStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const start = async () => {
      setStarting(true);
      setError('');
      setTorchSupported(false);
      setTorchOn(false);
      setFlashCode('');

      try {
        const [stream, decoder] = await Promise.all([
          openRearCameraStream(),
          createFrameBarcodeDecoder(),
        ]);

        if (cancelled) {
          stopCameraStream(stream);
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stopCameraStream(stream);
          return;
        }

        video.srcObject = stream;
        await video.play().catch(() => undefined);
        if (cancelled) {
          stopCameraStream(stream);
          return;
        }

        setTorchSupported(streamSupportsTorch(stream));
        setStarting(false);

        const tick = async () => {
          if (cancelled) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            frameCount += 1;
            const vw = v.videoWidth;
            const vh = v.videoHeight;
            const cropW = Math.max(240, Math.round(vw * 0.82));
            const cropH = Math.max(160, Math.round(vh * 0.56));
            const sx = Math.round((vw - cropW) / 2);
            const sy = Math.round((vh - cropH) / 2);

            cropCanvas.width = cropW;
            cropCanvas.height = cropH;
            const ctx = cropCanvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
              let detected = await decoder.decodeCanvas(cropCanvas);

              // Cada 3 intentos probamos rotado 90° para botellas/latas sostenidas en vertical.
              if (!detected && frameCount % 3 === 0) {
                rotatedCanvas.width = cropH;
                rotatedCanvas.height = cropW;
                const rctx = rotatedCanvas.getContext('2d', { willReadFrequently: true });
                if (rctx) {
                  rctx.save();
                  rctx.translate(cropH / 2, cropW / 2);
                  rctx.rotate(Math.PI / 2);
                  rctx.drawImage(cropCanvas, -cropW / 2, -cropH / 2);
                  rctx.restore();
                  detected = await decoder.decodeCanvas(rotatedCanvas);
                }
              }

              if (!cancelled && detected) {
                const now = performance.now();
                const confirmed = candidate && candidate.code === detected && now - candidate.at <= CONFIRM_WINDOW_MS;
                if (!confirmed) {
                  candidate = { code: detected, at: now };
                } else {
                  candidate = null;
                  const lastAccepted = recentAccepted.get(detected) || 0;
                  if (now - lastAccepted >= CONTINUOUS_COOLDOWN_MS) {
                    recentAccepted.set(detected, now);
                    playScannerBeep();
                    if (typeof navigator.vibrate === 'function') navigator.vibrate(55);
                    setFlashCode(detected);
                    if (flashTimer !== undefined) window.clearTimeout(flashTimer);
                    flashTimer = window.setTimeout(() => setFlashCode(''), 1100);
                    onScanRef.current(detected);
                    if (modeRef.current === 'single') {
                      cleanup();
                      onCloseRef.current();
                      return;
                    }
                  }
                }
              }
            }
          }
          if (!cancelled) {
            timerId = window.setTimeout(() => { void tick(); }, FRAME_INTERVAL_MS);
          }
        };

        timerId = window.setTimeout(() => { void tick(); }, 180);
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          setError(err instanceof Error ? err.message : 'No se pudo abrir la cámara.');
        }
      }
    };

    void start();
    return cleanup;
  }, [open, retryCount]);

  if (!open) return null;

  const addedCount = scanLog.filter(item => item.status === 'added').length;

  const toggleTorch = async () => {
    const next = !torchOn;
    if (await setStreamTorch(streamRef.current, next)) setTorchOn(next);
  };

  return (
    <div className="ai-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={dialogRef}
        className="ai-modal-card barcode-camera-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="barcode-camera-title"
        tabIndex={-1}
      >
        <div className="ai-modal-header">
          <div>
            <h3 id="barcode-camera-title"><Camera size={18} aria-hidden="true" /> {title}</h3>
            {subtitle && <p className="barcode-camera-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="ai-modal-close" aria-label="Cerrar cámara" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="ai-modal-body barcode-camera-body">
          {error ? (
            <div className="barcode-camera-error">
              <div className="error-banner" role="alert">{error}</div>
              <button type="button" className="secondary-button" onClick={() => setRetryCount(c => c + 1)}>
                Reintentar cámara
              </button>
            </div>
          ) : (
            <div className={`barcode-viewfinder ${flashCode ? 'is-detected' : ''}`}>
              <video ref={videoRef} playsInline muted autoPlay />
              <div className="barcode-viewfinder-overlay" aria-hidden="true">
                <div className="barcode-viewfinder-frame">
                  <span className="barcode-laser-line" />
                </div>
              </div>
              {starting && (
                <div className="barcode-camera-loading" role="status">
                  <Loader2 size={22} className="spin" />
                  <span>Abriendo cámara…</span>
                </div>
              )}
              {torchSupported && !starting && (
                <button
                  type="button"
                  className={`barcode-torch-btn ${torchOn ? 'is-on' : ''}`}
                  aria-pressed={torchOn}
                  aria-label={torchOn ? 'Apagar linterna' : 'Encender linterna'}
                  onClick={() => void toggleTorch()}
                >
                  {torchOn ? <FlashlightOff size={18} /> : <Flashlight size={18} />}
                  <span>{torchOn ? 'Apagar luz' : 'Linterna'}</span>
                </button>
              )}
              {flashCode && (
                <div className="barcode-flash-pill" role="status">
                  <CheckCircle2 size={15} /> Código leído: {flashCode}
                </div>
              )}
            </div>
          )}

          <p className="barcode-camera-hint">
            {mode === 'continuous'
              ? 'Apuntá al código de barras de cada producto. Podés escanear varios seguidos sin cerrar la cámara.'
              : 'Centrá el código de barras dentro del recuadro para cargarlo automáticamente.'}
          </p>

          {mode === 'continuous' && (
            <div className="barcode-scan-feed" aria-live="polite">
              <div className="barcode-scan-feed-head">
                <strong>Productos escaneados ({addedCount})</strong>
                {scanLog.length > 0 && <small>Se agregan a la planilla para completar costo y precio</small>}
              </div>
              {scanLog.length === 0 ? (
                <p className="barcode-scan-empty">Todavía no escaneaste ningún producto en esta tanda.</p>
              ) : (
                <ul className="barcode-scan-list">
                  {scanLog.map(entry => (
                    <li key={entry.id} className={`barcode-scan-item is-${entry.status}`}>
                      <span className="barcode-scan-status-icon" aria-hidden="true">
                        {entry.status === 'added' ? <CheckCircle2 size={15} /> : entry.status === 'exists' ? <AlertTriangle size={15} /> : <Info size={15} />}
                      </span>
                      <div className="barcode-scan-item-text">
                        <strong>{entry.code}</strong>
                        <span>{entry.detail}</span>
                      </div>
                      {entry.status === 'added' && entry.rowKey && onUndoEntry && (
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Quitar ${entry.code} de la planilla`}
                          title="Quitar de la planilla"
                          onClick={() => onUndoEntry(entry)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="ai-modal-footer">
          {mode === 'continuous' ? (
            <>
              <span>{addedCount === 1 ? '1 producto listo en planilla' : `${addedCount} productos listos en planilla`}</span>
              <button type="button" className="primary-button" onClick={onClose}>
                Listo{addedCount > 0 ? ` (${addedCount})` : ''}
              </button>
            </>
          ) : (
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancelar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
