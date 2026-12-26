import React, { useEffect, useId, useRef, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useTranslation } from "../../i18n/useTranslation";
import { PublicPortalShell } from "../../components/layout";
import {
  GoogleSignInButton,
  PortalInputField,
  isValidLoginIdentifier,
  type GoogleAcademySelectionPayload,
} from "../../components/auth";
import ForgotPasswordModal from "./ForgotPasswordModal";
import { getLastActiveRoute } from "../../utils/navigationHistory";
import { hasInstitutionalWorkspaceAccess } from "../../utils/roleUtils";
import { preloadRouteChunk } from "../../utils/routePreloader";
import {
  AcademicCapIcon,
  ArrowLeftIcon,
  BuildingOfficeIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  LockClosedIcon,
  MailIcon,
  ShieldCheckIcon,
  SpinnerIcon,
} from "../../components/ui/Icons";
import { AuthActionResult } from "./types";
import apiClient from "../../api/axios";
import "./locales"; // Ensure auth locales are registered

export default function LoginView(): React.JSX.Element {
  const { login, saveTokens, completeGoogleAcademySelection } = useAuth() as any;
  const { showToast } = useToast();
  const { t } = useTranslation("auth");
  const navigate = useNavigate();

  const rememberId = useId();
  const identifierInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const returnToRef = useRef<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get("returnTo");
    if (r && r.startsWith("/") && !r.startsWith("/login")) {
      returnToRef.current = r;
    }
    const target = r && r.startsWith("/") && !r.startsWith("/login")
      ? r
      : getLastActiveRoute("/dashboard");
    preloadRouteChunk(target);
  }, []);

  const resolvePostLoginTarget = useCallback((loggedInUser?: any) => {
    if (loggedInUser && !hasInstitutionalWorkspaceAccess(loggedInUser)) {
      return "/no-academy";
    }
    if (returnToRef.current) {
      return returnToRef.current;
    }
    const searchParams = new URLSearchParams(window.location.search);
    const returnTo = searchParams.get("returnTo");
    if (returnTo && returnTo.startsWith("/") && !returnTo.startsWith("/login")) {
      return returnTo;
    }
    return getLastActiveRoute("/dashboard");
  }, []);

  const [usernameOrEmail, setUsernameOrEmail] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("username") || "";
  });
  const [password, setPassword] = useState<string>("");
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [isForgotModalOpen, setIsForgotModalOpen] = useState<boolean>(false);
  const [authErrorBanner, setAuthErrorBanner] = useState<string | null>(null);
  const [touched, setTouched] = useState<{ usernameOrEmail: boolean; password: boolean }>({
    usernameOrEmail: false,
    password: false,
  });
  const [submitAttempted, setSubmitAttempted] = useState<boolean>(false);
  const [academySelection, setAcademySelection] = useState<GoogleAcademySelectionPayload | null>(null);
  const [selectingUserId, setSelectingUserId] = useState<number | null>(null);

  // Cross-Device QR Sign-In Claim Handler
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const qrTicket = searchParams.get("qr_ticket");
    if (!qrTicket) return;

    let isCancelled = false;
    const claimQrTicket = async () => {
      setLoading(true);
      setAuthErrorBanner(null);
      const targetRoute = resolvePostLoginTarget();
      // Clean query parameter immediately from URL so subsequent refreshes don't re-trigger
      window.history.replaceState({}, document.title, window.location.pathname);

      try {
        const response = await apiClient.get(`/api/v1/auth/qr/status/${qrTicket}/?action=claim`);
        if (isCancelled) return;
        const data = response.data;

        if (data.status === "authorized" && data.access) {
          saveTokens(data);
          showToast(t("qrSuccess", "Signed in via QR code successfully!"), "success");
          navigate(targetRoute, { replace: true });
        } else {
          const errMsg = data.message || t("qrFailed", "QR session expired or invalid.");
          setAuthErrorBanner(errMsg);
          showToast(errMsg, "error");
        }
      } catch (err: any) {
        if (!isCancelled) {
          const errMsg =
            err?.response?.data?.message ||
            err?.response?.data?.error ||
            t("qrFailed", "Failed to sign in via QR code.");
          setAuthErrorBanner(errMsg);
          showToast(errMsg, "error");
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    claimQrTicket();
    return () => {
      isCancelled = true;
    };
  }, [navigate, saveTokens, showToast, t]);

  useEffect(() => {
    const savedError = sessionStorage.getItem("spr_auth_error");
    if (savedError) {
      setAuthErrorBanner(savedError);
      showToast(savedError, "error");
      sessionStorage.removeItem("spr_auth_error");
    }
  }, [showToast]);

  // Deferred post-interaction validation (only displayed after blur or submit attempt)
  const identifierError = !isValidLoginIdentifier(usernameOrEmail)
    ? t("invalidEmailOrPhone", "Please enter a valid ID, email address or phone number.")
    : null;
  const passwordError = !password
    ? t("passwordRequired", "Please enter your password.")
    : null;

  const showIdentifierError = Boolean((touched.usernameOrEmail || submitAttempted) && identifierError);
  const showPasswordError = Boolean((touched.password || submitAttempted) && passwordError);

  // Email/Phone Form Submit
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setSubmitAttempted(true);
    setAuthErrorBanner(null);

    if (identifierError) {
      showToast(identifierError, "warning");
      identifierInputRef.current?.focus();
      return;
    }

    if (passwordError) {
      showToast(passwordError, "warning");
      passwordInputRef.current?.focus();
      return;
    }

    setLoading(true);
    const result: AuthActionResult = await login(usernameOrEmail.trim(), password);
    setLoading(false);

    if (result.success) {
      const loggedInUser = (result as any).user;
      if (loggedInUser && !hasInstitutionalWorkspaceAccess(loggedInUser)) {
        navigate("/no-academy", {
          replace: true,
          state: { identifier: usernameOrEmail.trim(), provider: "email" },
        });
        return;
      }
      showToast(t("loginSuccess", "Signed in successfully!"), "success");
      navigate(resolvePostLoginTarget(loggedInUser), { replace: true });
    } else {
      const resAny = result as any;
      if (resAny?.code === "NO_ACADEMY_MEMBERSHIP") {
        navigate(resAny?.redirectTo || "/no-academy", {
          replace: true,
          state: { identifier: usernameOrEmail.trim(), provider: "email" },
        });
        return;
      }
      const errMsg = result.error || t("authFailed", "Authentication failed.");
      setAuthErrorBanner(errMsg);
      showToast(errMsg, "error");
    }
  };

  useEffect(() => {
    try {
      const savedPick = sessionStorage.getItem("spr_google_academy_pick");
      if (savedPick) {
        const parsed = JSON.parse(savedPick);
        sessionStorage.removeItem("spr_google_academy_pick");
        if (parsed?.selectionToken && Array.isArray(parsed?.accounts) && parsed.accounts.length > 0) {
          setAcademySelection(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectAcademyAccount = async (userId: number): Promise<void> => {
    if (!academySelection?.selectionToken || selectingUserId !== null) return;
    setSelectingUserId(userId);
    setAuthErrorBanner(null);

    try {
      const result = await completeGoogleAcademySelection({
        selectionToken: academySelection.selectionToken,
        userId,
        portalContext: "portal_login",
      });
      if (result?.success) {
        if (result.user && !hasInstitutionalWorkspaceAccess(result.user)) {
          navigate("/no-academy", {
            replace: true,
            state: { email: result.user?.email || academySelection.email || "", provider: "google" },
          });
          return;
        }
        showToast(t("googleSuccess", "Signed in with Google successfully!"), "success");
        navigate(resolvePostLoginTarget(result.user), { replace: true });
      } else {
        if (result?.code === "NO_ACADEMY_MEMBERSHIP") {
          navigate("/no-academy", {
            replace: true,
            state: { email: academySelection.email || "", provider: "google" },
          });
          return;
        }
        const errMsg = result?.error || t("googleFailed", "Google authentication failed.");
        setAuthErrorBanner(errMsg);
        showToast(errMsg, "error");
        if (result?.code === "SELECTION_EXPIRED") {
          setAcademySelection(null);
        }
      }
    } finally {
      setSelectingUserId(null);
    }
  };

  return (
    <PublicPortalShell maxWidth="md">
      {/* Main Borderless Enterprise Login Card */}
      <div className="@container theme-bg-surface border-0 ring-0 rounded-3xl p-6 @[480px]:p-8 shadow-2xl space-y-6 transition-all duration-200 backdrop-blur-md">
        {/* Header Stack */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl theme-bg-accent-soft border-0 shadow-xs mx-auto">
            {academySelection ? (
              <BuildingOfficeIcon className="w-6 h-6 theme-accent" />
            ) : (
              <AcademicCapIcon className="w-6 h-6 theme-accent" />
            )}
          </div>
          <h1 className="text-xl @[480px]:text-2xl font-bold tracking-tight theme-text-primary">
            {academySelection
              ? t("selectAcademyTitle", "Select your academy")
              : t("signInTitle", "Sign in to your account")}
          </h1>
          <p className="text-xs @[480px]:text-sm theme-text-secondary max-w-xs mx-auto">
            {academySelection
              ? t(
                  "selectAcademySubtitle",
                  "Choose the academy workspace you want to open with your verified Google account"
                )
              : t("signInSubtitle", "Enter your institutional credentials to access your workspace")}
          </p>
        </div>

        {/* Auth Warning/Error Banner */}
        {authErrorBanner && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl theme-bg-danger-soft theme-danger border-0 text-xs flex items-center justify-between gap-2 animate-fade-in"
          >
            <span className="font-medium text-start">{authErrorBanner}</span>
            <button
              type="button"
              onClick={() => setAuthErrorBanner(null)}
              aria-label={t("dismissError", "Dismiss error")}
              className="hover:opacity-80 transition-opacity p-1 cursor-pointer shrink-0 border-0"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {academySelection ? (
          <div className="space-y-4">
            {academySelection.email && (
              <div className="px-3.5 py-2.5 rounded-2xl theme-bg-app border-0 text-xs theme-text-secondary flex items-center justify-center gap-2">
                <MailIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span className="truncate font-medium theme-text-primary">{academySelection.email}</span>
              </div>
            )}

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
              {academySelection.accounts.map((acc) => {
                const isPickingThis = selectingUserId === acc.user_id;
                return (
                  <button
                    key={acc.user_id}
                    type="button"
                    disabled={selectingUserId !== null}
                    onClick={() => handleSelectAcademyAccount(acc.user_id)}
                    className="w-full text-start p-3.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/40 border-0 ring-0 transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl theme-bg-surface border-0 shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
                        {acc.institution_logo ? (
                          <img
                            src={acc.institution_logo}
                            alt={acc.institution_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold theme-text-primary truncate">
                          {acc.institution_name}
                        </div>
                        <div className="text-xs theme-text-secondary truncate">
                          {acc.full_name} • {acc.role_name}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5 theme-accent">
                      {isPickingThis ? (
                        <SpinnerIcon className="w-4 h-4 animate-spin" />
                      ) : (
                        <ChevronRightIcon className="w-4 h-4 rtl:rotate-180" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setAcademySelection(null);
                setAuthErrorBanner(null);
              }}
              className="w-full py-2.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer border-0"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{t("backToSignInOptions", "Use a different account")}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Method 1: Institutional Google Sign-In */}
            <GoogleSignInButton
              portalContext="portal_login"
              disabled={loading}
              showDivider={true}
              onSuccess={(loggedUser) => {
                if (loggedUser && !hasInstitutionalWorkspaceAccess(loggedUser)) {
                  navigate("/no-academy", {
                    replace: true,
                    state: { email: loggedUser?.email || "", provider: "google" },
                  });
                  return;
                }
                showToast(t("googleSuccess", "Signed in with Google successfully!"), "success");
                navigate(resolvePostLoginTarget(loggedUser), { replace: true });
              }}
              onSelectionRequired={(selectionPayload) => {
                setAuthErrorBanner(null);
                setAcademySelection(selectionPayload);
              }}
              onError={(errMsg, meta) => {
                if (meta?.code === "NO_ACADEMY_MEMBERSHIP") {
                  navigate(meta?.redirectTo || "/no-academy", {
                    replace: true,
                    state: { provider: "google" },
                  });
                  return;
                }
                setAuthErrorBanner(errMsg);
                showToast(errMsg, "error");
              }}
            />

            {/* Credentials Form */}
            <form method="POST" noValidate onSubmit={handleSubmit} className="space-y-4">
          <PortalInputField
            name="usernameOrEmail"
            type="text"
            label={t("emailOrPhoneLabel", "ID, Email or Phone Number")}
            value={usernameOrEmail}
            onChange={(val) => {
              setUsernameOrEmail(val);
              if (authErrorBanner) setAuthErrorBanner(null);
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, usernameOrEmail: true }))}
            placeholder={t("emailOrPhonePlaceholder", "STD-2026-0001 or email")}
            autoComplete="username"
            required
            disabled={loading}
            icon={<MailIcon className="w-4 h-4" />}
            error={identifierError}
            showError={showIdentifierError}
            inputRef={identifierInputRef}
          />

          <PortalInputField
            name="password"
            type="password"
            label={t("passwordLabel", "Password")}
            value={password}
            onChange={(val) => {
              setPassword(val);
              if (authErrorBanner) setAuthErrorBanner(null);
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            placeholder={t("passwordPlaceholder", "••••••••")}
            autoComplete="current-password"
            required
            disabled={loading}
            icon={<LockClosedIcon className="w-4 h-4" />}
            labelRight={
              <button
                type="button"
                onClick={() => setIsForgotModalOpen(true)}
                className="text-xs theme-accent hover:underline font-medium transition cursor-pointer border-0"
              >
                {t("forgotPassword", "Forgot password?")}
              </button>
            }
            error={passwordError}
            showError={showPasswordError}
            inputRef={passwordInputRef}
            showPasswordLabel={t("showPassword", "Show password")}
            hidePasswordLabel={t("hidePassword", "Hide password")}
          />

          {/* Borderless Accessible Remember Me Toggle */}
          <div className="flex items-center pt-1">
            <label
              htmlFor={rememberId}
              className="inline-flex items-center gap-2.5 cursor-pointer select-none"
            >
              <span className="relative inline-flex items-center justify-center">
                <input
                  id={rememberId}
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="sr-only peer"
                />
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded-md border-0 transition-colors flex items-center justify-center shadow-2xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${
                    rememberMe
                      ? "theme-bg-accent theme-accent-text"
                      : "theme-bg-app theme-text-secondary"
                  }`}
                >
                  {rememberMe && <CheckIcon className="w-3 h-3" />}
                </span>
              </span>
              <span className="text-xs theme-text-secondary font-medium">
                {t("rememberMe", "Remember me on this device")}
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-2xl theme-bg-accent hover:opacity-95 active:scale-[0.99] theme-accent-text font-semibold text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2 border-0"
          >
            {loading && <SpinnerIcon className="w-4 h-4 theme-accent-text shrink-0" />}
            <span>
              {loading ? t("signingIn", "Authenticating...") : t("signInButton", "Sign In")}
            </span>
          </button>
        </form>
          </>
        )}

        {/* Switcher Footer */}
        <div className="pt-1 text-center text-xs theme-text-secondary">
          {t("noAccountPrompt", "Don't have an account?")}{" "}
          <Link
            to="/register"
            className="theme-accent hover:underline font-semibold ms-1 inline-block"
          >
            {t("signUpLink", "Sign Up")}
          </Link>
        </div>

        {/* Borderless Enterprise Security Badge */}
        <div className="pt-1 flex items-center justify-center gap-1.5 text-[11px] theme-text-secondary">
          <ShieldCheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span>{t("securityBadge", "Protected by enterprise-grade 256-bit encryption")}</span>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={isForgotModalOpen}
        onClose={() => setIsForgotModalOpen(false)}
      />
    </PublicPortalShell>
  );
}
