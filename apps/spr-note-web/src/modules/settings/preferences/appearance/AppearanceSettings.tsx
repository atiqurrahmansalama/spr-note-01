import React from "react";
import { AppearanceIcon, RefreshIcon } from "@/components/ui/Icons";
import EmptyState from "@/components/ui/EmptyState";
import { useTheme } from "@/context/useTheme";
import { useFont } from "@/context/useFont";
import { useFeatureControl } from "@/context/FeatureControlContext";
import { useTranslation } from "@/i18n";
import "./locales";
import { soundSettings } from "@/stores/coreStore";
import {
  ThemeModeCard,
  ColorPaletteCard,
  FontTypographySection,
  SoundFeedbackCard,
} from "./components";

export interface AppearanceSettingsProps {
  hideHeader?: boolean;
  isEmbedded?: boolean;
}

export default function AppearanceSettings({
  hideHeader = false,
  isEmbedded = false,
}: AppearanceSettingsProps) {
  const { setThemeId, setModeId } = useTheme();
  const { resetDefaults } = useFont() as any;
  const { isSectionEnabled } = useFeatureControl();
  const { t } = useTranslation("appearance");

  const canSwitchMode = isSectionEnabled("appearance_mode_switcher");
  const canChangePalette = isSectionEnabled("appearance_theme_selector");
  const canCustomizeFont = isSectionEnabled("appearance_font_selector");
  const hasAnyEnabled = canSwitchMode || canChangePalette || canCustomizeFont;

  const handleResetDefaults = () => {
    if (canChangePalette) setThemeId("slate");
    if (canSwitchMode) setModeId("light");
    if (canCustomizeFont) resetDefaults();
    soundSettings.setSoundEnabled(true);
  };

  return (
    <div
      className={`w-full ${
        isEmbedded ? "max-w-none" : "max-w-3xl mx-auto"
      } flex flex-col items-center justify-start ${
        isEmbedded ? "pt-0 pb-12 sm:pb-16 px-0" : "py-4 px-3 sm:px-6 pb-12 sm:pb-16"
      } space-y-6 animate-fade-in theme-text-primary @container min-w-0`}
    >
      {/* 1. Header Card (shown when not embedded) */}
      {!hideHeader && (
        <div className="w-full theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col @sm:flex-row items-start @sm:items-center justify-between gap-3.5 @sm:gap-4 border-0">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 theme-bg-accent-soft rounded-2xl theme-accent shrink-0">
              <AppearanceIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm @sm:text-base font-bold theme-text-primary tracking-tight">
                {t("title", "Appearance & Customization")}
              </h2>
              <p className="text-xs theme-text-secondary mt-0.5">
                {t(
                  "subtitle",
                  "Personalize application theme presets, light/dark modes, and typography style."
                )}
              </p>
            </div>
          </div>

          {hasAnyEnabled && (
            <button
              type="button"
              onClick={handleResetDefaults}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary text-xs font-semibold transition cursor-pointer self-end @sm:self-center border-0"
            >
              <RefreshIcon className="w-3.5 h-3.5" />
              <span>{t("resetDefaults", "Reset Defaults")}</span>
            </button>
          )}
        </div>
      )}

      {!hasAnyEnabled ? (
        <div className="w-full theme-bg-surface rounded-3xl p-8 shadow-xs border-0">
          <EmptyState
            icon={AppearanceIcon}
            title={t("restrictedTitle", "Appearance Controls Disabled")}
            description={t(
              "restrictedDesc",
              "Theme mode, color palette, and font controls are currently managed by administrator policy."
            )}
          />
        </div>
      ) : (
        <>
          {canSwitchMode && <ThemeModeCard />}
          {canChangePalette && <ColorPaletteCard />}
          <SoundFeedbackCard />
          {canCustomizeFont && <FontTypographySection />}
        </>
      )}
    </div>
  );
}
