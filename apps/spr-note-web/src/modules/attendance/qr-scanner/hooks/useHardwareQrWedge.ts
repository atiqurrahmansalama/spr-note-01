import { useEffect, useRef, useState } from 'react';

export interface UseHardwareQrWedgeOptions {
  enabled: boolean;
  onScan: (rawCode: string) => void;
  minLength?: number;
  maxCharIntervalMs?: number;
}

/**
 * Global USB HID / Bluetooth QR & Barcode Scanner Listener Hook.
 * Captures high-speed keyboard-wedge character bursts ending in Enter/Tab without
 * interfering with slower manual human typing inside editable form fields.
 */
export function useHardwareQrWedge({
  enabled,
  onScan,
  minLength = 4,
  maxCharIntervalMs = 55,
}: UseHardwareQrWedgeOptions) {
  const bufferRef = useRef<string>('');
  const lastKeyAtRef = useRef<number>(0);
  const resetTimerRef = useRef<number | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [lastScannedAt, setLastScannedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      bufferRef.current = '';
      return;
    }

    const clearBuffer = () => {
      bufferRef.current = '';
      lastKeyAtRef.current = 0;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isScannerDedicatedInput = Boolean(target?.dataset?.qrScannerInput === 'true');
      const isEditable =
        !isScannerDedicatedInput &&
        Boolean(
          target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.tagName === 'SELECT' ||
              target.isContentEditable)
        );
      if (isEditable) return;

      // Dedicated input submits normally via form onSubmit so we avoid double-firing
      if (isScannerDedicatedInput) return;

      const now = performance.now();
      if (e.key === 'Enter' || e.key === 'Tab') {
        const candidate = bufferRef.current.trim();
        clearBuffer();
        if (candidate.length >= minLength) {
          e.preventDefault();
          setLastScannedAt(Date.now());
          onScanRef.current(candidate);
        }
        return;
      }

      if (e.key.length === 1) {
        const gap = now - lastKeyAtRef.current;
        if (lastKeyAtRef.current > 0 && gap > maxCharIntervalMs) {
          bufferRef.current = '';
        }
        bufferRef.current += e.key;
        lastKeyAtRef.current = now;

        if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = window.setTimeout(() => {
          bufferRef.current = '';
          lastKeyAtRef.current = 0;
        }, 180);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, [enabled, minLength, maxCharIntervalMs]);

  return { lastScannedAt };
}
