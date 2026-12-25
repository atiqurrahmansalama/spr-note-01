import React, { useMemo } from "react";
import { CheckIcon, AppearanceIcon } from "@/components/ui/Icons";
import { CollapsibleSettingCard } from "@/components/common";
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

  const getPaletteName = (p: any) => t(`palettes.${p.id}`, p.name);
  const getPaletteCategory = (p: any) => t(`palettes.${p.id}Category`, p.category);

  return (
    <CollapsibleSettingCard
      icon={AppearanceIcon}
      iconContainer
      title={t("colorPaletteTitle", "Color Palette")}
      subtitle={t(
        "colorPaletteDesc",
        "Choose the primary accent and surface tone for your workspace."
      )}
      summary={
        <>
          <span
            className="w-3.5 h-3.5 rounded-full shrink-0 border-0 shadow-2xs"
            style={{ backgroundColor: activeTheme.accentColor }}
          />
          <span className="hidden @[380px]:inline truncate max-w-[140px]">
            {getPaletteName(activeTheme)}
          </span>
        </>
      }
    >
      <div className="grid grid-cols-2 @[720px]:grid-cols-3 gap-2.5 @[480px]:gap-3">
        {palettes.map((p) => {
          const isSelected = p.id === themeId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setThemeId(p.id)}
              className={`p-3 @[480px]:p-3.5 rounded-2xl text-start transition-all cursor-pointer flex items-center justify-between gap-2 @[480px]:gap-3 select-none border-0 ${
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
                    {getPaletteName(p)}
                  </span>
                  <span className="hidden @[480px]:block text-[10px] theme-text-muted truncate">
                    {getPaletteCategory(p)}
                  </span>
                </div>
              </div>

              {isSelected && (
                <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-2xs shrink-0">
                  <CheckIcon className="w-3 h-3" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </CollapsibleSettingCard>
  );
};

export default ColorPaletteCard;
