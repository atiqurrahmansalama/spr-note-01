import React, { useMemo, useState } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import MediaViewerModal, { type MediaCropSaveResult } from '@/components/ui/MediaViewerModal';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import {
  CameraIcon,
  CloseIcon,
  CropIcon,
  EyeIcon,
  PhoneIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import { hasAnyLanguageContent } from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload } from '../../types';

interface StaffOnboardingStepProfileProps {
  formData: StaffOnboardingPayload;
  errors: Record<string, string>;
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  photoFileName?: string;
  computedAge?: string;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
  onPhotoSelect?: (file: File | null) => void;
  onPhotoChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPhotoCropped?: (result: MediaCropSaveResult) => void;
  onRemovePhoto: () => void;
}

export const StaffOnboardingStepProfile: React.FC<StaffOnboardingStepProfileProps> = ({
  formData,
  errors,
  photoInputRef,
  photoFileName = 'staff-photo.jpg',
  computedAge = '',
  onChange,
  onPhotoSelect,
  onPhotoChange,
  onPhotoCropped,
  onRemovePhoto,
}) => {
  const { t } = useStaffTranslation();
  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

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
      { value: '', label: t('selectBloodGroup', 'Select Blood Group') },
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

  // Dynamically adapt Marital Status options based on selected Gender
  const maritalStatusOptions = useMemo(() => {
    const gender = String(formData.gender || 'MALE').toUpperCase();
    const widowedLabel =
      gender === 'FEMALE'
        ? t('maritalWidow', 'Widow')
        : gender === 'MALE'
          ? t('maritalWidower', 'Widower')
          : t('maritalWidowed', 'Widowed');

    return [
      { value: '', label: t('selectMaritalStatus', 'Select Marital Status') },
      { value: 'SINGLE', label: t('maritalSingle', 'Single') },
      { value: 'MARRIED', label: t('maritalMarried', 'Married') },
      { value: 'WIDOWED', label: widowedLabel },
      { value: 'DIVORCED', label: t('maritalDivorced', 'Divorced') },
    ];
  }, [formData.gender, t]);

  const nameFieldValue =
    formData.name_i18n && hasAnyLanguageContent(formData.name_i18n)
      ? formData.name_i18n
      : formData.name;

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* Section 1: Personal Identity, Demographics & Portrait Photo */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="flex items-center gap-2 pb-1">
          <TeacherIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('profileSectionTitle', 'Personal Identity & Photo')}
          </h3>
        </div>

        <div className="flex flex-col-reverse @[640px]:flex-row items-center @[640px]:items-start justify-between gap-7 @[760px]:gap-10 border-0">
          <div className="w-full flex-1 space-y-4 min-w-0">
            {/* Row 1 beside Photo: Full Name (2 cols) + Gender (1 col) */}
            <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start">
              <div data-field-id="name" className="@[520px]:col-span-2">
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

              <CustomSelect
                label={t('gender', 'Gender')}
                options={genderOptions}
                value={formData.gender}
                onChange={(val) => onChange('gender', val)}
                required={true}
              />
            </div>

            {/* Row 2 beside Photo: Date of Birth (with Age pill) + National ID */}
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start">
              <div>
                <div className="flex justify-between items-center mb-1.5 min-h-[16px]">
                  <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider">
                    {t('dateOfBirth', 'Date of Birth')}
                  </label>
                  {computedAge && (
                    <span className="text-[10px] font-bold theme-bg-accent-soft theme-accent px-2 py-0.5 rounded-lg border-0">
                      {t('common.age', 'Age')}: {computedAge}
                    </span>
                  )}
                </div>
                <ReusableCalendar
                  selectedDate={formData.dob || ''}
                  onSelectDate={(val: string) => onChange('dob', val)}
                  placeholder={t('selectDateOfBirth', 'Select date of birth')}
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

            {/* Row 3 beside Photo: Blood Group + Dynamic Marital Status + Nationality */}
            <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start">
              <CustomSelect
                label={t('bloodGroup', 'Blood Group')}
                options={bloodGroupOptions}
                value={formData.blood_group || ''}
                onChange={(val) => onChange('blood_group', val)}
              />

              <CustomSelect
                label={t('maritalStatus', 'Marital Status')}
                options={maritalStatusOptions}
                value={formData.marital_status || ''}
                onChange={(val) => onChange('marital_status', val)}
              />

              <CustomInput
                label={t('nationalityLabel', 'Nationality')}
                name="nationality"
                placeholder={t('nationalityPlaceholder', 'e.g. Bangladeshi')}
                value={formData.nationality || ''}
                onChange={(val) => onChange('nationality', val)}
              />
            </div>
          </div>

          {/* Portrait Photo Dropzone */}
          <div className="shrink-0 flex flex-col items-center gap-2 @[640px]:pe-6 @[840px]:pe-8">
            <div
              onClick={() =>
                formData.photo_url ? setIsPhotoViewerOpen(true) : photoInputRef.current?.click()
              }
              onDragEnter={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(true);
              }}
              onDragLeave={() => setIsDraggingPhoto(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(false);
                const dropped = e.dataTransfer.files?.[0] || null;
                if (onPhotoSelect) {
                  onPhotoSelect(dropped);
                }
              }}
              className={`relative w-36 @[480px]:w-40 h-44 @[480px]:h-48 rounded-3xl border-0 overflow-hidden transition-all duration-200 flex flex-col items-center justify-center cursor-pointer shadow-xs group ${
                isDraggingPhoto
                  ? 'theme-bg-accent-soft'
                  : 'theme-bg-app hover:theme-bg-elevated/70'
              }`}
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
                    className="absolute top-2.5 end-2.5 w-7 h-7 rounded-full theme-bg-surface/90 theme-danger border-0 flex items-center justify-center shadow-md hover:opacity-85 cursor-pointer z-10"
                    title={t('removePhoto', 'Remove Photo')}
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center p-4 text-center space-y-2 border-0">
                  <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center border-0">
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
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="hidden"
              />
            </div>

            {formData.photo_url && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPhotoViewerOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-app hover:theme-bg-elevated text-[11px] font-semibold theme-text-primary border-0 cursor-pointer transition-colors"
                >
                  <CropIcon className="w-3 h-3 theme-accent" />
                  <span>{t('common.edit', 'Edit')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl theme-bg-app hover:theme-bg-elevated text-[11px] font-semibold theme-text-secondary hover:theme-text-primary border-0 cursor-pointer transition-colors"
                >
                  <CameraIcon className="w-3 h-3" />
                  <span>{t('changePhoto', 'Change')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 2: Primary Contact Details (Cleanly separated from Identity & Photo) */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-2 pb-1">
          <PhoneIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('contactSectionTitle', 'Contact Information')}
          </h3>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start border-0">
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
        </div>
      </div>

      {formData.photo_url && (
        <MediaViewerModal
          isOpen={isPhotoViewerOpen}
          onClose={() => setIsPhotoViewerOpen(false)}
          src={formData.photo_url}
          fileName={photoFileName}
          title={t('staffPhotoViewerTitle', 'Staff Portrait Photo')}
          enableCrop={Boolean(onPhotoCropped)}
          defaultAspect="portrait"
          onSave={onPhotoCropped}
        />
      )}
    </div>
  );
};
