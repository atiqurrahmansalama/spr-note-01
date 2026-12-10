import React, { useMemo, useState } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import MediaViewerModal, { type MediaCropSaveResult } from '@/components/ui/MediaViewerModal';
import { getLocalizedValue, type LocalizedFieldInput } from '@/i18n/localizedEntity';
import {
  BuildingOffice2Icon,
  CameraIcon,
  CloseIcon,
  CropIcon,
  EyeIcon,
  StudentIcon,
} from '@/components/ui/Icons';
import { useStudentAdmissionTranslation } from '../../locales';
import { BLOOD_GROUP_OPTIONS, hydrateI18nField } from '../constants';
import ExistingStudentLookup from './ExistingStudentLookup';
import type {
  AdmissionIdentityDocType,
  AdmissionStudentType,
  EffectiveAdmissionPolicy,
  ExistingStudentRecord,
  FullAdmissionFormData,
  ResidentialStatusValue,
} from '../types';

export interface Step1ProfileIdentityProps {
  sharedData: FullAdmissionFormData;
  isEditing: boolean;
  studentType: AdmissionStudentType;
  onStudentTypeChange: (type: AdmissionStudentType) => void;
  existingStudentQuery: string;
  onExistingQueryChange: (val: string) => void;
  existingStudentResults: ExistingStudentRecord[];
  isSearchingExisting: boolean;
  selectedExistingStudent: ExistingStudentRecord | null;
  onSelectExistingStudent: (stu: ExistingStudentRecord) => void;
  onClearExistingStudent: () => void;
  effectivePolicy: EffectiveAdmissionPolicy;
  branchOptions: Array<{ label: string; value: string | number }>;
  identityDocType: AdmissionIdentityDocType;
  onIdentityTypeSwitch: (type: AdmissionIdentityDocType) => void;
  onIdentityNumberChange: (val: string) => void;
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  photoPreview: string | null;
  photoFileName?: string;
  onPhotoSelect: (file: File | null) => void;
  onPhotoCropped?: (result: MediaCropSaveResult) => void;
  onRemovePhoto: () => void;
  computedAge: string;
  onChange: (field: keyof FullAdmissionFormData, val: any) => void;
  onLocalizedChange: (
    scalarKey: keyof FullAdmissionFormData,
    i18nKey: keyof FullAdmissionFormData,
    val: LocalizedFieldInput
  ) => void;
}

export default function Step1ProfileIdentity({
  sharedData,
  isEditing,
  studentType,
  onStudentTypeChange,
  existingStudentQuery,
  onExistingQueryChange,
  existingStudentResults,
  isSearchingExisting,
  selectedExistingStudent,
  onSelectExistingStudent,
  onClearExistingStudent,
  effectivePolicy,
  branchOptions,
  identityDocType,
  onIdentityTypeSwitch,
  onIdentityNumberChange,
  photoInputRef,
  photoPreview,
  photoFileName = 'student-photo.jpg',
  onPhotoSelect,
  onPhotoCropped,
  onRemovePhoto,
  computedAge,
  onChange,
  onLocalizedChange,
}: Step1ProfileIdentityProps) {
  const { t, language } = useStudentAdmissionTranslation();
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);

  const studentNameValue = useMemo(
    () =>
      hydrateI18nField(
        sharedData.name_i18n && Object.keys(sharedData.name_i18n).length > 0
          ? sharedData.name_i18n
          : sharedData.name,
        typeof sharedData.name === 'string' ? sharedData.name : '',
        sharedData.bangla_name
      ),
    [sharedData.name_i18n, sharedData.name, sharedData.bangla_name]
  );

  const genderOptions = useMemo(() => {
    if (effectivePolicy.isMaleOnly) {
      return [{ label: t('step1.genderMaleOnly', 'Gender (Campus Locked: Boys Only)'), value: 'MALE' }];
    }
    if (effectivePolicy.isFemaleOnly) {
      return [
        { label: t('step1.genderFemaleOnly', 'Gender (Campus Locked: Girls Only)'), value: 'FEMALE' },
      ];
    }
    return [
      { label: t('step1.genderMale', 'Male'), value: 'MALE' },
      { label: t('step1.genderFemale', 'Female'), value: 'FEMALE' },
      { label: t('step1.genderOther', 'Other'), value: 'OTHER' },
    ];
  }, [effectivePolicy, t]);

  const residentialOptions: Array<{ label: string; value: ResidentialStatusValue }> = useMemo(
    () => [
      { label: t('step1.nonResidential', 'Non-Residential / Day Scholar'), value: 'NON_RESIDENTIAL' },
      { label: t('step1.residential', 'Residential / Boarding'), value: 'RESIDENTIAL' },
      { label: t('step1.dayCare', 'Day Care'), value: 'DAY_CARE' },
    ],
    [t]
  );

  const identityDocOptions = useMemo(
    () => [
      { label: t('step1.brnOption', 'Birth Certificate'), value: 'BRN' },
      { label: t('step1.nidOption', 'National ID'), value: 'NID' },
    ],
    [t]
  );

  const bloodGroupOptions = useMemo(
    () =>
      BLOOD_GROUP_OPTIONS.map((opt) => ({
        value: opt.value,
        label: opt.value === '' ? t('step1.bloodGroupUnknown', 'Unknown') : opt.label,
      })),
    [t]
  );

  const currentIdentityValue =
    identityDocType === 'BRN' ? sharedData.birth_certificate_no || '' : sharedData.nid_no || '';

  return (
    <div className="@container space-y-5 animate-fade-in">
      {/* Section 1: Enrollment Scope & Campus (Controls Campus Gender & Class Rules first) */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-2 pb-1">
          <BuildingOffice2Icon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('step1.campusSection', 'Campus & Residency')}
          </h3>
        </div>

        {!isEditing && (
          <ExistingStudentLookup
            studentType={studentType}
            onStudentTypeChange={onStudentTypeChange}
            query={existingStudentQuery}
            onQueryChange={onExistingQueryChange}
            results={existingStudentResults}
            isSearching={isSearchingExisting}
            selectedStudent={selectedExistingStudent}
            onSelectStudent={onSelectExistingStudent}
            onClearStudent={onClearExistingStudent}
          />
        )}

        <div className={`grid grid-cols-1 ${branchOptions.length > 1 ? '@[520px]:grid-cols-2' : ''} gap-4`}>
          {branchOptions.length > 1 && (
            <CustomSelect
              label={t('step1.branch', 'Admission Branch')}
              options={branchOptions}
              value={sharedData.branch_id || branchOptions[0]?.value}
              onChange={(val: any) => onChange('branch_id', val)}
              placeholder={t('step1.branchPlaceholder', 'Select Target Branch...')}
              required={true}
            />
          )}

          <CustomSelect
            label={t('step1.residentialStatus', 'Residential Status')}
            options={residentialOptions}
            value={sharedData.target_status || 'NON_RESIDENTIAL'}
            onChange={(val: any) => onChange('target_status', val)}
            placeholder={t('step1.residentialPlaceholder', 'Select Residential Status...')}
            required={true}
          />
        </div>
      </div>

      {/* Section 2: Unified Student Identity, Photo & Legal Credentials */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="flex items-center gap-2 pb-1">
          <StudentIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('step1.identitySection', 'Student Identity & Photo')}
          </h3>
        </div>

        <div className="flex flex-col-reverse @[640px]:flex-row items-center @[640px]:items-start justify-between gap-7 @[760px]:gap-10">
          <div className="w-full flex-1 space-y-4">
            {/* Row 1 beside Photo: Student Full Name (English Required) paired with Gender */}
            <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start">
              <div data-field-id="name" className="@[520px]:col-span-2">
                <CustomInput
                  id="adm-field-name"
                  multiLanguage={true}
                  required
                  requireEnglish={true}
                  label={t('step1.studentFullName', 'Student Full Name')}
                  value={studentNameValue}
                  onChange={(val: LocalizedFieldInput) => onLocalizedChange('name', 'name_i18n', val)}
                  placeholder={t('step1.studentFullNamePlaceholder', 'e.g. Abdullah Bin Arif')}
                />
              </div>

              <CustomSelect
                label={
                  effectivePolicy.isMaleOnly
                    ? t('step1.genderMaleOnly', 'Gender (Campus Locked: Boys Only)')
                    : effectivePolicy.isFemaleOnly
                    ? t('step1.genderFemaleOnly', 'Gender (Campus Locked: Girls Only)')
                    : t('step1.gender', 'Gender')
                }
                options={genderOptions}
                value={sharedData.gender || 'MALE'}
                onChange={(val: any) => onChange('gender', val)}
                disabled={Boolean(effectivePolicy.isMaleOnly || effectivePolicy.isFemaleOnly)}
                required
              />
            </div>

            {/* Row 2 beside Photo: Legal Identity Doc */}
            <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start">
              <CustomSelect
                label={t('step1.idDocType', 'Identity Document Type')}
                options={identityDocOptions}
                value={identityDocType}
                onChange={(val: any) => onIdentityTypeSwitch(val)}
              />

              <div data-field-id="identity_number" className="@[520px]:col-span-2">
                <CustomInput
                  id="adm-field-identity_number"
                  type={identityDocType === 'BRN' ? 'brn' : 'nid'}
                  label={
                    identityDocType === 'BRN'
                      ? t('step1.brnLabel', 'Birth Registration Number (BRN)')
                      : t('step1.nidLabel', 'National ID Number (NID)')
                  }
                  value={currentIdentityValue}
                  onChange={(val: string) => onIdentityNumberChange(val)}
                  placeholder={
                    identityDocType === 'BRN'
                      ? t('step1.brnPlaceholder', '17-digit birth certificate number')
                      : t('step1.nidPlaceholder', '10, 13, or 17-digit NID number')
                  }
                />
              </div>
            </div>
          </div>

          {/* Soft Borderless Photo Dropzone with extra trailing breathing room & MediaViewerModal reuse */}
          <div className="shrink-0 flex flex-col items-center gap-2 @[640px]:pe-6 @[840px]:pe-8">
            <div
              onClick={() => {
                if (photoPreview) {
                  setPhotoViewerOpen(true);
                } else {
                  photoInputRef.current?.click();
                }
              }}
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
                onPhotoSelect(e.dataTransfer.files?.[0] || null);
              }}
              className={`relative w-36 @[480px]:w-40 h-44 @[480px]:h-48 rounded-3xl border-0 overflow-hidden transition-all duration-200 flex flex-col items-center justify-center cursor-pointer shadow-xs group ${
                isDraggingPhoto
                  ? 'theme-bg-accent-soft'
                  : 'theme-bg-app hover:theme-bg-elevated/70'
              }`}
              title={
                photoPreview
                  ? t('step1.previewCrop', 'Preview & Crop Photo')
                  : t('common.uploadPhoto', 'Upload Photo')
              }
            >
              {photoPreview ? (
                <>
                  <img
                    src={photoPreview}
                    alt={getLocalizedValue(studentNameValue, language) || 'Student Photo'}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2 gap-1.5 text-white text-[11px] font-bold">
                    <EyeIcon className="w-5 h-5" />
                    <span>{t('step1.previewCrop', 'Preview & Crop')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePhoto();
                    }}
                    className="absolute top-2.5 end-2.5 w-7 h-7 rounded-full theme-bg-surface/90 theme-danger border-0 flex items-center justify-center shadow-md hover:opacity-85 cursor-pointer z-10"
                    title={t('common.removePhoto', 'Remove photo')}
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center p-4 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent border-0 flex items-center justify-center">
                    <CameraIcon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold theme-text-primary">
                    {t('common.uploadPhoto', 'Upload Photo')}
                  </span>
                  <span className="text-[10px] theme-text-secondary leading-tight">
                    {t('common.photoHint', 'Passport / 3:4 (Max 3MB)')}
                  </span>
                </div>
              )}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                onChange={(e) => onPhotoSelect(e.target.files?.[0] || null)}
                className="hidden"
              />
            </div>

            {photoPreview && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPhotoViewerOpen(true)}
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
                  <span>{t('common.changePhoto', 'Change')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Reusable Media Viewer & Portrait Cropper Modal */}
        {photoPreview && (
          <MediaViewerModal
            isOpen={photoViewerOpen}
            onClose={() => setPhotoViewerOpen(false)}
            src={photoPreview}
            fileName={photoFileName}
            title={t('step1.studentPhoto', 'Student Photo')}
            enableCrop={Boolean(onPhotoCropped)}
            defaultAspect="portrait"
            onSave={onPhotoCropped}
          />
        )}

        {/* Demographics Row: Date of Birth, Blood Group & Student Email */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[760px]:grid-cols-3 gap-4 pt-1 items-start">
          <div>
            <div className="flex justify-between items-center mb-1.5 min-h-[16px]">
              <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider">
                {t('step1.dob', 'Date of Birth')}
              </label>
              {computedAge && (
                <span className="text-[10px] font-bold theme-bg-accent-soft theme-accent px-2 py-0.5 rounded-lg border-0">
                  {t('common.age', 'Age')}: {computedAge}
                </span>
              )}
            </div>
            <ReusableCalendar
              selectedDate={sharedData.dob || ''}
              onSelectDate={(val: string) => onChange('dob', val)}
              placeholder={t('step1.dobPlaceholder', 'Select Date of Birth')}
            />
          </div>

          <CustomSelect
            label={t('step1.bloodGroup', 'Blood Group')}
            options={bloodGroupOptions}
            value={sharedData.blood_group || ''}
            onChange={(val: any) => onChange('blood_group', val)}
          />

          <div data-field-id="email" className="@[520px]:col-span-2 @[760px]:col-span-1">
            <CustomInput
              id="adm-field-email"
              type="email"
              label={t('step1.studentEmail', 'Student Email')}
              value={sharedData.email || ''}
              onChange={(val: string) => onChange('email', val)}
              placeholder={t('step1.studentEmailPlaceholder', 'student@example.com')}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
