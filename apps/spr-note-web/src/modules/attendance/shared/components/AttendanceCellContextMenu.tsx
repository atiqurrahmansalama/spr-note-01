import React, { useMemo } from 'react';
import ActionMenu, { ActionMenuHeader, type ActionMenuItem } from '@/components/ui/ActionMenu';
import { CalendarIcon, EditIcon, InfoIcon } from '@/components/ui/Icons';
import { ATTENDANCE_STATUSES } from '@/constants/attendanceConstants';
import { useAttendanceCellDetailsTranslation } from './attendance-details/locales';
import type { AttendanceRowItem, DayHeaderItem } from './AttendanceTable';

export interface AttendanceCellContextMenuData {
  x: number;
  y: number;
  row: AttendanceRowItem;
  dateStr: string;
  status: any;
  slotId: string | number;
  matchedDayHeader?: DayHeaderItem;
  isHoliday: boolean;
  isPreStart?: boolean;
  personName: string;
  slotLabel?: string;
}

export interface AttendanceCellContextMenuProps {
  contextMenu: AttendanceCellContextMenuData | null;
  onClose: () => void;
  onInspectCell?: ((row: AttendanceRowItem, dateStr: string, status: any, slotId: string | number, matchedDayHeader?: DayHeaderItem) => void) | null;
  onAdminEditCell?: ((row: AttendanceRowItem, dateStr: string, status: any, slotId: string | number) => void) | null;
}

/**
 * Attendance Date Cell Right-Click Context Menu
 * Strictly powered by the project's centralized headless ActionMenu component.
 * Surfaces Attendance Details (always) and Admin Override / Admin Period Override (when editable).
 */
export default function AttendanceCellContextMenu({
  contextMenu,
  onClose,
  onInspectCell,
  onAdminEditCell,
}: AttendanceCellContextMenuProps): React.JSX.Element | null {
  const { t } = useAttendanceCellDetailsTranslation();

  const menuItems = useMemo<ActionMenuItem[]>(() => {
    if (!contextMenu) return [];
    const { row, dateStr, status, slotId, matchedDayHeader, isHoliday, isPreStart, slotLabel } = contextMenu;
    const items: ActionMenuItem[] = [];

    if (onInspectCell) {
      items.push({
        label: t('drawerTitle', 'Attendance Details'),
        icon: InfoIcon,
        iconClassName: 'theme-accent',
        onClick: () => {
          onInspectCell(row, dateStr, status, slotId, matchedDayHeader);
        },
      });
    }

    if (onAdminEditCell && !isHoliday && !isPreStart && status !== 'NOT_APPLICABLE') {
      items.push({
        label: slotLabel
          ? t('overridePeriodBtn', 'Admin Period Override')
          : t('overrideBtn', 'Admin Override'),
        icon: EditIcon,
        iconClassName: ATTENDANCE_STATUSES.LATE.textClass,
        onClick: () => {
          onAdminEditCell(row, dateStr, status, slotId);
        },
      });
    }

    return items;
  }, [contextMenu, onInspectCell, onAdminEditCell, t]);

  return (
    <ActionMenu
      headless
      borderless
      isOpen={Boolean(contextMenu) && menuItems.length > 0}
      onClose={onClose}
      x={contextMenu?.x ?? null}
      y={contextMenu?.y ?? null}
      menuClassName="min-w-[228px]"
      header={
        contextMenu ? (
          <div className="px-2.5 py-2 mb-1 rounded-xl theme-bg-app">
            <ActionMenuHeader
              title={contextMenu.personName}
              icon={CalendarIcon}
            />
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] theme-text-secondary">
              {contextMenu.slotLabel && (
                <>
                  <span className="font-semibold theme-accent">{contextMenu.slotLabel}</span>
                  <span aria-hidden="true" className="opacity-40">•</span>
                </>
              )}
              <span className="font-mono tabular-nums">{contextMenu.dateStr}</span>
            </div>
          </div>
        ) : null
      }
      items={menuItems}
      ariaLabel={t('cellActionsMenu', 'Cell Actions')}
    />
  );
}
