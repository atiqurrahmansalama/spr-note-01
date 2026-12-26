import React from 'react';
import {
  BuildingOfficeIcon,
  GlobeIcon,
  LocationIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import DocumentFilePicker from '@/components/ui/DocumentFilePicker';
import AddressPickerInput from '@/components/ui/AddressPickerInput';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import type {
  InstitutionCategoryOption,
  InstitutionOnboardingFormData,
} from '../types';

export interface OnboardingStepsProps {
  step: number;
  formData: InstitutionOnboardingFormData;
  setFormData: React.Dispatch<React.SetStateAction<InstitutionOnboardingFormData>>;
  errors: Record<string, string | null | undefined>;
  clearError: (field: string) => void;
  categoryOptions: InstitutionCategoryOption[];
  onLocalizedAcademyNameChange: (val: any) => void;
  onLocalizedAdminNameChange: (val: any) => void;
  t: (key: string, defaultText: string, params?: Record<string, any>) => string;
}

export default function OnboardingSteps({
  step,
  formData,
  setFormData,
  errors,
  clearError,
  categoryOptions,
  onLocalizedAcademyNameChange,
  onLocalizedAdminNameChange,
  t,
}: OnboardingStepsProps) {
  if (step === 1) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-1">
            <div className="w-6 h-6 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
              <BuildingOfficeIcon className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sections.identity', 'Institutional Identity')}
            </span>
          </div>

          <div data-field-id="name">
            <CustomInput
              id="onboard-field-name"
              multiLanguage={true}
              label={t('fields.academyName', 'Academy Name')}
              required
              value={formData.name_i18n}
              onChange={onLocalizedAcademyNameChange}
              placeholder={t('fields.academyNamePlaceholder', 'e.g. Darul Ulum Islamic Academy')}
              error={errors.name || undefined}
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <CustomSelect
              label={t('fields.academyType', 'Academy Type')}
              value={formData.institution_type}
              onChange={(val: any) =>
                setFormData((prev) => ({ ...prev, institution_type: String(val) }))
              }
              options={categoryOptions}
              icon={BuildingOfficeIcon}
              required
            />

            <CustomInput
              id="onboard-field-eiin_or_reg_no"
              label={t('fields.regNo', 'Govt. Reg. / EIIN No.')}
              value={formData.eiin_or_reg_no}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, eiin_or_reg_no: val }))
              }
              placeholder={t('fields.regNoPlaceholder', 'e.g. 132456')}
            />
          </div>

          <ReusableCalendar
            id="onboard-field-established_date"
            label={t('fields.establishedDate', 'Established Date')}
            selectedDate={formData.established_date || ''}
            onSelectDate={(val: string) =>
              setFormData((prev) => ({ ...prev, established_date: val }))
            }
            placeholder={t('fields.establishedDatePlaceholder', 'Select Established Date')}
            clearable={true}
          />
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-1">
            <div className="w-6 h-6 rounded-lg theme-bg-app theme-text-secondary flex items-center justify-center shrink-0 border-0">
              <GlobeIcon className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sections.contact', 'Official Contact Channels')}
            </span>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <div data-field-id="phone">
              <CustomInput
                id="onboard-field-phone"
                type="phone"
                label={t('fields.officialPhone', 'Official Phone')}
                required
                value={formData.phone}
                onChange={(val: string) => {
                  setFormData((prev) => ({ ...prev, phone: val }));
                  clearError('phone');
                }}
                placeholder={t('fields.officialPhonePlaceholder', 'e.g. 01712345678')}
                error={errors.phone || undefined}
              />
            </div>

            <div data-field-id="email">
              <CustomInput
                id="onboard-field-email"
                type="email"
                label={t('fields.officialEmail', 'Official Email')}
                value={formData.email}
                onChange={(val: string) => {
                  setFormData((prev) => ({ ...prev, email: val }));
                  clearError('email');
                }}
                placeholder={t('fields.officialEmailPlaceholder', 'e.g. info@academy.edu')}
                error={errors.email || undefined}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-1">
            <div className="w-6 h-6 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
              <GlobeIcon className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sections.portal', 'Portal & Visual Identity')}
            </span>
          </div>

          <div data-field-id="slug">
            <CustomInput
              id="onboard-field-slug"
              label={t('fields.tenantSlug', 'Unique Portal Slug')}
              required
              prefix="app/"
              value={formData.slug}
              onChange={(val: string) => {
                setFormData((prev) => ({
                  ...prev,
                  slug: String(val || '').toLowerCase().replace(/[^a-z0-9-]/g, ''),
                }));
                clearError('slug');
              }}
              placeholder={t('fields.tenantSlugPlaceholder', 'e.g. darul-ulum')}
              error={errors.slug || undefined}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider">
              {t('fields.logoLabel', 'Academy Logo')}
            </label>
            <DocumentFilePicker
              label={t('fields.logoUpload', 'Click to Upload Academy Logo')}
              subLabel={t('fields.logoSubLabel', 'SVG, PNG, JPG, WebP (Max 5MB)')}
              accept="image/*,.svg"
              enableCrop={true}
              cropOnSelect={true}
              defaultAspect="square"
              viewerTitle={t('fields.logoLabel', 'Academy Logo')}
              fileUrl={formData.logo_data}
              fileName={formData.logo_name || (formData.logo_data ? 'Academy Logo' : '')}
              fileSize={formData.logo_size}
              onChange={(fileData: any) =>
                setFormData((prev) => ({
                  ...prev,
                  logo_data: fileData.url,
                  logo_name: fileData.name,
                  logo_size: fileData.size,
                }))
              }
              onRemove={() =>
                setFormData((prev) => ({
                  ...prev,
                  logo_data: '',
                  logo_name: '',
                  logo_size: '',
                }))
              }
            />
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2 pb-1">
            <div className="w-6 h-6 rounded-lg theme-bg-app theme-text-secondary flex items-center justify-center shrink-0 border-0">
              <LocationIcon className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sections.location', 'Campus Address & Coordinates')}
            </span>
          </div>

          <AddressPickerInput
            multiLanguageStreet={true}
            value={{
              division: formData.division,
              district: formData.district,
              upazila: formData.upazila_thana,
              post_code: formData.post_code,
              street_address: formData.street_address,
              street_address_i18n: formData.street_address_i18n,
              latitude: formData.latitude,
              longitude: formData.longitude,
              map_place_id: formData.map_place_id,
            }}
            onChange={(addr: any) =>
              setFormData((prev) => ({
                ...prev,
                division: addr.division || '',
                district: addr.district || '',
                upazila_thana: addr.upazila || addr.upazila_thana || '',
                post_code: addr.post_code || '',
                street_address: addr.street_address || '',
                street_address_i18n: addr.street_address_i18n || prev.street_address_i18n,
                address_i18n: addr.street_address_i18n || prev.address_i18n,
                latitude: addr.latitude ?? prev.latitude,
                longitude: addr.longitude ?? prev.longitude,
                map_place_id: addr.map_place_id ?? prev.map_place_id,
              }))
            }
            required
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-2xl theme-bg-app border-0 text-xs theme-text-primary flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[var(--accent-main)]/15 flex items-center justify-center theme-accent shrink-0 border-0">
          <UsersIcon className="w-4.5 h-4.5" />
        </div>
        <div>
          <p className="font-bold text-xs theme-text-primary">
            {t('sections.adminBannerTitle', 'Root Institutional Admin Credentials')}
          </p>
          <p className="text-[11px] theme-text-secondary mt-0.5 leading-relaxed">
            {t(
              'sections.adminBannerDesc',
              'This administrator receives full institutional authority to configure departments, academic years, staff rosters, and permissions.'
            )}
          </p>
        </div>
      </div>

      <div data-field-id="admin_name">
        <CustomInput
          id="onboard-field-admin_name"
          multiLanguage={true}
          label={t('fields.adminName', 'Admin Full Name')}
          required
          value={formData.admin_name_i18n}
          onChange={onLocalizedAdminNameChange}
          placeholder={t('fields.adminNamePlaceholder', 'e.g. Maulana Shamsul Haque')}
          error={errors.admin_name || undefined}
        />
      </div>

      <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
        <div data-field-id="admin_phone">
          <CustomInput
            id="onboard-field-admin_phone"
            type="phone"
            label={t('fields.adminPhone', 'Admin Phone')}
            required
            value={formData.admin_phone}
            onChange={(val: string) => {
              setFormData((prev) => ({ ...prev, admin_phone: val }));
              clearError('admin_phone');
            }}
            placeholder={t('fields.adminPhonePlaceholder', 'e.g. 01812345678')}
            error={errors.admin_phone || undefined}
          />
        </div>

        <div data-field-id="admin_email">
          <CustomInput
            id="onboard-field-admin_email"
            type="email"
            label={t('fields.adminEmail', 'Admin Email')}
            value={formData.admin_email}
            onChange={(val: string) => {
              setFormData((prev) => ({ ...prev, admin_email: val }));
              clearError('admin_email');
            }}
            placeholder={t('fields.adminEmailPlaceholder', 'admin@academy.edu')}
            error={errors.admin_email || undefined}
          />
        </div>
      </div>

      <div data-field-id="admin_password">
        <CustomInput
          id="onboard-field-admin_password"
          type="password"
          label={t('fields.adminPassword', 'Admin Login Password')}
          required
          value={formData.admin_password}
          onChange={(val: string) => {
            setFormData((prev) => ({ ...prev, admin_password: val }));
            clearError('admin_password');
          }}
          placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
          error={errors.admin_password || undefined}
        />
      </div>
    </div>
  );
}
