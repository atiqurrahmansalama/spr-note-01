import React from 'react';
import { CheckIcon, RefreshIcon } from '@/components/ui/Icons';
import type { AdHocHeadcountSession } from '../types';

export interface HeadcountHistoryPanelProps {
  sessions: AdHocHeadcountSession[];
  activeSession: AdHocHeadcountSession | null;
  loading: boolean;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  formatNumber: (n: number | string) => string;
  formatDate: (d: string | Date) => string;
  onSelectSession: (session: AdHocHeadcountSession) => void;
}

export default function HeadcountHistoryPanel({
  sessions,
  activeSession,
  loading,
  t,
  formatNumber,
  formatDate,
  onSelectSession,
}: HeadcountHistoryPanelProps): React.JSX.Element {
  return (
    <div className="@container rounded-3xl p-4 @[640px]:p-5 theme-bg-surface border-0 shadow-xs flex flex-col">
      <h2 className="text-sm font-bold theme-text-primary pb-3">
        {t('historyTitle', 'Inspection History')}
      </h2>

      <div className="flex-1 overflow-y-auto max-h-[65vh] space-y-2.5 text-xs scrollbar-none">
        {loading ? (
          <div className="h-32 flex items-center justify-center">
            <RefreshIcon className="w-4 h-4 animate-spin theme-accent" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="text-center py-8 theme-text-secondary">
            {t('historyEmpty', 'No inspection sessions yet.')}
          </div>
        ) : (
          sessions.map((sess) => {
            const isSelected = Boolean(activeSession && String(activeSession.id) === String(sess.id));
            const percent =
              sess.total_expected > 0
                ? Math.round((sess.total_verified / sess.total_expected) * 100)
                : 0;

            return (
              <button
                key={sess.id}
                type="button"
                onClick={() => onSelectSession(sess)}
                className={`w-full text-start p-3.5 rounded-2xl border-0 cursor-pointer transition space-y-1 ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                    : 'theme-bg-app hover:theme-bg-elevated/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="theme-text-primary truncate">{sess.title}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] theme-accent font-mono">
                      {formatNumber(percent)}%
                    </span>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                        <CheckIcon className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-[11px] theme-text-secondary">
                  {sess.student_class_name || t('allClassesLabel', 'All Classes')} •{' '}
                  {sess.date_time ? formatDate(sess.date_time) : ''}
                </div>
                <div className="text-[10px] theme-text-secondary">
                  {t('verifiedStats', 'Verified: {{verified}} / {{expected}} students', {
                    verified: formatNumber(sess.total_verified || 0),
                    expected: formatNumber(sess.total_expected || 0),
                  })}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
