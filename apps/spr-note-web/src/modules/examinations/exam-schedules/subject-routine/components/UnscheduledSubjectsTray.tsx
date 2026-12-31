import React, { useState } from 'react';
import CustomButton from '../../../../../components/ui/CustomButton';
import { BookOpenIcon, PlusIcon } from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';

export interface UnscheduledBookItem {
  key: string;
  bookId: string;
  bookName: string;
  subjectName: string;
  subjectCode?: string;
  classId: string;
  className: string;
  departmentId?: string;
  departmentName?: string;
  teacherId?: string;
  teacherName?: string;
  fullMarks?: number;
}

export interface UnscheduledSubjectsTrayProps {
  items: UnscheduledBookItem[];
  isOpen: boolean;
  disabled?: boolean;
  onScheduleItem: (item: UnscheduledBookItem) => void;
}

/**
 * UnscheduledSubjectsTray
 * Controlled panel displayed only when toggled from FilterBox footer
 * and only when unscheduled curriculum subjects actually exist.
 */
export default function UnscheduledSubjectsTray({
  items,
  isOpen,
  disabled = false,
  onScheduleItem,
}: UnscheduledSubjectsTrayProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const [showAll, setShowAll] = useState(false);

  if (items.length === 0 || !isOpen) {
    return null;
  }

  const visibleItems = showAll ? items : items.slice(0, 8);

  return (
    <div className="@container rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-3 animate-fade-in">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl theme-bg-warning-soft theme-warning flex items-center justify-center shrink-0">
          <BookOpenIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0 text-start">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold theme-text-primary">
              {t('routineUnscheduledTitle', 'Unscheduled Curriculum Subjects')}
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full theme-bg-warning-soft theme-warning">
              {formatNumber(items.length, { useGrouping: false })}
            </span>
          </div>
          <div className="text-[11px] theme-text-secondary truncate">
            {t(
              'routineUnscheduledSub',
              'Subjects from participating classes not yet placed on the routine'
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[820px]:grid-cols-4 gap-2">
        {visibleItems.map((item) => (
          <div
            key={item.key}
            className="p-2.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2 min-w-0"
          >
            <div className="min-w-0 flex-1 text-start">
              <div className="text-xs font-bold theme-text-primary truncate">
                {item.subjectName || item.bookName}
              </div>
              <div className="text-[10px] theme-text-secondary truncate">
                {item.className}
              </div>
            </div>
            <CustomButton
              type="button"
              variant="card"
              size="xs"
              icon={PlusIcon}
              disabled={disabled}
              onClick={() => onScheduleItem(item)}
              className="shrink-0 h-7 px-2.5"
            >
              {t('routineUnscheduledScheduleBtn', 'Schedule')}
            </CustomButton>
          </div>
        ))}
      </div>

      {items.length > 8 && (
        <div className="flex justify-center">
          <CustomButton
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setShowAll((prev) => !prev)}
            className="theme-accent"
          >
            {showAll
              ? t('routineUnscheduledShowLess', 'Show less')
              : t('routineUnscheduledShowMore', 'Show all ({count})', {
                  count: formatNumber(items.length, { useGrouping: false }),
                })}
          </CustomButton>
        </div>
      )}
    </div>
  );
}
