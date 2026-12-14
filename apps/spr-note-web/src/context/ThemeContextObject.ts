import type React from "react";
import { createContext } from "react";

export type ThemeModeId = "light" | "dark" | "system";
export type ResolvedThemeMode = "light" | "dark";

export interface ThemeContextValue {
  themeId: string;
  setThemeId: React.Dispatch<React.SetStateAction<string>>;
  modeId: ThemeModeId | string;
  setModeId: React.Dispatch<React.SetStateAction<string>>;
  cycleMode: () => void;
  effectiveMode: ResolvedThemeMode;
  systemMode: ResolvedThemeMode;
  activeTheme: any;
  activeMode: any;
  palettes: any[];
  modes: any[];
  resetTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);
