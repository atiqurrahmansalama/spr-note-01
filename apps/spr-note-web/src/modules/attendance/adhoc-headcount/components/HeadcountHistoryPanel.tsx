import React from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import { AdHocHeadcountSkeleton } from '@/components/ui/ModuleSkeletons';
import { CheckIcon, EditIcon, TrashIcon } from '@/components/ui/Icons';
import { ATTENDANCE_STATUSES } from '@/constants/attendanceConstants';
import type { AdHocHeadcountSession } from '../types';

export interface HeadcountHistoryPanelProps {
  sessions: AdHocHeadcountSession[];
  activeSession: AdHocHeadcountSession | null;
  loading: boolean;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  formatNumber: (n: number | string) => string;
  formatDate: (d: string | Date) => string;
  onSelectSession: (session: AdHocHeadcountSession) => void;
  onEditSession: (session: AdHocHeadcountSession) => void;
  onRequestDeleteSession: (session: AdHocHeadcountSession) => void;
}

export default function HeadcountHistoryPanel({
  sessions,
  activeSession,
  loading,
  t,
  formatNumber,
  formatDate,
  onSelectSession,
  onEditSession,
  onRequestDeleteSession,
}: HeadcountHistoryPanelProps): React.JSX.Element {
  return (
    <div className="@container rounded-3xl p-4 @[640px]:p-5 theme-bg-surface border-0 shadow-xs flex flex-col">
      <div className="flex items-center justify-between gap-2 pb-3">
        <h2 className="text-sm font-bold theme-text-primary">
          {t('historyTitle', 'Inspection History')}
        </h2>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold font-mono theme-bg-app theme-text-secondary">
          {formatNumber(sessions.length)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[66vh] space-y-2.5 text-xs scrollbar-none">
        {loading && sessions.length === 0 ? (
          <AdHocHeadcountSkeleton variant="history" />
        ) : sessions.length === 0 ? (
          <div className="text-center py-10 px-3 theme-text-secondary rounded-2xl theme-bg-app">
            {t('historyEmpty', 'No inspection sessions match your active filters.')}
          </div>
        ) : (
          sessions.map((sess) => {
            const isSelected = Boolean(
              activeSession && String(activeSession.id) === String(sess.id)
            );
            const expected = sess.total_expected || 0;
            const verified = sess.total_verified || 0;
            const percent = expected > 0 ? Math.round((verified / expected) * 100) : 0;
            const isComplete = expected > 0 && verified >= expected;

            return (
              <div
                key={sess.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSession(sess)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSession(sess);
                  }
                }}
                className={`w-full text-start p-3.5 rounded-2xl border-0 cursor-pointer transition space-y-2 ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                    : 'theme-bg-app hover:theme-bg-elevated/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-bold theme-text-primary truncate">{sess.title}</div>
                    <div className="text-[11px] theme-text-secondary truncate">
                      {sess.student_class_name || t('allClassesLabel', 'All Classes')} •{' '}
                      {sess.date_time ? formatDate(sess.date_time) : ''}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                        <CheckIcon className="w-3 h-3" />
                      </span>
                    )}
                    <ActionMenu
                      size="sm"
                      align="right"
                      borderless={true}
                      items={[
                        {
                          label: t('editSessionAction', 'Edit Details'),
                          icon: EditIcon,
                          onClick: () => onEditSession(sess),
                        },
                        { divider: true },
                        {
                          label: t('deleteSessionAction', 'Delete Inspection'),
                          icon: TrashIcon,
                          danger: true,
                          onClick: () => onRequestDeleteSession(sess),
                        },
                      ]}
                    />
                  </div>
                </div>

                {/* Progress Bar & Verification Count */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="theme-text-secondary">
                      {t('verifiedStats', 'Verified: {{verified}} / {{expected}} students', {
                        verified: formatNumber(verified),
                        expected: formatNumber(expected),
                      })}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-bold font-mono ${
                        isComplete
                          ? `${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`
                          : 'theme-bg-surface theme-accent'
                      }`}
                    >
                      {formatNumber(percent)}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full theme-bg-sub overflow-hidden">
                    <div
                      className="h-full theme-bg-accent rounded-full transition-all duration-300"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
