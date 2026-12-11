import React, { useState } from 'react';
import DrawerContainer from '@/components/layout/DrawerContainer';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomButton from '@/components/ui/CustomButton';
import { LocationIcon, MailIcon, UsersIcon } from '@/components/ui/Icons';
import { createGuardianProfile, updateGuardianProfile } from '@/api/guardians';
import { useToast } from '@/context/ToastContext';
import { getLocalizedValue, normalizeLocalizedValue, type LocalizedFieldInput } from '@/i18n/localizedEntity';
import { useGuardianTranslation } from '../locales';
import type { GuardianFormPayload, GuardianRecord } from '../types';

export interface GuardianDrawerFormProps {
  guardian?: GuardianRecord | null;
  onSuccess: (saved: GuardianRecord) => void;
  onClose: () => void;
}

const RELATION_OPTIONS = [
  { value: 'Father', label: 'Father' },
  { value: 'Mother', label: 'Mother' },
  { value: 'Brother', label: 'Brother' },
  { value: 'Uncle', label: 'Uncle' },
  { value: 'Grandfather', label: 'Grandfather' },
  { value: 'Legal Guardian', label: 'Legal Guardian' },
];

/**
 * Container-responsive right sidebar drawer form for creating or updating Guardian profiles.
 */
export const GuardianDrawerForm: React.FC<GuardianDrawerFormProps> = ({
  guardian,
  onSuccess,
  onClose,
}) => {
  const { t, language } = useGuardianTranslation();
  const { showToast } = useToast();
  const isEditing = Boolean(guardian?.id);

  const [formState, setFormState] = useState<GuardianFormPayload>({
    name_en: guardian?.name_en || '',
    name_bn: guardian?.name_bn || '',
    name_i18n: guardian?.name_i18n || (guardian?.name_en ? { en: guardian.name_en, bn: guardian?.name_bn || '' } : {}),
    relation_default: guardian?.relation_default || 'Father',
    occupation: guardian?.occupation || '',
    occupation_i18n: guardian?.occupation_i18n || (guardian?.occupation ? { en: guardian.occupation } : {}),
    nid_no: guardian?.nid_no || '',
    phone_number: guardian?.phone_number || '',
    email: guardian?.email || '',
    alternate_phone: guardian?.alternate_phone || '',
    emergency_contact_phone: guardian?.emergency_contact_phone || '',
    address: guardian?.address || '',
    address_i18n: guardian?.address_i18n || (guardian?.address ? { en: guardian.address } : {}),
    notes: guardian?.notes || '',
    portal_enabled: guardian ? guardian.portal_enabled : true,
  });
  const [submitting, setSubmitting] = useState(false);

  const handleLocalized = (
    scalarField: 'name_en' | 'occupation' | 'address',
    i18nField: 'name_i18n' | 'occupation_i18n' | 'address_i18n',
    val: LocalizedFieldInput
  ) => {
    const map = normalizeLocalizedValue(val, language);
    const primary = map.en || getLocalizedValue(map, language) || '';
    setFormState((prev) => ({
      ...prev,
      [scalarField]: primary.trim(),
      [i18nField]: map,
      ...(scalarField === 'name_en' ? { name_bn: map.bn || prev.name_bn } : {}),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name_en.trim()) {
      showToast('Guardian English name is required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const saved = isEditing && guardian?.id
        ? await updateGuardianProfile(guardian.id, formState)
        : await createGuardianProfile(formState);
      showToast(
        isEditing ? 'Guardian profile updated.' : 'Guardian account created successfully.',
        'success'
      );
      onSuccess(saved);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save guardian record.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2 pb-10">
        {/* Section 1: Identity & Relation */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b theme-border">
            <UsersIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sectionIdentity', 'Guardian Identity & Relation')}
            </h4>
          </div>

          <CustomInput
            multiLanguage={true}
            requireEnglish={true}
            required={true}
            label={t('fullNameLabel', 'Guardian Full Name')}
            placeholder={t('fullNamePlaceholder', 'e.g. Md Abdul Karim')}
            value={formState.name_i18n}
            onChange={(val: LocalizedFieldInput) => handleLocalized('name_en', 'name_i18n', val)}
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label={t('relationLabel', 'Primary Relation')}
              options={RELATION_OPTIONS}
              value={formState.relation_default || 'Father'}
              onChange={(val: string) => setFormState((prev) => ({ ...prev, relation_default: val }))}
            />
            <CustomInput
              multiLanguage={true}
              label={t('occupationLabel', 'Occupation')}
              value={formState.occupation_i18n}
              onChange={(val: LocalizedFieldInput) => handleLocalized('occupation', 'occupation_i18n', val)}
            />
          </div>

          <CustomInput
            type="nid"
            label={t('nidLabel', 'National ID (NID)')}
            value={formState.nid_no || ''}
            onChange={(val: string) => setFormState((prev) => ({ ...prev, nid_no: val }))}
          />
        </div>

        {/* Section 2: Login & Contact */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b theme-border">
            <MailIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sectionContact', 'Login & Contact Information')}
            </h4>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomInput
              type="phone"
              label={t('phoneLabel', 'Primary Phone Number')}
              value={formState.phone_number || ''}
              onChange={(val: string) => setFormState((prev) => ({ ...prev, phone_number: val }))}
            />
            <CustomInput
              type="email"
              label={t('emailLabel', 'Email Address')}
              value={formState.email || ''}
              onChange={(val: string) => setFormState((prev) => ({ ...prev, email: val }))}
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomInput
              type="phone"
              label={t('altPhoneLabel', 'Alternate Phone')}
              value={formState.alternate_phone || ''}
              onChange={(val: string) => setFormState((prev) => ({ ...prev, alternate_phone: val }))}
            />
            <CustomInput
              type="phone"
              label={t('emergencyPhoneLabel', 'Emergency Contact')}
              value={formState.emergency_contact_phone || ''}
              onChange={(val: string) =>
                setFormState((prev) => ({ ...prev, emergency_contact_phone: val }))
              }
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-app border-0">
            <CustomCheckbox
              checked={Boolean(formState.portal_enabled)}
              onChange={(checked: boolean) =>
                setFormState((prev) => ({ ...prev, portal_enabled: checked }))
              }
              label={t('portalEnabledToggle', 'Enable Guardian Portal Login Access')}
            />
          </div>
        </div>

        {/* Section 3: Address & Notes */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b theme-border">
            <LocationIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sectionAddress', 'Address & Notes')}
            </h4>
          </div>

          <CustomInput
            type="textarea"
            multiLanguage={true}
            label={t('addressLabel', 'Residential Address')}
            value={formState.address_i18n}
            onChange={(val: LocalizedFieldInput) => handleLocalized('address', 'address_i18n', val)}
          />

          <CustomInput
            type="textarea"
            label={t('notesLabel', 'Administrative Notes')}
            value={formState.notes || ''}
            onChange={(val: string) => setFormState((prev) => ({ ...prev, notes: val }))}
          />
        </div>

        {/* Bottom Drawer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t theme-border">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('cancel', 'Cancel')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" size="sm" isLoading={submitting}>
            {isEditing ? t('saveGuardian', 'Save Guardian') : t('createGuardian', 'Create Guardian')}
          </CustomButton>
        </div>
      </form>
    </DrawerContainer>
  );
};
