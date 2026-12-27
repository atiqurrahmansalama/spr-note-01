import React, { useMemo, useState } from 'react';
import Modal from '@/components/ui/Modal';
import CustomButton from '@/components/ui/CustomButton';
import { DocLabPrintButton } from '@/components/print/components/DocLabPrintButton';
import { useTenant } from '@/context/TenantContext';
import { CheckIcon, CopyIcon, KeyIcon, ShieldCheckIcon } from '@/components/ui/Icons';
import { useGuardianTranslation } from '../locales';
import {
  GUARDIAN_CREDENTIAL_SLIP_SCOPE_ID,
  mapGuardianCredentialsToDocLabRecord,
  registerGuardianDocLabScopes,
} from '../docLabSchemas';
import type { GuardianCredentialResetPayload } from '../types';

registerGuardianDocLabScopes();

export interface CredentialSlipModalProps {
  isOpen: boolean;
  credentials: GuardianCredentialResetPayload | null;
  onClose: () => void;
}

/**
 * Displays freshly generated or reset Guardian portal login credentials
 * with one-click copy and clean print slip actions.
 */
export const CredentialSlipModal: React.FC<CredentialSlipModalProps> = ({
  isOpen,
  credentials,
  onClose,
}) => {
  const { t } = useGuardianTranslation();
  const { currentInstitution } = useTenant() as any;
  const [copied, setCopied] = useState(false);

  const docLabRecords = useMemo(
    () =>
      credentials
        ? [mapGuardianCredentialsToDocLabRecord(credentials, currentInstitution?.name)]
        : [],
    [credentials, currentInstitution?.name]
  );

  if (!credentials) return null;

  const formattedText = [
    `Guardian Name: ${credentials.name}`,
    `Guardian Code: ${credentials.guardian_code}`,
    `Login ID: ${credentials.login_id}`,
    `Phone: ${credentials.phone_number}`,
    credentials.email ? `Email: ${credentials.email}` : '',
    `Password: ${credentials.new_password}`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = () => {
    navigator.clipboard.writeText(formattedText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('credentialSlipTitle', 'Guardian Portal Credentials')} size="md">
      <div className="@container space-y-5">
        <div className="flex items-center gap-3 p-4 rounded-2xl theme-bg-app border-0">
          <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <ShieldCheckIcon className="w-5 h-5 theme-accent" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold theme-text-primary truncate">{credentials.name}</h4>
            <p className="text-xs theme-text-secondary font-mono">{credentials.guardian_code}</p>
          </div>
        </div>

        <p className="text-xs theme-text-secondary leading-relaxed">
          {t('credentialSlipSubtitle', 'Share these secure login details with the guardian to sign in.')}
        </p>

        <div className="p-4 rounded-2xl theme-bg-sub border-0 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="theme-text-secondary font-medium">{t('loginHandleLabel', 'Login ID / Email or Phone')}</span>
            <span className="font-mono font-bold theme-text-primary select-text">{credentials.login_id}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t theme-border">
            <span className="theme-text-secondary font-medium flex items-center gap-1.5">
              <KeyIcon className="w-3.5 h-3.5 theme-accent" />
              {t('temporaryPasswordLabel', 'Initial / New Password')}
            </span>
            <span className="px-2.5 py-1 rounded-lg theme-bg-accent-soft theme-accent font-mono font-black tracking-wider select-text">
              {credentials.new_password}
            </span>
          </div>
        </div>

        <div className="flex flex-col @[360px]:flex-row items-stretch @[360px]:items-center justify-end gap-2.5 pt-1">
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            icon={copied ? CheckIcon : CopyIcon}
            onClick={handleCopy}
          >
            {copied ? 'Copied!' : t('copyCredentials', 'Copy Credentials')}
          </CustomButton>
          <DocLabPrintButton
            scopeId={GUARDIAN_CREDENTIAL_SLIP_SCOPE_ID}
            records={docLabRecords}
            title={t('credentialSlipTitle', 'Guardian Portal Credentials')}
            label={t('printSlip', 'Print Slip')}
            variant="ghost"
            size="sm"
          />
          <CustomButton type="button" variant="primary" size="sm" onClick={onClose}>
            Done
          </CustomButton>
        </div>
      </div>
    </Modal>
  );
};
