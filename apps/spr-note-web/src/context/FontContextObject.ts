import { createContext } from "react";

export interface FontOption {
  id: string;
  name?: string;
  css: string;
  [key: string]: any;
}

export interface FontSizeOption {
  id: string;
  label?: string;
  px: string;
  [key: string]: any;
}

export interface FontContextValue {
  fontId: string;
  setFontId: (id: string) => void;
  fontSizeId: string;
  setFontSizeId: (sizeId: string) => void;
  activeFont: FontOption;
  globalFont: FontOption;
  activeFontSize: FontSizeOption;
  fontOptions: FontOption[];
  builtInFonts: FontOption[];
  customFonts: FontOption[];
  languageFonts: Record<string, string>;
  setLanguageFont: (langCode: string, nextFontId: string) => void;
  getFontForLanguage: (langCode: string) => FontOption;
  uploadCustomFont: (
    file: File,
    options?: { name?: string; targetLanguage?: string }
  ) => Promise<FontOption>;
  removeCustomFont: (targetId: string) => Promise<void>;
  fontSizes: FontSizeOption[];
  fontRevision: number;
  resetDefaults: () => void;
}

export const FontContext = createContext<FontContextValue | undefined>(undefined);
