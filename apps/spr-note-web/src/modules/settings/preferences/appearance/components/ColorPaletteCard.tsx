import React, { useMemo, useState } from "react";
import { CheckIcon, ChevronIcon } from "@/components/ui/Icons";
import { useTheme } from "@/context/useTheme";
import { THEME_PALETTES } from "@/constants/themeConstants";
import { useTranslation } from "@/i18n";

export const ColorPaletteCard: React.FC = () => {
  const { themeId, setThemeId } = useTheme();
  const { t } = useTranslation("appearance");
  const [isOpen, setIsOpen] = useState(false);

  const palettes = useMemo(() => THEME_PALETTES, []);
  const activeTheme = useMemo(
    () => palettes.find((p) => p.id === themeId) || palettes[0],
    [palettes, themeId]
  );

  return (
    <div className="w-full theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs space-y-4 border-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 text-start cursor-pointer bg-transparent border-0 p-0 group"
        aria-expanded={isOpen}
      >
        <div className="min-w-0">
          <h3 className="text-sm font-bold theme-text-primary">
            {t("colorPaletteTitle", "Color Palette")}
          </h3>
          <p className="text-xs theme-text-secondary truncate">
            {t(
              "colorPaletteDesc",
              "Choose the primary accent and surface tone for your workspace."
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-2 text-xs font-semibold theme-text-primary theme-bg-app px-2.5 py-1.5 rounded-xl group-hover:theme-bg-elevated/40 transition">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0 border-0 shadow-2xs"
              style={{ backgroundColor: activeTheme.accentColor }}
            />
            <span className="hidden @[380px]:inline">{activeTheme.name}</span>
            <span className="theme-accent font-bold">
              {isOpen ? t("hideOptions", "Hide") : t("changeTheme", "Change Theme")}
            </span>
            <ChevronIcon
              className={`w-3.5 h-3.5 theme-accent transition-transform duration-200 ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="grid grid-cols-2 gap-2.5 @[480px]:gap-3 pt-1 animate-fade-in">
          {palettes.map((p) => {
            const isSelected = p.id === themeId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setThemeId(p.id)}
                className={`p-3 @[480px]:p-3.5 rounded-2xl text-left rtl:text-right transition-all cursor-pointer flex items-center justify-between gap-2 @[480px]:gap-3 select-none border-0 ${
                  isSelected
                    ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                    : "theme-bg-app hover:theme-bg-elevated/40"
                }`}
              >
                <div className="flex items-center gap-2.5 @[480px]:gap-3 min-w-0 flex-1">
                  <div
                    className="w-4 h-4 @[480px]:w-5 @[480px]:h-5 rounded-full shrink-0 shadow-xs border-0"
                    style={{ backgroundColor: p.accentColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-bold block theme-text-primary truncate">
                      {p.name}
                    </span>
                    <span className="text-[10px] theme-text-muted font-mono truncate block">
                      {p.category}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center justify-center">
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-2xs">
                      <CheckIcon className="w-3 h-3" />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ColorPaletteCard;
