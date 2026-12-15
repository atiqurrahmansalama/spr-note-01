import { useState, useRef, useEffect, useCallback } from 'react';

export interface UseCameraQrScannerOptions {
  onDetect: (decodedText: string) => void;
  debounceMs?: number;
  soundEnabled?: boolean;
  autoStart?: boolean;
}

export function playQrFeedbackTone(kind: 'success' | 'cooldown' | 'error') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1180, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.21);
    } else if (kind === 'cooldown') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.15);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      osc.frequency.setValueAtTime(180, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 380);
  } catch {
    // Ignore audio context blocks when autoplay policy restricts sound
  }
}

/**
 * Dual-Engine Browser & Mobile Camera QR/Barcode Scanner Hook.
 * Prefers hardware-accelerated `BarcodeDetector` when supported and transparently
 * lazy-loads `jsqr` canvas frame decoding for cross-browser compatibility.
 */
export function useCameraQrScanner({
  onDetect,
  debounceMs = 3500,
  autoStart = false,
}: UseCameraQrScannerOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRef = useRef<Map<string, number>>(new Map());
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;

  const [isScanning, setIsScanning] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchActive, setTorchActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [engineLabel, setEngineLabel] = useState<string>('IDLE');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchActive(false);
    setTorchSupported(false);
    setIsScanning(false);
    setEngineLabel('IDLE');
  }, []);

  const emitCode = useCallback(
    (rawValue: string) => {
      const code = String(rawValue || '').trim();
      if (!code) return;
      const now = Date.now();
      const lastTime = lastScannedRef.current.get(code) || 0;
      if (now - lastTime < debounceMs) return;
      lastScannedRef.current.set(code, now);
      if (lastScannedRef.current.size > 120) {
        const cutoff = now - debounceMs * 2;
        lastScannedRef.current.forEach((ts, k) => {
          if (ts < cutoff) lastScannedRef.current.delete(k);
        });
      }
      onDetectRef.current(code);
    },
    [debounceMs]
  );

  const startCamera = useCallback(
    async (modeOverride?: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      const targetFacing = modeOverride || facingMode;

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setCameraError('CAMERA_REQUIRES_HTTPS');
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError('CAMERA_API_UNAVAILABLE');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        const videoEl = videoRef.current;
        if (!videoEl) {
          stopCamera();
          return;
        }
        videoEl.srcObject = stream;
        await videoEl.play();

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        }

        setIsScanning(true);

        const NativeBarcodeDetector = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
        if (typeof NativeBarcodeDetector === 'function') {
          setEngineLabel('NATIVE_BARCODE_DETECTOR');
          const detector = new NativeBarcodeDetector({
            formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
          });

          let busy = false;
          let lastFrameAt = 0;
          const loop = (ts: number) => {
            if (!streamRef.current || !videoRef.current) return;
            if (!busy && ts - lastFrameAt >= 120 && videoRef.current.readyState >= 2) {
              lastFrameAt = ts;
              busy = true;
              detector
                .detect(videoRef.current)
                .then((codes: Array<{ rawValue?: string }>) => {
                  if (Array.isArray(codes) && codes.length > 0 && codes[0]?.rawValue) {
                    emitCode(codes[0].rawValue);
                  }
                })
                .catch(() => {})
                .finally(() => {
                  busy = false;
                });
            }
            rafRef.current = window.requestAnimationFrame(loop);
          };
          rafRef.current = window.requestAnimationFrame(loop);
        } else {
          setEngineLabel('JSQR_CANVAS');
          const jsQrMod = await import('jsqr');
          const jsQR = jsQrMod.default || (jsQrMod as unknown as typeof jsQrMod.default);
          if (!canvasRef.current) {
            canvasRef.current = document.createElement('canvas');
          }
          const canvas = canvasRef.current;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          let lastFrameAt = 0;

          const loop = (ts: number) => {
            if (!streamRef.current || !videoRef.current) return;
            if (ctx && ts - lastFrameAt >= 110 && videoRef.current.readyState >= 2) {
              lastFrameAt = ts;
              const vw = videoRef.current.videoWidth;
              const vh = videoRef.current.videoHeight;
              if (vw > 0 && vh > 0) {
                const maxDim = 640;
                const scale = Math.min(1, maxDim / Math.max(vw, vh));
                const cw = Math.round(vw * scale);
                const ch = Math.round(vh * scale);
                if (canvas.width !== cw) canvas.width = cw;
                if (canvas.height !== ch) canvas.height = ch;
                ctx.drawImage(videoRef.current, 0, 0, cw, ch);
                const imageData = ctx.getImageData(0, 0, cw, ch);
                const decoded = jsQR(imageData.data, cw, ch, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data) {
                  emitCode(decoded.data);
                }
              }
            }
            rafRef.current = window.requestAnimationFrame(loop);
          };
          rafRef.current = window.requestAnimationFrame(loop);
        }
      } catch (err: any) {
        stopCamera();
        setCameraError(err?.name || err?.message || 'CAMERA_ACCESS_DENIED');
      }
    },
    [facingMode, emitCode, stopCamera]
  );

  const toggleFacingMode = useCallback(() => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (isScanning) {
      startCamera(next);
    }
  }, [facingMode, isScanning, startCamera]);

  const toggleTorch = useCallback(async () => {
    if (!streamRef.current || !torchSupported) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;
    const nextState = !torchActive;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextState } as MediaTrackConstraintSet & { torch: boolean }],
      });
      setTorchActive(nextState);
    } catch {
      // Torch constraint unsupported on this camera device
    }
  }, [torchActive, torchSupported]);

  useEffect(() => {
    if (autoStart) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    videoRef,
    isScanning,
    facingMode,
    torchSupported,
    torchActive,
    cameraError,
    engineLabel,
    startCamera,
    stopCamera,
    toggleFacingMode,
    toggleTorch,
  };
}
