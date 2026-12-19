import React from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import {
  ChecklistIcon,
  DownloadIcon,
  QrCodeIcon,
  SaveIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { resolveHeadcountStudentName } from '../hooks/useAdHocHeadcount';
import type { AdHocHeadcountSession, HeadcountStudentItem } from '../types';

export interface HeadcountChecklistPanelProps {
  activeSession: AdHocHeadcountSession | null;
  sessionStudents: HeadcountStudentItem[];
  filteredStudents: HeadcountStudentItem[];
  verifiedIds: Set<string>;
  sessionSearch: string;
  onSearchChange: (val: string) => void;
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
}

export default function HeadcountChecklistPanel({
  activeSession,
  sessionStudents,
  filteredStudents,
  verifiedIds,
  sessionSearch,
  onSearchChange,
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
}: HeadcountChecklistPanelProps): React.JSX.Element {
  const verifiedCount = verifiedIds.size;
  const totalCount = sessionStudents.length;
  const percent = totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;

  return (
    <div className="@container rounded-3xl p-4 @[640px]:p-5 theme-bg-surface border-0 shadow-xs flex flex-col min-h-[420px]">
      {activeSession ? (
        <div className="flex flex-col h-full space-y-4">
          {/* Active Session Header */}
          <div className="flex flex-col @[640px]:flex-row items-start @[640px]:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h2 className="font-bold text-sm @[640px]:text-base theme-text-primary break-words">
                {activeSession.title}
              </h2>
              <p className="text-xs theme-text-secondary">
                {t('activeInspectionSubtitle', '{{scope}} • {{date}}', {
                  scope: activeSession.student_class_name || t('allClassesLabel', 'All Classes'),
                  date: activeSession.date_time ? formatDate(activeSession.date_time) : '',
                })}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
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
                onClick={verifiedCount === totalCount && totalCount > 0 ? onClearSelection : onVerifyAll}
              >
                {verifiedCount === totalCount && totalCount > 0
                  ? t('clearAllBtn', 'Clear Selection')
                  : t('verifyAllBtn', 'Verify All')}
              </CustomButton>

              <CustomButton
                type="button"
                variant="sub"
                size="sm"
                icon={DownloadIcon}
                onClick={onExportCsv}
              >
                {t('exportCsvBtn', 'Export CSV')}
              </CustomButton>

              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={SaveIcon}
                loading={savingSession}
                onClick={onSaveSession}
              >
                {savingSession
                  ? t('savingBtn', 'Saving...')
                  : t('saveCountBtn', 'Save Count')}
              </CustomButton>
            </div>
          </div>

          {/* Progress Bar & Counter */}
          <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="theme-text-secondary">
                {t('progressTitle', 'Presence Verification Progress')}
              </span>
              <span className="theme-accent font-mono">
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

          {/* Student Search Filter */}
          <CustomInput
            type="text"
            value={sessionSearch}
            onChange={(val) => onSearchChange(String(val ?? ''))}
            placeholder={t('searchPlaceholder', 'Filter student by name or roll...')}
            icon={SearchIcon}
            size="sm"
            fullWidth
          />

          {/* Checklist Table */}
          <div className="flex-1 overflow-auto max-h-[56vh] rounded-2xl theme-bg-app border-0 scrollbar-none">
            {filteredStudents.length === 0 ? (
              <div className="py-12 text-center text-xs theme-text-secondary">
                {t('noMatchingStudents', 'No students match your search criteria.')}
              </div>
            ) : (
              <table className="w-full text-xs text-start border-collapse">
                <thead className="sticky top-0 z-10 theme-bg-sub">
                  <tr className="font-bold theme-text-secondary text-[11px] uppercase tracking-wider">
                    <th className="p-3 w-14 text-center">{t('colStatus', 'Status')}</th>
                    <th className="p-3 w-20 text-center">{t('colRoll', 'Roll')}</th>
                    <th className="p-3 text-start">{t('colStudentName', 'Student Name')}</th>
                    <th className="p-3 text-start">{t('colGroup', 'Group')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y theme-border">
                  {filteredStudents.map((st) => {
                    const isVerified = verifiedIds.has(String(st.id));
                    return (
                      <tr
                        key={st.id}
                        onClick={() => onToggleStudent(st.id)}
                        className={`cursor-pointer transition-colors ${
                          isVerified
                            ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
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
                        <td className="p-2.5 text-center font-mono font-bold theme-text-primary">
                          {st.roll_number ? formatNumber(st.roll_number) : '--'}
                        </td>
                        <td className="p-2.5 font-semibold theme-text-primary">
                          {resolveHeadcountStudentName(st, language)}
                        </td>
                        <td className="p-2.5 theme-text-secondary">
                          {st.group_name || '--'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="my-auto py-8">
          <EmptyState
            variant="minimal"
            size="md"
            icon={ChecklistIcon}
            iconVariant="accent"
            title={t('emptyChecklistTitle', 'No Active Inspection Open')}
            description={t(
              'emptyChecklistDesc',
              'Select a previous inspection session from history or start a new surprise roll call.'
            )}
          />
        </div>
      )}
    </div>
  );
}
