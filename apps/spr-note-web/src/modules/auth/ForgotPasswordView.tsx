import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { PortalInputField } from "../../components/auth";
import {
  MailIcon,
  CheckIcon,
  SpinnerIcon,
  ShieldIcon,
  ShieldCheckIcon,
  ArrowLeftIcon,
  AlertCircleIcon,
  InfoIcon,
} from "../../components/ui/Icons";
import { useTranslation } from "../../i18n";
import type { AuthActionResult } from "./types";

export default function ForgotPasswordView(): React.JSX.Element {
  const [searchParams] = useSearchParams();
  const { requestPasswordReset, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const { t } = useTranslation("auth");

  const [identifier, setIdentifier] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [resultState, setResultState] = useState<{ mode: "email_sent" | "admin_reset_required"; target: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const emailParam = searchParams.get("email") || searchParams.get("identifier");
    if (emailParam) {
      setIdentifier(emailParam.trim());
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      const msg = t("enterEmailError", "Please enter your ID, email address, or phone number.");
      setError(msg);
      showToast(msg, "warning");
      return;
    }

    setLoading(true);
    try {
      const result: AuthActionResult = await requestPasswordReset(trimmed);
      if (result.success) {
        const mode = result.mode === "admin_reset_required" ? "admin_reset_required" : "email_sent";
        const target = String(result.maskedEmail || trimmed);
        setResultState({ mode, target });
        if (mode === "email_sent") {
          showToast(result.message || t("resetLinkSent", "Password reset link sent to your email."), "success");
        }
      } else {
        setError(result.error || t("resetFailed", "Failed to send password reset link."));
        showToast(result.error || t("resetFailed", "Failed to send password reset link."), "error");
      }
    } catch {
      setError(t("serverError", "Server unreachable. Please check connection."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen theme-bg-app flex items-center justify-center p-4 selection:theme-bg-accent selection:theme-accent-text">
      <div className="w-full max-w-md space-y-6">
        <div className="theme-bg-surface border-0 ring-0 rounded-3xl p-6 sm:p-8 shadow-xl backdrop-blur-md space-y-6">
          {/* Header */}
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl theme-bg-accent-soft theme-accent border-0 shadow-2xs mx-auto">
              {resultState?.mode === "admin_reset_required" ? (
                <ShieldCheckIcon className="w-6 h-6" />
              ) : (
                <ShieldIcon className="w-6 h-6" />
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight theme-text-primary">
              {resultState?.mode === "admin_reset_required"
                ? t("adminResetRequiredTitle", "Administrator Password Reset Required")
                : resultState?.mode === "email_sent"
                ? t("checkYourEmail", "Check Your Email")
                : t("resetPasswordTitle", "Reset Password")}
            </h1>
            <p className="text-xs sm:text-sm theme-text-secondary leading-relaxed">
              {resultState?.mode === "admin_reset_required"
                ? t(
                    "adminResetRequiredDesc",
                    "This ID-based account does not have a registered email address. Please contact your Academy Administrator or Academic Office to generate a new password slip."
                  )
                : resultState?.mode === "email_sent"
                ? t(
                    "resetLinkSentDesc",
                    "We have sent a secure password reset link to your registered email address."
                  )
                : t(
                    "forgotPasswordDesc",
                    "Enter your registered email address or institutional ID/phone to recover your account."
                  )}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl theme-bg-danger-soft border-0 theme-danger text-xs flex items-center gap-2.5 animate-shake">
              <AlertCircleIcon className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {resultState ? (
            <div className="space-y-5 text-center py-2 animate-fade-in">
              {resultState.mode === "email_sent" && (
                <>
                  <div className="w-14 h-14 rounded-full theme-bg-success-soft theme-success mx-auto flex items-center justify-center shadow-2xs">
                    <CheckIcon className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs sm:text-sm font-semibold theme-text-primary">
                      {t("recoveryDispatchedTo", "Recovery instructions sent to:")}
                    </p>
                    <p className="font-mono text-xs theme-accent font-semibold break-all">
                      {resultState.target}
                    </p>
                  </div>
                  <p className="text-xs theme-text-secondary leading-relaxed">
                    {t(
                      "checkSpamNotice",
                      "Please check your inbox (and spam or junk folder). The recovery link remains valid for 1 hour."
                    )}
                  </p>
                </>
              )}

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => setResultState(null)}
                  className="w-full py-2.5 rounded-2xl theme-bg-app hover:theme-bg-elevated theme-text-primary border-0 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  {t("resendLink", "Try Another Account")}
                </button>
                <Link
                  to={isAuthenticated ? "/dashboard" : "/login"}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl theme-text-secondary hover:theme-text-primary text-xs sm:text-sm transition-colors"
                >
                  <ArrowLeftIcon className="w-3.5 h-3.5" />
                  <span>{isAuthenticated ? t("returnDashboard", "Return to Dashboard") : t("backToLogin", "Back to Sign In")}</span>
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <PortalInputField
                name="identifier"
                type="text"
                label={t("emailOrPhoneLabel", "ID, Email or Phone Number")}
                value={identifier}
                onChange={(val) => setIdentifier(val)}
                placeholder={t("emailOrPhonePlaceholder", "STD-2026-0001 or email")}
                autoComplete="username"
                required
                disabled={loading}
                icon={<MailIcon className="w-4 h-4" />}
              />

              <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-start gap-2.5 text-start">
                <InfoIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
                <div className="space-y-0.5 text-[11px] leading-relaxed">
                  <p className="font-bold theme-text-primary">
                    {t("idOnlyNoticeTitle", "Using an ID-only account (e.g. STD-2026-0001)?")}
                  </p>
                  <p className="theme-text-secondary">
                    {t(
                      "idOnlyNoticeDesc",
                      "Accounts created with an institutional ID and no email address must be reset by your Academy Administrator or Academic Office."
                    )}
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-2xl theme-bg-accent theme-accent-text hover:brightness-105 active:scale-[0.99] font-semibold text-xs sm:text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 border-0"
              >
                {loading && <SpinnerIcon className="w-4 h-4 animate-spin" />}
                <span>{loading ? t("dispatching", "Checking account...") : t("sendResetLink", "Continue")}</span>
              </button>

              <div className="pt-2 text-center">
                <Link
                  to={isAuthenticated ? "/dashboard" : "/login"}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold theme-text-secondary hover:theme-accent transition-colors"
                >
                  <ArrowLeftIcon className="w-3.5 h-3.5" />
                  <span>{isAuthenticated ? t("returnDashboard", "Return to Dashboard") : t("backToLogin", "Back to Sign In")}</span>
                </Link>
              </div>
            </form>
          )}
        </div>

        <p className="text-center text-[11px] theme-text-secondary">
          TaleemOS Ecosystem
        </p>
      </div>
    </div>
  );
}
