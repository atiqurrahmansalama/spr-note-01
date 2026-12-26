import React, { useState, useEffect } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import ClassroomContextCard from '../../components/ClassroomContextCard';
import {
  CalendarIcon,
  ChartBarIcon,
  TargetIcon,
  CheckIcon,
  StudentIcon,
} from '@/components/ui/Icons';
import { curriculumStore } from '@/stores';
import { findMatchingPeriodSlot } from '../../utils/dailyClassroomUtils';
import { useAcademicData } from '@/hooks/useAcademicData';
import { useTenant } from '@/context/TenantContext';
import { DrawerContainer, DrawerFooter } from '@/components/layout';
import { useLessonManagementTranslation } from '../locales';
import useStudentAssessmentForm from './hooks/useStudentAssessmentForm';
import useStudentAssessmentOptions from './hooks/useStudentAssessmentOptions';
import type { StudentAssessmentDrawerProps } from './types';

export default function StudentAssessmentDrawer({
  studentId = '',
  date = '',
  evaluation = null,
  assignedLesson = null,
  defaultDepartmentId = '',
  defaultClassId = '',
  defaultSectionId = '',
  defaultPeriodId = '',
  onSaveSuccess,
  onCancel,
}: StudentAssessmentDrawerProps) {
  const { activeTenantId } = useTenant();
  const { t } = useLessonManagementTranslation();
  const tenantId = activeTenantId || 'default';

  const {
    students = [],
    classes = [],
    sections = [],
    periodSlots = [],
    departments = [],
    teachers = [],
    staff = [],
  } = useAcademicData() || {};

  const [curriculumBooks, setCurriculumBooks] = useState<any[]>([]);
  useEffect(() => {
    try {
      const items = curriculumStore?.getItems?.(tenantId) || [];
      setCurriculumBooks(Array.isArray(items) ? items : []);
    } catch {}
  }, [tenantId]);

  const form = useStudentAssessmentForm({
    studentId,
    date,
    evaluation,
    assignedLesson,
    defaultDepartmentId,
    defaultClassId,
    defaultSectionId,
    defaultPeriodId,
    students,
    classes,
    sections,
    departments,
    periodSlots,
    teachers,
    staff,
    curriculumBooks,
    tenantId,
    onSaveSuccess,
    onCancel,
  });

  const { studentOptions, periodOptions, bookOptions } = useStudentAssessmentOptions({
    students,
    periodSlots,
    availableBooks: form.availableBooks,
    curriculumBooks,
    teachers,
    staff,
    periodSlotId: form.periodSlotId,
    curriculumBookId: form.curriculumBookId,
    curriculumBookName: form.curriculumBookName,
  });

  const SectionHeading = ({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) => (
    <div className="flex items-center gap-2 pb-1">
      <div className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/12 theme-accent flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5" />
      </div>
      <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">{title}</h4>
    </div>
  );

  return (
    <DrawerContainer padding="none">
      <form onSubmit={form.handleSubmit} className="@container space-y-6 pt-2 text-left rtl:text-right">
        {/* 1. Context Summary Card */}
        {form.hasFixedContext && (
          <ClassroomContextCard
            title={
              evaluation
                ? t('assessmentDrawer.evaluatedRecordTitle', 'Assessment Evaluation Record')
                : t('assessmentDrawer.scheduleContextTitle', 'Delivery Context & Schedule')
            }
            badgeLabel={
              evaluation
                ? t('assessmentDrawer.evaluatedBadge', 'Evaluated')
                : t('assessmentDrawer.preselectedBadge', 'Pre-selected')
            }
            student={form.activeStudent}
            date={form.evaluationDate}
            departmentName={form.studentDeptObj?.name || form.activeStudent?.department_name || (form.activeStudent as any)?.department || ''}
            className={form.studentClassObj?.name || (form.studentClassObj as any)?.class_name || form.activeStudent?.student_class_name || ''}
            sectionName={form.displaySectionName}
            periodName={form.displayPeriodName}
            periodTime={form.resolvedPeriodTime}
            bookName={form.curriculumBookName || form.selectedBook?.name || ''}
            subjectName={form.subjectName || form.selectedBook?.subject || ''}
            teacherName={form.resolvedTeacherName}
            lessonTitle={form.lessonCovered}
            startUnit={form.startUnit}
            endUnit={form.endUnit}
            bookProgressStats={form.bookProgressStats}
            isEditable={true}
            isEditMode={form.isEditingContext}
            onToggleEdit={() => form.setIsEditingContext((prev) => !prev)}
          />
        )}

        {/* 2. Target Context Selectors */}
        {(!form.hasFixedContext || form.isEditingContext) && (
          <div className="space-y-4">
            <SectionHeading
              icon={CalendarIcon}
              title={t('assessmentDrawer.sectionContext', 'Assessment Context')}
            />
            <div className="space-y-3.5">
              <CustomSelect
                label={t('assessmentDrawer.selectStudent', 'Select Student')}
                options={studentOptions}
                value={form.selectedStudentId}
                onChange={form.setSelectedStudentId}
                required
                searchable={false}
                placeholder={t('assessmentDrawer.searchStudent', 'Search & select student...')}
              />

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <ReusableCalendar
                  label={t('assessmentDrawer.evaluationDate', 'Evaluation Date')}
                  selectedDate={form.evaluationDate}
                  onSelectDate={(val) => form.setEvaluationDate(val)}
                  placeholder={t('assessmentDrawer.selectDate', 'Select Date')}
                />

                <CustomSelect
                  label={t('assessmentDrawer.routinePeriod', 'Routine Period')}
                  options={periodOptions}
                  value={form.periodSlotId}
                  onChange={(val) => {
                    form.setPeriodSlotId(val);
                    const matchedSlot = findMatchingPeriodSlot(val, periodSlots);
                    const targetOrder = matchedSlot?.period_order ?? (matchedSlot as any)?.order ?? (Number(val) || null);
                    if (targetOrder !== null && !isNaN(targetOrder)) {
                      const autoBook = form.availableBooks.find((b: any) => {
                        if (b.periodSlotId && (String(b.periodSlotId) === String(val) || (matchedSlot && String(b.periodSlotId) === String(matchedSlot.id)))) {
                          return true;
                        }
                        const bOrder = b.period_order !== undefined ? Number(b.period_order) : (b.order !== undefined ? Number(b.order) : null);
                        return bOrder !== null && bOrder === targetOrder;
                      });
                      if (autoBook) {
                        form.setCurriculumBookId(String(autoBook.id));
                        form.setCurriculumBookName(autoBook.name || '');
                        if (autoBook.subject) form.setSubjectName(autoBook.subject);
                        if (autoBook.startPage) form.setStartUnit(String(autoBook.startPage));
                        if (autoBook.endPage) form.setEndUnit(String(autoBook.endPage));
                      }
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <CustomSelect
                  label={t('assessmentDrawer.book', 'Book')}
                  options={bookOptions}
                  value={form.curriculumBookId}
                  onChange={(val) => {
                    form.setCurriculumBookId(val);
                    if (!val) {
                      form.setCurriculumBookName('');
                      form.setSubjectName('');
                      return;
                    }
                    const b =
                      curriculumBooks.find((item: any) => String(item.id) === String(val)) ||
                      form.availableBooks.find((item: any) => String(item.id) === String(val));
                    if (b) {
                      form.setCurriculumBookName(b.name || '');
                      if (b.subject) form.setSubjectName(b.subject);
                      if (b.startPage) form.setStartUnit(String(b.startPage));
                      if (b.endPage) form.setEndUnit(String(b.endPage));
                    }
                  }}
                />

                <CustomInput
                  label={t('assessmentDrawer.lessonCovered', 'Lesson Covered')}
                  placeholder={t('assessmentDrawer.lessonCoveredPlaceholder', 'e.g. Chapter 1: Exercise 2 or Surah Al-Kahf Ayah 1-20')}
                  value={form.lessonCovered}
                  onChange={form.setLessonCovered}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <CustomInput
                  label={t('assessmentDrawer.startPage', 'Start Page')}
                  type="number"
                  min={form.bookMinPage}
                  max={form.bookMaxPage || undefined}
                  allowDecimals={false}
                  placeholder={form.selectedBook ? `${form.bookMinPage}` : '1'}
                  value={form.startUnit}
                  onChange={form.handleStartPageChange}
                />

                <CustomInput
                  label={t('assessmentDrawer.endPage', 'End Page')}
                  type="number"
                  min={form.startUnit ? Math.max(form.bookMinPage, parseInt(form.startUnit, 10) || form.bookMinPage) : form.bookMinPage}
                  max={form.bookMaxPage || undefined}
                  allowDecimals={false}
                  placeholder={form.selectedBook ? `${form.bookMaxPage}` : '20'}
                  value={form.endUnit}
                  onChange={form.handleEndPageChange}
                  helperText={
                    form.selectedBook
                      ? t('assessmentDrawer.totalPages', 'Total: {{count}} pages', {
                          count: form.selectedBook.totalPages || form.bookMaxPage,
                        })
                      : ''
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* 3. Standalone Student Selection */}
        {form.hasFixedContext && !form.activeStudent && !form.isEditingContext && (
          <div className="space-y-4">
            <SectionHeading
              icon={StudentIcon}
              title={t('assessmentDrawer.sectionStudent', 'Student Selection')}
            />
            <CustomSelect
              label={t('assessmentDrawer.selectStudentToEvaluate', 'Select Student to Evaluate')}
              options={studentOptions}
              value={form.selectedStudentId}
              onChange={form.setSelectedStudentId}
              required
              searchable={false}
              placeholder={t('assessmentDrawer.searchStudent', 'Search & select student...')}
            />
          </div>
        )}

        {/* 4. Evaluation Metrics & Scores */}
        <div className="space-y-4">
          <SectionHeading
            icon={ChartBarIcon}
            title={t('assessmentDrawer.sectionScores', 'Evaluation Metrics & Scores')}
          />
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <CustomInput
                label={t('assessmentDrawer.mistakes', 'Mistakes')}
                type="number"
                min={0}
                allowDecimals={false}
                value={form.totalMistakes}
                onChange={(val) => form.setTotalMistakes(val === '' ? 0 : Math.max(0, parseInt(val, 10) || 0))}
                placeholder="0"
              />

              <CustomInput
                label={t('assessmentDrawer.stucks', 'Stucks')}
                type="number"
                min={0}
                allowDecimals={false}
                value={form.totalStucks}
                onChange={(val) => form.setTotalStucks(val === '' ? 0 : Math.max(0, parseInt(val, 10) || 0))}
                placeholder="0"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <CustomInput
                label={t('assessmentDrawer.lessonScore', 'Lesson Score')}
                type="number"
                min={0}
                max={10}
                step={0.25}
                suffix="/ 10"
                value={form.recitationScore}
                onChange={(val) => form.setRecitationScore(val === '' ? '' : Math.min(10, Math.max(0, parseFloat(val) || 0)))}
                placeholder="10.0"
              />

              <CustomInput
                label={t('assessmentDrawer.homeworkScore', 'Homework Score')}
                type="number"
                min={0}
                max={10}
                step={0.25}
                suffix="/ 10"
                value={form.homeworkScore}
                onChange={(val) => form.setHomeworkScore(val === '' ? '' : Math.min(10, Math.max(0, parseFloat(val) || 0)))}
                placeholder="10.0"
              />
            </div>
          </div>
        </div>

        {/* 5. Feedback & Next Target */}
        <div className="space-y-4">
          <SectionHeading
            icon={TargetIcon}
            title={t('assessmentDrawer.sectionFeedback', 'Feedback & Next Target')}
          />
          <div className="space-y-3.5">
            <CustomInput
              type="textarea"
              rows={3}
              label={t('assessmentDrawer.teacherRemarks', 'Teacher Remarks')}
              placeholder={t('assessmentDrawer.remarksPlaceholder', 'Performance remarks, focus areas...')}
              value={form.teacherRemarks}
              onChange={form.setTeacherRemarks}
            />

            <CustomInput
              label={t('assessmentDrawer.nextTarget', 'Next Target for Tomorrow')}
              placeholder={t('assessmentDrawer.nextTargetPlaceholder', 'e.g. Next Chapter or Next 2 Pages')}
              value={form.nextTarget}
              onChange={form.setNextTarget}
            />
          </div>
        </div>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={form.saving}
          isSaveDisabled={!form.selectedStudentId}
          saveLabel={
            evaluation?.id
              ? t('assessmentDrawer.saveChanges', 'Save Changes')
              : t('assessmentDrawer.saveAssessment', 'Save Assessment')
          }
          saveIcon={CheckIcon}
          onSubmit={true}
          autoSaveStatus={form.autoSaveStatus}
          lastSavedAt={form.lastSavedAt}
        />
      </form>
    </DrawerContainer>
  );
}
