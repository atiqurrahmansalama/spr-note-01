import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PublicPortalShell } from "../../components/layout";
import { useAuth } from "../../context/AuthContext";
import { useTranslation } from "../../i18n/useTranslation";
import CustomButton from "../../components/ui/CustomButton";
import {
  BuildingOfficeIcon,
  ArrowLeftIcon,
  MailIcon,
  SparklesIcon,
  AlertCircleIcon,
} from "../../components/ui/Icons";
import "./locales";

interface NoAcademyLocationState {
  email?: string;
  identifier?: string;
  provider?: "google" | "email";
}

/**
 * Dedicated borderless fallback page displayed when a user attempts to sign in
 * through Google or Email/Password without any linked academy workspace.
 */
export default function NoAcademyAccessView(): React.JSX.Element {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth() as any;

  const state = (location.state || {}) as NoAcademyLocationState;
  const attemptedAccount =
    state.email ||
    state.identifier ||
    user?.email ||
    user?.phone_number ||
    "";

  const handleBackToLogin = async () => {
    try {
      if (user) {
        await logout?.();
      }
    } catch {
      // Safe fallback to sign-in screen
    }
    navigate("/login", { replace: true });
  };

  const handleOnboardAcademy = async () => {
    try {
      if (user) {
        await logout?.();
      }
    } catch {
      // Safe fallback
    }
    navigate("/register");
  };

  const handleContactAdmin = () => {
    navigate("/landing#contact");
  };

  return (
    <PublicPortalShell maxWidth="md">
      <div className="@container theme-bg-surface border-0 ring-0 rounded-3xl p-6 @[480px]:p-8 shadow-2xl space-y-6 text-center transition-all duration-200 backdrop-blur-md">
        {/* Icon & Heading */}
        <div className="space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl theme-bg-warning-soft border-0 shadow-xs mx-auto">
            <BuildingOfficeIcon className="w-7 h-7 theme-warning" />
          </div>
          <h1 className="text-xl @[480px]:text-2xl font-bold tracking-tight theme-text-primary">
            {t("noAcademyTitle", "No Academy Information Found")}
          </h1>
          <p className="text-sm @[480px]:text-base theme-text-secondary leading-relaxed max-w-md mx-auto">
            {t(
              "noAcademyMessage",
              "No academic information was found for your account. Please contact your administrator or onboard your academy."
            )}
          </p>
        </div>

        {/* Attempted account pill */}
        {attemptedAccount && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl theme-bg-app border-0 text-xs sm:text-sm max-w-full">
            <MailIcon className="w-4 h-4 theme-accent shrink-0" />
            <span className="theme-text-secondary shrink-0">
              {t("noAcademyAttemptedLabel", "Attempted account:")}
            </span>
            <span className="font-semibold theme-text-primary truncate">
              {attemptedAccount}
            </span>
          </div>
        )}

        {/* Helpful Next Steps Card (Borderless Soft Surface) */}
        <div className="rounded-2xl theme-bg-app border-0 p-4 text-start space-y-2.5">
          <div className="flex items-center gap-2">
            <AlertCircleIcon className="w-4 h-4 theme-accent shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t("noAcademyTipTitle", "What you can do next")}
            </span>
          </div>
          <ul className="space-y-1.5 text-xs @[480px]:text-sm theme-text-secondary leading-relaxed">
            <li>
              •{" "}
              {t(
                "noAcademyTipContact",
                "Ask your academy administrator to add your email or phone number to the institution's roster."
              )}
            </li>
            <li>
              •{" "}
              {t(
                "noAcademyTipOnboard",
                "Or start onboarding a new academy workspace on TaleemOS if you are setting up your institution."
              )}
            </li>
          </ul>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-1">
          <CustomButton
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            icon={SparklesIcon}
            onClick={handleOnboardAcademy}
            className="border-0 ring-0"
          >
            {t("noAcademyOnboardAction", "Onboard Your Academy")}
          </CustomButton>

          <CustomButton
            type="button"
            variant="card"
            size="lg"
            fullWidth
            icon={MailIcon}
            onClick={handleContactAdmin}
            className="border-0 ring-0 theme-bg-app hover:theme-bg-elevated/50 theme-text-primary"
          >
            {t("noAcademyContactAction", "Contact Admin")}
          </CustomButton>

          <button
            type="button"
            onClick={handleBackToLogin}
            className="w-full py-2.5 rounded-2xl bg-transparent hover:theme-bg-app theme-text-secondary hover:theme-text-primary text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer border-0"
          >
            <ArrowLeftIcon className="w-4 h-4 rtl:rotate-180" />
            <span>{t("noAcademyBackToLogin", "Back to Sign In")}</span>
          </button>
        </div>
      </div>
    </PublicPortalShell>
  );
}
