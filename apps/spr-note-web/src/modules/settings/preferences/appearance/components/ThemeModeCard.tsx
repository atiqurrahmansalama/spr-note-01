import React from "react";
import { SunIcon, MoonIcon, SystemModeIcon, CheckIcon } from "@/components/ui/Icons";
import { useTheme } from "@/context/useTheme";
import { useTranslation } from "@/i18n";

export const ThemeModeCard: React.FC = () => {
  const { modeId, setModeId } = useTheme();
  const { t } = useTranslation("appearance");

  const modes = [
    {
      id: "light",
      label: t("modeLight", "Light"),
      icon: SunIcon,
      desc: t("modeLightDesc", "Crisp bright interface"),
    },
    {
      id: "dark",
      label: t("modeDark", "Dark"),
      icon: MoonIcon,
      desc: t("modeDarkDesc", "Sleek eye-friendly dark"),
    },
    {
      id: "system",
      label: t("modeSystem", "System"),
      icon: SystemModeIcon,
      desc: t("modeSystemDesc", "Syncs with device OS"),
    },
  ];

  const activeModeLabel = modes.find((m) => m.id === modeId)?.label || modeId;

  return (
    <div className="w-full theme-bg-surface rounded-3xl p-4 @[520px]:p-6 shadow-xs space-y-5 border-0 @container min-w-0">
      <div className="space-y-0.5 pb-1 flex items-center justify-between gap-2 border-0">
        <div className="min-w-0">
          <h3 className="text-sm font-bold theme-text-primary">
            {t("themeModeTitle", "Theme Mode")}
          </h3>
          <p className="hidden @[480px]:block text-xs theme-text-secondary mt-0.5">
            {t(
              "themeModeDesc",
              "Select between crisp light mode, sleek dark mode, or automatic device sync."
            )}
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg theme-bg-app theme-text-secondary shrink-0">
          {activeModeLabel}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {modes.map((m) => {
          const isSelected = modeId === m.id;
          const IconComp = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setModeId(m.id)}
              className={`p-4 rounded-2xl text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 select-none active:scale-98 border-0 relative ${
                isSelected
                  ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                  : "theme-bg-app hover:theme-bg-elevated/40"
              }`}
            >
              {isSelected && (
                <div className="absolute top-2.5 right-2.5 rtl:right-auto rtl:left-2.5 w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs">
                  <CheckIcon className="w-3 h-3" />
                </div>
              )}

              <div
                className={`p-2.5 rounded-xl transition ${
                  isSelected
                    ? "theme-bg-accent theme-accent-text shadow-2xs"
                    : "theme-bg-surface/80 theme-text-secondary"
                }`}
              >
                <IconComp className="w-5 h-5" />
              </div>
              <div>
                <span
                  className={`text-xs font-bold block ${
                    isSelected ? "theme-text-primary" : "theme-text-secondary"
                  }`}
                >
                  {m.label}
                </span>
                <span className="text-[10px] theme-text-muted hidden @[440px]:block mt-0.5">
                  {m.desc}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ThemeModeCard;
