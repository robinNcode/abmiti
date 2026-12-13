export type ScanSource = 'camera' | 'gallery';
export type ScanLanguage = 'auto' | 'en' | 'bn';
export type OcrBridgeError = 'cancelled' | 'permission_denied' | 'no_text' | 'failed';

export type OcrBridgeResult =
  | {
      ok: true;
      fullText: string;
      lines: string[];
      avgConfidence: number | null;
      engine: string;
    }
  | {
      ok: false;
      error: OcrBridgeError;
    };

interface AbmitiBridgeChannel {
  postMessage: (message: string) => void;
}

declare global {
  interface Window {
    AbmitiBridge?: AbmitiBridgeChannel;
  }
}

/** Returns true only when running inside the Flutter WebView shell with AbmitiBridge registered. */
export function isNativeShell(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.AbmitiBridge?.postMessage === 'function'
  );
}

/** Sends a scanBill request to the native Flutter shell. */
export function requestScan(
  source: ScanSource,
  language: ScanLanguage = 'auto',
): boolean {
  if (!isNativeShell()) return false;
  window.AbmitiBridge!.postMessage(
    JSON.stringify({
      type: 'scanBill',
      source,
      language,
    }),
  );
  return true;
}

/** Subscribes to `abmiti:ocr-result` events dispatched by the Flutter shell. */
export function onOcrResult(
  handler: (result: OcrBridgeResult) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<OcrBridgeResult>;
    if (customEvent.detail && typeof customEvent.detail === 'object') {
      handler(customEvent.detail);
    }
  };

  window.addEventListener('abmiti:ocr-result', listener);
  return () => window.removeEventListener('abmiti:ocr-result', listener);
}
