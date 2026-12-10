import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangleIcon,
  CloseIcon,
  LockClosedIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { useCampusStructureTranslation } from '../../locales';
import type { DecommissionAcademyModalProps } from '../types';

export default function DecommissionAcademyModal({
  institution,
  isOpen,
  isDeleting,
  onClose,
  onConfirm,
}: DecommissionAcademyModalProps) {
  const { t, formatNumber } = useCampusStructureTranslation();

  const [confirmNameInput, setConfirmNameInput] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [ackChecked, setAckChecked] = useState(false);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!isOpen || !institution) return;
    setConfirmNameInput('');
    setAdminPassword('');
    setAckChecked(false);
    setCountdown(3);
  }, [isOpen, institution]);

  useEffect(() => {
    if (!isOpen || countdown <= 0) return;
    const timer = window.setTimeout(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isOpen, countdown]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen || !institution) return null;

  const expectedName = (institution.name || '').trim();
  const isNameMatched = confirmNameInput.trim() === expectedName && expectedName.length > 0;
  const isPasswordProvided = adminPassword.trim().length > 0;
  const canConfirm = isNameMatched && isPasswordProvided && ackChecked && countdown === 0 && !isDeleting;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    onConfirm(adminPassword);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-3xl theme-bg-surface shadow-2xl border-0 ring-0 overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Danger Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-3 bg-rose-500/10">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0 border-0">
              <AlertTriangleIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                {t('decommissionWarningTitle', 'Complete Data Isolation Deletion')}
              </h3>
              <p className="text-[11px] theme-text-secondary mt-0.5">
                {t('decommissionIrreversible', 'Irreversible Multi-Tenant Action')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="w-8 h-8 rounded-xl theme-bg-surface/80 hover:theme-bg-elevated flex items-center justify-center theme-text-secondary hover:theme-text-primary transition border-0 cursor-pointer shrink-0 disabled:opacity-40"
            aria-label={t('cancel', 'Cancel')}
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-2xl bg-rose-500/10 text-xs theme-text-primary leading-relaxed border-0">
            {t(
              'decommissionWarningBody',
              `You are about to decommission ${institution.name} (${institution.slug || institution.code || 'academy'}). All associated students, classes, and records will be permanently archived.`,
              {
                name: institution.name,
                slug: institution.slug || institution.code || String(institution.id),
              }
            )}
          </div>

          <div>
            <CustomInput
              label={t('typeAcademyNameConfirm', 'Type Academy Name to Confirm')}
              placeholder={expectedName}
              value={confirmNameInput}
              onChange={(val: string) => setConfirmNameInput(val)}
              required
            />
          </div>

          <div>
            <CustomInput
              type="password"
              icon={LockClosedIcon}
              label={t('masterAdminPassword', 'Master Administrator Password')}
              placeholder={t('enterSecurityPassword', 'Enter security password')}
              value={adminPassword}
              onChange={(val: string) => setAdminPassword(val)}
              required
            />
          </div>

          <div className="p-3 rounded-2xl theme-bg-app border-0">
            <CustomCheckbox
              checked={ackChecked}
              onChange={(checked: boolean) => setAckChecked(checked)}
              label={
                <span className="text-xs theme-text-secondary leading-snug">
                  {t(
                    'ackDecommission',
                    'I acknowledge that decommissioning this academy will suspend all active student portals immediately.'
                  )}
                </span>
              }
            />
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2.5 rounded-2xl text-xs font-semibold theme-bg-app hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary transition border-0 cursor-pointer disabled:opacity-40"
            >
              {t('cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={!canConfirm}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition border-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-sm"
            >
              <TrashIcon className="w-3.5 h-3.5" />
              <span>
                {isDeleting
                  ? t('decommissioning', 'Decommissioning...')
                  : countdown > 0
                    ? t('waitSeconds', `Wait (${countdown}s)`, {
                        seconds: formatNumber(countdown),
                      })
                    : t('confirmDecommission', 'Confirm Decommission')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
