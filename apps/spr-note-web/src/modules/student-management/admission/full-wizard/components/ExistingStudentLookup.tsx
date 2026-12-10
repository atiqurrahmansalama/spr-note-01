import React from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { CheckCircleIcon, CloseIcon } from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from '../../locales';
import type { AdmissionStudentType, ExistingStudentRecord } from '../types';

export interface ExistingStudentLookupProps {
  studentType: AdmissionStudentType;
  onStudentTypeChange: (type: AdmissionStudentType) => void;
  query: string;
  onQueryChange: (val: string) => void;
  results: ExistingStudentRecord[];
  isSearching: boolean;
  selectedStudent: ExistingStudentRecord | null;
  onSelectStudent: (stu: ExistingStudentRecord) => void;
  onClearStudent: () => void;
}

export default function ExistingStudentLookup({
  studentType,
  onStudentTypeChange,
  query,
  onQueryChange,
  results,
  isSearching,
  selectedStudent,
  onSelectStudent,
  onClearStudent,
}: ExistingStudentLookupProps) {
  const { t, language } = useStudentAdmissionTranslation();

  return (
    <div className="space-y-3">
      {/* Admission Type label, switch, and conditional search bar aligned on the same row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-bold theme-text-secondary uppercase tracking-wider">
            {t('admissionType.label', 'Admission Type')}
          </span>
          <SegmentedSwitch<AdmissionStudentType>
            size="xs"
            value={studentType}
            onChange={onStudentTypeChange}
            options={[
              { value: 'NEW', label: t('admissionType.newStudent', 'New Student') },
              { value: 'EXISTING', label: t('admissionType.existingStudent', 'Existing Student') },
            ]}
          />
        </div>

        {studentType === 'EXISTING' && (
          <div className="relative flex-1 min-w-[240px] animate-fade-in">
            <CustomInput
              type="search"
              value={query}
              onChange={(val: string) => onQueryChange(val)}
              placeholder={t(
                'admissionType.searchPlaceholder',
                'Search existing student by name, roll, or ID...'
              )}
              clearable
            />
            {isSearching && (
              <div className="mt-1 text-[11px] font-semibold theme-accent animate-pulse">
                {t('common.searching', 'Searching...')}
              </div>
            )}

            {results.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl theme-bg-surface shadow-2xl border-0 p-1.5 max-h-56 overflow-y-auto animate-fade-in custom-scrollbar space-y-1">
                {results.map((stu) => {
                  const displayName =
                    getLocalizedValue(stu.name_i18n, language) ||
                    stu.name_en ||
                    stu.name ||
                    'Unnamed Student';
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => onSelectStudent(stu)}
                      className="w-full text-left p-2.5 rounded-xl theme-bg-app hover:theme-bg-elevated cursor-pointer transition-all flex items-center justify-between gap-2 border-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold theme-text-primary truncate">
                          {displayName}
                        </div>
                        <div className="text-[10px] theme-text-secondary flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span>
                            {t('admissionType.roll', 'Roll')}: {stu.roll_number || '--'}
                          </span>
                          <span>â€¢</span>
                          <span>
                            {t('admissionType.classLabel', 'Class')}:{' '}
                            {stu.education_status || stu.student_class_name || '--'}
                          </span>
                          <span>â€¢</span>
                          <span>
                            {t('admissionType.idLabel', 'ID')}: {stu.uniq_id || '--'}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[var(--accent-main)]/15 theme-accent shrink-0 border-0">
                        {t('common.load', 'Load')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {studentType === 'EXISTING' && selectedStudent && (
        <div className="p-3 rounded-2xl bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/20 border-0 text-xs flex items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0" />
            <span className="font-bold theme-text-primary truncate">
              {t('admissionType.loadedPrefix', 'Loaded:')}{' '}
              {getLocalizedValue(selectedStudent.name_i18n, language) ||
                selectedStudent.name_en ||
                selectedStudent.name}{' '}
              ({t('admissionType.roll', 'Roll')}: {selectedStudent.roll_number || '--'})
            </span>
          </div>
          <CustomButton
            type="button"
            variant="secondary"
            size="xs"
            icon={CloseIcon}
            onClick={onClearStudent}
          >
            {t('common.clear', 'Clear')}
          </CustomButton>
        </div>
      )}
    </div>
  );
}
