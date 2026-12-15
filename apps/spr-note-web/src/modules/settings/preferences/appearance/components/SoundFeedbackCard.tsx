import React, { useState, useEffect } from "react";
import { Volume2Icon, VolumeXIcon, CheckIcon } from "@/components/ui/Icons";
import { useTranslation } from "@/i18n";
import { soundSettings } from "@/stores/coreStore";

/**
 * Sound & Audio Feedback Card inside Appearance Preferences.
 * Synchronizes QR scanner beep tones and interactive audio feedback globally.
 */
export const SoundFeedbackCard: React.FC = () => {
  const { t } = useTranslation("appearance");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    soundSettings.isSoundEnabled()
  );

  useEffect(() => {
    const syncSound = () => setSoundEnabled(soundSettings.isSoundEnabled());
    window.addEventListener("spr_sound_settings_updated", syncSound);
    return () => {
      window.removeEventListener("spr_sound_settings_updated", syncSound);
    };
  }, []);

  const options = [
    {
      id: "on",
      enabled: true,
      label: t("soundOn", "Sound On"),
      desc: t("soundOnDesc", "Play scanner confirmation beeps"),
      icon: Volume2Icon,
    },
    {
      id: "off",
      enabled: false,
      label: t("soundOff", "Muted"),
      desc: t("soundOffDesc", "Silent scanner & UI feedback"),
      icon: VolumeXIcon,
    },
  ];

  return (
    <div className="w-full theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs space-y-5 border-0">
      <div className="space-y-0.5 pb-1 flex items-center justify-between gap-2 border-0">
        <div>
          <h3 className="text-sm font-bold theme-text-primary">
            {t("soundFeedbackTitle", "Audio & Scanner Sound")}
          </h3>
          <p className="text-xs theme-text-secondary">
            {t(
              "soundFeedbackDesc",
              "Control confirmation beeps for QR attendance check-ins and scanner feedback."
            )}
          </p>
        </div>
        <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-lg theme-bg-app theme-text-secondary shrink-0">
          {soundEnabled ? t("soundOn", "Sound On") : t("soundOff", "Muted")}
        </span>
      </div>

      <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-3">
        {options.map((opt) => {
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
              className={`p-4 rounded-2xl text-start transition-all cursor-pointer flex items-center gap-3 select-none active:scale-98 border-0 relative ${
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
                className={`p-2.5 rounded-xl transition shrink-0 ${
                  isSelected
                    ? "theme-bg-accent theme-accent-text shadow-2xs"
                    : "theme-bg-surface/80 theme-text-secondary"
                }`}
              >
                <IconComp className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 pe-6">
                <span
                  className={`text-xs font-bold block ${
                    isSelected ? "theme-text-primary" : "theme-text-secondary"
                  }`}
                >
                  {opt.label}
                </span>
                <span className="text-[10px] theme-text-muted block mt-0.5 truncate">
                  {opt.desc}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SoundFeedbackCard;
