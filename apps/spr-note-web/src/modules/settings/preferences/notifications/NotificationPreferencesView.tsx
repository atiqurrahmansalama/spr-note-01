import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  BellIcon,
  ChevronRightIcon,
  Volume2Icon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useToast } from '@/context/ToastContext';
import {
  getDeviceNotificationPermission,
  isDeviceNotificationSupported,
  requestDeviceNotificationPermission,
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
  const navigate = useNavigate();
  const location = useLocation();

  const [devicePermission, setDevicePermission] = useState<NotificationPermission>(
    getDeviceNotificationPermission()
  );
  const deviceSupported = isDeviceNotificationSupported();

  const audioPath = location.pathname.startsWith('/personalize')
    ? '/personalize?section=audio'
    : '/preferences?section=audio';

  const handleRequestDeviceAlerts = async () => {
    const perm = await requestDeviceNotificationPermission();
    setDevicePermission(perm);
    showToast(
      t('permissionUpdated', `Desktop notification permission: ${perm}`, { status: perm }),
      perm === 'granted' ? 'success' : 'info'
    );
  };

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
        <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs flex items-center gap-3.5 border-0">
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
                'Manage native desktop and browser notification permissions.'
              )}
            </p>
          </div>
        </div>
      )}

      {/* 1. Desktop & Browser Alerts Card */}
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

      {/* 2. Redirect to Unified Audio & Sound Settings */}
      <button
        type="button"
        onClick={() => navigate(audioPath)}
        className="w-full theme-bg-surface hover:theme-bg-elevated/30 rounded-3xl p-5 @[560px]:p-6 shadow-xs flex items-center justify-between gap-3 border-0 cursor-pointer transition text-start"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="p-2.5 rounded-2xl theme-bg-app theme-accent shrink-0 border-0">
            <Volume2Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary truncate">
              {t('audioRedirectTitle', 'Audio & Sound Controls')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 truncate">
              {t(
                'audioRedirectDesc',
                'Alert chimes, mute mode, and scanner beeps are managed in Audio & Sound.'
              )}
            </p>
          </div>
        </div>
        <ChevronRightIcon className="w-4 h-4 theme-text-secondary shrink-0 rtl:rotate-180" />
      </button>
    </div>
  );
}
