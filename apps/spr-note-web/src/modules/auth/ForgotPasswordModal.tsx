import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useTranslation } from "../../i18n/useTranslation";
import { PortalInputField } from "../../components/auth";
import { CloseIcon, CheckIcon, SpinnerIcon, MailIcon, ShieldCheckIcon, InfoIcon } from "../../components/ui/Icons";
import { ForgotPasswordModalProps, AuthActionResult } from "./types";

export default function ForgotPasswordModal({ isOpen, onClose }: ForgotPasswordModalProps): React.JSX.Element | null {
  const { requestPasswordReset } = useAuth();
  const { showToast } = useToast();
  const { t } = useTranslation("auth");
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [resultState, setResultState] = useState<{ mode: "email_sent" | "admin_reset_required"; target: string } | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setResultState(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (!cleaned) {
      showToast(t("enterEmailError", "Please enter your ID, email address, or phone number."), "warning");
      return;
    }

    setLoading(true);
    const result: AuthActionResult = await requestPasswordReset(cleaned);
    setLoading(false);

    if (result.success) {
      const mode = result.mode === "admin_reset_required" ? "admin_reset_required" : "email_sent";
      const target = String(result.maskedEmail || cleaned);
      setResultState({ mode, target });
      if (mode === "email_sent") {
        showToast(result.message || t("resetLinkSent", "Password reset link sent to your email."), "success");
      }
    } else {
      showToast(result.error || t("resetFailed", "Failed to send password reset link."), "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="@container theme-bg-surface border-0 ring-0 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 theme-text-primary animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b theme-border">
          <h2 className="text-lg font-bold tracking-tight theme-text-primary">
            {t("resetPasswordTitle", "Reset Password")}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t("dismissError", "Close")}
            className="p-1.5 rounded-xl theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated transition-colors cursor-pointer border-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {resultState?.mode === "admin_reset_required" ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-12 h-12 rounded-full theme-bg-accent-soft theme-accent mx-auto flex items-center justify-center">
              <ShieldCheckIcon className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t("adminResetRequiredTitle", "Administrator Password Reset Required")}
            </h3>
            <p className="text-xs theme-text-secondary leading-relaxed">
              {t(
                "adminResetRequiredDesc",
                "This ID-based account does not have a registered email address. Please contact your Academy Administrator or Academic Office to generate a new password slip."
              )}
            </p>
            <div className="flex flex-col @[360px]:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResultState(null)}
                className="flex-1 py-2.5 px-4 rounded-xl theme-bg-app hover:theme-bg-elevated theme-text-primary border-0 font-semibold text-xs transition-colors cursor-pointer"
              >
                {t("resendLink", "Try Another Account")}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 py-2.5 px-4 rounded-xl theme-bg-accent theme-accent-text font-semibold text-xs transition-opacity hover:opacity-95 border-0 cursor-pointer"
              >
                {t("backToLogin", "Back to Sign In")}
              </button>
            </div>
          </div>
        ) : resultState?.mode === "email_sent" ? (
          <div className="space-y-4 text-center py-3">
            <div className="w-12 h-12 rounded-full theme-bg-success-soft theme-success mx-auto flex items-center justify-center">
              <CheckIcon className="w-6 h-6" />
            </div>
            <p className="text-sm theme-text-primary">
              {t("recoveryDispatchedTo", "Recovery instructions sent to:")}{" "}
              <strong className="theme-accent font-mono">{resultState.target}</strong>
            </p>
            <p className="text-xs theme-text-secondary leading-relaxed">
              {t(
                "checkSpamNotice",
                "Please check your inbox (and spam or junk folder). The link will expire in 1 hour."
              )}
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 rounded-xl theme-bg-app hover:theme-bg-elevated theme-text-primary border-0 font-semibold text-sm transition-colors mt-2 cursor-pointer"
            >
              {t("backToLogin", "Back to Sign In")}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs sm:text-sm theme-text-secondary leading-relaxed">
              {t(
                "forgotPasswordDesc",
                "Enter your registered email address or institutional ID/phone to recover your account."
              )}
            </p>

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

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2.5 rounded-xl theme-bg-app hover:theme-bg-elevated border-0 theme-text-secondary hover:theme-text-primary font-medium text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {t("cancel", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl theme-bg-accent hover:opacity-95 theme-accent-text font-semibold text-xs sm:text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm cursor-pointer border-0"
              >
                {loading && <SpinnerIcon className="w-4 h-4 theme-accent-text" />}
                <span>{loading ? t("dispatching", "Checking account...") : t("sendResetLink", "Continue")}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
