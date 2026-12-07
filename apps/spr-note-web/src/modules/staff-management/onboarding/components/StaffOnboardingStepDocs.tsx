import React from 'react';
import CustomInput from '@/components/ui/CustomInput';
import DocumentFilePicker from '@/components/ui/DocumentFilePicker';
import MultiDocumentManager from '@/components/ui/MultiDocumentManager';
import { useStaffTranslation } from '../../locales';
import type { StaffOnboardingPayload } from '../../types';

interface StaffOnboardingStepDocsProps {
  formData: StaffOnboardingPayload;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
}

export const StaffOnboardingStepDocs: React.FC<StaffOnboardingStepDocsProps> = ({
  formData,
  onChange,
}) => {
  const { t } = useStaffTranslation();

  return (
    <div className="@container space-y-5 animate-fade-in border-0">
      {/* Card 1: Qualifications & Experience */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="text-start">
          <h4 className="text-sm font-bold theme-text-primary">
            {t('docsSectionTitle', 'Academic Qualifications & Bio-Data')}
          </h4>
          <p className="text-xs theme-text-secondary mt-0.5">
            {t(
              'docsSectionSubtitle',
              'Specify educational achievements, specialization, and upload CV and verified credentials.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 border-0">
          <CustomInput
            label={t('highestDegree', 'Highest Academic Degree / Sanad')}
            name="highest_degree"
            placeholder={t(
              'highestDegreePlaceholder',
              'e.g. Dawra-e-Hadith / Masters in Islamic Studies'
            )}
            value={formData.highest_degree || ''}
            onChange={(val) => onChange('highest_degree', val)}
          />

          <CustomInput
            label={t('specializationLabel', 'Area of Specialization / Subject')}
            name="specialization"
            placeholder={t(
              'specializationPlaceholder',
              'e.g. Hifz-ul-Quran, Tajweed, Fiqh, Arabic Grammar'
            )}
            value={formData.specialization || ''}
            onChange={(val) => onChange('specialization', val)}
          />
        </div>

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 border-0">
          <CustomInput
            label={t('experienceDetails', 'Past Work & Teaching Experience')}
            name="experience_details"
            placeholder={t('experiencePlaceholder', 'e.g. 5 years as Senior Ustadh')}
            value={formData.experience_details || ''}
            onChange={(val) => onChange('experience_details', val)}
          />

          {formData.staff_type === 'TEACHING' && (
            <CustomInput
              label={t('maxDailyPeriods', 'Maximum Daily Lecture Periods')}
              name="max_daily_periods"
              type="number"
              placeholder="4"
              value={String(formData.max_daily_periods || 4)}
              onChange={(val) => onChange('max_daily_periods', Number(val) || 4)}
            />
          )}
        </div>
      </div>

      {/* Card 2: CV & Educational Certificates */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
          <DocumentFilePicker
            fileUrl={formData.cv_url}
            fileName={formData.cv_name}
            fileSize={formData.cv_size}
            onChange={(fileData: any) => {
              onChange('cv_url', fileData?.url || '');
              onChange('cv_name', fileData?.name || '');
              onChange('cv_size', fileData?.size || '');
            }}
            onRemove={() => {
              onChange('cv_url', '');
              onChange('cv_name', '');
              onChange('cv_size', '');
            }}
            label={t('cvUploadLabel', 'Resume / Bio-Data (CV)')}
            subLabel={t(
              'cvUploadSubLabel',
              'Upload CV or Bio-Data document (PDF / Image / DOCX, Max 5MB)'
            )}
          />
        </div>

        <div className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
          <label className="text-xs font-bold theme-text-primary block text-start">
            {t('certificatesLabel', 'Educational Certificates & Credentials')}
          </label>
          <MultiDocumentManager
            documents={formData.documents || []}
            onChange={(docs: any) => onChange('documents', docs)}
          />
        </div>
      </div>
    </div>
  );
};
