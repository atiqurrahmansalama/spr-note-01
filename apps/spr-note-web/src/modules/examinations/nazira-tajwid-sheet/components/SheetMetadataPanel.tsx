import React from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import {
  BookOpenIcon,
  CalendarIcon,
  GroupIcon,
  StudentIcon,
  TeacherIcon,
  UserIcon,
} from '@/components/ui/Icons';
import { useNaziraTajwidTranslation } from '../locales';
import { NaziraTajwidSheetMetadata, SelectOptionItem } from '../types';

export interface SheetMetadataPanelProps {
  metadata: NaziraTajwidSheetMetadata;
  studentOptions: SelectOptionItem[];
  juzGroupOptions: SelectOptionItem[];
  staffOptions: SelectOptionItem[];
  examOptions: SelectOptionItem[];
  onSelectStudent: (value: string) => void;
  onSelectJuzGroup: (value: string) => void;
  onSelectTeacher: (value: string) => void;
  onSelectEvaluator: (value: string) => void;
  onSelectExam: (value: string) => void;
  onUpdateMetadata: (patch: Partial<NaziraTajwidSheetMetadata>) => void;
}

/**
 * SheetMetadataPanel
 * Borderless soft-surface metadata card matching the header lines of the official sheet:
 * Student Full Name, Juz Group, Teacher, Evaluator, plus optional Exam Session, Date, and Page Reference.
 */
export default function SheetMetadataPanel({
  metadata,
  studentOptions,
  juzGroupOptions,
  staffOptions,
  examOptions,
  onSelectStudent,
  onSelectJuzGroup,
  onSelectTeacher,
  onSelectEvaluator,
  onSelectExam,
  onUpdateMetadata,
}: SheetMetadataPanelProps) {
  const { t } = useNaziraTajwidTranslation();

  const studentSelectValue = metadata.studentId || metadata.studentFullName || '';
  const juzGroupSelectValue = metadata.juzGroupId || metadata.juzGroupName || '';
  const teacherSelectValue = metadata.teacherId || metadata.teacherName || '';
  const evaluatorSelectValue = metadata.evaluatorId || metadata.evaluatorName || '';

  return (
    <section
      aria-label={t('examTitle', 'Tahfiz Program Nazira/Tajwid Exam')}
      className="@container theme-bg-surface rounded-3xl shadow-xs border-0 p-5 @[640px]:p-6 space-y-5"
    >
      {/* Primary Official Sheet Fields */}
      <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[960px]:grid-cols-4 gap-4">
        <CustomSelect
          label={t('studentFullName', 'Student Full Name')}
          required
          icon={StudentIcon}
          options={studentOptions}
          value={studentSelectValue}
          onChange={(val: unknown) => onSelectStudent(String(val || ''))}
          placeholder={t('selectStudentPlaceholder', 'Select or enter student name...')}
          searchable={false}
          allowCustom={true}
          customOptionLabel={t('useCustomLabel', 'Use custom:')}
        />

        <CustomSelect
          label={t('juzGroup', 'Juz Group')}
          icon={GroupIcon}
          options={juzGroupOptions}
          value={juzGroupSelectValue}
          onChange={(val: unknown) => onSelectJuzGroup(String(val || ''))}
          placeholder={t('selectJuzGroupPlaceholder', 'Select or enter Juz group...')}
          searchable={false}
          allowCustom={true}
          customOptionLabel={t('useCustomLabel', 'Use custom:')}
        />

        <CustomSelect
          label={t('teacher', 'Teacher')}
          icon={TeacherIcon}
          options={staffOptions}
          value={teacherSelectValue}
          onChange={(val: unknown) => onSelectTeacher(String(val || ''))}
          placeholder={t('selectTeacherPlaceholder', 'Select or enter teacher...')}
          searchable={false}
          allowCustom={true}
          customOptionLabel={t('useCustomLabel', 'Use custom:')}
        />

        <CustomSelect
          label={t('evaluator', 'Evaluator')}
          icon={UserIcon}
          options={staffOptions}
          value={evaluatorSelectValue}
          onChange={(val: unknown) => onSelectEvaluator(String(val || ''))}
          placeholder={t('selectEvaluatorPlaceholder', 'Select or enter evaluator...')}
          searchable={false}
          allowCustom={true}
          customOptionLabel={t('useCustomLabel', 'Use custom:')}
        />
      </div>

      {/* Secondary Context Row */}
      <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[960px]:grid-cols-3 gap-4">
        <CustomSelect
          label={t('examSession', 'Exam Session')}
          icon={CalendarIcon}
          options={examOptions}
          value={metadata.examId || ''}
          onChange={(val: unknown) => onSelectExam(String(val || ''))}
          placeholder={t('selectExamPlaceholder', 'Link exam session (optional)...')}
          searchable={false}
        />

        <ReusableCalendar
          label={t('evaluationDate', 'Evaluation Date')}
          selectedDate={metadata.evaluationDate || ''}
          onSelectDate={(val: string) =>
            onUpdateMetadata({ evaluationDate: String(val || '') })
          }
        />

        <CustomInput
          type="text"
          label={t('recitedPageRef', 'Random Page / Surah Ref')}
          icon={BookOpenIcon}
          value={metadata.recitedPageRef || ''}
          onChange={(val: unknown) =>
            onUpdateMetadata({ recitedPageRef: String(val || '') })
          }
          placeholder={t(
            'recitedPagePlaceholder',
            'e.g. Juz 14, Page 268 (Surah Al-Hijr)'
          )}
          fullWidth
        />
      </div>
    </section>
  );
}
