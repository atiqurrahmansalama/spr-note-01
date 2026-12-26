import React from "react";
import type { LanguageConfig } from "@/i18n/types";
import { getLocalizedPlaceholder, type LocalizedValue } from "@/i18n/localizedEntity";

export interface CustomInputMultiLangFieldProps {
  inputId: string;
  languages: LanguageConfig[];
  localizedMap: LocalizedValue | null;
  normalizedType: string;
  disabled?: boolean;
  readOnly?: boolean;
  requireEnglish?: boolean;
  placeholder?: string;
  label?: React.ReactNode;
  sizeContainerClasses: string;
  variantClasses: string;
  stateClasses: string;
  multiLangTextareaRefs: React.MutableRefObject<Record<string, HTMLTextAreaElement | null>>;
  onFieldChange: (
    langCode: string,
    nextVal: string,
    changeOptions?: { isComposing?: boolean; prevTextOverride?: string }
  ) => void;
  fitTextareaHeight: (el: HTMLTextAreaElement | null) => void;
}

/**
 * Renders stacked expanded inputs/textareas for each active enabled language
 * with automatic RTL/LTR badge alignment and script-appropriate font families.
 */
export default function CustomInputMultiLangField({
  inputId,
  languages,
  localizedMap,
  normalizedType,
  disabled,
  readOnly,
  requireEnglish,
  placeholder,
  label,
  sizeContainerClasses,
  variantClasses,
  stateClasses,
  multiLangTextareaRefs,
  onFieldChange,
  fitTextareaHeight,
}: CustomInputMultiLangFieldProps) {
  return (
    <div className="w-full space-y-2 animate-fade-in">
      {languages.map((lang) => {
        const langVal = localizedMap ? localizedMap[lang.code] || "" : "";
        const badge = lang.code.toUpperCase();
        const isRTL = lang.dir === "rtl";

        return (
          <div
            key={lang.code}
            className={`relative flex ${
              normalizedType === "textarea" ? "items-start" : "items-center"
            } w-full transition-all duration-150 ${sizeContainerClasses} ${variantClasses} ${stateClasses}`}
          >
            {!isRTL && (
              <div
                className={`mr-3 shrink-0 text-xs font-bold theme-text-secondary uppercase tracking-wider font-mono select-none pointer-events-none ${
                  normalizedType === "textarea" ? "pt-1" : ""
                }`}
              >
                {badge}
                {requireEnglish && lang.code === "en" && (
                  <span className="theme-danger ml-0.5">*</span>
                )}
              </div>
            )}

            {normalizedType === "textarea" ? (
              <textarea
                ref={(el) => {
                  if (el) {
                    multiLangTextareaRefs.current[lang.code] = el;
                  } else {
                    delete multiLangTextareaRefs.current[lang.code];
                  }
                }}
                id={`${inputId}-${lang.code}`}
                lang={lang.code}
                inputMode="text"
                autoCapitalize={lang.code === "en" ? "sentences" : "off"}
                data-keyboard-lang={lang.code}
                rows={1}
                disabled={disabled}
                readOnly={readOnly}
                dir={lang.dir}
                value={langVal}
                onChange={(e) => {
                  const isComposing = Boolean((e.nativeEvent as InputEvent)?.isComposing);
                  onFieldChange(lang.code, e.target.value, { isComposing });
                  fitTextareaHeight(e.target);
                }}
                onCompositionEnd={(e) => {
                  onFieldChange(lang.code, e.currentTarget.value, { isComposing: false });
                  fitTextareaHeight(e.currentTarget);
                }}
                placeholder={getLocalizedPlaceholder(placeholder, lang.code, typeof label === "string" ? label : "")}
                className={`w-full bg-transparent border-none outline-none font-normal theme-text-primary placeholder:theme-text-secondary placeholder:opacity-50 focus:placeholder-transparent text-[15px] @[560px]:text-sm select-text resize-none leading-5 ${
                  isRTL ? "text-right" : "text-left"
                }`}
                style={{ fontFamily: `var(--font-${lang.code}, ${lang.fontFamily})` }}
              />
            ) : (
              <input
                id={`${inputId}-${lang.code}`}
                lang={lang.code}
                inputMode="text"
                autoCapitalize={lang.code === "en" ? "words" : "off"}
                data-keyboard-lang={lang.code}
                type="text"
                disabled={disabled}
                readOnly={readOnly}
                dir={lang.dir}
                value={langVal}
                onChange={(e) => {
                  const isComposing = Boolean((e.nativeEvent as InputEvent)?.isComposing);
                  onFieldChange(lang.code, e.target.value, { isComposing });
                }}
                onCompositionEnd={(e) => {
                  onFieldChange(lang.code, e.currentTarget.value, { isComposing: false });
                }}
                placeholder={getLocalizedPlaceholder(placeholder, lang.code, typeof label === "string" ? label : "")}
                className={`w-full bg-transparent border-none outline-none font-normal theme-text-primary placeholder:theme-text-secondary placeholder:opacity-50 focus:placeholder-transparent text-[15px] @[560px]:text-sm select-text ${
                  isRTL ? "text-right" : "text-left"
                }`}
                style={{ fontFamily: `var(--font-${lang.code}, ${lang.fontFamily})` }}
              />
            )}

            {isRTL && (
              <div
                className={`ml-3 shrink-0 text-xs font-bold theme-text-secondary uppercase tracking-wider font-mono select-none pointer-events-none ${
                  normalizedType === "textarea" ? "pt-1" : ""
                }`}
              >
                {badge}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
