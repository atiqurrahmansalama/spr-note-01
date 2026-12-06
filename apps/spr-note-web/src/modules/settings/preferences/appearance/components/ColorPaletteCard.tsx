import React, { useMemo } from "react";
import { CheckIcon } from "@/components/ui/Icons";
import { useTheme } from "@/context/useTheme";
import { THEME_PALETTES } from "@/constants/themeConstants";
import { useTranslation } from "@/i18n";

export const ColorPaletteCard: React.FC = () => {
  const { themeId, setThemeId } = useTheme();
  const { t } = useTranslation("appearance");

  const palettes = useMemo(() => THEME_PALETTES, []);
  const activeTheme = useMemo(
    () => palettes.find((p) => p.id === themeId) || palettes[0],
    [palettes, themeId]
  );

  return (
    <div className="w-full theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs space-y-5 border-0">
      <div className="flex items-center justify-between gap-2 pb-1 border-0">
        <div>
          <h3 className="text-sm font-bold theme-text-primary">
            {t("colorPaletteTitle", "Color Palette")}
          </h3>
          <p className="text-xs theme-text-secondary">
            {t(
              "colorPaletteDesc",
              "Choose the primary accent and surface tone for your workspace."
            )}
          </p>
        </div>
        <span className="text-xs font-mono font-bold theme-accent theme-bg-accent-soft px-2.5 py-0.5 rounded-lg shrink-0">
          {activeTheme.name}
        </span>
      </div>

      <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
        {palettes.map((p) => {
          const isSelected = p.id === themeId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setThemeId(p.id)}
              className={`p-3.5 rounded-2xl text-left rtl:text-right transition-all cursor-pointer flex items-center justify-between gap-3 select-none border-0 ${
                isSelected
                  ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                  : "theme-bg-app hover:theme-bg-elevated/40"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div
                  className="w-5 h-5 rounded-full shrink-0 shadow-xs border-0"
                  style={{ backgroundColor: p.accentColor }}
                />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold block theme-text-primary truncate">
                    {p.name}
                  </span>
                  <span className="text-[10px] theme-text-muted font-mono">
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
    </div>
  );
};

export default ColorPaletteCard;
