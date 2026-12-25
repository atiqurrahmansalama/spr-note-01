import React, { useState, useEffect } from "react";
import {
  BellIcon,
  Volume2Icon,
  VolumeXIcon,
  LaptopIcon,
  CheckIcon,
  RefreshIcon,
} from "@/components/ui/Icons";
import CustomButton from "@/components/ui/CustomButton";
import { useToast } from "@/context/ToastContext";
import { soundSettings } from "@/stores/coreStore";
import {
  getDeviceNotificationPermission,
  getNotificationSoundMode,
  isDeviceNotificationSupported,
  playTestChime,
  requestDeviceNotificationPermission,
  setNotificationSoundMode,
  type NotificationSoundMode,
} from "@/modules/notifications/services/notificationSoundService";
import { useAudioSettingsTranslation } from "./locales";

export interface AudioSoundSettingsViewProps {
  hideHeader?: boolean;
  isEmbedded?: boolean;
}

/**
 * Unified Audio & Sound Preferences View
 * Consolidates QR scanner/UI audio feedback, notification alert tones,
 * and native browser/desktop notification permissions into one clean screen.
 */
export default function AudioSoundSettingsView({
  hideHeader = false,
  isEmbedded = false,
}: AudioSoundSettingsViewProps) {
  const { t } = useAudioSettingsTranslation();
  const { showToast } = useToast();

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    soundSettings.isSoundEnabled()
  );
  const [soundMode, setSoundModeState] = useState<NotificationSoundMode>(() =>
    getNotificationSoundMode()
  );
  const [devicePermission, setDevicePermission] = useState<NotificationPermission>(
    getDeviceNotificationPermission()
  );
  const deviceSupported = isDeviceNotificationSupported();

  useEffect(() => {
    const syncSound = () => setSoundEnabled(soundSettings.isSoundEnabled());
    window.addEventListener("spr_sound_settings_updated", syncSound);
    return () => {
      window.removeEventListener("spr_sound_settings_updated", syncSound);
    };
  }, []);

  const handleSoundModeChange = async (mode: NotificationSoundMode) => {
    setSoundModeState(mode);
    setNotificationSoundMode(mode);

    if (mode === "APP_CHIME") {
      await playTestChime("APP_CHIME");
    } else if (mode === "DEVICE_SOUND") {
      if (deviceSupported && Notification.permission === "default") {
        const perm = await requestDeviceNotificationPermission();
        setDevicePermission(perm);
      }
      await playTestChime("DEVICE_SOUND");
    }
  };

  const handleTestAlert = async () => {
    if (
      soundMode === "DEVICE_SOUND" &&
      deviceSupported &&
      getDeviceNotificationPermission() === "default"
    ) {
      const perm = await requestDeviceNotificationPermission();
      setDevicePermission(perm);
    }
    await playTestChime(soundMode);
    if (soundMode !== "MUTE") {
      showToast(t("testDispatched", "Test alert triggered"), "info");
    }
  };

  const handleRequestDeviceAlerts = async () => {
    const perm = await requestDeviceNotificationPermission();
    setDevicePermission(perm);
    showToast(
      t("permissionUpdated", `Desktop notification permission: ${perm}`, { status: perm }),
      perm === "granted" ? "success" : "info"
    );
  };

  const handleResetDefaults = () => {
    setSoundEnabled(true);
    soundSettings.setSoundEnabled(true);
    setSoundModeState("APP_CHIME");
    setNotificationSoundMode("APP_CHIME");
    showToast(t("defaultsRestored", "Audio settings restored to defaults."), "success");
  };

  const scannerOptions = [
    {
      id: "on",
      enabled: true,
      label: t("soundOn", "Sound On"),
      desc: t("soundOnDesc", "Play confirmation beeps"),
      icon: Volume2Icon,
    },
    {
      id: "off",
      enabled: false,
      label: t("soundOff", "Muted"),
      desc: t("soundOffDesc", "Silent scanner & UI mode"),
      icon: VolumeXIcon,
    },
  ];

  const alertModes: Array<{
    id: NotificationSoundMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "APP_CHIME",
      label: t("appChime", "App Chime"),
      icon: Volume2Icon,
    },
    {
      id: "DEVICE_SOUND",
      label: t("systemOs", "System OS"),
      icon: LaptopIcon,
    },
    {
      id: "MUTE",
      label: t("mute", "Mute"),
      icon: VolumeXIcon,
    },
  ];

  const permissionStatusMeta = (() => {
    if (!deviceSupported) {
      return {
        badge: t("permissionUnsupported", "Not Supported"),
        desc: t(
          "permissionUnsupportedDesc",
          "This browser environment does not support native desktop notifications."
        ),
        toneClass: "theme-bg-app theme-text-secondary",
      };
    }
    if (devicePermission === "granted") {
      return {
        badge: t("permissionGranted", "Enabled"),
        desc: t(
          "permissionGrantedDesc",
          "System desktop notifications are active on this device."
        ),
        toneClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      };
    }
    if (devicePermission === "denied") {
      return {
        badge: t("permissionDenied", "Blocked by Browser"),
        desc: t(
          "permissionDeniedDesc",
          "Site notification permission is blocked. Allow it in your browser site settings."
        ),
        toneClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
      };
    }
    return {
      badge: t("permissionDefault", "Permission Needed"),
      desc: t(
        "permissionDefaultDesc",
        "Enable browser permission to receive native desktop alerts even when idle."
      ),
      toneClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    };
  })();

  return (
    <div
      className={`w-full ${
        isEmbedded ? "max-w-none" : "max-w-3xl mx-auto"
      } flex flex-col items-center justify-start ${
        isEmbedded ? "pt-0 pb-12 px-0" : "py-4 px-3 @[560px]:px-6 pb-12"
      } space-y-6 animate-fade-in theme-text-primary @container min-w-0`}
    >
      {!hideHeader && (
        <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs flex flex-col @[520px]:flex-row items-start @[520px]:items-center justify-between gap-3.5 border-0">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-[var(--accent-main)]/15 rounded-2xl theme-accent shrink-0 border-0">
              <Volume2Icon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm @[520px]:text-base font-bold theme-text-primary tracking-tight">
                {t("title", "Audio & Sound")}
              </h2>
              <p className="hidden @[480px]:block text-xs theme-text-secondary mt-0.5">
                {t(
                  "subtitle",
                  "Manage QR scanner confirmation beeps, notification alert chimes, and system sound behavior."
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
            <span>{t("resetDefaults", "Reset Defaults")}</span>
          </button>
        </div>
      )}

      {/* 1. Scanner & UI Sound Feedback */}
      <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
        <div className="space-y-0.5 pb-1 flex items-center justify-between gap-2 border-0">
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t("scannerSoundTitle", "Scanner & UI Sound Feedback")}
            </h3>
            <p className="hidden @[480px]:block text-xs theme-text-secondary mt-0.5">
              {t(
                "scannerSoundDesc",
                "Control confirmation beeps for QR attendance check-ins, entry/exit scans, and quick actions."
              )}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-lg theme-bg-app theme-text-secondary shrink-0">
            {soundEnabled ? t("soundOn", "Sound On") : t("soundOff", "Muted")}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 @[480px]:gap-3">
          {scannerOptions.map((opt) => {
            const isSelected = soundEnabled === opt.enabled;
            const IconComp = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSoundEnabled(opt.enabled);
                  soundSettings.setSoundEnabled(opt.enabled);
                }}
                className={`p-3.5 @[480px]:p-4 rounded-2xl text-start transition-all cursor-pointer flex items-center gap-2.5 @[480px]:gap-3 select-none active:scale-98 border-0 relative ${
                  isSelected
                    ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                    : "theme-bg-app hover:theme-bg-elevated/40"
                }`}
              >
                {isSelected && (
                  <div className="absolute top-2.5 end-2.5 w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs">
                    <CheckIcon className="w-3 h-3" />
                  </div>
                )}

                <div
                  className={`p-2 @[480px]:p-2.5 rounded-xl transition shrink-0 ${
                    isSelected
                      ? "theme-bg-accent theme-accent-text shadow-2xs"
                      : "theme-bg-surface/80 theme-text-secondary"
                  }`}
                >
                  <IconComp className="w-4 h-4 @[480px]:w-5 @[480px]:h-5" />
                </div>
                <div className="min-w-0 flex-1 pe-5">
                  <span
                    className={`text-xs font-bold block ${
                      isSelected ? "theme-text-primary" : "theme-text-secondary"
                    }`}
                  >
                    {opt.label}
                  </span>
                  <span className="hidden @[480px]:block text-[10px] theme-text-muted mt-0.5 truncate">
                    {opt.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Notification Alert Tone (Always 3 in 1 row even on small screens, no subline) */}
      <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5 border-0">
        <div className="flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-3 pb-1 border-0">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold theme-text-primary">
              {t("alertToneTitle", "Notification Alert Tone")}
            </h3>
            <p className="hidden @[480px]:block text-xs theme-text-secondary mt-0.5">
              {t(
                "alertToneDesc",
                "Choose how incoming in-app notifications announce themselves across your devices."
              )}
            </p>
          </div>

          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            icon={Volume2Icon}
            onClick={handleTestAlert}
            disabled={soundMode === "MUTE"}
            className="shrink-0 self-start @[460px]:self-center"
          >
            {t("testAlert", "Test Alert")}
          </CustomButton>
        </div>

        <div className="grid grid-cols-3 gap-2 @[480px]:gap-3">
          {alertModes.map((m) => {
            const isSelected = soundMode === m.id;
            const IconComp = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSoundModeChange(m.id)}
                className={`p-3 @[480px]:p-4 rounded-2xl text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 select-none active:scale-98 border-0 ring-0 relative ${
                  isSelected
                    ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                    : "theme-bg-app hover:theme-bg-elevated/40"
                }`}
              >
                {isSelected && (
                  <div className="absolute top-2 end-2 w-4 h-4 @[480px]:w-5 @[480px]:h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs">
                    <CheckIcon className="w-2.5 h-2.5 @[480px]:w-3 @[480px]:h-3" />
                  </div>
                )}

                <div
                  className={`p-2 @[480px]:p-2.5 rounded-xl transition border-0 ${
                    isSelected
                      ? "theme-bg-accent theme-accent-text shadow-2xs"
                      : "theme-bg-surface/80 theme-text-secondary"
                  }`}
                >
                  <IconComp className="w-4 h-4 @[480px]:w-5 @[480px]:h-5" />
                </div>
                <span
                  className={`text-[11px] @[480px]:text-xs font-bold block truncate max-w-full ${
                    isSelected ? "theme-text-primary" : "theme-text-secondary"
                  }`}
                >
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Desktop & Browser Notification Permissions */}
      <div className="w-full theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-4 border-0">
        <div className="flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold theme-text-primary">
              {t("deviceAlertsTitle", "Desktop & Browser Alerts")}
            </h3>
            <p className="hidden @[480px]:block text-xs theme-text-secondary mt-0.5">
              {t(
                "deviceAlertsDesc",
                "Allow native OS popups when new announcements or urgent alerts arrive."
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

          {deviceSupported && devicePermission === "default" && (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleRequestDeviceAlerts}
              className="shrink-0 self-start @[480px]:self-center"
            >
              {t("enableDesktopAlerts", "Enable Desktop Alerts")}
            </CustomButton>
          )}
        </div>
      </div>
    </div>
  );
}
