import React, { useMemo } from 'react';
import ActionMenu, { ActionMenuHeader, type ActionMenuItem } from '@/components/ui/ActionMenu';
import {
  ClockIcon,
  TimelineIcon,
  CalendarIcon,
  FilledCheckCircleIcon,
  FilledXCircleIcon,
} from '@/components/ui/Icons';

export interface PeriodSlotContextMenuData {
  x: number;
  y: number;
  row: any;
  slotId: string;
  slotDisplayName: string;
  defaultDate: string;
  studentCount: number;
}

export interface PeriodSlotContextMenuProps {
  contextMenu: PeriodSlotContextMenuData | null;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  onClose: () => void;
  onBulkMark: (slotId: string, dateStr: string, status: string) => void;
  onOpenBulkOverride: (slotId: string, dateStr: string) => void;
  onInspectTimeline: (slotId: string) => void;
}

/**
 * Period / Checkpoint Right-Click Context Menu
 * Strictly powered by the project's centralized headless ActionMenu component.
 */
export default function PeriodSlotContextMenu({
  contextMenu,
  t,
  onClose,
  onBulkMark,
  onOpenBulkOverride,
  onInspectTimeline,
}: PeriodSlotContextMenuProps): React.JSX.Element | null {
  const menuItems = useMemo<ActionMenuItem[]>(() => {
    if (!contextMenu) return [];
    const { slotId, defaultDate } = contextMenu;

    return [
      {
        label: t('markAllPresent', 'Mark All Present'),
        icon: FilledCheckCircleIcon,
        iconClassName: 'text-emerald-500',
        onClick: () => onBulkMark(slotId, defaultDate, 'PRESENT'),
      },
      {
        label: t('markAllLate', 'Mark All Late'),
        icon: ClockIcon,
        iconClassName: 'text-amber-500',
        onClick: () => onBulkMark(slotId, defaultDate, 'LATE'),
      },
      {
        label: t('markAllAbsent', 'Mark All Absent'),
        icon: FilledXCircleIcon,
        iconClassName: 'text-rose-500',
        onClick: () => onBulkMark(slotId, defaultDate, 'ABSENT'),
      },
      {
        divider: true,
      },
      {
        label: t('openBulkPeriodOverride', 'Admin Period Override...'),
        icon: ClockIcon,
        iconClassName: 'theme-accent',
        onClick: () => onOpenBulkOverride(slotId, defaultDate),
      },
      {
        label: t('inspectTimeline', 'Inspect Timeline'),
        icon: TimelineIcon,
        onClick: () => onInspectTimeline(slotId),
      },
    ];
  }, [contextMenu, t, onBulkMark, onOpenBulkOverride, onInspectTimeline]);

  return (
    <ActionMenu
      headless
      borderless
      isOpen={Boolean(contextMenu)}
      onClose={onClose}
      x={contextMenu?.x ?? null}
      y={contextMenu?.y ?? null}
      menuClassName="min-w-[244px]"
      header={
        contextMenu ? (
          <div className="px-2.5 py-2 mb-1 rounded-xl theme-bg-app">
            <ActionMenuHeader
              title={contextMenu.slotDisplayName}
              icon={CalendarIcon}
              count={`${contextMenu.studentCount} ${t('studentsShort', 'std')}`}
            />
            <div className="mt-1 text-[11px] font-mono theme-text-secondary tabular-nums">
              {contextMenu.defaultDate}
            </div>
          </div>
        ) : null
      }
      items={menuItems}
      ariaLabel={t('periodActionsMenu', 'Period Bulk Attendance Menu')}
    />
  );
}
