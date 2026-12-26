import React, {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import {
  AlertCircleIcon,
  CalendarIcon,
  CheckCircleIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  GlobeIcon,
  HashIcon,
  IdentificationIcon,
  LockClosedIcon,
  MailIcon,
  MinusIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
} from "../Icons";
import IconButton from "../IconButton";
import TemplateActionToolbar from "../TemplateActionToolbar";
import { useUndoRedo } from "@/context/useUndoRedo";
import {
  INPUT_TYPE_CONFIGS,
  sanitizeDecimal,
  sanitizeNumeric,
  sanitizePhone,
  validateBDPhone,
  validateSmartPhone,
  validateBRN,
  validateEmail,
  validateNID,
  validateNumber,
  validateURL,
} from "@/utils/inputValidators";
import { focusNextInput, focusPrevInput } from "@/utils/keyboardUtils";
import {
  getLocalizedPlaceholder,
  hasAnyLanguageContent,
  normalizeLocalizedValue,
} from "@/i18n/localizedEntity";
import type { CustomInputProps } from "./types";
import { useTranslation } from "@/i18n/useTranslation";
import { useCustomInputMultiLang } from "./useCustomInputMultiLang";
import { useCustomInputTemplates } from "./useCustomInputTemplates";
import CustomInputCollapsible from "./CustomInputCollapsible";
import CustomInputMultiLangField from "./CustomInputMultiLangField";

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const UR_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

/**
 * Normalizes Bengali / Arabic / Urdu digits entered or pasted into an input
 * back into canonical ASCII 0-9 digits so validation and storage remain clean.
 */
function normalizeDigitsToLatin(raw: string): string {
  if (!raw) return raw;
  return raw
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(UR_DIGITS.indexOf(d)));
}

/**
 * Maps ASCII 0-9 digits to localized numerals for display when numeralSystem === 'LOCALIZED'.
 */
function localizeInputDigits(raw: string, language: string, numeralSystem: string): string {
  if (!raw || numeralSystem !== "LOCALIZED" || language === "en") return raw;
  const table = language === "bn" ? BN_DIGITS : language === "ar" ? AR_DIGITS : language === "ur" ? UR_DIGITS : null;
  if (!table) return raw;
  return raw.replace(/[0-9]/g, (d) => table[Number(d)]);
}

/**
 * Formats a numeric decimal string with South Asian (Lakh / Crore) commas
 * while preserving partial decimals (e.g., "100000." -> "1,00,000.").
 */
function formatSouthAsianCurrencyInput(raw: string): string {
  if (!raw) return "";
  const clean = raw.replace(/,/g, "");
  const dotIdx = clean.indexOf(".");
  const intRaw = (dotIdx >= 0 ? clean.slice(0, dotIdx) : clean).replace(/[^0-9]/g, "");
  const decRaw = dotIdx >= 0 ? clean.slice(dotIdx + 1).replace(/[^0-9]/g, "") : "";
  if (!intRaw && dotIdx < 0) return "";
  const normalizedInt = intRaw || "0";
  const formattedInt =
    normalizedInt.length <= 3
      ? normalizedInt
      : `${normalizedInt.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${normalizedInt.slice(-3)}`;
  return dotIdx >= 0 ? `${formattedInt}.${decRaw}` : formattedInt;
}

/**
 * Enterprise Modular CustomInput Component (TypeScript)
 *
 * Reusable input orchestrator supporting text, numeric wheel/stepper, phone, NID, BRN,
 * email, password, search, currency, auto-growing textarea with inline `/` Saved Templates,
 * multi-language stacks, and collapsible accordion mode.
 */
const CustomInput = forwardRef<any, CustomInputProps>(function CustomInput(
  {
    id,
    name,
    type = "text",
    value,
    defaultValue,
    onChange,
    onBlur,
    onFocus,
    onKeyDown,
    onKeyUp,
    onClick,
    onSelect,
    onEnter,
    onShiftEnter,
    onEmptyBackspace,
    onAdd,
    onAddShift,
    label,
    subLabel,
    title,
    description,
    indicator,
    actions,
    required = false,
    optional = false,
    badge,
    placeholder,
    size = "md",
    variant = "default",
    disabled = false,
    readOnly = false,
    autoFocus = false,
    autoComplete,
    error: explicitError,
    helperText,
    success: explicitSuccess,
    showSuccessState = false,
    validate,
    validateOn = "blur",
    autoSanitize = true,
    clearable = false,
    showPasswordToggle = true,
    showDigitCounter,
    showCharCount = false,
    maxLength,
    minLength,
    min,
    max,
    step = 1,
    cyclic = true,
    initialScrollValue,
    allowDecimals = true,
    allowNegative = false,
    scrollable = true,
    stepper = false,
    currencySymbol = "৳",
    prefix,
    suffix,
    unit,
    icon: CustomIcon,
    startAdornment,
    endAdornment,
    className = "",
    inputClassName = "",
    labelClassName = "",
    wrapperClassName = "",
    rows = 3,
    maxRows = 4,
    autoResize = false,
    inputMode,
    enableTemplates = false,
    templateCategory,
    templateNamespace,
    templateModule,
    moduleKey,
    userScoped = true,
    templateScope,
    category,
    namespace,
    templateInitialList = [],
    templateMode = "append",
    showTemplateClear = true,
    showTemplateSave = true,
    showTemplateSaved = true,
    showTemplateCount = true,
    showTemplateSearch = true,
    templateSearchable,
    showTemplateEdit = true,
    templateEditable,
    showTemplateDelete = true,
    templateDeletable,
    showTemplateOnFocusOnly = false,
    onManage = null,
    manageLabel = "Manage",
    manageTitle = null,
    onActionClick = null,
    actionLabel = null,
    actionTitle = null,
    actionTo = null,
    headerAction = null,
    multiLanguage = false,
    requireEnglish = false,
    collapsible = false,
    defaultExpanded = false,
    expanded: controlledExpanded,
    onToggle = null,
    children = null,
    expandableContentClassName = "",
    bodyClassName = "",
    ...restProps
  },
  forwardedRef
) {
  const autoId = useId();
  const inputId = id || autoId;
  const innerRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  useImperativeHandle(forwardedRef, () => innerRef.current);

  const normalizedType = (type || "text").toLowerCase();
  const config = INPUT_TYPE_CONFIGS[normalizedType] || INPUT_TYPE_CONFIGS.text;
  const effectiveMaxLength = maxLength !== undefined ? maxLength : config.maxLength;

  const resolvedTemplateCategory =
    category || templateCategory || namespace || templateNamespace || name || "general";
  const resolvedTemplateModule = templateModule || moduleKey || undefined;

  let undoRedoCtx: any = null;
  try {
    undoRedoCtx = useUndoRedo();
  } catch {
    // Fallback outside UndoRedoProvider
  }

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<any>(
    defaultValue !== undefined ? defaultValue : ""
  );
  const [showPassword, setShowPassword] = useState(false);
  const [, setIsFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const [validationError, setValidationError] = useState("");

  const { t: tCommon, formatNumber: formatCommonNumber, language: uiLanguage, numeralSystem: uiNumeralSystem } = useTranslation("common");
  const isCollapsible = Boolean(collapsible || type === "collapsible");
  const [internalExpanded, setInternalExpanded] = useState(Boolean(defaultExpanded));
  const isControlledExpanded = controlledExpanded !== undefined;
  const isExpanded = isCollapsible
    ? isControlledExpanded
      ? Boolean(controlledExpanded)
      : internalExpanded
    : false;

  const handleCollapsibleToggle = () => {
    if (!isCollapsible || disabled || readOnly) return;
    if (isControlledExpanded) {
      onToggle?.(!isExpanded);
    } else {
      setInternalExpanded((prev) => {
        const next = !prev;
        onToggle?.(next);
        return next;
      });
    }
  };

  const triggerValidationRef = useRef<(val: any) => void>(() => {});

  const multiLangState = useCustomInputMultiLang({
    multiLanguage,
    type,
    name,
    id: inputId,
    label,
    value,
    defaultValue,
    isControlled,
    requireEnglish,
    validateOn,
    onChange,
    setInternalValue,
    triggerValidation: (val) => triggerValidationRef.current(val),
  });

  const {
    isMultiLang,
    currentLang,
    activeMultiLanguages,
    isMultiLangExpanded,
    toggleMultiLangExpanded,
    localizedMap,
    primaryLang,
    handleMultiLangFieldChange,
    multiLangFilledCount,
    multiLangTextareaRefs,
  } = multiLangState;

  // Track which language key is displayed when collapsed so spaces & cross-script detection never truncate fallback text
  const collapsedDisplayLang = useMemo(() => {
    if (!isMultiLang || !primaryLang) return primaryLang?.code || "en";
    if (localizedMap && localizedMap[primaryLang.code] !== undefined && localizedMap[primaryLang.code] !== "") {
      return primaryLang.code;
    }
    if (localizedMap && localizedMap.en && String(localizedMap.en).trim().length > 0) {
      return "en";
    }
    return primaryLang.code;
  }, [isMultiLang, primaryLang, localizedMap]);

  const currentValue = isMultiLang
    ? localizedMap && primaryLang
      ? localizedMap[collapsedDisplayLang] ?? ""
      : typeof value === "string"
      ? value
      : ""
    : isControlled
    ? value ?? ""
    : internalValue;
  const stringValue = String(currentValue);

  const runValidation = (val: any): string => {
    if (isMultiLang) {
      const map =
        typeof val === "object" && val !== null
          ? val
          : localizedMap || normalizeLocalizedValue(val, currentLang);
      if (required && !hasAnyLanguageContent(map)) {
        return "This field is required.";
      }
      if (requireEnglish && !String(map?.en || "").trim()) {
        return "English entry is required.";
      }
      return "";
    }

    const str = String(val ?? "").trim();
    if (required && str === "") return "This field is required.";
    if (str === "") return "";
    if (minLength && str.length < minLength) return `Minimum ${minLength} characters required.`;

    if (normalizedType === "bd-phone") {
      if (!validateBDPhone(str)) return "Enter a valid 11-digit BD mobile number (01[3-9]XXXXXXXX or +8801[3-9]XXXXXXXX).";
    } else if (normalizedType === "phone" || normalizedType === "tel") {
      const check = validateSmartPhone(str);
      if (!check.valid) {
        return check.region === "BD"
          ? "Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX)."
          : "Enter a valid international phone number (7–15 digits, optional + country code).";
      }
    } else if (normalizedType === "nid" || normalizedType === "national-id") {
      if (!validateNID(str)) return "Enter a valid 10, 13, or 17-digit NID number.";
    } else if (normalizedType === "brn" || normalizedType === "birth-certificate") {
      if (!validateBRN(str)) return "Enter a valid 17-digit Birth Certificate number.";
    } else if (normalizedType === "email") {
      if (!validateEmail(str)) return "Enter a valid email address.";
    } else if (normalizedType === "url") {
      if (!validateURL(str)) return "Enter a valid URL (including http/https).";
    } else if (normalizedType === "number" || normalizedType === "currency") {
      if (!validateNumber(str, { min, max, allowDecimals, allowNegative })) {
        if (min !== undefined && max !== undefined) return `Value must be between ${min} and ${max}.`;
        if (min !== undefined) return `Value must be at least ${min}.`;
        if (max !== undefined) return `Value cannot exceed ${max}.`;
        return "Enter a valid numeric amount.";
      }
    }

    if (validate) {
      const customErr = validate(val);
      if (typeof customErr === "string" && customErr.trim()) return customErr;
      if (customErr === false) return "Invalid value.";
    }
    return "";
  };

  triggerValidationRef.current = (val: any) => {
    setValidationError(runValidation(val));
  };

  useEffect(() => {
    if (touched && validationError) {
      const errorMsg = runValidation(isMultiLang ? localizedMap : currentValue);
      if (!errorMsg) setValidationError("");
    }
  }, [touched, validationError, isMultiLang, localizedMap, currentValue]);

  const handleValueChange = (rawInput: any, event?: any) => {
    let sanitized = typeof rawInput === "string" &&
      ["number", "currency", "phone", "bd-phone", "nid", "national-id", "brn", "birth-certificate"].includes(normalizedType)
      ? normalizeDigitsToLatin(rawInput)
      : rawInput;
    if (autoSanitize && typeof sanitized === "string") {
      if (normalizedType === "phone" || normalizedType === "bd-phone") {
        sanitized = sanitizePhone(sanitized);
      } else if (
        normalizedType === "nid" ||
        normalizedType === "national-id" ||
        normalizedType === "brn" ||
        normalizedType === "birth-certificate"
      ) {
        sanitized = sanitizeNumeric(sanitized);
      } else if (normalizedType === "number") {
        sanitized = allowDecimals
          ? sanitizeDecimal(sanitized, allowNegative)
          : sanitizeNumeric(sanitized);
      } else if (normalizedType === "currency") {
        sanitized = sanitizeDecimal(sanitized.replace(/,/g, ""), false);
      }
    }

    if (effectiveMaxLength && typeof sanitized === "string" && sanitized.length > effectiveMaxLength) {
      sanitized = sanitized.slice(0, effectiveMaxLength);
    }

    if (isMultiLang && primaryLang) {
      const isComposing = Boolean(event?.nativeEvent?.isComposing);
      handleMultiLangFieldChange(collapsedDisplayLang, String(sanitized), {
        isComposing,
        prevTextOverride: stringValue,
      });
      return;
    }

    if (!isControlled) {
      setInternalValue(sanitized);
    }
    if (validateOn === "change" || validateOn === "both") {
      triggerValidationRef.current(sanitized);
    }
    if (onChange) {
      const syntheticEvent =
        event && event.target
          ? event
          : {
              target: { name, value: sanitized, id: inputId },
              currentTarget: { name, value: sanitized, id: inputId },
              type: "change",
              preventDefault: () => {},
              stopPropagation: () => {},
            };
      onChange(sanitized, syntheticEvent);
    }
  };

  const templatesState = useCustomInputTemplates({
    enableTemplates: Boolean(enableTemplates),
    isTextareaElement: normalizedType === "textarea",
    disabled,
    readOnly,
    resolvedCategory: resolvedTemplateCategory,
    resolvedModule: resolvedTemplateModule,
    initialTemplates: templateInitialList as any,
    userScoped,
    scopeMode: templateScope,
    stringValue,
    innerRef,
    undoRedoCtx,
    onApplyValue: (nextVal) => handleValueChange(nextVal),
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const targetEl = e.target;
    const rawVal = targetEl.value;
    const caret = targetEl.selectionStart;
    handleValueChange(rawVal, e);
    if (targetEl && typeof caret === "number") {
      templatesState.lastSelectionRef.current = {
        start: caret,
        end: typeof targetEl.selectionEnd === "number" ? targetEl.selectionEnd : caret,
      };
      if (enableTemplates && normalizedType === "textarea" && !disabled && !readOnly) {
        templatesState.inspectSlashCaret(rawVal, caret);
      }
    }
  };

  const handleFocus = (e: React.FocusEvent<any>) => {
    setIsFocused(true);
    templatesState.syncSelectionFromElement(e.target);
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<any>) => {
    if (e.target && typeof e.target.selectionStart === "number") {
      templatesState.lastSelectionRef.current = {
        start: e.target.selectionStart,
        end: typeof e.target.selectionEnd === "number" ? e.target.selectionEnd : e.target.selectionStart,
      };
    }
    setIsFocused(false);
    setTouched(true);

    if (validateOn === "blur" || validateOn === "both") {
      triggerValidationRef.current(isMultiLang ? localizedMap : stringValue);
    }

    if (normalizedType === "number" && stringValue !== "") {
      let num = parseFloat(stringValue);
      if (!isNaN(num)) {
        let changed = false;
        if (min !== undefined && num < min) {
          num = min;
          changed = true;
        }
        if (max !== undefined && num > max) {
          num = max;
          changed = true;
        }
        if (changed) handleValueChange(num.toString(), e);
      }
    }

    onBlur?.(e);
  };

  const updateNumberValue = (stepAmount: number) => {
    const numericStep = typeof step === "number" ? step : parseFloat(String(step)) || 1;
    const numStep = typeof stepAmount === "number" ? stepAmount : parseFloat(String(stepAmount)) || numericStep;
    const effectiveMin = min !== undefined ? Number(min) : !allowNegative ? 0 : undefined;
    const effectiveMax = max !== undefined ? Number(max) : undefined;

    let current = parseFloat(stringValue);
    if (isNaN(current)) {
      if (
        initialScrollValue !== undefined &&
        initialScrollValue !== null &&
        initialScrollValue !== "" &&
        !isNaN(Number(initialScrollValue))
      ) {
        let base = Number(initialScrollValue);
        if (effectiveMin !== undefined && base < effectiveMin) base = effectiveMin;
        if (effectiveMax !== undefined && base > effectiveMax) base = effectiveMax;
        current = base + numStep;
      } else {
        current =
          numStep > 0
            ? effectiveMin !== undefined
              ? effectiveMin
              : 0
            : effectiveMax !== undefined
            ? effectiveMax
            : effectiveMin !== undefined
            ? effectiveMin
            : 0;
      }
    } else {
      current += numStep;
    }

    if (cyclic && effectiveMin !== undefined && effectiveMax !== undefined && effectiveMax >= effectiveMin) {
      if (current > effectiveMax) current = effectiveMin;
      else if (current < effectiveMin) current = effectiveMax;
    } else {
      if (effectiveMin !== undefined && current < effectiveMin) current = effectiveMin;
      if (effectiveMax !== undefined && current > effectiveMax) current = effectiveMax;
    }

    if (allowDecimals) {
      const stepStr = numericStep.toString();
      const precision = stepStr.includes(".") ? (stepStr.split(".")[1] || "").length : 2;
      current = parseFloat(current.toFixed(precision));
    } else {
      current = Math.round(current);
    }

    handleValueChange(current.toString());
  };

  const updateNumberValueRef = useRef(updateNumberValue);
  updateNumberValueRef.current = updateNumberValue;

  const handleKeyDown = (e: React.KeyboardEvent<any>) => {
    if (templatesState.handleSlashKeyDown(e)) return;

    onKeyDown?.(e);
    if (e.defaultPrevented) return;

    const isCmdOrCtrl = e.metaKey || e.ctrlKey;
    if (isCmdOrCtrl && e.key.toLowerCase() === "z" && !e.shiftKey && !e.altKey && undoRedoCtx?.canUndo) {
      e.preventDefault();
      undoRedoCtx.undo();
      return;
    }
    if (
      isCmdOrCtrl &&
      ((e.key.toLowerCase() === "z" && e.shiftKey) || (e.key.toLowerCase() === "y" && !e.shiftKey)) &&
      undoRedoCtx?.canRedo
    ) {
      e.preventDefault();
      undoRedoCtx.redo();
      return;
    }

    if (normalizedType === "number") {
      const numericStep = typeof step === "number" ? step : parseFloat(String(step)) || 1;
      const target = e.target as HTMLInputElement;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        updateNumberValue(numericStep);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updateNumberValue(-numericStep);
        return;
      }
      if (e.key === "ArrowLeft" && target.selectionStart === 0) {
        e.preventDefault();
        focusPrevInput(innerRef.current);
        return;
      }
      if (e.key === "ArrowRight" && target.selectionEnd === stringValue.length) {
        e.preventDefault();
        focusNextInput(innerRef.current);
        return;
      }
      if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd" || e.key === ",") {
        const addHandler = e.shiftKey && onAddShift ? onAddShift : onAdd || onAddShift;
        if (addHandler) {
          e.preventDefault();
          addHandler(e);
          return;
        }
      }
    }

    if (e.key === "Enter") {
      if (e.shiftKey && onShiftEnter) {
        e.preventDefault();
        onShiftEnter(e);
      } else if (onEnter) {
        e.preventDefault();
        onEnter(e);
      }
    } else if (e.key === "Backspace" && stringValue === "" && onEmptyBackspace) {
      e.preventDefault();
      onEmptyBackspace(e);
    }
  };

  useEffect(() => {
    if (normalizedType !== "number" || !scrollable || disabled || readOnly) return;
    const inputEl = innerRef.current;
    if (!inputEl) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const numericStep = typeof step === "number" ? step : parseFloat(String(step)) || 1;
      updateNumberValueRef.current?.(e.deltaY < 0 ? numericStep : -numericStep);
    };
    inputEl.addEventListener("wheel", onWheel, { passive: false });
    return () => inputEl.removeEventListener("wheel", onWheel);
  }, [normalizedType, scrollable, disabled, readOnly, step]);

  const shouldAutoGrowTextarea = Boolean(normalizedType === "textarea" && (autoResize || isMultiLang));
  const resolvedTextareaRows = shouldAutoGrowTextarea ? 1 : rows;

  const fitTextareaHeight = (el: HTMLTextAreaElement | null) => {
    if (!el || !shouldAutoGrowTextarea) return;
    el.style.height = "auto";
    const computedLineHeight = parseFloat(window.getComputedStyle(el).lineHeight || "") || 20;
    const capLines = Math.max(1, Number(maxRows) || 4);
    const maxHeight = Math.round(computedLineHeight * capLines) + 4;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  };

  useEffect(() => {
    if (!shouldAutoGrowTextarea) return;
    fitTextareaHeight(innerRef.current as HTMLTextAreaElement | null);
    Object.values(multiLangTextareaRefs.current).forEach((el) => {
      if (el) fitTextareaHeight(el);
    });
  }, [stringValue, localizedMap, isMultiLangExpanded, shouldAutoGrowTextarea, maxRows]);

  const isCompactNumber = variant === "compact-number";
  const isBorderless = variant === "borderless";

  let sizeContainerClasses =
    {
      xs: isCompactNumber ? "h-[30px]" : "min-h-[30px] h-[30px] px-2.5 py-1 text-xs theme-radius-input-xs",
      sm: isCompactNumber ? "h-[38px]" : "min-h-[38px] px-3 py-1.5 text-sm @[560px]:text-xs theme-radius-input-sm",
      md: isCompactNumber
        ? "h-[44px]"
        : "min-h-[44px] px-4 py-2 text-base @[560px]:text-sm theme-radius-input-md",
      lg: isCompactNumber ? "h-[52px]" : "min-h-[52px] px-5 py-3 text-base theme-radius-input-lg",
    }[size] || "min-h-[44px] px-4 py-2 text-base @[560px]:text-sm theme-radius-input-md";

  if (isBorderless) sizeContainerClasses = "w-full h-full p-0 min-h-0";

  const isInvalid = Boolean(explicitError || (touched && validationError));
  const activeError = explicitError || validationError;
  const hasValue = isMultiLang ? hasAnyLanguageContent(localizedMap) : stringValue.trim() !== "";
  const isValid = Boolean(explicitSuccess || (showSuccessState && touched && !isInvalid && hasValue));

  let variantClasses = "theme-input-surface border-0 ring-0 transition-all duration-150";
  if (variant === "filled" || variant === "elevated") {
    variantClasses = "theme-bg-elevated border-0 ring-0 transition-all duration-150";
  } else if (variant === "app") {
    variantClasses = "theme-input-surface border-0 ring-0 transition-all duration-150";
  } else if (variant === "card") {
    variantClasses = "theme-bg-surface border-0 ring-0 shadow-2xs transition-all duration-150 hover:theme-input-hover";
  } else if (isBorderless) {
    variantClasses = "bg-transparent border-0 outline-none shadow-none";
  }

  let stateClasses = "";
  if (!isBorderless) {
    if (disabled) stateClasses = "opacity-55 cursor-not-allowed theme-input-surface border-0";
    else if (readOnly) stateClasses = "cursor-default theme-input-surface opacity-85 border-0";
    else if (isInvalid) {
      stateClasses =
        "theme-input-error focus-within:theme-input-error-focus";
    } else if (isValid) {
      stateClasses =
        "hover:theme-input-hover focus-within:theme-input-success-focus";
    } else {
      stateClasses =
        "hover:theme-input-hover focus-within:theme-input-focus";
    }
  }

  let iconElement: React.ReactNode = null;
  if (CustomIcon) iconElement = <CustomIcon className="w-4 h-4 shrink-0 theme-accent opacity-90" />;
  else if (normalizedType === "search") iconElement = <SearchIcon className="w-4 h-4 shrink-0 theme-text-secondary opacity-70" />;
  else if (normalizedType === "phone" || normalizedType === "bd-phone") iconElement = <PhoneIcon className="w-4 h-4 shrink-0 theme-accent opacity-80" />;
  else if (["nid", "national-id", "brn", "birth-certificate"].includes(normalizedType)) {
    iconElement = <IdentificationIcon className="w-4 h-4 shrink-0 theme-accent opacity-80" />;
  } else if (normalizedType === "email") iconElement = <MailIcon className="w-4 h-4 shrink-0 theme-accent opacity-80" />;
  else if (normalizedType === "password") iconElement = <LockClosedIcon className="w-4 h-4 shrink-0 theme-text-secondary opacity-70" />;
  else if (normalizedType === "date" || normalizedType === "datetime-local") {
    iconElement = <CalendarIcon className="w-4 h-4 shrink-0 theme-accent opacity-80" />;
  }

  const defaultIconNode = iconElement ? (
    <div className="mr-3 shrink-0 flex items-center justify-center select-none pointer-events-none">
      {iconElement}
    </div>
  ) : null;

  const renderCounterBadge = () => {
    const shouldShowDigitCounter =
      showDigitCounter !== undefined ? showDigitCounter : config.showDigitCounter;

    if (shouldShowDigitCounter && stringValue.length > 0) {
      if (normalizedType === "phone" || normalizedType === "bd-phone") {
        const targetLen = stringValue.startsWith("+880") ? 14 : stringValue.startsWith("880") ? 13 : 11;
        const count = stringValue.length;
        const ok = count === targetLen;
        return (
          <span
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-all border-0 ${
              ok
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "theme-bg-app theme-text-secondary"
            }`}
          >
            <HashIcon className="w-2.5 h-2.5 opacity-70" />
            {formatCommonNumber(count)}/{formatCommonNumber(targetLen)}
          </span>
        );
      }

      if (["nid", "national-id", "brn", "birth-certificate"].includes(normalizedType)) {
        const cleanDigits = stringValue.replace(/\D/g, "");
        const count = cleanDigits.length;
        const targetLen =
          normalizedType === "brn" || normalizedType === "birth-certificate"
            ? 17
            : count <= 10
            ? 10
            : count <= 13
            ? 13
            : 17;
        const ok =
          normalizedType === "brn" || normalizedType === "birth-certificate"
            ? count === 17
            : count === 10 || count === 13 || count === 17;
        return (
          <span
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-all border-0 ${
              ok
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "theme-bg-app theme-text-secondary"
            }`}
          >
            <HashIcon className="w-2.5 h-2.5 opacity-70" />
            {formatCommonNumber(count)}/{formatCommonNumber(targetLen)}
          </span>
        );
      }
    }

    if (showCharCount && effectiveMaxLength) {
      return (
        <span className="text-[10px] font-mono theme-text-secondary opacity-70">
          {formatCommonNumber(stringValue.length)}/{formatCommonNumber(effectiveMaxLength)}
        </span>
      );
    }
    return null;
  };

  let resolvedHtmlType = "text";
  if (normalizedType === "password") resolvedHtmlType = showPassword ? "text" : "password";
  else if (["date", "time", "datetime-local", "color"].includes(normalizedType)) resolvedHtmlType = normalizedType;

  const resolvedInputMode =
    inputMode ||
    config.inputMode ||
    (normalizedType === "number" || normalizedType === "currency"
      ? allowDecimals
        ? "decimal"
        : "numeric"
      : "text");

  const effectivePlaceholder =
    isMultiLang && primaryLang
      ? getLocalizedPlaceholder(placeholder, primaryLang.code, typeof label === "string" ? label : "")
      : placeholder !== undefined
      ? placeholder
      : config.defaultPlaceholder || (typeof label === "string" ? `Enter ${label}...` : "");

  const formattedDisplayValue = useMemo(() => {
    if (normalizedType === "currency") {
      return localizeInputDigits(formatSouthAsianCurrencyInput(stringValue), uiLanguage, uiNumeralSystem);
    }
    if (["number", "phone", "bd-phone", "nid", "national-id", "brn", "birth-certificate"].includes(normalizedType)) {
      return localizeInputDigits(stringValue, uiLanguage, uiNumeralSystem);
    }
    return stringValue;
  }, [normalizedType, stringValue, uiLanguage, uiNumeralSystem]);

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    handleValueChange("");
    innerRef.current?.focus();
  };

  return (
    <div
      className={`text-left font-sans ${
        isBorderless && !label && !subLabel && !badge && !optional
          ? wrapperClassName || "w-full h-full"
          : `w-full ${wrapperClassName}`
      }`}
    >
      {!isCollapsible &&
        (label ||
          subLabel ||
          badge ||
          optional ||
          enableTemplates ||
          headerAction ||
          onManage ||
          onActionClick ||
          actionTo ||
          actionLabel ||
          isMultiLang) && (
          <div className={`flex items-center justify-between gap-2 ${size === "xs" ? "mb-1" : "mb-2"}`}>
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              {label && (
                <label
                  htmlFor={inputId}
                  className={`block truncate ${
                    size === "xs"
                      ? "text-[10px] font-semibold theme-text-secondary tracking-tight"
                      : "text-xs font-bold theme-text-secondary uppercase tracking-wider"
                  } ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"} ${labelClassName}`}
                >
                  {label} {required && <span className="text-[var(--danger-text)] font-semibold ml-0.5">*</span>}
                </label>
              )}
              {optional && (
                <span className="text-[10px] font-semibold theme-text-secondary opacity-60 uppercase tracking-wider">
                  ({tCommon("optionalTag", "Optional")})
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {isMultiLang && activeMultiLanguages.length > 1 && (
                <button
                  type="button"
                  onClick={toggleMultiLangExpanded}
                  className="text-[10px] font-semibold theme-accent hover:underline cursor-pointer flex items-center gap-1 select-none"
                  title={
                    isMultiLangExpanded
                      ? tCommon("multiLangCollapseTitle", "Collapse to single language input")
                      : tCommon("multiLangExpandTitle", "Expand all language fields")
                  }
                >
                  <GlobeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tCommon("multiLangLabel", "Multi-Lang")}</span>
                  {multiLangFilledCount > 1 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold theme-bg-accent-soft theme-accent border-0 font-mono leading-none">
                      {formatCommonNumber(multiLangFilledCount)}
                    </span>
                  )}
                </button>
              )}

              {headerAction ? (
                headerAction
              ) : actionTo ? (
                <Link
                  to={actionTo}
                  className="text-[10px] font-semibold theme-accent hover:underline hover:opacity-80 transition-all flex items-center gap-1 cursor-pointer"
                  title={actionTitle || manageTitle || (typeof actionLabel === "string" ? actionLabel : undefined)}
                >
                  <span>{actionLabel || manageLabel || "+ Add"}</span>
                </Link>
              ) : onManage || onActionClick ? (
                <button
                  type="button"
                  onClick={onManage || onActionClick || undefined}
                  className="text-[10px] font-semibold theme-accent hover:underline cursor-pointer flex items-center gap-1"
                  title={actionTitle || manageTitle || `Manage ${typeof label === "string" ? label : "options"}`}
                >
                  <span>{manageLabel || actionLabel || "Manage"}</span>
                </button>
              ) : null}

              {enableTemplates && !disabled && !readOnly && (
                <TemplateActionToolbar
                  value={stringValue}
                  onChange={handleValueChange}
                  category={resolvedTemplateCategory}
                  namespace={resolvedTemplateCategory}
                  moduleKey={resolvedTemplateModule}
                  userScoped={userScoped}
                  scopeMode={templateScope}
                  initialTemplates={templateInitialList as string[]}
                  mode={templateMode}
                  targetInputId={inputId}
                  targetInputRef={innerRef}
                  getSelectionRange={() => templatesState.lastSelectionRef.current}
                  onApplyAtCursor={templatesState.applyCursorTemplateInsertion}
                  slashOpen={templatesState.isSlashMenuOpen}
                  slashQuery={templatesState.slashMatch?.query || ""}
                  slashHighlightedIndex={templatesState.slashHighlightedIndex}
                  onSlashClose={templatesState.handleSlashClose}
                  onSlashHoverIndex={templatesState.setSlashHighlightedIndex}
                  onSlashSelectItem={templatesState.handleSlashSelectItem}
                  showClear={showTemplateClear}
                  showSave={showTemplateSave}
                  showSaved={showTemplateSaved}
                  showCount={showTemplateCount}
                  showSearch={templateSearchable !== undefined ? templateSearchable : showTemplateSearch}
                  showEdit={templateEditable !== undefined ? templateEditable : showTemplateEdit}
                  showDelete={templateDeletable !== undefined ? templateDeletable : showTemplateDelete}
                  showOnFocusOnly={showTemplateOnFocusOnly}
                  size="sm"
                />
              )}

              {badge && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md theme-bg-accent-soft theme-accent border-0">
                  {badge}
                </span>
              )}
              {renderCounterBadge()}
            </div>
          </div>
        )}

      {subLabel && (
        <p className="text-[11px] theme-text-secondary mb-2 font-medium leading-tight">{subLabel}</p>
      )}

      {isMultiLang && isMultiLangExpanded && activeMultiLanguages.length > 1 ? (
        <CustomInputMultiLangField
          inputId={inputId}
          languages={activeMultiLanguages}
          localizedMap={localizedMap}
          normalizedType={normalizedType}
          disabled={disabled}
          readOnly={readOnly}
          requireEnglish={requireEnglish}
          placeholder={placeholder}
          label={label}
          sizeContainerClasses={sizeContainerClasses}
          variantClasses={variantClasses}
          stateClasses={stateClasses}
          multiLangTextareaRefs={multiLangTextareaRefs}
          onFieldChange={handleMultiLangFieldChange}
          fitTextareaHeight={fitTextareaHeight}
        />
      ) : isCollapsible ? (
        <CustomInputCollapsible
          isExpanded={isExpanded}
          onToggle={handleCollapsibleToggle}
          disabled={disabled}
          effectiveTitle={title || label || stringValue || effectivePlaceholder || "Click to configure"}
          effectiveDescription={
            description || subLabel || (title || label ? stringValue || "" : null)
          }
          stringValue={stringValue}
          sizeContainerClasses={sizeContainerClasses}
          variantClasses={variantClasses}
          className={className}
          size={size}
          style={restProps.style}
          startAdornment={startAdornment}
          prefix={prefix}
          defaultIconNode={defaultIconNode}
          indicator={indicator}
          badge={badge}
          actions={actions}
          endAdornment={endAdornment}
          expandableContentClassName={expandableContentClassName}
          bodyClassName={bodyClassName}
        >
          {children}
        </CustomInputCollapsible>
      ) : (
        <div
          style={restProps.style}
          className={`relative flex items-center w-full ${sizeContainerClasses} ${variantClasses} ${stateClasses} ${className}`}
        >
          {startAdornment ? (
            <div className="mr-3 shrink-0 flex items-center">{startAdornment}</div>
          ) : prefix ? (
            <div className="mr-3 shrink-0 text-xs font-bold theme-text-secondary font-mono">{prefix}</div>
          ) : isMultiLang && primaryLang && primaryLang.dir !== "rtl" ? (
            <div className="mr-3 shrink-0 text-xs font-bold theme-text-secondary uppercase tracking-wider font-mono select-none pointer-events-none">
              {primaryLang.code.toUpperCase()}
            </div>
          ) : normalizedType === "currency" ? (
            <div className="mr-2 shrink-0 text-sm font-bold theme-accent font-mono">{currencySymbol}</div>
          ) : (
            defaultIconNode
          )}

          {normalizedType === "textarea" ? (
            <textarea
              ref={innerRef as React.RefObject<HTMLTextAreaElement>}
              id={inputId}
              name={name}
              value={stringValue}
              onChange={handleInputChange}
              onCompositionEnd={(e) => {
                if (isMultiLang && primaryLang) {
                  handleMultiLangFieldChange(collapsedDisplayLang, e.currentTarget.value, {
                    isComposing: false,
                    prevTextOverride: stringValue,
                  });
                }
                restProps.onCompositionEnd?.(e);
              }}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              onKeyUp={(e) => {
                if (e.key !== "Enter" && e.key !== "Escape" && e.key !== "Tab") {
                  templatesState.syncSelectionFromElement(e.currentTarget);
                }
                onKeyUp?.(e);
              }}
              onClick={(e) => {
                templatesState.syncSelectionFromElement(e.currentTarget);
                onClick?.(e);
              }}
              onSelect={(e) => {
                templatesState.syncSelectionFromElement(e.currentTarget);
                onSelect?.(e);
              }}
              disabled={disabled}
              readOnly={readOnly}
              autoFocus={autoFocus}
              autoComplete={autoComplete}
              placeholder={effectivePlaceholder}
              rows={resolvedTextareaRows}
              maxLength={effectiveMaxLength}
              dir={isMultiLang && primaryLang ? primaryLang.dir : undefined}
              style={
                isMultiLang && primaryLang
                  ? {
                      fontFamily: `var(--font-${primaryLang.code}, ${primaryLang.fontFamily})`,
                      ...restProps.style,
                    }
                  : restProps.style
              }
              className={`w-full bg-transparent border-none outline-none resize-none font-semibold theme-text-primary placeholder:theme-text-secondary placeholder:opacity-50 focus:placeholder-transparent transition-all select-text leading-5 ${inputClassName}`}
              {...restProps}
            />
          ) : (
            <input
              ref={innerRef as React.RefObject<HTMLInputElement>}
              id={inputId}
              name={name}
              type={resolvedHtmlType}
              value={formattedDisplayValue}
              onChange={handleInputChange}
              onCompositionEnd={(e) => {
                if (isMultiLang && primaryLang) {
                  handleMultiLangFieldChange(collapsedDisplayLang, e.currentTarget.value, {
                    isComposing: false,
                    prevTextOverride: stringValue,
                  });
                }
                restProps.onCompositionEnd?.(e);
              }}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              disabled={disabled}
              readOnly={readOnly}
              autoFocus={autoFocus}
              autoComplete={autoComplete}
              inputMode={resolvedInputMode}
              placeholder={effectivePlaceholder}
              maxLength={effectiveMaxLength}
              dir={isMultiLang && primaryLang ? primaryLang.dir : undefined}
              style={
                isMultiLang && primaryLang
                  ? {
                      fontFamily: `var(--font-${primaryLang.code}, ${primaryLang.fontFamily})`,
                      ...restProps.style,
                    }
                  : restProps.style
              }
              className={`w-full bg-transparent border-none outline-none ${
                isMultiLang ? "font-normal text-[15px] @[560px]:text-sm" : "font-semibold"
              } theme-text-primary placeholder:theme-text-secondary placeholder:opacity-50 focus:placeholder-transparent transition-all select-text ${
                isCompactNumber ? "text-center font-mono" : ""
              } ${isMultiLang && primaryLang?.dir === "rtl" ? "text-right" : ""} ${inputClassName}`}
              {...restProps}
            />
          )}

          {((normalizedType === "number" && stepper && !disabled && !readOnly) ||
            (normalizedType === "password" && showPasswordToggle && !disabled) ||
            (clearable && stringValue.length > 0 && !disabled && !readOnly) ||
            (!isBorderless && isValid && !isInvalid) ||
            (isMultiLang && primaryLang && primaryLang.dir === "rtl") ||
            suffix ||
            unit ||
            endAdornment) && (
            <div className="flex items-center gap-1.5 ml-2 shrink-0">
              {isMultiLang && primaryLang && primaryLang.dir === "rtl" && (
                <div className="ml-1 mr-1 shrink-0 text-xs font-bold theme-text-secondary uppercase tracking-wider font-mono select-none pointer-events-none">
                  {primaryLang.code.toUpperCase()}
                </div>
              )}

              {normalizedType === "number" && stepper && !disabled && !readOnly && (
                <div className="flex flex-col items-center gap-0.5 shrink-0">
                  <IconButton
                    icon={PlusIcon}
                    size="2xs"
                    variant="ghost"
                    tabIndex={-1}
                    onClick={() => updateNumberValue(typeof step === "number" ? step : parseFloat(String(step)) || 1)}
                    title="Increase value"
                    ariaLabel="Increase value"
                  />
                  <IconButton
                    icon={MinusIcon}
                    size="2xs"
                    variant="ghost"
                    tabIndex={-1}
                    onClick={() => updateNumberValue(-(typeof step === "number" ? step : parseFloat(String(step)) || 1))}
                    title="Decrease value"
                    ariaLabel="Decrease value"
                  />
                </div>
              )}

              {normalizedType === "password" && showPasswordToggle && !disabled && (
                <IconButton
                  icon={showPassword ? EyeOffIcon : EyeIcon}
                  size="xs"
                  variant="ghost"
                  tabIndex={-1}
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? "Hide password" : "Show password"}
                  ariaLabel={showPassword ? "Hide password" : "Show password"}
                  className="theme-text-secondary hover:theme-text-primary hover:theme-bg-sub transition-all rounded-lg p-1 active:scale-95 cursor-pointer"
                />
              )}

              {clearable && stringValue.length > 0 && !disabled && !readOnly && (
                <IconButton
                  icon={CloseIcon}
                  size="2xs"
                  variant="ghost"
                  tabIndex={-1}
                  onClick={handleClear}
                  title="Clear input"
                  ariaLabel="Clear input"
                  className="hover:text-[var(--danger-text)]"
                />
              )}

              {!isBorderless && isValid && !isInvalid && (
                <CheckCircleIcon className="w-4 h-4 theme-success shrink-0" />
              )}

              {(suffix || unit) && (
                <span className="text-xs font-semibold theme-text-secondary opacity-60 select-none pointer-events-none pr-0.5">
                  {suffix || unit}
                </span>
              )}
              {endAdornment}
            </div>
          )}
        </div>
      )}

      {isInvalid ? (
        <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-medium text-[var(--danger-text)] animate-fade-in">
          <AlertCircleIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
          <span>{activeError}</span>
        </div>
      ) : helperText ? (
        <p className="mt-1.5 text-[11px] theme-text-secondary font-medium leading-relaxed opacity-85">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

export default CustomInput;
