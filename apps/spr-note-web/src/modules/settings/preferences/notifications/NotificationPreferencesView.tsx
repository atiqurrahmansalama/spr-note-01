import React, { useState } from 'react';
import {
  BellIcon,
  CheckIcon,
  LaptopIcon,
  RefreshIcon,
  Volume2Icon,
  VolumeXIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useToast } from '@/context/ToastContext';
import {
  getDeviceNotificationPermission,
  getNotificationSoundMode,
  isDeviceNotificationSupported,
  playTestChime,
  requestDeviceNotificationPermission,
  setNotificationSoundMode,
  type NotificationSoundMode,
} from '@/modules/notifications/services/notificationSoundService';
import { useNotificationPreferencesTranslation } from './locales';

export interface NotificationPreferencesViewProps {
  hideHeader?: boolean;
  isEmbedded?: boolean;
}

export default function NotificationPreferencesView({
  hideHeader = false,
  isEmbedded = false,
}: NotificationPreferencesViewProps) {
  const { t } = useNotificationPreferencesTranslation();
  const { showToast } = useToast();

  const [soundMode, setSoundModeState] = useState<NotificationSoundMode>(
    getNotificationSoundMode()
  );
  const [devicePermission, setDevicePermission] = useState<NotificationPermission>(
    getDeviceNotificationPermission()
  );
  const deviceSupported = isDeviceNotificationSupported();

  const handleSoundModeChange = async (mode: NotificationSoundMode) => {
    setSoundModeState(mode);
    setNotificationSoundMode(mode);

    if (mode === 'APP_CHIME') {
      await playTestChime('APP_CHIME');
    } else if (mode === 'DEVICE_SOUND') {
      if (deviceSupported && Notification.permission === 'default') {
        const perm = await requestDeviceNotificationPermission();
        setDevicePermission(perm);
      }
      await playTestChime('DEVICE_SOUND');
    }
  };

  const handleTestAlert = async () => {
    if (
      soundMode === 'DEVICE_SOUND' &&
      deviceSupported &&
      Notification.permission === 'default'
    ) {
      const perm = await requestDeviceNotificationPermission();
      setDevicePermission(perm);
    }
    await playTestChime(soundMode);
    if (soundMode !== 'MUTE') {
      showToast(t('testDispatched', 'Test alert triggered'), 'info');
    }
  };

  const handleRequestDeviceAlerts = async () => {
    const perm = await requestDeviceNotificationPermission();
    setDevicePermission(perm);
    showToast(
      t('permissionUpdated', `Desktop notification permission: ${perm}`, { status: perm }),
      perm === 'granted' ? 'success' : 'info'
    );
  };

  const handleResetDefaults = () => {
    setSoundModeState('APP_CHIME');
    setNotificationSoundMode('APP_CHIME');
  };

  const modes: Array<{
    id: NotificationSoundMode;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'APP_CHIME',
      label: t('appChime', 'App Chime'),
      desc: t('appChimeDesc', 'Soft harmonic chime'),
      icon: Volume2Icon,
    },
    {
      id: 'DEVICE_SOUND',
      label: t('systemOs', 'System OS'),
      desc: t('systemOsDesc', 'Native device sound'),
      icon: LaptopIcon,
    },
    {
      id: 'MUTE',
      label: t('mute', 'Mute'),
      desc: t('muteDesc', 'Silent alerts only'),
      icon: VolumeXIcon,
    },
  ];

  const permissionStatusMeta = (() => {
    if (!deviceSupported) {
      return {
        badge: t('permissionUnsupported', 'Not Supported'),
        desc: t(
          'permissionUnsupportedDesc',
          'This browser environment does not support native desktop notifications.'
        ),
        toneClass: 'theme-bg-app theme-text-secondary',
      };
    }
    if (devicePermission === 'granted') {
      return {
        badge: t('permissionGranted', 'Enabled'),
        desc: t(
          'permissionGrantedDesc',
          'System desktop notifications are active on this device.'
        ),
        toneClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      };
    }
    if (devicePermission === 'denied') {
      return {
        badge: t('permissionDenied', 'Blocked by Browser'),
        desc: t(
          'permissionDeniedDesc',
          'Site notification permission is blocked. Allow it in your browser site settings.'
        ),
        toneClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
      };
    }
    return {
      badge: t('permissionDefault', 'Permission Needed'),
      desc: t(
        'permissionDefaultDesc',
        'Enable browser permission to receive native desktop alerts even when idle.'
      ),
      toneClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    };
  })();

  return (
    <div
      className={`w-full ${
        isEmbedded ? 'max-w-none' : 'max-w-3xl mx-auto'
      } flex flex-col items-center justify-start ${
        isEmbedded ? 'pt-0 pb-12 px-0' : 'py-4 px-3 @[560px]:px-6 pb-12'
      } space-y-6 animate-fade-in theme-text-primary @container min-w-0`}
    >
      {!hideHeader && (
        <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs flex flex-col @[520px]:flex-row items-start @[520px]:items-center justify-between gap-3.5 border-0">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-[var(--accent-main)]/15 rounded-2xl theme-accent shrink-0 border-0">
              <BellIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm @[520px]:text-base font-bold theme-text-primary tracking-tight">
                {t('title', 'Notification Preferences')}
              </h2>
              <p className="text-xs theme-text-secondary mt-0.5">
                {t(
                  'subtitle',
                  'Customize in-app alert chimes, native system notifications, and desktop permissions.'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary text-xs font-semibold transition cursor-pointer self-end @[520px]:self-center border-0"
          >
            <RefreshIcon className="w-3.5 h-3.5" />
            <span>{t('resetDefaults', 'Reset Defaults')}</span>
          </button>
        </div>
      )}

      {/* 1. Alert Tone & Delivery Mode */}
      <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
        <div className="flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-3 pb-1 border-0">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold theme-text-primary">
              {t('alertToneTitle', 'Alert Tone & Delivery Mode')}
            </h3>
            <p className="text-xs theme-text-secondary">
              {t(
                'alertToneDesc',
                'Choose how incoming in-app notifications announce themselves across devices.'
              )}
            </p>
          </div>

          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            icon={Volume2Icon}
            onClick={handleTestAlert}
            disabled={soundMode === 'MUTE'}
            className="shrink-0 self-start @[460px]:self-center"
          >
            {t('testAlert', 'Test Alert')}
          </CustomButton>
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
          {modes.map((m) => {
            const isSelected = soundMode === m.id;
            const IconComp = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSoundModeChange(m.id)}
                className={`p-4 rounded-2xl text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 select-none active:scale-98 border-0 ring-0 relative ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                    : 'theme-bg-app hover:theme-bg-elevated/40'
                }`}
              >
                {isSelected && (
                  <div className="absolute top-2.5 right-2.5 rtl:right-auto rtl:left-2.5 w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs">
                    <CheckIcon className="w-3 h-3" />
                  </div>
                )}

                <div
                  className={`p-2.5 rounded-xl transition border-0 ${
                    isSelected
                      ? 'theme-bg-accent theme-accent-text shadow-2xs'
                      : 'theme-bg-surface/80 theme-text-secondary'
                  }`}
                >
                  <IconComp className="w-5 h-5" />
                </div>
                <div>
                  <span
                    className={`text-xs font-bold block ${
                      isSelected ? 'theme-text-primary' : 'theme-text-secondary'
                    }`}
                  >
                    {m.label}
                  </span>
                  <span className="text-[10px] theme-text-muted block mt-0.5">{m.desc}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Desktop & Browser Alerts Card */}
      <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-4 border-0">
        <div className="flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold theme-text-primary">
              {t('deviceAlertsTitle', 'Desktop & Browser Alerts')}
            </h3>
            <p className="text-xs theme-text-secondary">
              {t(
                'deviceAlertsDesc',
                'Allow native OS popups when new announcements or urgent alerts arrive.'
              )}
            </p>
          </div>

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 self-start @[460px]:self-center border-0 ${permissionStatusMeta.toneClass}`}
          >
            {permissionStatusMeta.badge}
          </span>
        </div>

        <div className="p-4 rounded-2xl theme-bg-app border-0 flex flex-col @[480px]:flex-row @[480px]:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl theme-bg-surface flex items-center justify-center shrink-0 border-0">
              <BellIcon className="w-4 h-4 theme-accent" />
            </div>
            <p className="text-xs theme-text-secondary leading-relaxed">
              {permissionStatusMeta.desc}
            </p>
          </div>

          {deviceSupported && devicePermission === 'default' && (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleRequestDeviceAlerts}
              className="shrink-0 self-start @[480px]:self-center"
            >
              {t('enableDesktopAlerts', 'Enable Desktop Alerts')}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
}
