import React, { useState, useRef } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import {
  CameraIcon,
  BarcodeScannerIcon,
  BoltIcon,
  ArrowsRightLeftIcon,
  Volume2Icon,
  VolumeXIcon,
  QrCodeIcon,
  AlertCircleIcon,
} from '@/components/ui/Icons';

export interface CameraScannerViewportProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isScanning: boolean;
  cameraError: string | null;
  engineLabel: string;
  torchSupported: boolean;
  torchActive: boolean;
  soundEnabled: boolean;
  usbListening: boolean;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onSwitchCamera: () => void;
  onToggleTorch: () => void;
  onToggleSound: () => void;
  onManualOrHardwareSubmit: (code: string, channel: 'USB_HID' | 'CAMERA') => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  compact?: boolean;
}

/**
 * Dual-Channel Capture Viewport:
 * Combines live Camera QR/Barcode video stream with USB HID hardware scanner
 * auto-listening and manual/handheld wedge input fallback.
 */
export const CameraScannerViewport: React.FC<CameraScannerViewportProps> = ({
  videoRef,
  isScanning,
  cameraError,
  engineLabel,
  torchSupported,
  torchActive,
  soundEnabled,
  usbListening,
  onStartCamera,
  onStopCamera,
  onSwitchCamera,
  onToggleTorch,
  onToggleSound,
  onManualOrHardwareSubmit,
  t,
  compact = false,
}) => {
  const [manualCode, setManualCode] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    onManualOrHardwareSubmit(cleaned, 'USB_HID');
    setManualCode('');
    inputRef.current?.focus();
  };

  return (
    <div className="@container rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-4">
      {/* Camera Stage */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl theme-bg-app border-0 ${
          compact ? 'h-56' : 'h-64 @[520px]:h-72'
        } flex items-center justify-center`}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          className={`w-full h-full object-cover transition-opacity duration-200 ${
            isScanning ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {isScanning ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="relative w-44 h-44 @[520px]:w-52 @[520px]:h-52 rounded-2xl shadow-lg">
              <span className="absolute top-0 start-0 w-6 h-6 border-t-2 border-s-2 border-[var(--accent-main)] rounded-tl-xl" />
              <span className="absolute top-0 end-0 w-6 h-6 border-t-2 border-e-2 border-[var(--accent-main)] rounded-tr-xl" />
              <span className="absolute bottom-0 start-0 w-6 h-6 border-b-2 border-s-2 border-[var(--accent-main)] rounded-bl-xl" />
              <span className="absolute bottom-0 end-0 w-6 h-6 border-b-2 border-e-2 border-[var(--accent-main)] rounded-br-xl" />
            </div>
            <div className="absolute top-3 start-3 px-2.5 py-1 rounded-full theme-bg-surface/90 text-[10px] font-bold uppercase tracking-wider theme-accent shadow-xs">
              {engineLabel === 'NATIVE_BARCODE_DETECTOR' ? 'HW QR' : 'SCAN'}
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 gap-3">
            <div className="w-12 h-12 rounded-2xl theme-bg-accent-soft flex items-center justify-center theme-accent">
              <QrCodeIcon className="w-6 h-6" />
            </div>
            {cameraError ? (
              <div className="max-w-xs space-y-1">
                <p className="text-xs font-semibold theme-danger flex items-center justify-center gap-1.5">
                  <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {cameraError === 'CAMERA_REQUIRES_HTTPS'
                      ? t(
                          'cameraRequiresHttps',
                          'Camera access requires HTTPS on phone/network URLs. Open via HTTPS (Tailscale Serve https://*.ts.net) or use manual/USB scan.'
                        )
                      : t(
                          'cameraUnavailable',
                          'Camera permission denied or unavailable. You can still scan using a USB hardware scanner or manual ID entry.'
                        )}
                  </span>
                </p>
              </div>
            ) : (
              <p className="text-xs theme-text-secondary max-w-xs">
                {t('emptyFeedDesc', 'Point a camera or scan an ID card with your USB/Bluetooth QR reader to record attendance immediately.')}
              </p>
            )}
            <CustomButton
              variant="primary"
              size="sm"
              icon={CameraIcon}
              onClick={onStartCamera}
            >
              {t('startCamera', 'Start Camera')}
            </CustomButton>
          </div>
        )}
      </div>

      {/* Camera & Sound Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CustomButton
            variant={isScanning ? 'secondary' : 'primary'}
            size="sm"
            icon={CameraIcon}
            onClick={isScanning ? onStopCamera : onStartCamera}
          >
            {isScanning
              ? t('stopCamera', 'Stop Camera')
              : t('startCamera', 'Start Camera')}
          </CustomButton>

          {isScanning && (
            <CustomButton
              variant="ghost"
              size="sm"
              icon={ArrowsRightLeftIcon}
              onClick={onSwitchCamera}
            >
              {t('switchCamera', 'Switch Camera')}
            </CustomButton>
          )}

          {isScanning && torchSupported && (
            <CustomButton
              variant={torchActive ? 'primary' : 'ghost'}
              size="sm"
              icon={BoltIcon}
              onClick={onToggleTorch}
            >
              {t('toggleTorch', 'Flashlight')}
            </CustomButton>
          )}
        </div>

        <CustomButton
          variant="ghost"
          size="sm"
          icon={soundEnabled ? Volume2Icon : VolumeXIcon}
          onClick={onToggleSound}
        >
          {soundEnabled ? t('soundOn', 'Beep On') : t('soundOff', 'Muted')}
        </CustomButton>
      </div>

      {/* USB HID / Manual ID Capture Strip */}
      <div className="rounded-2xl theme-bg-sub p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold theme-text-secondary">
          <span className="flex items-center gap-1.5">
            <BarcodeScannerIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span>
              {t(
                'scannerReady',
                'USB HID / Bluetooth scanner listening automatically'
              )}
            </span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              usbListening
                ? 'theme-bg-success-soft theme-success'
                : 'theme-bg-surface theme-text-muted'
            }`}
          >
            {usbListening ? 'HID READY' : 'PAUSED'}
          </span>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col @[460px]:flex-row gap-2">
          <input
            ref={inputRef}
            data-qr-scanner-input="true"
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={t(
              'manualPlaceholder',
              'Scan badge with USB scanner or enter Student / Staff ID...'
            )}
            className="flex-1 h-10 px-3.5 rounded-xl theme-bg-surface border-0 text-xs sm:text-sm theme-text-primary placeholder:theme-text-muted focus:outline-none shadow-2xs"
          />
          <CustomButton type="submit" variant="primary" size="sm">
            {t('submitScan', 'Verify & Mark')}
          </CustomButton>
        </form>
      </div>
    </div>
  );
};
