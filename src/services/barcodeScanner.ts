import type { BarcodeFormat, DecodeHintType } from '@zxing/library';

const SUPPORTED_GTIN_LENGTHS = new Set([8, 12, 13, 14]);
const NATIVE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'] as const;

type NativeBarcodeDetection = { rawValue?: string; format?: string };
type NativeBarcodeDetectorInstance = {
  detect(source: ImageBitmapSource): Promise<NativeBarcodeDetection[]>;
};
type NativeBarcodeDetectorConstructor = {
  new (options?: { formats?: string[] }): NativeBarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
};

export interface FrameBarcodeDecoder {
  engine: 'native' | 'zxing';
  decodeCanvas: (canvas: HTMLCanvasElement) => Promise<string | null>;
}

/** Verifica si el entorno del navegador habilita el acceso a cámara. */
export function cameraScannerSupport(): { supported: boolean; reason?: string } {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { supported: false, reason: 'La cámara no está disponible en este entorno.' };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: 'Para usar la cámara del celular necesitás abrir la app mediante HTTPS (o localhost).',
    };
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return { supported: false, reason: 'Este navegador no admite acceso a cámara web.' };
  }
  return { supported: true };
}

/** Valida el dígito verificador estándar GS1 (EAN-8, UPC-A, EAN-13, ITF-14). */
export function isValidGtinCheckDigit(raw: string): boolean {
  const code = raw.trim();
  if (!/^\d+$/.test(code) || !SUPPORTED_GTIN_LENGTHS.has(code.length)) return false;
  const digits = code.split('').map(Number);
  const check = digits[digits.length - 1];
  let sum = 0;
  for (let i = digits.length - 2, pos = 0; i >= 0; i--, pos++) {
    sum += digits[i] * (pos % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === check;
}

const GTIN_FORMATS = new Set(['ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf']);

/** Devuelve el código normalizado si es un código de barras plausible, o null si debe descartarse. */
export function normalizeScannedBarcode(raw: string | null | undefined, format?: string): string | null {
  const code = (raw || '').replace(/[\r\n\t\s]+/g, '').trim();
  if (code.length < 4 || code.length > 48) return null;
  if (format && GTIN_FORMATS.has(format) && /^\d+$/.test(code) && SUPPORTED_GTIN_LENGTHS.has(code.length)) {
    return isValidGtinCheckDigit(code) ? code : null;
  }
  return code;
}

/** Abre la cámara trasera con resolución adecuada para códigos 1D. */
export async function openRearCameraStream(): Promise<MediaStream> {
  const support = cameraScannerSupport();
  if (!support.supported) throw new Error(support.reason);

  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    { video: { facingMode: 'environment' }, audio: false },
    { video: true, audio: false },
  ];

  let lastError: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        throw new Error('Permiso de cámara denegado. Habilitalo desde la configuración del navegador e intentá de nuevo.');
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error('No se encontró ninguna cámara disponible en este dispositivo.');
      }
      if (name === 'NotReadableError' || name === 'TrackStartError') {
        throw new Error('Otra aplicación está usando la cámara. Cerrala y volvé a intentar.');
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo iniciar la cámara.');
}

/** Indica si el stream actual soporta linterna (torch). */
export function streamSupportsTorch(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    return Boolean(caps?.torch);
  } catch {
    return false;
  }
}

/** Enciende o apaga la linterna del dispositivo si está soportada. */
export async function setStreamTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

/** Detiene todas las pistas de video activas. */
export function stopCameraStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already stopped tracks.
    }
  }
}

/**
 * Crea el decodificador de códigos de barras: usa BarcodeDetector nativo cuando
 * soporta EAN-13/EAN-8 (Android Chrome/Edge) y cae en @zxing/browser cargado bajo demanda
 * (iOS Safari, Firefox o navegadores sin soporte nativo).
 */
export async function createFrameBarcodeDecoder(): Promise<FrameBarcodeDecoder> {
  const detectorCtor = (globalThis as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }).BarcodeDetector;
  if (detectorCtor) {
    try {
      const supported = typeof detectorCtor.getSupportedFormats === 'function'
        ? await detectorCtor.getSupportedFormats()
        : [...NATIVE_FORMATS];
      const formats = NATIVE_FORMATS.filter(format => supported.includes(format));
      if (formats.includes('ean_13') && formats.includes('ean_8')) {
        const detector = new detectorCtor({ formats });
        return {
          engine: 'native',
          decodeCanvas: async (canvas) => {
            const hits = await detector.detect(canvas);
            for (const hit of hits) {
              const normalized = normalizeScannedBarcode(hit.rawValue, hit.format);
              if (normalized) return normalized;
            }
            return null;
          },
        };
      }
    } catch {
      // Fall back to ZXing below.
    }
  }

  const [{ BrowserMultiFormatOneDReader, BarcodeFormat }, { DecodeHintType }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
  ]);

  const zxingGtinFormats = new Map<BarcodeFormat, string>([
    [BarcodeFormat.EAN_13, 'ean_13'],
    [BarcodeFormat.EAN_8, 'ean_8'],
    [BarcodeFormat.UPC_A, 'upc_a'],
    [BarcodeFormat.UPC_E, 'upc_e'],
    [BarcodeFormat.ITF, 'itf'],
  ]);

  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13 as BarcodeFormat,
    BarcodeFormat.EAN_8 as BarcodeFormat,
    BarcodeFormat.UPC_A as BarcodeFormat,
    BarcodeFormat.UPC_E as BarcodeFormat,
    BarcodeFormat.CODE_128 as BarcodeFormat,
    BarcodeFormat.CODE_39 as BarcodeFormat,
    BarcodeFormat.ITF as BarcodeFormat,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);

  const reader = new BrowserMultiFormatOneDReader(hints);
  return {
    engine: 'zxing',
    decodeCanvas: async (canvas) => {
      try {
        const result = reader.decodeFromCanvas(canvas);
        const fmt = result ? zxingGtinFormats.get(result.getBarcodeFormat()) : undefined;
        return normalizeScannedBarcode(result?.getText(), fmt);
      } catch {
        return null;
      }
    },
  };
}
