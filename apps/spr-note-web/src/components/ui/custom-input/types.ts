import type React from "react";
import type { LocalizedFieldInput, LocalizedValue } from "@/i18n/localizedEntity";
import type { TemplateScopeMode } from "@/hooks/useTemplateStore";

export type CustomInputVariant =
  | "default"
  | "filled"
  | "elevated"
  | "sub"
  | "app"
  | "card"
  | "borderless"
  | "compact-number";

export type CustomInputSize = "xs" | "sm" | "md" | "lg";

export interface CustomInputProps {
  id?: string;
  name?: string;
  type?: string;
  value?: any;
  defaultValue?: any;
  onChange?: (val: any, event?: any) => void;
  onBlur?: (e: React.FocusEvent<any>) => void;
  onFocus?: (e: React.FocusEvent<any>) => void;
  onKeyDown?: (e: React.KeyboardEvent<any>) => void;
  onKeyUp?: (e: React.KeyboardEvent<any>) => void;
  onClick?: (e: React.MouseEvent<any>) => void;
  onSelect?: (e: React.SyntheticEvent<any>) => void;
  onEnter?: (e: React.KeyboardEvent<any>) => void;
  onShiftEnter?: (e: React.KeyboardEvent<any>) => void;
  onEmptyBackspace?: (e: React.KeyboardEvent<any>) => void;
  onAdd?: (e: React.KeyboardEvent<any>) => void;
  onAddShift?: (e: React.KeyboardEvent<any>) => void;
  label?: React.ReactNode;
  subLabel?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  indicator?: React.ReactNode;
  actions?: React.ReactNode;
  required?: boolean;
  optional?: boolean;
  badge?: React.ReactNode;
  placeholder?: string | Record<string, string>;
  size?: CustomInputSize;
  variant?: CustomInputVariant;
  disabled?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
  error?: string | boolean | null;
  helperText?: React.ReactNode;
  success?: boolean;
  showSuccessState?: boolean;
  validate?: (val: any) => string | boolean | null | undefined;
  validateOn?: "blur" | "change" | "both";
  autoSanitize?: boolean;
  clearable?: boolean;
  onClear?: () => void;
  fullWidth?: boolean;
  compact?: boolean;
  containerClassName?: string;
  showPasswordToggle?: boolean;
  showDigitCounter?: boolean;
  showCharCount?: boolean;
  maxLength?: number;
  minLength?: number;
  min?: number;
  max?: number;
  step?: number | string;
  cyclic?: boolean;
  initialScrollValue?: number | string;
  allowDecimals?: boolean;
  allowNegative?: boolean;
  scrollable?: boolean;
  stepper?: boolean;
  currencySymbol?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  unit?: React.ReactNode;
  icon?: React.ComponentType<any> | null;
  startAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
  className?: string;
  inputClassName?: string;
  labelClassName?: string;
  wrapperClassName?: string;
  rows?: number;
  maxRows?: number;
  autoResize?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  enableTemplates?: boolean;
  templateCategory?: string;
  templateNamespace?: string;
  templateModule?: string;
  moduleKey?: string;
  userScoped?: boolean;
  templateScope?: TemplateScopeMode;
  category?: string;
  namespace?: string;
  templateInitialList?: Array<string | Record<string, any>>;
  templateMode?: "append" | "replace";
  showTemplateClear?: boolean;
  showTemplateSave?: boolean;
  showTemplateSaved?: boolean;
  showTemplateCount?: boolean;
  showTemplateSearch?: boolean;
  templateSearchable?: boolean;
  showTemplateEdit?: boolean;
  templateEditable?: boolean;
  showTemplateDelete?: boolean;
  templateDeletable?: boolean;
  showTemplateOnFocusOnly?: boolean;
  onManage?: (() => void) | null;
  manageLabel?: string;
  manageTitle?: string | null;
  onActionClick?: (() => void) | null;
  actionLabel?: React.ReactNode;
  actionTitle?: string | null;
  actionTo?: string | null;
  headerAction?: React.ReactNode;
  multiLanguage?: boolean;
  requireEnglish?: boolean;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: ((expanded: boolean) => void) | null;
  children?: React.ReactNode;
  expandableContentClassName?: string;
  bodyClassName?: string;
  dir?: "ltr" | "rtl" | "auto";
  style?: React.CSSProperties;
  [key: string]: any;
}

export type LocalizedFieldState = LocalizedValue | LocalizedFieldInput | null;
