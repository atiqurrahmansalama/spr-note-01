import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { auth as authStore } from '@/utils/localStore';
import { verifyPublicAdmissionToken } from '@/api/admissions';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import {
  AcademicCapIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  CopyIcon,
  DownloadIcon,
  LockIcon,
  RefreshIcon,
  UserCheckIcon,
} from '@/components/ui/Icons';
import FullAdmissionWizard from './FullAdmissionWizard';
import { useStudentAdmissionTranslation } from './locales';
import type { AdmissionTokenMeta } from './full-wizard/types';

interface SubmittedReceiptState {
  id?: string | number;
  student_id?: string | number;
  uniq_id?: string;
  tracking_code?: string;
  approval_status?: string;
  name?: string;
  name_en?: string;
  bangla_name?: string;
  name_i18n?: Record<string, string>;
  roll_number?: string | number;
  education_status?: string;
  student_class_name?: string;
  class_name?: string;
  admission_date?: string;
  submission_date?: string;
  session_year?: string;
  status?: string;
}

export default function PublicOnlineAdmissionView() {
  const { showToast } = useToast();
  const { tenantSlug } = useParams();
  const { currentInstitution, institutions } = useTenant() as any;
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { t, language, isRTL, formatDate } = useStudentAdmissionTranslation();

  const [loading, setLoading] = useState(true);
  const [tokenMeta, setTokenMeta] = useState<AdmissionTokenMeta | null>(null);
  const [tokenError, setTokenError] = useState('');

  const [isAuthenticated, setIsAuthenticated] = useState(() => authStore.isLoggedIn());
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [submittedReceipt, setSubmittedReceipt] = useState<SubmittedReceiptState | null>(null);

  useEffect(() => {
    if (token) {
      const verify = async () => {
        setLoading(true);
        setTokenError('');
        try {
          const meta = await verifyPublicAdmissionToken(token);
          setTokenMeta(meta);
        } catch (err: any) {
          setTokenError(err?.message || 'Invalid or expired admission link.');
        } finally {
          setLoading(false);
        }
      };
      verify();
      return;
    }

    if (tenantSlug) {
      const slugLower = tenantSlug.toLowerCase();
      const targetInst =
        (currentInstitution &&
        (currentInstitution.slug?.toLowerCase() === slugLower ||
          currentInstitution.code?.toLowerCase() === slugLower)
          ? currentInstitution
          : null) ||
        (institutions || []).find(
          (i: any) =>
            i.slug?.toLowerCase() === slugLower ||
            i.code?.toLowerCase() === slugLower ||
            String(i.id).toLowerCase() === slugLower
        );

      if (targetInst) {
        setTokenMeta({
          institution_id: targetInst.id,
          institution_name: targetInst.name,
          institution_bangla_name: targetInst.bangla_name || targetInst.name_bn,
          session_year: targetInst.academic_year || '2026-2027',
          title: 'Direct Online Admission Portal',
          target_class_name: 'All Academic Classes',
        });
        setTokenError('');
      } else {
        setTokenError(
          `Academy "${tenantSlug}" could not be resolved. Please verify the URL or contact the administration.`
        );
      }
      setLoading(false);
      return;
    }

    const fallbackInst =
      currentInstitution || (institutions && institutions.length > 0 ? institutions[0] : null);
    if (fallbackInst) {
      setTokenMeta({
        institution_id: fallbackInst.id,
        institution_name: fallbackInst.name,
        institution_bangla_name: fallbackInst.bangla_name || fallbackInst.name_bn,
        session_year: fallbackInst.academic_year || '2026-2027',
        title: 'Direct Online Admission Portal',
        target_class_name: 'All Academic Classes',
      });
      setTokenError('');
      setLoading(false);
      return;
    }

    setTokenError(
      'No admission token or academy slug provided. Please scan a valid admission QR code or use an official academy link.'
    );
    setLoading(false);
  }, [token, tenantSlug, currentInstitution, institutions]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');

    try {
      const endpoint = authMode === 'login' ? '/api/v1/auth/login/' : '/api/v1/auth/register/';
      const bodyPayload =
        authMode === 'login'
          ? { email: authEmail.trim(), password: authPassword }
          : {
              email: authEmail.trim(),
              password: authPassword,
              name: authName.trim() || 'Applicant Guardian',
              phone_number: authPhone.trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.detail ||
            errData.error ||
            (authMode === 'login'
              ? 'Invalid email or password.'
              : 'Registration failed. Please check details.')
        );
      }

      const data = await res.json();
      const accessToken = data.access || data.tokens?.access || '';
      const refreshToken = data.refresh || data.tokens?.refresh || '';
      if (accessToken) {
        authStore.saveTokens(accessToken, refreshToken);
      }
      if (data.user) {
        authStore.saveUser(data.user);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('spr_auth_updated'));
      }
      setIsAuthenticated(true);
      showToast(
        authMode === 'login'
          ? 'Authenticated successfully. You may now complete the admission.'
          : 'Account created and verified successfully.',
        'success'
      );
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCopyReceipt = () => {
    if (!submittedReceipt) return;
    const studentLabel =
      getLocalizedValue(submittedReceipt.name_i18n, language) ||
      submittedReceipt.name ||
      submittedReceipt.name_en ||
      '';
    const tracking =
      submittedReceipt.tracking_code ||
      submittedReceipt.uniq_id ||
      submittedReceipt.student_id ||
      submittedReceipt.id ||
      'PROVISIONAL';
    const text = `Admission Confirmation Receipt\nStudent: ${studentLabel}\nTracking / ID: ${tracking}\nInstitution: ${tokenMeta?.institution_name || ''}\nSession: ${submittedReceipt.session_year || tokenMeta?.session_year || ''}`;
    navigator.clipboard.writeText(text);
    showToast(t('portal.receiptCopied', 'Admission receipt copied to clipboard'), 'success');
  };

  if (loading) {
    return (
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        className="min-h-screen flex flex-col items-center justify-center theme-bg-app theme-text-primary p-4"
      >
        <div className="w-12 h-12 rounded-full border-3 border-t-transparent theme-accent animate-spin" />
        <p className="mt-4 text-xs font-semibold theme-text-secondary">
          {t('portal.verifying', 'Verifying Admission Link & Institute...')}
        </p>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        className="min-h-screen flex flex-col items-center justify-center theme-bg-app theme-text-primary p-4"
      >
        <div className="max-w-md w-full p-8 rounded-3xl theme-bg-surface border-0 shadow-xl text-center space-y-4 animate-scale-up">
          <div className="w-16 h-16 rounded-3xl bg-rose-500/15 border-0 text-rose-500 flex items-center justify-center mx-auto">
            <AlertTriangleIcon className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-rose-500">
            {t('portal.invalidLinkTitle', 'Invalid Admission Link')}
          </h2>
          <p className="text-xs theme-text-secondary leading-relaxed">{tokenError}</p>
          <CustomButton
            type="button"
            variant="secondary"
            icon={RefreshIcon}
            onClick={() => window.location.reload()}
          >
            {t('portal.retryVerification', 'Retry Verification')}
          </CustomButton>
        </div>
      </div>
    );
  }

  if (submittedReceipt) {
    const isPendingApproval = submittedReceipt.approval_status === 'PENDING';
    const displayStudentName =
      getLocalizedValue(submittedReceipt.name_i18n, language) ||
      submittedReceipt.name ||
      submittedReceipt.name_en ||
      '--';
    const trackingIdentifier =
      submittedReceipt.tracking_code ||
      submittedReceipt.roll_number ||
      submittedReceipt.uniq_id ||
      'PROVISIONAL';
    const qrTargetId =
      submittedReceipt.tracking_code ||
      submittedReceipt.uniq_id ||
      submittedReceipt.student_id ||
      submittedReceipt.id ||
      'pending';

    return (
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        className="@container min-h-screen py-10 px-4 sm:px-6 lg:px-8 theme-bg-app theme-text-primary flex items-center justify-center"
      >
        <div className="max-w-lg w-full rounded-3xl theme-bg-surface border-0 shadow-2xl p-6 sm:p-8 space-y-6 animate-scale-up text-center">
          <div className="w-16 h-16 rounded-3xl bg-emerald-500/15 border-0 text-emerald-500 flex items-center justify-center mx-auto">
            <CheckCircleIcon className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border-0 inline-block ${
                isPendingApproval
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isPendingApproval
                ? t('portal.pendingBadge', 'Application Submitted â€” Pending Review')
                : t('portal.approvedBadge', 'Admission Submitted Successfully')}
            </span>
            <h2 className="text-2xl font-black tracking-tight mt-2">{displayStudentName}</h2>
            <p className="text-xs font-medium theme-accent">
              {tokenMeta?.institution_name || 'Academic Institution'}
            </p>
          </div>

          <div className="p-4 rounded-2xl theme-bg-app border-0 text-xs text-start space-y-2.5">
            <div className="flex justify-between items-center gap-2 pb-1">
              <span className="theme-text-secondary">
                {t('portal.trackingRollId', 'Tracking Code / ID')}:
              </span>
              <span className="font-mono font-black text-sm theme-accent">
                {trackingIdentifier}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="theme-text-secondary">
                {t('portal.assignedClass', 'Assigned Class')}:
              </span>
              <span className="font-bold">
                {submittedReceipt.education_status ||
                  submittedReceipt.class_name ||
                  submittedReceipt.student_class_name ||
                  tokenMeta?.target_class_name ||
                  '--'}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="theme-text-secondary">
                {t('portal.academicSession', 'Academic Session')}:
              </span>
              <span className="font-bold">
                {submittedReceipt.session_year || tokenMeta?.session_year || '2026-2027'}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="theme-text-secondary">
                {t('portal.submissionDate', 'Submission Date')}:
              </span>
              <span className="font-bold">
                {formatDate(
                  submittedReceipt.submission_date ||
                    submittedReceipt.admission_date ||
                    new Date().toISOString()
                )}
              </span>
            </div>

            <div className="flex items-center justify-center pt-3">
              <div className="p-2.5 rounded-2xl bg-white shadow-xs">
                <QRCodeSVG
                  value={`${window.location.origin}/verify-admission/${qrTargetId}`}
                  size={96}
                  level="M"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col @[420px]:flex-row items-center gap-3 print:hidden">
            <CustomButton
              type="button"
              variant="primary"
              fullWidth
              icon={DownloadIcon}
              onClick={() => window.print()}
            >
              {t('portal.printSlip', 'Print Application Slip')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="secondary"
              icon={CopyIcon}
              onClick={handleCopyReceipt}
            >
              {t('portal.copyReceipt', 'Copy')}
            </CustomButton>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 theme-bg-app theme-text-primary flex items-center justify-center"
      >
        <div className="max-w-md w-full rounded-3xl theme-bg-surface border-0 shadow-2xl p-6 sm:p-8 space-y-6 animate-scale-up">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[var(--accent-main)]/15 border-0 flex items-center justify-center mx-auto theme-accent">
              <LockIcon className="w-7 h-7" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              {t('portal.authTitle', 'Guardian Portal Authentication')}
            </h1>
            <p className="text-xs theme-text-secondary leading-relaxed">
              {t(
                'portal.authSubtitle',
                'Sign in with your email or create a guardian account to complete admission at'
              )}{' '}
              <strong className="theme-text-primary">{tokenMeta?.institution_name}</strong>.
            </p>
          </div>

          <SegmentedSwitch<'login' | 'register'>
            fullWidth
            size="sm"
            value={authMode}
            onChange={(val) => setAuthMode(val)}
            options={[
              { value: 'login', label: t('portal.signIn', 'Sign In') },
              { value: 'register', label: t('portal.createAccount', 'Create Account') },
            ]}
          />

          {authError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border-0 text-rose-500 text-xs font-medium flex items-center gap-2">
              <AlertTriangleIcon className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <>
                <CustomInput
                  label={t('portal.guardianNameLabel', 'Guardian Full Name')}
                  name="name"
                  value={authName}
                  onChange={(val: string) => setAuthName(val)}
                  placeholder={t('portal.guardianNamePlaceholder', 'e.g. Mohammad Rafiqul Islam')}
                  required
                />
                <CustomInput
                  label={t('portal.phoneLabel', 'Phone Number')}
                  name="phone"
                  type="phone"
                  value={authPhone}
                  onChange={(val: string) => setAuthPhone(val)}
                  placeholder={t('portal.phonePlaceholder', '017XXXXXXXX')}
                  required
                />
              </>
            )}

            <CustomInput
              label={t('portal.emailLabel', 'Email Address')}
              name="email"
              type="email"
              value={authEmail}
              onChange={(val: string) => setAuthEmail(val)}
              placeholder={t('portal.emailPlaceholder', 'guardian@example.com')}
              required
            />

            <CustomInput
              label={t('portal.passwordLabel', 'Password')}
              name="password"
              type="password"
              value={authPassword}
              onChange={(val: string) => setAuthPassword(val)}
              placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
              required
            />

            <CustomButton
              type="submit"
              variant="primary"
              fullWidth
              loading={authLoading}
              icon={UserCheckIcon}
            >
              {authMode === 'login'
                ? t('portal.continueSignIn', 'Continue with Email')
                : t('portal.registerProceed', 'Register & Proceed')}
            </CustomButton>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen py-8 px-4 sm:px-6 lg:px-8 theme-bg-app theme-text-primary">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="p-6 sm:p-8 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-start">
            <div className="w-14 h-14 rounded-2xl bg-[var(--accent-main)]/15 border-0 flex items-center justify-center theme-accent shrink-0">
              <AcademicCapIcon className="w-7 h-7" />
            </div>
            <div>
              <div className="px-3 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/15 theme-accent inline-block border-0">
                {tokenMeta?.session_year}
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight mt-1">
                {tokenMeta?.institution_name || 'Academic Institution'}
              </h1>
              {tokenMeta?.institution_bangla_name && (
                <p className="text-xs theme-text-secondary mt-0.5">
                  {tokenMeta.institution_bangla_name}
                </p>
              )}
              <p className="text-xs font-semibold theme-accent mt-1">{tokenMeta?.title}</p>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-500 border-0 shrink-0">
            {t('portal.activePortalBadge', 'Active Online Portal')}
          </span>
        </div>

        <FullAdmissionWizard
          isPublicOnlineMode={true}
          tokenMeta={tokenMeta}
          token={token}
          onCancel={() => window.location.reload()}
          onSuccess={(receipt) => setSubmittedReceipt(receipt)}
        />
      </div>
    </div>
  );
}
