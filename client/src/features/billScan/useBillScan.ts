import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isNativeShell,
  OcrBridgeError,
  onOcrResult,
  requestScan,
  ScanLanguage,
  ScanSource,
} from './bridge';
import { CategoryOption, ParsedReceipt, parseReceipt } from './receiptParser';
import { useEntitlement } from './useEntitlement';

const SCAN_TIMEOUT_MS = 30_000;

export type BillScanStatus =
  | 'idle'
  | 'verifying'
  | 'scanning'
  | 'success'
  | 'error';

export interface UseBillScanOptions {
  categories: readonly CategoryOption[];
  onParsed: (parsed: ParsedReceipt) => void;
  onRequireUpgrade: () => void;
  onError?: (code: OcrBridgeError | 'timeout' | 'nothing_parsed') => void;
}

/**
 * Coordinates entitlement verification at tap time, native bridge scan request,
 * 30s timeout protection, and pure receipt parsing.
 */
export function useBillScan({
  categories,
  onParsed,
  onRequireUpgrade,
  onError,
}: UseBillScanOptions) {
  const [status, setStatus] = useState<BillScanStatus>('idle');
  const timeoutRef = useRef<number | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;

  const { isEntitled, verifying, verifyAtTap } = useEntitlement('bill_scan');
  const nativeAvailable = isNativeShell();

  const cleanupListener = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupListener();
    };
  }, [cleanupListener]);

  const startScan = useCallback(
    async (source: ScanSource, language: ScanLanguage = 'auto') => {
      if (!nativeAvailable) return;
      if (status === 'verifying' || status === 'scanning') return;

      setStatus('verifying');
      const check = await verifyAtTap();
      if (!mountedRef.current) return;

      if (!check.allowed) {
        setStatus('idle');
        onRequireUpgrade();
        return;
      }

      setStatus('scanning');
      cleanupListener();

      timeoutRef.current = window.setTimeout(() => {
        cleanupListener();
        if (!mountedRef.current) return;
        setStatus('error');
        onError?.('timeout');
      }, SCAN_TIMEOUT_MS);

      unsubscribeRef.current = onOcrResult((result) => {
        cleanupListener();
        if (!mountedRef.current) return;

        if (!result.ok) {
          setStatus(result.error === 'cancelled' ? 'idle' : 'error');
          if (result.error !== 'cancelled') {
            onError?.(result.error);
          }
          return;
        }

        const parsed = parseReceipt(result.lines, categoriesRef.current);
        const hasUsefulField =
          parsed.amount !== null ||
          parsed.date !== null ||
          parsed.merchant !== null ||
          parsed.categoryId !== null;

        if (!hasUsefulField) {
          setStatus('error');
          onError?.('nothing_parsed');
          return;
        }

        setStatus('success');
        onParsed(parsed);
      });

      const sent = requestScan(source, language);
      if (!sent) {
        cleanupListener();
        setStatus('error');
        onError?.('failed');
      }
    },
    [
      nativeAvailable,
      status,
      verifyAtTap,
      onRequireUpgrade,
      cleanupListener,
      onError,
      onParsed,
    ],
  );

  return {
    nativeAvailable,
    isEntitled,
    verifying,
    status,
    startScan,
  };
}
