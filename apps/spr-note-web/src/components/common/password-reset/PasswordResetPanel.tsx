import React, { useState, useEffect, useRef, useCallback } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { DrawerFooter } from '@/components/layout';
import {
  CheckIcon,
  CopyIcon,
  KeyIcon,
  LockIcon,
  RefreshIcon,
  SaveIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from '@/components/ui/Icons';
import './locales';
import type { PasswordResetResult, PasswordResetTarget } from './types';

function generateReadableTemporaryPassword(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const digits = '23456789';
  const chars: string[] = [];
  const randomVals = new Uint32Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(randomVals);
  } else {
    for (let i = 0; i < length; i += 1) {
      randomVals[i] = Math.floor(Math.random() * 100000);
    }
  }
  chars.push(digits[randomVals[0] % digits.length]);
  chars.push(digits[randomVals[1] % digits.length]);
  for (let i = 2; i < length; i += 1) {
    chars.push(alphabet[randomVals[i] % alphabet.length]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomVals[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export interface PasswordResetPanelProps {
  target: PasswordResetTarget | null;
  variant?: 'modal' | 'drawer';
  defaultMode?: 'auto' | 'manual';
  onResetSuccess?: (result: PasswordResetResult) => void;
  onCancel?: () => void;
  onDone?: () => void;
}

/**
 * Unified Enterprise Password Reset Panel
 * ========================================
 * Single reusable interface supporting:
 * - Auto-generated strong temporary credentials OR manual custom password entry
 * - Copyable & printable credential slip upon completion
 * Shared across User Management, Student Directory, Guardian Directory, and Staff Directory.
 */
export const PasswordResetPanel: React.FC<PasswordResetPanelProps> = ({
  target,
  variant = 'modal',
  defaultMode = 'auto',
  onResetSuccess,
  onCancel,
  onDone,
}) => {
  const { showToast } = useToast();
  const { t } = useTranslation('passwordReset');

  const [mode, setMode] = useState<'auto' | 'manual'>(defaultMode);
  const [autoPreviewPassword, setAutoPreviewPassword] = useState<string>(() =>
    generateReadableTemporaryPassword(8)
  );
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [resultSlip, setResultSlip] = useState<PasswordResetResult | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const targetIdentityKey = `${target?.id ?? ''}:${target?.endpoint ?? ''}`;
  const prevTargetKeyRef = useRef<string>(targetIdentityKey);

  useEffect(() => {
    if (prevTargetKeyRef.current !== targetIdentityKey) {
      prevTargetKeyRef.current = targetIdentityKey;
      setMode(defaultMode);
      setAutoPreviewPassword(generateReadableTemporaryPassword(8));
      setNewPassword('');
      setConfirmPassword('');
      setResultSlip(null);
      setCopied(false);
    }
  }, [targetIdentityKey, defaultMode]);

  const handleRegeneratePreview = useCallback(() => {
    setAutoPreviewPassword(generateReadableTemporaryPassword(8));
  }, []);

  if (!target) return null;

  const displayName = target.name || target.code || target.email || target.phone || 'Account';
  const initial = displayName.charAt(0).toUpperCase();
  const handlePreview = target.loginId || target.code || target.email || target.phone || '—';

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (submitting) return;

    if (mode === 'manual') {
      if (!newPassword || newPassword.trim().length < 8) {
        showToast(t('passwordMinLength', 'Password must be at least 8 characters long.'), 'error');
        return;
      }
      if (newPassword !== confirmPassword) {
        showToast(t('passwordsDoNotMatch', 'Passwords do not match.'), 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const requestBody =
        mode === 'auto'
          ? {
              auto_generate: true,
              ...(autoPreviewPassword.length >= 8 ? { new_password: autoPreviewPassword } : {}),
            }
          : { new_password: newPassword.trim(), password: newPassword.trim() };

      const res = await fetchWithAuth(target.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.detail || t('errorToast', 'Failed to reset password.'));
      }

      const normalizedSlip: PasswordResetResult = {
        success: true,
        message: data.message,
        user_id: data.user_id,
        name: data.name || displayName,
        account_code: data.account_code || target.code || handlePreview,
        login_id: data.login_id || handlePreview,
        phone_number: data.phone_number || target.phone || '',
        email: data.email || target.email || '',
        new_password: data.new_password || newPassword.trim(),
        role_label: data.role_label || target.roleLabel || '',
      };

      setResultSlip(normalizedSlip);
      showToast(
        t('successToast', `Password reset successfully for ${displayName}.`, {
          name: displayName,
        }),
        'success'
      );
      onResetSuccess?.(normalizedSlip);
    } catch (err: any) {
      showToast(err?.message || t('errorToast', 'Failed to reset password.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (resultSlip) {
    const formattedCopy = [
      `Name: ${resultSlip.name}`,
      resultSlip.account_code ? `Account ID: ${resultSlip.account_code}` : '',
      `Login ID: ${resultSlip.login_id}`,
      resultSlip.email ? `Email: ${resultSlip.email}` : '',
      `New Password: ${resultSlip.new_password}`,
    ]
      .filter(Boolean)
      .join('\n');

    const handleCopy = () => {
      navigator.clipboard?.writeText(formattedCopy).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    };

    return (
      <div className="@container space-y-5 pt-1 text-start">
        <div className="flex items-center gap-3 p-4 rounded-2xl theme-bg-app border-0">
          <div className="w-11 h-11 rounded-2xl theme-bg-success-soft theme-success flex items-center justify-center shrink-0">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-bold theme-text-primary truncate">{t('slipTitle', 'Credentials Updated')}</h4>
            <p className="text-xs theme-text-secondary truncate">{resultSlip.name}</p>
          </div>
        </div>

        <p className="text-xs theme-text-secondary leading-relaxed">
          {t('slipSubtitle', 'Share these secure sign-in details with the account holder.')}
        </p>

        <div className="p-4 rounded-2xl theme-bg-sub border-0 space-y-3">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="theme-text-secondary font-medium">
              {t('loginHandleLabel', 'Login ID / Handle')}
            </span>
            <span className="font-mono font-bold theme-text-primary select-text break-all text-end">
              {resultSlip.login_id}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-xs pt-2.5 border-t theme-border">
            <span className="theme-text-secondary font-medium flex items-center gap-1.5 shrink-0">
              <KeyIcon className="w-3.5 h-3.5 theme-accent" />
              <span>{t('passwordLabel', 'New Password')}</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg theme-bg-accent-soft theme-accent font-mono font-black tracking-wider select-text">
              {resultSlip.new_password}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            icon={copied ? CheckIcon : CopyIcon}
            onClick={handleCopy}
            className="w-full justify-center"
          >
            {copied ? t('copied', 'Copied') : t('copyCredentials', 'Copy Credentials')}
          </CustomButton>
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => (onDone ? onDone() : onCancel?.())}
            className="w-full justify-center"
          >
            {t('done', 'Done')}
          </CustomButton>
        </div>
      </div>
    );
  }

  const formContent = (
    <form onSubmit={handleSubmit} className="@container space-y-5 pt-1 text-start">
      {/* Target Identity Header */}
      <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0 font-bold text-sm">
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-bold theme-text-primary truncate">{displayName}</h4>
          <p className="text-xs theme-text-secondary font-mono truncate">{handlePreview}</p>
        </div>
        {target.roleLabel && (
          <span className="px-2.5 py-1 rounded-lg theme-bg-surface theme-text-secondary text-[11px] font-semibold shrink-0">
            {target.roleLabel}
          </span>
        )}
      </div>

      {/* Mode Selector */}
      <SegmentedSwitch<'auto' | 'manual'>
        fullWidth={true}
        size="sm"
        value={mode}
        onChange={setMode}
        ariaLabel={t('securitySection', 'Security Credentials')}
        options={[
          {
            value: 'auto',
            label: t('modeAutoLabel', 'Auto-Generate'),
            icon: SparklesIcon,
          },
          {
            value: 'manual',
            label: t('modeManualLabel', 'Custom Password'),
            icon: LockIcon,
          },
        ]}
      />

      {mode === 'auto' ? (
        <div className="p-4 rounded-2xl theme-bg-sub border-0 space-y-3">
          <p className="text-xs theme-text-secondary leading-relaxed">
            {t(
              'autoDescription',
              'Generate a strong temporary password immediately and view a ready-to-share login slip.'
            )}
          </p>
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl theme-bg-surface border-0 shadow-2xs">
            <div className="min-w-0 flex items-center gap-2">
              <KeyIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span className="font-mono font-bold text-sm theme-text-primary tracking-wider select-all truncate">
                {autoPreviewPassword}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRegeneratePreview}
              title={t('regeneratePreview', 'Generate Another')}
              className="px-2.5 py-1.5 rounded-lg theme-bg-app hover:theme-bg-elevated text-xs font-semibold theme-text-secondary hover:theme-text-primary transition flex items-center gap-1.5 cursor-pointer shrink-0 border-0"
            >
              <RefreshIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('regeneratePreview', 'New Code')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          <p className="text-xs theme-text-secondary leading-relaxed">
            {t(
              'manualDescription',
              'Enter and confirm a custom password (minimum 8 characters) for this account.'
            )}
          </p>
          <CustomInput
            label={t('newPasswordLabel', 'New Password')}
            type="password"
            placeholder={t('passwordPlaceholder', 'Minimum 8 characters')}
            icon={KeyIcon}
            value={newPassword}
            onChange={(val) => setNewPassword(val)}
            required={true}
            helperText={t('passwordMinLength', 'Password must be at least 8 characters long.')}
          />
          <CustomInput
            label={t('confirmPasswordLabel', 'Confirm New Password')}
            type="password"
            placeholder={t('confirmPlaceholder', 'Re-type new password')}
            icon={KeyIcon}
            value={confirmPassword}
            onChange={(val) => setConfirmPassword(val)}
            required={true}
          />
        </div>
      )}

      {variant === 'drawer' ? (
        <DrawerFooter
          onCancel={onCancel}
          cancelLabel={t('cancel', 'Cancel')}
          saveLabel={
            submitting
              ? t('resetting', 'Resetting...')
              : mode === 'auto'
              ? t('generateButton', 'Generate New Password')
              : t('saveButton', 'Update Password')
          }
          saveIcon={mode === 'auto' ? SparklesIcon : SaveIcon}
          isSubmitting={submitting}
          onSave={handleSubmit}
          className="!border-t-0 pt-2"
        />
      ) : (
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onCancel} disabled={submitting}>
            {t('cancel', 'Cancel')}
          </CustomButton>
          <CustomButton
            type="submit"
            variant="primary"
            size="sm"
            icon={mode === 'auto' ? SparklesIcon : SaveIcon}
            loading={submitting}
          >
            {submitting
              ? t('resetting', 'Resetting...')
              : mode === 'auto'
              ? t('generateButton', 'Generate New Password')
              : t('saveButton', 'Update Password')}
          </CustomButton>
        </div>
      )}
    </form>
  );

  return formContent;
};

export default PasswordResetPanel;
