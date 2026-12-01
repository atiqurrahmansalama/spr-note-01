import React, { useState, useMemo, useRef, useId } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useTranslation } from "../../i18n/useTranslation";
import PublicPortalShell from "../../components/layout/PublicPortalShell";
import PortalInputField from "../../components/auth/PortalInputField";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton";
import {
  UserIcon,
  MailIcon,
  PhoneIcon,
  LockIcon,
  CheckIcon,
  ShieldCheckIcon,
  AlertCircleIcon,
  CloseIcon,
  SpinnerIcon,
  ArrowRightIcon,
  SparklesIcon,
} from "../../components/ui/Icons";
import { RegisterFormData, RegisterFieldErrors, AuthActionResult } from "./types";

type RegisterFieldName = keyof RegisterFormData;

interface PasswordStrengthProps {
  id: string;
  password: string;
  t: (key: string, fallback: string) => string;
  formatNumber: (val: number | string) => string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Accessible password strength visualizer using project semantic tokens only
 * and container-responsive 2-column requirement checklist.
 */
function PasswordStrengthIndicator({
  id,
  password,
  t,
  formatNumber,
}: PasswordStrengthProps): React.JSX.Element {
  const checks = useMemo(
    () => ({
      minLength: password.length >= 8,
      hasUpper: /[A-Z]/.test(password),
      hasNumber: /[0-9]/.test(password),
      hasSpecial: /[^A-Za-z0-9]/.test(password),
    }),
    [password]
  );

  const score = Object.values(checks).filter(Boolean).length;

  const strengthColor =
    score <= 1
      ? "theme-bg-danger"
      : score === 2
      ? "theme-bg-warning"
      : score === 3
      ? "theme-bg-accent"
      : "theme-bg-success";

  const strengthTextClass =
    score <= 1
      ? "theme-danger"
      : score === 2
      ? "theme-warning"
      : score === 3
      ? "theme-accent"
      : "theme-success";

  const strengthLabel =
    score <= 1
      ? t("strengthWeak", "Weak")
      : score === 2
      ? t("strengthFair", "Fair")
      : score === 3
      ? t("strengthGood", "Good")
      : t("strengthStrong", "Strong");

  const rules = [
    { key: "minLength", met: checks.minLength, label: t("ruleMinLength", "At least 8 characters") },
    { key: "hasUpper", met: checks.hasUpper, label: t("ruleUppercase", "1 uppercase letter") },
    { key: "hasNumber", met: checks.hasNumber, label: t("ruleNumber", "1 number (0-9)") },
    { key: "hasSpecial", met: checks.hasSpecial, label: t("ruleSpecial", "1 special symbol") },
  ];

  return (
    <div
      id={id}
      className="rounded-2xl theme-bg-app p-3.5 space-y-2.5 border-0 shadow-2xs"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium theme-text-secondary">
          {t("passwordStrengthLabel", "Password Strength")}
        </span>
        {password.length > 0 && (
          <span className={`font-bold ${strengthTextClass}`}>
            {strengthLabel} ({formatNumber(score)}/{formatNumber(4)})
          </span>
        )}
      </div>

      {/* Smooth Progress Indicator */}
      <div className="w-full h-1.5 theme-bg-surface rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 rounded-full ${
            password.length > 0 ? strengthColor : "bg-transparent"
          }`}
          style={{ width: `${(score / 4) * 100}%` }}
        />
      </div>

      {/* Container-Responsive Requirement Checklist */}
      <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-1.5 text-[11px]">
        {rules.map((rule) => (
          <div
            key={rule.key}
            className={`flex items-center gap-1.5 transition-colors ${
              rule.met ? "theme-success font-medium" : "theme-text-muted"
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                rule.met ? "theme-bg-success-soft theme-success" : "theme-bg-surface theme-text-muted"
              }`}
            >
              {rule.met ? (
                <CheckIcon className="w-2.5 h-2.5" />
              ) : (
                <span className="w-1 h-1 rounded-full bg-current opacity-60" />
              )}
            </span>
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Validate registration fields cleanly so client-side hints appear strictly
 * after interaction (blur) or submit, and clear immediately once corrected.
 */
function validateField(
  field: RegisterFieldName,
  data: RegisterFormData,
  t: (key: string, fallback: string) => string
): string | null {
  const val = (data[field] || "").trim();
  switch (field) {
    case "first_name":
      return val ? null : t("firstNameRequired", "Please enter your first name.");
    case "last_name":
      return val ? null : t("lastNameRequired", "Please enter your last name.");
    case "email":
      return val && EMAIL_PATTERN.test(val)
        ? null
        : t("invalidEmail", "Please enter a valid email address.");
    case "password":
      return (data.password || "").length >= 8
        ? null
        : t("passwordTooShort", "Password must be at least 8 characters long.");
    case "confirm_password":
      if (!data.confirm_password) {
        return t("confirmPasswordRequired", "Please confirm your password.");
      }
      return data.confirm_password === data.password
        ? null
        : t("passwordsDoNotMatch", "Passwords do not match.");
    default:
      return null;
  }
}

export default function RegisterView(): React.JSX.Element {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { t, formatNumber, isRTL } = useTranslation("auth");
  const passwordRulesId = useId();

  const [formData, setFormData] = useState<RegisterFormData>({
    first_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    password: "",
    confirm_password: "",
  });

  const [touched, setTouched] = useState<Partial<Record<RegisterFieldName, boolean>>>({});
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});

  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const clientErrors = useMemo(() => {
    return {
      first_name: validateField("first_name", formData, t),
      last_name: validateField("last_name", formData, t),
      email: validateField("email", formData, t),
      phone_number: null,
      password: validateField("password", formData, t),
      confirm_password: validateField("confirm_password", formData, t),
    } as Record<RegisterFieldName, string | null>;
  }, [formData, t]);

  const getVisibleError = (field: RegisterFieldName): string | null => {
    const serverErr = fieldErrors[field]?.[0];
    if (serverErr) return serverErr;
    if (submitted || touched[field]) return clientErrors[field];
    return null;
  };

  const handleFieldChange = (field: RegisterFieldName, value: string): void => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formError) setFormError("");
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleBlur = (field: RegisterFieldName): void => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setSubmitted(true);
    setFormError("");
    setFieldErrors({});

    const fieldRefMap: Record<
      Exclude<RegisterFieldName, "phone_number">,
      React.RefObject<HTMLInputElement | null>
    > = {
      first_name: firstNameRef,
      last_name: lastNameRef,
      email: emailRef,
      password: passwordRef,
      confirm_password: confirmPasswordRef,
    };

    const orderedRequired: Exclude<RegisterFieldName, "phone_number">[] = [
      "first_name",
      "last_name",
      "email",
      "password",
      "confirm_password",
    ];

    for (const key of orderedRequired) {
      const err = validateField(key, formData, t);
      if (err) {
        fieldRefMap[key]?.current?.focus();
        setFormError(err);
        return;
      }
    }

    setLoading(true);
    try {
      const result: AuthActionResult = await register({
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim(),
        phone_number: formData.phone_number.trim(),
        password: formData.password,
      });

      if (result.success) {
        showToast(
          t(
            "registrationSuccess",
            "Registration successful! Please check your email to verify your account."
          ),
          "success"
        );
        navigate("/login");
      } else {
        setFieldErrors(result.errors || {});
        const generalMsg =
          result.errors?.detail ||
          result.errors?.email?.[0] ||
          result.errors?.non_field_errors?.[0] ||
          t("registrationFailed", "Registration failed. Please review the highlighted fields.");
        setFormError(generalMsg);
        showToast(generalMsg, "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = () => {
    showToast(t("googleSuccess", "Signed in with Google successfully!"), "success");
    navigate("/dashboard");
  };

  const handleGoogleError = (errMsg: string) => {
    setFormError(errMsg);
    showToast(errMsg, "error");
  };

  return (
    <PublicPortalShell
      maxWidth="lg"
      brandName={t("brandName", "TaleemOS")}
      brandBadge={t("brandBadge", "One Platform. Complete Education")}
      footerBrandName={t("ecosystemName", "TaleemOS Ecosystem")}
    >
      <div className="@container w-full">
        <div className="rounded-3xl theme-bg-surface p-6 @[480px]:p-8 shadow-xs border-0 space-y-6">
          {/* Header Stack */}
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full theme-bg-accent-soft px-3.5 py-1.5 border-0 shadow-2xs">
              <SparklesIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span className="text-xs font-bold tracking-tight theme-accent">
                {t("productName", "TaleemOS ERP & LMS")}
              </span>
            </div>

            <div className="space-y-1">
              <h1 className="text-xl @[480px]:text-2xl font-bold tracking-tight theme-text-primary">
                {t("signUpTitle", "Create your account")}
              </h1>
              <p className="text-xs @[480px]:text-sm theme-text-secondary">
                {t("signUpSubtitle", "Join TaleemOS ERP & LMS — One Platform. Complete Education")}
              </p>
            </div>
          </div>

          {/* Google OAuth Onboarding CTA */}
          <GoogleSignInButton
            label={t("signUpWithGoogle", "Sign up with Google")}
            dividerLabel={t("orCreateWithEmail", "OR REGISTER WITH EMAIL")}
            disabled={loading}
            onSuccess={handleGoogleSuccess}
            onError={handleGoogleError}
          />

          {/* Alert Banner */}
          {formError && (
            <div
              role="alert"
              className="rounded-2xl theme-bg-danger-soft theme-danger px-4 py-3 text-xs font-medium flex items-start justify-between gap-3 border-0 shadow-2xs"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed text-start">{formError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFormError("")}
                aria-label={t("dismissError", "Dismiss error")}
                className="p-0.5 rounded-lg hover:opacity-80 transition cursor-pointer shrink-0 border-0 ring-0"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Registration Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Complementary First Name & Last Name */}
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-4">
              <PortalInputField
                name="first_name"
                inputRef={firstNameRef}
                label={t("firstNameLabel", "First Name")}
                type="text"
                autoComplete="given-name"
                placeholder={t("firstNamePlaceholder", "Atiqur")}
                value={formData.first_name}
                onChange={(val) => handleFieldChange("first_name", val)}
                onBlur={() => handleBlur("first_name")}
                required
                disabled={loading}
                icon={<UserIcon className="w-4 h-4" />}
                error={getVisibleError("first_name")}
                showError={Boolean(getVisibleError("first_name"))}
              />

              <PortalInputField
                name="last_name"
                inputRef={lastNameRef}
                label={t("lastNameLabel", "Last Name")}
                type="text"
                autoComplete="family-name"
                placeholder={t("lastNamePlaceholder", "Rahman")}
                value={formData.last_name}
                onChange={(val) => handleFieldChange("last_name", val)}
                onBlur={() => handleBlur("last_name")}
                required
                disabled={loading}
                icon={<UserIcon className="w-4 h-4" />}
                error={getVisibleError("last_name")}
                showError={Boolean(getVisibleError("last_name"))}
              />
            </div>

            {/* Email & Phone Row */}
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-4">
              <PortalInputField
                name="email"
                inputRef={emailRef}
                label={t("emailLabel", "Email Address")}
                type="email"
                autoComplete="email"
                spellCheck={false}
                placeholder={t("emailPlaceholder", "name@taleemos.com")}
                value={formData.email}
                onChange={(val) => handleFieldChange("email", val)}
                onBlur={() => handleBlur("email")}
                required
                disabled={loading}
                icon={<MailIcon className="w-4 h-4" />}
                error={getVisibleError("email")}
                showError={Boolean(getVisibleError("email"))}
              />

              <PortalInputField
                name="phone_number"
                label={t("phoneLabel", "Phone Number")}
                type="tel"
                autoComplete="tel"
                spellCheck={false}
                placeholder={t("phonePlaceholder", "+880 1700 000000")}
                value={formData.phone_number}
                onChange={(val) => handleFieldChange("phone_number", val)}
                onBlur={() => handleBlur("phone_number")}
                disabled={loading}
                labelRight={
                  <span className="text-[10px] font-medium theme-text-muted px-2 py-0.5 rounded-full theme-bg-app">
                    {t("optionalTag", "Optional")}
                  </span>
                }
                icon={<PhoneIcon className="w-4 h-4" />}
                error={getVisibleError("phone_number")}
                showError={Boolean(getVisibleError("phone_number"))}
              />
            </div>

            {/* Password Input + Linked Strength Meter */}
            <div className="space-y-3">
              <PortalInputField
                name="password"
                inputRef={passwordRef}
                label={t("createPasswordLabel", "Create Password")}
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                describedById={passwordRulesId}
                placeholder={t("passwordPlaceholder", "••••••••")}
                value={formData.password}
                onChange={(val) => handleFieldChange("password", val)}
                onBlur={() => handleBlur("password")}
                required
                disabled={loading}
                icon={<LockIcon className="w-4 h-4" />}
                showPasswordLabel={t("showPassword", "Show password")}
                hidePasswordLabel={t("hidePassword", "Hide password")}
                error={getVisibleError("password")}
                showError={Boolean(getVisibleError("password"))}
              />

              <PasswordStrengthIndicator
                id={passwordRulesId}
                password={formData.password}
                t={t}
                formatNumber={formatNumber}
              />
            </div>

            {/* Confirm Password */}
            <PortalInputField
              name="confirm_password"
              inputRef={confirmPasswordRef}
              label={t("confirmPasswordLabel", "Confirm Password")}
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              placeholder={t("passwordPlaceholder", "••••••••")}
              value={formData.confirm_password}
              onChange={(val) => handleFieldChange("confirm_password", val)}
              onBlur={() => handleBlur("confirm_password")}
              required
              disabled={loading}
              icon={<LockIcon className="w-4 h-4" />}
              showPasswordLabel={t("showPassword", "Show password")}
              hidePasswordLabel={t("hidePassword", "Hide password")}
              error={getVisibleError("confirm_password")}
              showError={Boolean(getVisibleError("confirm_password"))}
            />

            {/* Primary Submit CTA */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-2xl theme-bg-accent theme-accent-text hover:brightness-105 font-bold text-sm transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 border-0 ring-0 mt-1"
            >
              {loading ? (
                <>
                  <SpinnerIcon className="w-4 h-4" />
                  <span>{t("creatingAccount", "Creating your account...")}</span>
                </>
              ) : (
                <>
                  <span>{t("createAccountButton", "Create Account")}</span>
                  <ArrowRightIcon className={`w-4 h-4 ${isRTL ? "rotate-180" : ""}`} />
                </>
              )}
            </button>
          </form>

          {/* Footer Navigation */}
          <div className="pt-1 text-center text-xs theme-text-secondary">
            {t("alreadyHaveAccount", "Already have an account?")}{" "}
            <Link
              to="/login"
              className="theme-accent hover:opacity-80 font-semibold transition-opacity"
            >
              {t("signInLink", "Sign In")}
            </Link>
          </div>
        </div>

        {/* Security Assurance Strip */}
        <div className="mt-4 flex items-center justify-center gap-2 text-[11px] theme-text-muted">
          <ShieldCheckIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{t("securityBadge", "Protected by enterprise-grade 256-bit encryption")}</span>
        </div>
      </div>
    </PublicPortalShell>
  );
}
