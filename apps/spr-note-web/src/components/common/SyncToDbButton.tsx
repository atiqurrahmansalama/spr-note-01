import React from 'react';
import { CloudIcon, SpinnerIcon } from '@/components/ui/Icons';

export interface SyncToDbButtonProps {
  pendingCount: number;
  isSyncing?: boolean;
  disabled?: boolean;
  offline?: boolean;
  onClick: () => void;
  label?: string;
  syncingLabel?: string;
  title?: string;
  className?: string;
}

/**
 * Shared Sync-to-DB Action Button
 * Mirrors Progress Reports' Sync to DB experience uniformly across Progress Reports
 * and all Attendance sheets. Borderless soft amber pill with cloud/spinner feedback.
 */
export const SyncToDbButton: React.FC<SyncToDbButtonProps> = ({
  pendingCount,
  isSyncing = false,
  disabled = false,
  offline = false,
  onClick,
  label = 'Sync to DB',
  syncingLabel = 'Syncing to DB...',
  title = 'Sync offline records to database',
  className = '',
}) => {
  if (!pendingCount || pendingCount <= 0 || offline) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isSyncing}
      title={title}
      className={`px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/12 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 border-0 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs shrink-0 select-none ${className}`}
    >
      {isSyncing ? (
        <SpinnerIcon className="w-3.5 h-3.5 animate-spin shrink-0" />
      ) : (
        <CloudIcon className="w-3.5 h-3.5 shrink-0" />
      )}
      <span className="whitespace-nowrap">
        {isSyncing ? syncingLabel : `${label} (${pendingCount})`}
      </span>
    </button>
  );
};

export default SyncToDbButton;
