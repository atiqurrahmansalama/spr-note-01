import React, { useState, useRef, useMemo } from "react";
import {
  FontIcon,
  CheckIcon,
  ChevronIcon,
  UploadIcon,
  TrashIcon,
  GlobeIcon,
  SpinnerIcon,
} from "@/components/ui/Icons";
import CustomButton from "@/components/ui/CustomButton";
import { useFont } from "@/context/useFont";
import { useToast } from "@/context/ToastContext";
import { useTranslation, useI18n, type LanguageCode } from "@/i18n";

type FontTargetScope = "global" | LanguageCode;

const SAMPLE_PREVIEW_BY_SCOPE: Record<FontTargetScope, string> = {
  global: "Aa Bb Cc • 1 2 3 • TaleemOS Typography",
  en: "The quick brown fox jumps over the lazy dog • 0123456789",
  bn: "আমার সোনার বাংলা • শিক্ষার আলো • ০১২৩৪৫৬৭৮৯",
  ar: "القرآن الكريم • بسم الله الرحمن الرحيم • ١٢٣٤٥",
  ur: "نستعلیق خط • علم کی روشنی • ۰۱۲۳۴۵۶۷۸۹",
};

export const FontTypographySection: React.FC = () => {
  const {
    fontId,
    setFontId,
    fontSizeId,
    setFontSizeId,
    activeFontSize,
    fontOptions,
    languageFonts,
    setLanguageFont,
    getFontForLanguage,
    uploadCustomFont,
    removeCustomFont,
    fontSizes,
  } = useFont() as any;

  const { showToast } = useToast();
  const { t } = useTranslation("appearance");
  const { supportedLanguages } = useI18n();

  const [targetScope, setTargetScope] = useState<FontTargetScope>("global");
  const [isFontOpen, setIsFontOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scaleSectionRef = useRef<HTMLDivElement>(null);

  const handleFontSizeChange = (nextSizeId: string) => {
    const scrollContainer = scaleSectionRef.current?.closest(
      ".overflow-y-auto, .sidebar-screen-container"
    ) as HTMLElement | null;
    const prevScrollTop = scrollContainer?.scrollTop ?? window.scrollY;
    setFontSizeId(nextSizeId);
    requestAnimationFrame(() => {
      if (scrollContainer) {
        scrollContainer.scrollTop = prevScrollTop;
      } else {
        window.scrollTo({ top: prevScrollTop, behavior: "instant" as ScrollBehavior });
      }
      requestAnimationFrame(() => {
        if (scrollContainer) {
          scrollContainer.scrollTop = prevScrollTop;
        }
      });
    });
  };

  const scopeTabs = useMemo(() => {
    const base: Array<{ id: FontTargetScope; label: string; badge?: string }> = [
      { id: "global", label: t("globalDefaultScope", "Global (Default)") },
      { id: "en", label: t("langEn", "English (EN)"), badge: "EN" },
      { id: "bn", label: t("langBn", "Bengali (BN)"), badge: "BN" },
      { id: "ar", label: t("langAr", "Arabic (AR)"), badge: "AR" },
      { id: "ur", label: t("langUr", "Urdu (UR)"), badge: "UR" },
    ];
    // Show enabled languages prominently while allowing configuration across core scripts
    const enabledCodes = new Set(supportedLanguages.map((l) => l.code));
    return base.filter((tab) => tab.id === "global" || enabledCodes.has(tab.id as LanguageCode));
  }, [supportedLanguages, t]);

  const currentScopeFont = useMemo(() => {
    if (targetScope === "global") {
      return fontOptions.find((f: any) => f.id === fontId) || fontOptions[0];
    }
    return getFontForLanguage(targetScope);
  }, [targetScope, fontOptions, fontId, getFontForLanguage]);

  const isSelectedForScope = (candidateId: string): boolean => {
    if (targetScope === "global") {
      return candidateId === fontId;
    }
    const explicit = languageFonts?.[targetScope];
    if (explicit && explicit !== "auto") {
      return candidateId === explicit;
    }
    return candidateId === currentScopeFont?.id;
  };

  const handleSelectFont = (candidateId: string) => {
    if (targetScope === "global") {
      setFontId(candidateId);
    } else {
      setLanguageFont(targetScope, candidateId);
    }
  };

  const handleResetLanguageToAuto = (langCode: LanguageCode) => {
    setLanguageFont(langCode, "auto");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      setIsUploading(true);
      await uploadCustomFont(file, {
        targetLanguage: targetScope,
      });
      showToast(t("uploadSuccess", "Font uploaded and activated!"), "success");
    } catch (err: any) {
      showToast(
        err?.message || t("uploadErrorFallback", "Failed to load font file. Please verify it is a valid font."),
        "error"
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveCustom = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await removeCustomFont(id);
    showToast(t("customFontRemoved", "Custom font removed."), "success");
  };

  const sampleText = SAMPLE_PREVIEW_BY_SCOPE[targetScope] || SAMPLE_PREVIEW_BY_SCOPE.global;
  const previewFontCss = currentScopeFont?.css;

  return (
    <div className="space-y-6 w-full">
      {/* 1. Font Family, Per-Language Assignment & Custom Upload */}
      <div className="w-full theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs space-y-4 border-0">
        <button
          type="button"
          onClick={() => setIsFontOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-3 text-start cursor-pointer bg-transparent border-0 p-0 group"
          aria-expanded={isFontOpen}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl theme-bg-accent-soft theme-accent shrink-0 mt-0.5">
              <FontIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold theme-text-primary">
                {t("fontFamilyTitle", "Font & Language Typography")}
              </h3>
              <p className="text-xs theme-text-secondary truncate">
                {t(
                  "fontFamilyDesc",
                  "Assign fonts globally or customize a dedicated font per language, plus upload your own font files."
                )}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-2 text-xs font-semibold theme-text-primary theme-bg-app px-2.5 py-1.5 rounded-xl shrink-0 group-hover:theme-bg-elevated/40 transition">
            <span className="font-mono hidden @[420px]:inline truncate max-w-[140px]">
              {currentScopeFont?.name}
            </span>
            <span className="theme-accent font-bold">
              {isFontOpen ? t("hideOptions", "Hide") : t("changeFont", "Change Font")}
            </span>
            <ChevronIcon
              className={`w-3.5 h-3.5 theme-accent transition-transform duration-200 ${
                isFontOpen ? "rotate-180" : ""
              }`}
            />
          </span>
        </button>

        {isFontOpen && (
          <div className="space-y-5 pt-1 animate-fade-in">
            {/* Language Scope Selector Pills */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
              <GlobeIcon className="w-3.5 h-3.5 theme-accent" />
              <span>{t("assignByLanguageLabel", "Target Language Scope")}</span>
            </span>

            {targetScope !== "global" && languageFonts?.[targetScope] && (
              <button
                type="button"
                onClick={() => handleResetLanguageToAuto(targetScope as LanguageCode)}
                className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer bg-transparent border-0"
              >
                {t("useAutoDefault", "Auto (Recommended)")}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl theme-bg-app border-0">
            {scopeTabs.map((tab) => {
              const active = targetScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTargetScope(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border-0 flex items-center gap-1.5 ${
                    active
                      ? "theme-bg-accent theme-accent-text shadow-xs font-bold"
                      : "theme-text-secondary hover:theme-text-primary hover:theme-bg-surface/60"
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Font Upload Card */}
        <div className="p-4 rounded-2xl theme-bg-app border-0 flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-xs font-bold theme-text-primary">
              {t("customFontTitle", "Upload Custom Font")}
            </h4>
            <p className="text-[11px] theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                "customFontDesc",
                "Import .woff2, .woff, .ttf, or .otf font files (up to 5 MB) for instant offline use."
              )}
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".woff2,.woff,.ttf,.otf"
              onChange={handleFileChange}
              className="hidden"
            />
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={isUploading ? SpinnerIcon : UploadIcon}
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploading
                ? t("uploadingFont", "Loading Font...")
                : t("uploadFontBtn", "Upload Font File")}
            </CustomButton>
          </div>
        </div>

        {/* Font Options Grid (Includes Custom Uploaded + Built-in Options) */}
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
          {fontOptions.map((f: any) => {
            const isSelected = isSelectedForScope(f.id);
            return (
              <div
                key={f.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectFont(f.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelectFont(f.id);
                  }
                }}
                className={`p-3.5 rounded-2xl text-left rtl:text-right transition-all cursor-pointer flex flex-col justify-between gap-2.5 select-none border-0 ${
                  isSelected
                    ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                    : "theme-bg-app hover:theme-bg-elevated/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold theme-text-primary truncate">
                        {f.name}
                      </span>
                      {f.isCustom && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md theme-bg-accent-soft theme-accent">
                          {t("customBadge", "Custom")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {f.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => handleRemoveCustom(e, f.id)}
                        className="p-1.5 rounded-lg theme-text-secondary hover:theme-danger hover:bg-rose-500/10 transition-colors cursor-pointer bg-transparent border-0"
                        title={t("removeCustomFont", "Remove custom font")}
                        aria-label={t("removeCustomFont", "Remove custom font")}
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isSelected ? (
                      <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shrink-0 shadow-2xs">
                        <CheckIcon className="w-3 h-3" />
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md theme-bg-surface/80 theme-text-muted">
                        {f.category}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{ fontFamily: f.css }}
                  className={`p-2.5 rounded-xl text-xs truncate leading-relaxed border-0 ${
                    isSelected
                      ? "theme-bg-surface/90 theme-text-primary"
                      : "theme-bg-surface/80 theme-text-secondary"
                  }`}
                >
                  {sampleText}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Per-Language Font Assignment Summary */}
        <div className="pt-1 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary block">
            {t("assignedSummaryTitle", "Active Font Per Language")}
          </span>
          <div className="grid grid-cols-2 @[520px]:grid-cols-4 gap-2">
            {(["en", "bn", "ar", "ur"] as LanguageCode[]).map((langCode) => {
              const langFont = getFontForLanguage(langCode);
              const isActiveScope = targetScope === langCode;
              return (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => setTargetScope(langCode)}
                  className={`p-2.5 rounded-xl text-left rtl:text-right transition cursor-pointer border-0 ${
                    isActiveScope
                      ? "bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25"
                      : "theme-bg-app hover:theme-bg-elevated/40"
                  }`}
                >
                  <span className="text-[10px] font-mono uppercase font-bold theme-accent block">
                    {langCode}
                  </span>
                  <span className="text-xs font-semibold theme-text-primary truncate block mt-0.5">
                    {langFont?.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
          </div>
        )}
      </div>

      {/* 2. Typography Scale (Font Size) */}
      <div
        ref={scaleSectionRef}
        className="w-full theme-bg-surface rounded-3xl p-5 sm:p-6 shadow-xs space-y-5 border-0 [overflow-anchor:none]"
      >
        <div className="flex items-center justify-between gap-2 pb-1 border-0">
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t("typographyScaleTitle", "Typography Scale (Font Size)")}
            </h3>
            <p className="text-xs theme-text-secondary">
              {t(
                "typographyScaleDesc",
                "Scale text size across the entire application interface."
              )}
            </p>
          </div>
          <span className="text-xs font-mono font-bold theme-bg-app px-2.5 py-1 rounded-lg theme-accent shrink-0">
            {activeFontSize.name} ({activeFontSize.px})
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5 theme-bg-app p-1.5 rounded-2xl border-0">
          {fontSizes.map((s: any) => {
            const isSelected = s.id === fontSizeId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleFontSizeChange(s.id)}
                className={`py-2 px-1 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center justify-center select-none border-0 ${
                  isSelected
                    ? "theme-bg-surface theme-text-primary shadow-xs font-bold"
                    : "theme-text-secondary hover:theme-text-primary hover:theme-bg-surface/60 font-medium"
                }`}
                title={`${s.name} (${s.px})`}
              >
                <span className="text-xs leading-tight truncate">{s.name}</span>
                <span className="text-[10px] font-mono theme-text-muted">{s.px}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-3 pt-1">
          <input
            type="range"
            min="0"
            max={fontSizes.length - 1}
            step="1"
            value={Math.max(0, fontSizes.findIndex((s: any) => s.id === fontSizeId))}
            onChange={(e) => {
              const idx = parseInt(e.target.value, 10);
              if (fontSizes[idx]) {
                handleFontSizeChange(fontSizes[idx].id);
              }
            }}
            className="w-full accent-[var(--accent-main)] cursor-pointer h-2 bg-gray-200 dark:bg-gray-700/60 rounded-lg appearance-none border-0"
          />

          <div
            className="p-4 rounded-2xl theme-bg-app space-y-1.5 border-0"
            style={{ fontFamily: previewFontCss }}
          >
            <span className="text-[10px] font-mono uppercase tracking-wider theme-text-muted block">
              {t("livePreviewLabel", "Live Preview")} — {currentScopeFont?.name}
            </span>
            <p className="theme-text-primary font-medium leading-relaxed">
              {sampleText}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FontTypographySection;
