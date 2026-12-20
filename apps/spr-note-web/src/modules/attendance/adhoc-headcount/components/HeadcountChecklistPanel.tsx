import React, { useMemo } from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import { AdHocHeadcountSkeleton } from '@/components/ui/ModuleSkeletons';
import {
  ChecklistIcon,
  DownloadIcon,
  EditIcon,
  PlusIcon,
  PrintIcon,
  QrCodeIcon,
  SaveIcon,
  SearchIcon,
  TrashIcon,
  UserCheckIcon,
} from '@/components/ui/Icons';
import { ATTENDANCE_STATUSES } from '@/constants/attendanceConstants';
import { resolveHeadcountStudentName } from '../hooks/useAdHocHeadcount';
import type {
  AdHocHeadcountSession,
  HeadcountStudentItem,
  HeadcountStudentStatusFilter,
} from '../types';

export interface HeadcountChecklistPanelProps {
  activeSession: AdHocHeadcountSession | null;
  sessionStudents: HeadcountStudentItem[];
  filteredStudents: HeadcountStudentItem[];
  verifiedIds: Set<string>;
  hasUnsavedChanges: boolean;
  loadingStudents: boolean;
  sessionSearch: string;
  onSearchChange: (val: string) => void;
  studentStatusFilter: HeadcountStudentStatusFilter;
  onStudentStatusFilterChange: (next: HeadcountStudentStatusFilter) => void;
  savingSession: boolean;
  language: string;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  formatNumber: (n: number | string) => string;
  formatDate: (d: string | Date) => string;
  onOpenQrDrawer: () => void;
  onVerifyAll: () => void;
  onClearSelection: () => void;
  onToggleStudent: (studentId: string | number) => void;
  onSaveSession: () => void;
  onExportCsv: () => void;
  onEditSession: (sess: AdHocHeadcountSession) => void;
  onRequestDeleteSession: (sess: AdHocHeadcountSession) => void;
  onStartNewInspection: () => void;
}

export default function HeadcountChecklistPanel({
  activeSession,
  sessionStudents,
  filteredStudents,
  verifiedIds,
  hasUnsavedChanges,
  loadingStudents,
  sessionSearch,
  onSearchChange,
  studentStatusFilter,
  onStudentStatusFilterChange,
  savingSession,
  language,
  t,
  formatNumber,
  formatDate,
  onOpenQrDrawer,
  onVerifyAll,
  onClearSelection,
  onToggleStudent,
  onSaveSession,
  onExportCsv,
  onEditSession,
  onRequestDeleteSession,
  onStartNewInspection,
}: HeadcountChecklistPanelProps): React.JSX.Element {
  const verifiedCount = verifiedIds.size;
  const totalCount = sessionStudents.length;
  const pendingCount = Math.max(0, totalCount - verifiedCount);
  const percent = totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;

  const sessionMenuItems = useMemo(() => {
    if (!activeSession) return [];
    return [
      {
        label: t('editSessionAction', 'Edit Details'),
        icon: EditIcon,
        onClick: () => onEditSession(activeSession),
      },
      {
        label: t('exportCsvBtn', 'Export CSV'),
        icon: DownloadIcon,
        onClick: onExportCsv,
      },
      {
        label: t('printReportBtn', 'Print Sheet'),
        icon: PrintIcon,
        onClick: () => window.print(),
      },
      { divider: true },
      {
        label: t('deleteSessionAction', 'Delete Inspection'),
        icon: TrashIcon,
        danger: true,
        onClick: () => onRequestDeleteSession(activeSession),
      },
    ];
  }, [activeSession, t, onEditSession, onExportCsv, onRequestDeleteSession]);

  return (
    <div className="@container rounded-3xl p-4 @[640px]:p-5 theme-bg-surface border-0 shadow-xs flex flex-col min-h-[440px]">
      {activeSession ? (
        <div className="flex flex-col h-full space-y-4">
          {/* Active Inspection Header */}
          <div className="flex flex-col @[740px]:flex-row items-start @[740px]:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-sm @[640px]:text-base theme-text-primary break-words">
                  {activeSession.title}
                </h2>
                {hasUnsavedChanges && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent border-0">
                    {t('unsavedChangesHint', 'Unsaved Changes')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap text-xs theme-text-secondary">
                <span>
                  {t('activeInspectionSubtitle', '{{scope}} • {{date}}', {
                    scope: [
                      activeSession.student_class_name || t('allClassesLabel', 'All Classes'),
                      activeSession.student_group_name,
                    ]
                      .filter(Boolean)
                      .join(' • '),
                    date: activeSession.date_time ? formatDate(activeSession.date_time) : '',
                  })}
                </span>
                {activeSession.conducted_by_name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full theme-bg-app text-[11px] font-medium theme-text-primary">
                    <UserCheckIcon className="w-3 h-3 theme-accent shrink-0" />
                    <span>{activeSession.conducted_by_name}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0 print:hidden">
              <CustomButton
                type="button"
                variant="secondary"
                size="sm"
                icon={QrCodeIcon}
                onClick={onOpenQrDrawer}
              >
                {t('qrScanBtn', 'QR Scan')}
              </CustomButton>

              <CustomButton
                type="button"
                variant="sub"
                size="sm"
                onClick={
                  verifiedCount === totalCount && totalCount > 0
                    ? onClearSelection
                    : onVerifyAll
                }
                disabled={totalCount === 0 || loadingStudents}
              >
                {verifiedCount === totalCount && totalCount > 0
                  ? t('clearAllBtn', 'Clear Selection')
                  : t('verifyAllBtn', 'Verify All')}
              </CustomButton>

              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={SaveIcon}
                loading={savingSession}
                onClick={onSaveSession}
                disabled={loadingStudents}
              >
                {savingSession
                  ? t('savingBtn', 'Saving...')
                  : t('saveCountBtn', 'Save Count')}
              </CustomButton>

              <ActionMenu items={sessionMenuItems} size="sm" align="right" borderless={true} />
            </div>
          </div>

          {activeSession.notes && (
            <div className="px-3.5 py-2.5 rounded-2xl theme-bg-app border-0 text-xs theme-text-secondary leading-relaxed">
              <span className="font-semibold theme-text-primary me-1.5">
                {t('notesLabel', 'Inspection Notes')}:
              </span>
              <span>{activeSession.notes}</span>
            </div>
          )}

          {loadingStudents ? (
            <AdHocHeadcountSkeleton variant="checklist" />
          ) : (
            <>
              {/* Presence Progress Bar */}
              <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="theme-text-secondary">
                    {t('progressTitle', 'Presence Verification Progress')}
                  </span>
                  <span className="theme-accent font-mono tabular-nums">
                    {t('progressCounter', '{{verified}} / {{total}} Verified ({{percent}}%)', {
                      verified: formatNumber(verifiedCount),
                      total: formatNumber(totalCount),
                      percent: formatNumber(percent),
                    })}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full theme-bg-sub overflow-hidden">
                  <div
                    className="h-full theme-bg-accent transition-all duration-300 rounded-full"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>

              {/* Search & Quick Verification Status Filter Bar */}
              <div className="flex flex-col @[620px]:flex-row @[620px]:items-center justify-between gap-2.5 print:hidden">
                <div className="flex-1 min-w-0">
                  <CustomInput
                    type="text"
                    value={sessionSearch}
                    onChange={(val) => onSearchChange(String(val ?? ''))}
                    placeholder={t('searchPlaceholder', 'Filter student by name or roll...')}
                    icon={SearchIcon}
                    size="sm"
                    fullWidth
                  />
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-2xl theme-bg-app shrink-0">
                  {(
                    [
                      { key: 'ALL', label: `${t('filterAllStudents', 'All')} (${formatNumber(totalCount)})` },
                      { key: 'VERIFIED', label: `${t('filterVerifiedOnly', 'Verified')} (${formatNumber(verifiedCount)})` },
                      { key: 'PENDING', label: `${t('filterPendingOnly', 'Pending')} (${formatNumber(pendingCount)})` },
                    ] as Array<{ key: HeadcountStudentStatusFilter; label: string }>
                  ).map((pill) => {
                    const isActive = studentStatusFilter === pill.key;
                    return (
                      <button
                        key={pill.key}
                        type="button"
                        onClick={() => onStudentStatusFilterChange(pill.key)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer border-0 ${
                          isActive
                            ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent'
                            : 'bg-transparent theme-text-secondary hover:theme-text-primary'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Verification Sheet (Table on wide containers, touch cards on compact mobile) */}
              <div className="flex-1 overflow-auto max-h-[54vh] rounded-2xl theme-bg-app border-0 scrollbar-none">
                {filteredStudents.length === 0 ? (
                  <div className="py-12 px-4 text-center text-xs theme-text-secondary">
                    {t('noMatchingStudents', 'No students match your search or status filter.')}
                  </div>
                ) : (
                  <>
                    {/* Desktop / Tablet Grid */}
                    <table className="hidden @[560px]:table w-full text-xs text-start border-collapse">
                      <thead className="sticky top-0 z-10 theme-bg-sub">
                        <tr className="font-bold theme-text-secondary text-[11px] uppercase tracking-wider">
                          <th className="p-3 w-14 text-center">{t('colStatus', 'Status')}</th>
                          <th className="p-3 w-20 text-center">{t('colRoll', 'Roll')}</th>
                          <th className="p-3 text-start">{t('colStudentName', 'Student Name')}</th>
                          <th className="p-3 text-start">{t('colGroup', 'Group / Class')}</th>
                          <th className="p-3 w-28 text-end">{t('colStatus', 'Status')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStudents.map((st, idx) => {
                          const isVerified = verifiedIds.has(String(st.id));
                          const metaLabel = [st.group_name, st.class_name, st.section_name]
                            .filter(Boolean)
                            .join(' • ');
                          return (
                            <tr
                              key={st.id}
                              onClick={() => onToggleStudent(st.id)}
                              className={`cursor-pointer transition-colors ${
                                isVerified
                                  ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
                                  : idx % 2 === 1
                                  ? 'theme-bg-surface/40 hover:theme-bg-elevated/40'
                                  : 'hover:theme-bg-elevated/40'
                              }`}
                            >
                              <td
                                className="p-2.5 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-center">
                                  <CustomCheckbox
                                    checked={isVerified}
                                    onChange={() => onToggleStudent(st.id)}
                                    size="sm"
                                  />
                                </div>
                              </td>
                              <td className="p-2.5 text-center font-mono font-bold theme-text-primary tabular-nums">
                                {st.roll_number ? formatNumber(st.roll_number) : '--'}
                              </td>
                              <td className="p-2.5 font-semibold theme-text-primary">
                                {resolveHeadcountStudentName(st, language)}
                              </td>
                              <td className="p-2.5 theme-text-secondary">
                                {metaLabel || '--'}
                              </td>
                              <td className="p-2.5 text-end">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isVerified
                                      ? `${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`
                                      : `${ATTENDANCE_STATUSES.ABSENT.bgSoftClass} ${ATTENDANCE_STATUSES.ABSENT.textClass}`
                                  }`}
                                >
                                  {isVerified
                                    ? t('verifiedBadge', 'Verified')
                                    : t('pendingBadge', 'Pending')}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Compact Touch List for Narrow Viewports */}
                    <div className="grid grid-cols-1 gap-2 p-2 @[560px]:hidden">
                      {filteredStudents.map((st) => {
                        const isVerified = verifiedIds.has(String(st.id));
                        return (
                          <div
                            key={st.id}
                            onClick={() => onToggleStudent(st.id)}
                            className={`flex items-center justify-between gap-2.5 p-3 rounded-2xl border-0 cursor-pointer transition ${
                              isVerified
                                ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                                : 'theme-bg-surface hover:theme-bg-elevated/40'
                            }`}
                          >
                            <div
                              className="flex items-center gap-2.5 min-w-0 flex-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleStudent(st.id);
                              }}
                            >
                              <CustomCheckbox
                                checked={isVerified}
                                onChange={() => onToggleStudent(st.id)}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold theme-text-primary truncate">
                                  {st.roll_number ? `#${formatNumber(st.roll_number)} ` : ''}
                                  {resolveHeadcountStudentName(st, language)}
                                </div>
                                {(st.group_name || st.class_name) && (
                                  <div className="text-[10px] theme-text-secondary truncate">
                                    {[st.class_name, st.group_name].filter(Boolean).join(' • ')}
                                  </div>
                                )}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isVerified
                                  ? `${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`
                                  : `${ATTENDANCE_STATUSES.ABSENT.bgSoftClass} ${ATTENDANCE_STATUSES.ABSENT.textClass}`
                              }`}
                            >
                              {isVerified
                                ? t('verifiedBadge', 'Verified')
                                : t('pendingBadge', 'Pending')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="my-auto py-8">
          <EmptyState
            variant="minimal"
            size="md"
            icon={ChecklistIcon}
            iconVariant="accent"
            title={t('emptyChecklistTitle', 'No Inspection Sessions Found')}
            description={t(
              'emptyChecklistDesc',
              'Start a surprise roll call or select an inspection from history to verify physical presence.'
            )}
            action={{
              label: t('startNewInspection', 'Start New Inspection'),
              icon: PlusIcon,
              onClick: onStartNewInspection,
            }}
          />
        </div>
      )}
    </div>
  );
}
