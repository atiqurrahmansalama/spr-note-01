import React from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import { DrawerSection } from '../../../../../components/layout';
import { BookOpenIcon } from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { SelectOption } from '../types';

export interface SubjectCurriculumSectionProps {
  formData: any;
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  bookOptions?: SelectOption[];
  classMatchingBooks?: any[];
  handleBookChange: (bookId: string) => void;
}

/**
 * SubjectCurriculumSection
 * Curriculum Book selection, Subject Examination Title, and Subject Code.
 * Reuses DrawerSection with borderless container-responsive layout.
 */
export default function SubjectCurriculumSection({
  formData,
  setFormData,
  bookOptions = [],
  classMatchingBooks = [],
  handleBookChange,
}: SubjectCurriculumSectionProps) {
  const { t } = useExamSchedulesTranslation();

  return (
    <DrawerSection
      icon={BookOpenIcon}
      title={t('colCurriculumSubject', 'Subject & Curriculum Book')}
    >
      <div className="space-y-3.5 text-start">
        <CustomSelect
          label="Curriculum Textbook"
          value={formData.curriculumBookId || (formData.subjectName ? 'CUSTOM' : '')}
          options={bookOptions}
          icon={BookOpenIcon}
          placeholder={
            formData.classId
              ? classMatchingBooks.length > 0
                ? `Select Book (${classMatchingBooks.length} available for ${formData.className})...`
                : 'No curriculum books found (Choose Custom Subject)...'
              : 'Select Target Class first...'
          }
          disabled={!formData.classId}
          onChange={handleBookChange}
        />

        <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3.5">
          <div className="@[480px]:col-span-2">
            <CustomInput
              label="Subject Examination Title"
              value={formData.subjectName}
              onChange={(val: string) => setFormData((prev: any) => ({ ...prev, subjectName: val }))}
              placeholder="e.g. Arabic Grammar 1st Paper"
              required
            />
          </div>
          <div>
            <CustomInput
              label="Subject Code"
              value={formData.subjectCode}
              onChange={(val: string) => setFormData((prev: any) => ({ ...prev, subjectCode: val }))}
              placeholder="e.g. AR-101"
            />
          </div>
        </div>
      </div>
    </DrawerSection>
  );
}
