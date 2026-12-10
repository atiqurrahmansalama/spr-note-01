import React, { useState, useEffect } from 'react';
import {
  ChartBarIcon,
  ClassIcon,
  FilledCheckCircleIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import { DrawerContainer, DrawerFooter, DrawerSection } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { curriculumStore } from '@/utils/localStore';
import { useRoutineCurriculumTranslation } from '../locales';
import type { SyllabusItem } from '../types';

export interface SyllabusProgressDrawerProps {
  item: SyllabusItem | null;
  activeTenantId?: string;
  onSaveSuccess?: () => void;
  onCancel?: () => void;
}

const PROGRESS_FORM_ID = 'syllabus-progress-update-form';

export default function SyllabusProgressDrawer({
  item,
  activeTenantId,
  onSaveSuccess,
  onCancel,
}: SyllabusProgressDrawerProps) {
  const { showToast } = useToast();
  const { t, formatNumber, localizeEntity } = useRoutineCurriculumTranslation();

  const [currentPage, setCurrentPage] = useState<number | string>(() =>
    item ? item.currentPage || 0 : 0
  );
  const [notes, setNotes] = useState<string>(() => (item ? item.notes || '' : ''));
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (item) {
      setCurrentPage(item.currentPage || 0);
      setNotes(item.notes || '');
    }
  }, [item]);

  if (!item) return null;

  const start = Number(item.startPage) || 1;
  const end = Number(item.endPage) || start;
  const cur = Number(currentPage) || 0;
  const total = Math.max(1, end - start + 1);
  const covered = Math.max(0, Math.min(total, cur >= start ? cur - start + 1 : cur));
  const remaining = Math.max(0, total - covered);
  const progressPct = Math.min(100, Math.round((covered / total) * 100));

  const statusToneClass =
    progressPct >= 100
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
      : progressPct > 0
        ? 'bg-[var(--accent-main)]/15 theme-accent'
        : 'theme-bg-app theme-text-secondary';

  const statusLabel =
    progressPct >= 100
      ? t('completed', 'Completed')
      : progressPct > 0
        ? t('inProgress', 'In Progress')
        : t('notStarted', 'Not Started');

  const displayName = localizeEntity(item, ['name', 'title'], item.name);
  const displayTeacher = localizeEntity(
    { name: item.teacherName },
    'name',
    t('noTeacherAssigned', 'No Teacher Assigned')
  );

  const handleSave = (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    if (cur < 0) {
      showToast('Page number cannot be negative.', 'warning');
      return;
    }
    if (cur > end) {
      showToast(`Current page (${cur}) cannot exceed target page (${end}).`, 'warning');
      return;
    }

    setIsSaving(true);
    try {
      curriculumStore.updateProgress(activeTenantId, item.id, cur, notes);
      showToast(`Progress updated for "${displayName}" (Page ${cur} of ${end})`, 'success');
      window.dispatchEvent(new CustomEvent('spr_curriculum_updated'));
      onSaveSuccess?.();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update progress.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DrawerContainer
      padding="none"
      spacing="normal"
      className="@container text-left"
      footer={
        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={isSaving}
          isSaveDisabled={isSaving}
          saveLabel={t('updateMilestone', 'Update Milestone')}
          onSubmit={handleSave}
        />
      }
    >
      <form id={PROGRESS_FORM_ID} onSubmit={handleSave} className="space-y-6 pt-1">
        {/* 1. Hero Summary Card */}
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent border-0">
                {item.subject || t('generalSubject', 'General Subject')}
              </span>
              <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold uppercase tracking-wider theme-bg-app theme-text-secondary border-0">
                {item.semester || '1st Semester'}
              </span>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border-0 ${statusToneClass}`}
            >
              {progressPct >= 100 && <FilledCheckCircleIcon className="w-3.5 h-3.5 shrink-0" />}
              {progressPct > 0 && progressPct < 100 && (
                <span className="w-1.5 h-1.5 rounded-full theme-bg-accent animate-pulse" />
              )}
              <span>{statusLabel}</span>
            </span>
          </div>

          <h3 className="text-base @[480px]:text-lg font-bold theme-text-primary leading-snug break-words">
            {displayName}
          </h3>

          <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5 pt-0.5">
            <div className="p-2.5 rounded-2xl theme-bg-app border-0 flex items-center gap-2 min-w-0 text-xs">
              <ClassIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span className="font-semibold theme-text-primary truncate">
                {item.className || t('allClasses', 'All Classes')}
                {item.sectionName ? ` (${item.sectionName})` : ''}
              </span>
            </div>

            <div className="p-2.5 rounded-2xl theme-bg-app border-0 flex items-center gap-2 min-w-0 text-xs">
              <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span
                className={`font-semibold truncate ${
                  item.teacherName ? 'theme-text-primary' : 'theme-text-muted italic'
                }`}
              >
                {displayTeacher}
              </span>
            </div>
          </div>
        </div>

        {/* 2. Page Span & Completion Preview */}
        <DrawerSection
          title={t('calculatedCompletion', 'Calculated Completion')}
          icon={ChartBarIcon}
          headerRight={
            <span
              className={`text-sm font-extrabold font-mono ${
                progressPct >= 100
                  ? 'text-emerald-500 dark:text-emerald-400'
                  : progressPct >= 50
                    ? 'theme-accent'
                    : 'text-amber-500 dark:text-amber-400'
              }`}
            >
              {formatNumber(progressPct)}%
            </span>
          }
        >
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-2xl theme-bg-app border-0">
                <div className="text-[10px] theme-text-secondary font-semibold uppercase tracking-wider">
                  {t('startPage', 'Start')}
                </div>
                <div className="text-sm font-bold theme-text-primary font-mono mt-0.5">
                  {formatNumber(start)}
                </div>
              </div>
              <div className="p-2.5 rounded-2xl theme-bg-app border-0">
                <div className="text-[10px] theme-text-secondary font-semibold uppercase tracking-wider">
                  {t('targetPage', 'Target')}
                </div>
                <div className="text-sm font-bold theme-text-primary font-mono mt-0.5">
                  {formatNumber(end)}
                </div>
              </div>
              <div className="p-2.5 rounded-2xl theme-bg-app border-0">
                <div className="text-[10px] theme-text-secondary font-semibold uppercase tracking-wider">
                  {t('totalVolume', 'Total Pages')}
                </div>
                <div className="text-sm font-bold theme-accent font-mono mt-0.5">
                  {formatNumber(total)}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="w-full h-2.5 rounded-full theme-bg-app overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 rounded-full ${
                    progressPct >= 100
                      ? 'bg-emerald-500'
                      : progressPct >= 50
                        ? 'theme-bg-accent'
                        : 'bg-amber-500'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="text-[11px] theme-text-secondary flex justify-between font-semibold font-mono">
                <span>
                  {cur >= start
                    ? `${formatNumber(covered)} ${t('pagesUnit', 'pages')} ${t('pagesCoveredLabel', 'covered')}`
                    : t('notStartedYet', 'Not started yet')}
                </span>
                <span>
                  {formatNumber(remaining)} {t('pagesUnit', 'pages')}{' '}
                  {t('pagesRemainingLabel', 'remaining')}
                </span>
              </div>
            </div>
          </div>
        </DrawerSection>

        {/* 3. Update Milestone Inputs */}
        <DrawerSection
          title={t('updateMilestone', 'Update Milestone')}
          icon={FilledCheckCircleIcon}
        >
          <CustomInput
            label={t('currentCompletedPage', 'Current Completed Page')}
            type="number"
            required
            min={0}
            max={end}
            value={currentPage}
            onChange={(val: string) => {
              if (val === '') {
                setCurrentPage('');
                return;
              }
              const num = Number(val);
              if (num > end) {
                setCurrentPage(end);
                showToast(`Current page cannot exceed target page (${end}).`, 'warning');
              } else if (num < 0) {
                setCurrentPage(0);
              } else {
                setCurrentPage(num);
              }
            }}
            unit={`/ ${formatNumber(end)}`}
            stepper={true}
            placeholder={`Enter current page (${start} to ${end})`}
          />

          <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
            <span className="text-[11px] font-bold theme-text-secondary uppercase tracking-wider">
              {t('quickAdjust', 'Quick Adjust')}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                onClick={() => setCurrentPage(0)}
              >
                {t('resetToStart', 'Start')}
              </CustomButton>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                onClick={() => setCurrentPage((p) => Math.max(0, Number(p || 0) - 5))}
              >
                -5
              </CustomButton>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                onClick={() => setCurrentPage((p) => Math.max(0, Number(p || 0) - 1))}
              >
                -1
              </CustomButton>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                onClick={() => setCurrentPage((p) => Math.min(end, Number(p || 0) + 1))}
              >
                +1
              </CustomButton>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                onClick={() => setCurrentPage((p) => Math.min(end, Number(p || 0) + 5))}
              >
                +5
              </CustomButton>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                onClick={() => setCurrentPage(end)}
              >
                {t('markComplete', 'Complete')}
              </CustomButton>
            </div>
          </div>

          <CustomInput
            label={t('lessonNotes', 'Lesson Notes / Chapter Milestone')}
            optional
            type="textarea"
            rows={3}
            value={notes}
            onChange={(val: string) => setNotes(val)}
            placeholder="e.g. Completed Chapter 5; starting Chapter 6 next week..."
            maxLength={300}
          />
        </DrawerSection>
      </form>
    </DrawerContainer>
  );
}
