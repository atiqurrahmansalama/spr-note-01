import React, { useMemo, useState } from 'react';
import CustomInput from '@/components/ui/CustomInput';
import CustomSelect from '@/components/ui/CustomSelect';
import MediaViewerModal, { type MediaCropSaveResult } from '@/components/ui/MediaViewerModal';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { CameraIcon, CloseIcon, EyeIcon } from '@/components/ui/Icons';
import { hasAnyLanguageContent } from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload } from '../../types';

interface StaffOnboardingStepProfileProps {
  formData: StaffOnboardingPayload;
  errors: Record<string, string>;
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  photoFileName?: string;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
  onPhotoChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPhotoCropped?: (result: MediaCropSaveResult) => void;
  onRemovePhoto: () => void;
  mode?: 'full' | 'quick';
}

export const StaffOnboardingStepProfile: React.FC<StaffOnboardingStepProfileProps> = ({
  formData,
  errors,
  photoInputRef,
  photoFileName = 'staff-photo.jpg',
  onChange,
  onPhotoChange,
  onPhotoCropped,
  onRemovePhoto,
  mode = 'full',
}) => {
  const { t } = useStaffTranslation();
  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState(false);

  const genderOptions = useMemo(
    () => [
      { value: 'MALE', label: t('male', 'Male') },
      { value: 'FEMALE', label: t('female', 'Female') },
      { value: 'OTHER', label: t('other', 'Other') },
    ],
    [t]
  );

  const bloodGroupOptions = useMemo(
    () => [
      { value: '', label: t('selectBloodGroupOptional', 'Select Blood Group (Optional)') },
      { value: 'A+', label: 'A+' },
      { value: 'A-', label: 'A-' },
      { value: 'B+', label: 'B+' },
      { value: 'B-', label: 'B-' },
      { value: 'AB+', label: 'AB+' },
      { value: 'AB-', label: 'AB-' },
      { value: 'O+', label: 'O+' },
      { value: 'O-', label: 'O-' },
    ],
    [t]
  );

  // Core shared fields reused between Full Wizard and Quick Staff Onboarding
  const nameFieldValue =
    formData.name_i18n && hasAnyLanguageContent(formData.name_i18n)
      ? formData.name_i18n
      : formData.name;

  const nameField = (
    <div data-field-id="name">
      <CustomInput
        id="staff-field-name"
        label={t('fullName', 'Full Name')}
        name="name"
        multiLanguage={true}
        requireEnglish={true}
        required={true}
        placeholder={t('fullNameEnPlaceholder', 'e.g. Mufti Muhammad Abdullah')}
        value={nameFieldValue}
        onChange={(val) => onChange('name', val)}
        error={errors.name}
      />
    </div>
  );

  const phoneField = (
    <div data-field-id="phone_number">
      <CustomInput
        id="staff-field-phone_number"
        label={t('phoneNumber', 'Primary Phone Number')}
        name="phone_number"
        type="tel"
        required={true}
        placeholder={t('phoneNumberPlaceholder', '017XXXXXXXX')}
        value={formData.phone_number}
        onChange={(val) => onChange('phone_number', val)}
        error={errors.phone_number}
      />
    </div>
  );

  const emailField = (
    <div data-field-id="email">
      <CustomInput
        id="staff-field-email"
        label={t('emailAddress', 'Email Address')}
        name="email"
        type="email"
        required={true}
        placeholder={t('emailAddressPlaceholder', 'teacher@institution.edu')}
        value={formData.email || ''}
        onChange={(val) => onChange('email', val)}
        error={errors.email}
      />
    </div>
  );

  // Compact mode for Quick Staff Onboarding (container-responsive 2 column grid)
  if (mode === 'quick') {
    return (
      <div className="@container border-0">
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-start border-0 animate-fade-in">
          <div className="@[480px]:col-span-2">{nameField}</div>
          {phoneField}
          {emailField}
        </div>
      </div>
    );
  }

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* Section Card 1: Profile Identity & Portrait Photo */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="text-start">
          <h4 className="text-sm font-bold theme-text-primary">
            {t('profileSectionTitle', 'Personal Identity & Contact')}
          </h4>
          <p className="text-xs theme-text-secondary mt-0.5">
            {t(
              'profileSectionSubtitle',
              'Enter the candidate full name (English required), primary contact details, and passport photo.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 @[660px]:grid-cols-[1fr_auto] gap-6 items-start border-0">
          <div className="space-y-4 min-w-0">
            {nameField}

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-start">
              {phoneField}
              {emailField}
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-start">
              <div data-field-id="emergency_contact">
                <CustomInput
                  id="staff-field-emergency_contact"
                  label={t('emergencyContact', 'Emergency Contact Phone')}
                  name="emergency_contact"
                  type="tel"
                  placeholder={t('phoneNumberPlaceholder', '017XXXXXXXX')}
                  value={formData.emergency_contact || ''}
                  onChange={(val) => onChange('emergency_contact', val)}
                  error={errors.emergency_contact}
                />
              </div>

              <div data-field-id="nid_no">
                <CustomInput
                  id="staff-field-nid_no"
                  label={t('nidNumber', 'National ID (NID)')}
                  name="nid_no"
                  placeholder={t('nidPlaceholder', '10, 13, or 17 digit NID')}
                  value={formData.nid_no || ''}
                  onChange={(val) => onChange('nid_no', val)}
                  error={errors.nid_no}
                />
              </div>
            </div>
          </div>

          {/* Portrait Photo Box with Generous Right Spacing + Shared MediaViewerModal */}
          <div className="@[660px]:pe-6 @[840px]:pe-8 flex flex-col items-center justify-center border-0">
            <div
              onClick={() =>
                formData.photo_url ? setIsPhotoViewerOpen(true) : photoInputRef.current?.click()
              }
              className="relative w-36 h-44 rounded-3xl theme-bg-app hover:theme-bg-elevated/40 transition-all flex flex-col items-center justify-center cursor-pointer shadow-xs group overflow-hidden border-0"
              title={
                formData.photo_url
                  ? t('viewOrCropPhoto', 'Preview / crop photo')
                  : t('selectPhotoTitle', 'Click to select staff photo')
              }
            >
              {formData.photo_url ? (
                <>
                  <img
                    src={formData.photo_url}
                    alt={formData.name || 'Staff Preview'}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2 gap-1.5 text-white text-[11px] font-bold">
                    <EyeIcon className="w-5 h-5" />
                    <span>{t('viewEditPhoto', 'Preview / Crop')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePhoto();
                    }}
                    className="absolute top-2.5 end-2.5 w-6 h-6 rounded-full bg-rose-500 text-white text-xs font-bold flex items-center justify-center shadow-md hover:opacity-90 cursor-pointer z-10 border-0"
                    title={t('removePhoto', 'Remove Photo')}
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center p-4 text-center space-y-2 border-0">
                  <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shadow-xs border-0">
                    <CameraIcon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold theme-text-primary">
                    {t('uploadPhoto', 'Upload Photo')}
                  </span>
                  <span className="text-[10px] theme-text-secondary leading-tight">
                    {t('photoRatioHint', 'Portrait 3:4 (Max 3MB)')}
                  </span>
                </div>
              )}
              <input
                type="file"
                ref={photoInputRef as any}
                onChange={onPhotoChange}
                accept="image/*"
                className="hidden"
              />
            </div>

            {formData.photo_url && (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold theme-accent hover:opacity-80 transition-opacity cursor-pointer border-0"
              >
                <CameraIcon className="w-3.5 h-3.5" />
                <span>{t('changePhoto', 'Change Photo')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section Card 2: Demographics */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <h5 className="text-xs font-bold uppercase tracking-wider theme-text-secondary text-start">
          {t('personalBioSection', 'Personal Demographics')}
        </h5>

        <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-4 border-0">
          <CustomSelect
            label={t('gender', 'Gender')}
            options={genderOptions}
            value={formData.gender}
            onChange={(val) => onChange('gender', val)}
          />

          <div>
            <label className="text-xs font-bold theme-text-secondary block mb-1.5 text-start">
              {t('dateOfBirth', 'Date of Birth')}
            </label>
            <ReusableCalendar
              selectedDate={formData.dob || ''}
              onSelectDate={(val: string) => onChange('dob', val)}
              placeholder={t('selectDateOfBirth', 'Select date of birth')}
            />
          </div>

          <CustomSelect
            label={t('bloodGroup', 'Blood Group')}
            options={bloodGroupOptions}
            value={formData.blood_group || ''}
            onChange={(val) => onChange('blood_group', val)}
          />
        </div>
      </div>

      <MediaViewerModal
        isOpen={isPhotoViewerOpen}
        onClose={() => setIsPhotoViewerOpen(false)}
        src={formData.photo_url || ''}
        fileName={photoFileName}
        title={t('staffPhotoViewerTitle', 'Staff Portrait Photo')}
        enableCrop={Boolean(onPhotoCropped)}
        defaultAspect="portrait"
        onSave={onPhotoCropped}
      />
    </div>
  );
};
