import React, { useMemo } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import {
  BookOpenIcon,
  CalendarIcon,
  ChartBarIcon,
  ClassIcon,
  ClockIcon,
  EditIcon,
  FilledCheckCircleIcon,
  TeacherIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { DrawerContainer, DrawerSection } from '@/components/layout';
import { weeklyHolidaysStore } from '@/stores/calendarStore';
import {
  computeSyllabusProgressStats,
  getCleanPeriodTitle,
  resolveTeacherDisplayName,
} from '../hooks';
import { useRoutineCurriculumTranslation } from '../locales';
import type { SyllabusItem } from '../types';

export interface SyllabusDetailsDrawerProps {
  item: SyllabusItem | null;
  activeTenantId?: string;
  teachers?: any[];
  onEdit?: (item: SyllabusItem) => void;
  onDelete?: (item: SyllabusItem) => void;
  onUpdateProgress?: (item: SyllabusItem) => void;
  onClose?: () => void;
}

export default function SyllabusDetailsDrawer({
  item,
  activeTenantId,
  teachers = [],
  onEdit,
  onDelete,
  onUpdateProgress,
}: SyllabusDetailsDrawerProps) {
  const { t, formatNumber, language, localizeEntity } = useRoutineCurriculumTranslation();

  const resolvedTeacherName = useMemo(() => {
    if (!item) return '';
    return resolveTeacherDisplayName(teachers, item.teacherId, item.teacherName, language) || '';
  }, [item, teachers, language]);

  const semestersList = useMemo(() => {
    if (!item) return ['1st Semester'];
    if (Array.isArray(item.semesters) && item.semesters.length > 0) return item.semesters;
    if (item.semester) {
      return item.semester
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return ['1st Semester'];
  }, [item]);

  if (!item) return null;

  const hasVolumes = Boolean(item.hasVolumes || (item.volumes && item.volumes.length > 1));
  const volumesList = Array.isArray(item.volumes) ? item.volumes : [];
  const { start, end, cur, total, covered, remaining, pct } = computeSyllabusProgressStats(item);
  const cleanPeriod = getCleanPeriodTitle(item.periodName);
  const scheduleSummary = item.periodName
    ? weeklyHolidaysStore.formatScheduleDaysSummary(
        item.scheduleDays,
        item.scheduleType,
        activeTenantId
      )
    : '';

  const statusToneClass =
    pct >= 100
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
      : pct > 0
        ? 'bg-[var(--accent-main)]/15 theme-accent'
        : 'theme-bg-app theme-text-secondary';

  const statusLabel =
    pct >= 100
      ? t('completed', 'Completed')
      : pct > 0
        ? t('inProgress', 'In Progress')
        : t('notStarted', 'Not Started');

  return (
    <DrawerContainer
      padding="none"
      spacing="normal"
      className="@container text-left"
      footer={
        <div className="pt-4 border-t theme-border flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={ChartBarIcon}
              onClick={() => onUpdateProgress?.(item)}
            >
              {t('updateProgress', 'Update Progress')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={EditIcon}
              onClick={() => onEdit?.(item)}
            >
              {t('edit', 'Edit')}
            </CustomButton>
          </div>

          <CustomButton
            type="button"
            variant="danger"
            size="sm"
            icon={TrashIcon}
            onClick={() => onDelete?.(item)}
          >
            {t('remove', 'Remove')}
          </CustomButton>
        </div>
      }
    >
      <div className="space-y-6 pt-1">
        {/* 1. Primary Hero Summary Surface */}
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent border-0">
              {item.subject || t('generalSubject', 'General Subject')}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border-0 ${statusToneClass}`}
            >
              {pct >= 100 && <FilledCheckCircleIcon className="w-3.5 h-3.5 shrink-0" />}
              {pct > 0 && pct < 100 && (
                <span className="w-1.5 h-1.5 rounded-full theme-bg-accent animate-pulse" />
              )}
              <span>{statusLabel}</span>
            </span>
          </div>

          <div className="space-y-1">
            <h3 className="text-base @[480px]:text-lg font-bold theme-text-primary leading-snug break-words">
              {localizeEntity(item, ['name', 'title'], item.name)}
            </h3>
            {(item.startChapter || item.endChapter) && (
              <p className="text-xs font-medium theme-accent">
                {item.startChapter && item.endChapter
                  ? `${item.startChapter} to ${item.endChapter}`
                  : item.startChapter || item.endChapter}
              </p>
            )}
          </div>

          {/* Balanced 2-Column Context Metadata Grid */}
          <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-2.5 pt-1">
            <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-start gap-2.5 min-w-0">
              <ClassIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                  {t('classAndSection', 'Class & Section')}
                </span>
                <span className="text-xs font-semibold theme-text-primary block truncate mt-0.5">
                  {item.className || t('allClasses', 'All Classes')}
                  {item.sectionName ? ` (${item.sectionName})` : ''}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-start gap-2.5 min-w-0">
              <TeacherIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                  {t('instructor', 'Instructor')}
                </span>
                <span
                  className={`text-xs font-semibold block truncate mt-0.5 ${
                    resolvedTeacherName ? 'theme-text-primary' : 'theme-text-muted italic'
                  }`}
                >
                  {resolvedTeacherName || t('noTeacherAssigned', 'No Teacher Assigned')}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-start gap-2.5 min-w-0">
              <ClockIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                  {t('routinePeriod', 'Routine Period')}
                </span>
                <span
                  className={`text-xs font-semibold block truncate mt-0.5 ${
                    cleanPeriod ? 'theme-text-primary' : 'theme-text-muted italic'
                  }`}
                >
                  {cleanPeriod || t('noPeriodAssigned', 'No Period Assigned')}
                </span>
                {scheduleSummary && (
                  <span className="text-[10px] theme-text-secondary block truncate mt-0.5">
                    {scheduleSummary}
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-start gap-2.5 min-w-0">
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                  {t('termAndTarget', 'Term & Target Date')}
                </span>
                <span className="text-xs font-semibold theme-text-primary block truncate mt-0.5">
                  {semestersList.join(', ')}
                </span>
                <span className="text-[10px] theme-text-secondary block truncate mt-0.5">
                  {item.targetDate
                    ? `${t('target', 'Target')}: ${item.targetDate}`
                    : t('flexibleSchedule', 'Flexible Completion Target')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Reading Progress & Page Milestones */}
        <DrawerSection
          title={t('progressMilestones', 'Progress & Page Milestones')}
          icon={ChartBarIcon}
          headerRight={
            <span
              className={`text-xs font-extrabold font-mono ${
                pct >= 100
                  ? 'text-emerald-500 dark:text-emerald-400'
                  : pct >= 50
                    ? 'theme-accent'
                    : 'text-amber-500 dark:text-amber-400'
              }`}
            >
              {formatNumber(pct)}% {t('covered', 'Covered')}
            </span>
          }
        >
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-4">
            <div className="space-y-2">
              <div className="w-full h-2.5 rounded-full theme-bg-app overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    pct >= 100
                      ? 'bg-emerald-500'
                      : pct >= 50
                        ? 'theme-bg-accent'
                        : 'bg-amber-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold theme-text-secondary font-mono">
                <span>
                  {t('startPage', 'Start')}: {formatNumber(start)}
                </span>
                <span className="theme-text-primary">
                  {t('currentPage', 'Current')}: {formatNumber(cur)}
                </span>
                <span>
                  {t('targetPage', 'Target')}: {formatNumber(end)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-2xl theme-bg-app border-0 text-center">
                <span className="block text-sm font-bold theme-text-primary font-mono">
                  {formatNumber(total)}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary">
                  {t('totalPages', 'Total')}
                </span>
              </div>
              <div className="p-2.5 rounded-2xl theme-bg-app border-0 text-center">
                <span className="block text-sm font-bold text-emerald-500 dark:text-emerald-400 font-mono">
                  {formatNumber(covered)}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary">
                  {t('covered', 'Covered')}
                </span>
              </div>
              <div className="p-2.5 rounded-2xl theme-bg-app border-0 text-center">
                <span className="block text-sm font-bold theme-accent font-mono">
                  {formatNumber(remaining)}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-secondary">
                  {t('remaining', 'Remaining')}
                </span>
              </div>
            </div>
          </div>
        </DrawerSection>

        {/* 3. Book Volumes & Parts (When Multi-Volume Enabled) */}
        {hasVolumes && volumesList.length > 0 && (
          <DrawerSection
            title={t('bookVolumes', 'Book Volumes & Parts')}
            badge={formatNumber(volumesList.length)}
            icon={BookOpenIcon}
            headerRight={
              <span className="text-xs font-mono font-bold theme-accent">
                {formatNumber(total)} {t('pagesUnit', 'pages')}
              </span>
            }
          >
            <div className="space-y-2">
              {volumesList.map((vol, idx) => {
                const vStart = Number(vol.startPage) || 1;
                const vEnd = Number(vol.endPage) || vStart;
                const vTotal = Number(vol.totalPages) || Math.max(1, vEnd - vStart + 1);

                return (
                  <div
                    key={vol.id || idx}
                    className="p-3.5 rounded-2xl border-0 theme-bg-surface shadow-xs flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center font-bold font-mono text-xs shrink-0">
                        {formatNumber(idx + 1)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold theme-text-primary truncate">
                          {vol.name || `Volume ${idx + 1}`}
                        </div>
                        {(vol.startChapter || vol.endChapter) && (
                          <div className="text-[11px] font-medium theme-accent mt-0.5 truncate">
                            {vol.startChapter && vol.endChapter
                              ? `${vol.startChapter} to ${vol.endChapter}`
                              : vol.startChapter || vol.endChapter}
                          </div>
                        )}
                        <div className="text-[10px] theme-text-secondary mt-0.5">
                          {vol.semester || t('allSemesters', 'All Semesters')}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold theme-text-primary">
                        {formatNumber(vStart)} to {formatNumber(vEnd)}
                      </div>
                      <div className="text-[10px] font-bold theme-accent">
                        {formatNumber(vTotal)} {t('pagesUnit', 'pages')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </DrawerSection>
        )}

        {/* 4. Syllabus Outline & Notes */}
        {item.notes && (
          <DrawerSection title={t('syllabusNotes', 'Syllabus Outline & Notes')} icon={BookOpenIcon}>
            <div className="p-4 rounded-2xl theme-bg-surface border-0 shadow-xs text-xs theme-text-primary leading-relaxed whitespace-pre-wrap">
              {item.notes}
            </div>
          </DrawerSection>
        )}
      </div>
    </DrawerContainer>
  );
}
