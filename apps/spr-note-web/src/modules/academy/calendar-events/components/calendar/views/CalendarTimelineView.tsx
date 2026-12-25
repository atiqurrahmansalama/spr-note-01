import React from 'react';
import DateHeaderCell from '../../../../../../components/common/DateHeaderCell';
import EmptyState from '../../../../../../components/ui/EmptyState';
import { CalendarIcon, ClockIcon, PlusIcon } from '../../../../../../components/ui/Icons';
import { useCalendarTranslation } from '../../../locales';
import type { CalendarEvent, UserPersonalTask } from '../../../types';
import type { TimelineStripDay } from '../types';
import { WEEKDAY_NAMES_FULL, MONTH_NAMES, getEventColors } from '../utils/calendarUtils';
import { getLocalizedHijriDateString } from '../../../../../../utils/hijriUtils';
import TimelineEventCard from './TimelineEventCard';
import DayTasksListSection from './DayTasksListSection';

interface CalendarTimelineViewProps {
  dayStripRef: React.RefObject<HTMLDivElement | null>;
  timelineStripDays: TimelineStripDay[];
  selectedDateStr: string;
  selectedDay: number;
  selectedWeekday: number;
  viewYear: number;
  viewMonth: number;
  todayStr: string;
  isHijriEnabled?: boolean;
  embeddedSurface?: boolean;
  readOnly?: boolean;
  showPersonalTasks?: boolean;
  activeTenantId?: string;
  selectedCategory?: string;
  selectedDayEvents: CalendarEvent[];
  selectedDayTasks: UserPersonalTask[];
  getEventsForDate: (dateStr: string, weekday: number) => CalendarEvent[];
  onSelectDay: (dayNum: number) => void;
  onSetCurrentDate: (date: Date) => void;
  onOpenAddDrawer: (dateStr: string) => void;
  onOpenAddShift?: (dateStr: string) => void;
  onOpenAddEvent?: (dateStr: string) => void;
  canAddWorkingHours?: boolean;
  canAddEvents?: boolean;
  onOpenEventDetail: (evt: CalendarEvent, dateStr?: string) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onOpenTaskDrawer: (params: { task?: UserPersonalTask | null; date: string }) => void;
}

export const CalendarTimelineView: React.FC<CalendarTimelineViewProps> = ({
  dayStripRef,
  timelineStripDays,
  selectedDateStr,
  selectedDay,
  selectedWeekday,
  viewYear,
  viewMonth,
  todayStr,
  isHijriEnabled = false,
  embeddedSurface = false,
  readOnly = false,
  showPersonalTasks = true,
  canAddWorkingHours = true,
  canAddEvents = true,
  activeTenantId,
  selectedCategory,
  selectedDayEvents,
  selectedDayTasks,
  getEventsForDate,
  onSelectDay,
  onSetCurrentDate,
  onOpenAddDrawer,
  onOpenAddShift,
  onOpenAddEvent,
  onOpenEventDetail,
  onToggleTaskStatus,
  onOpenTaskDrawer,
}) => {
  const { t, formatNumber, language } = useCalendarTranslation();

  return (
    <div className="flex flex-col w-full min-w-0">
      {/* Continuous Day-Number Strip - Borderless soft-tinted tiles with Event Delegation */}
      <div
        ref={dayStripRef}
        onWheel={(e) => {
          const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          if (delta !== 0) {
            e.currentTarget.scrollLeft += delta;
          }
        }}
        onClick={(e) => {
          const target = (e.target as HTMLElement).closest('[data-datestr]') as HTMLElement | null;
          if (!target) return;
          const d = Number(target.getAttribute('data-daynum'));
          const m = Number(target.getAttribute('data-month'));
          const y = Number(target.getAttribute('data-year'));
          if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
            target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            onSelectDay(d);
            onSetCurrentDate(new Date(y, m, d));
          }
        }}
        className={`relative flex items-stretch overflow-x-auto scrollbar-none select-none min-w-0 cursor-grab active:cursor-grabbing border-0 gap-1.5 ${
          embeddedSurface ? 'pb-2' : 'p-2 sm:p-3 theme-bg-surface'
        }`}
      >
        {timelineStripDays.map((item) => {
          const isSelected = item.dateStr === selectedDateStr;
          const dEvents = getEventsForDate(item.dateStr, item.weekday);
          const isToday = item.dateStr === todayStr;
          const topEvent = dEvents.length > 0 ? dEvents[0] : null;
          const topColor = topEvent ? getEventColors(topEvent, activeTenantId) : null;
          const isCurrentMonth = item.yearNum === viewYear && item.monthIdx === viewMonth;

          return (
            <DateHeaderCell
              key={item.dateStr}
              as="button"
              type="button"
              dateStr={item.dateStr}
              dayNum={item.dayNum}
              weekday={item.weekday}
              isHijriEnabled={isHijriEnabled}
              hasEvent={Boolean(topEvent)}
              eventColors={topColor}
              eventTitle={topEvent ? topEvent.title : ''}
              isSelected={isSelected}
              isToday={isToday}
              isCurrentMonth={isCurrentMonth}
              keepNormalBgOnOtherMonths={true}
              borderless={true}
              data-year={item.yearNum}
              data-month={item.monthIdx}
              data-daynum={item.dayNum}
              data-datestr={item.dateStr}
              className="w-[36px] min-w-[36px] max-w-[36px] @sm:w-[42px] @sm:min-w-[42px] @sm:max-w-[42px] shrink-0"
            />
          );
        })}
      </div>

      {/* Selected Day Main View: Vertical Timeline Spine with smooth key-triggered transition */}
      <div
        key={selectedDateStr}
        className={`${embeddedSurface ? 'pt-2 pb-4' : 'p-2 @sm:p-3 @md:p-4 pb-5 @sm:pb-6'} space-y-2.5 @sm:space-y-3.5 min-w-0 animate-fade-in transition-opacity duration-200 ease-out`}
      >
        {/* Top Selected Day Date Header with Hijri Date */}
        <div className="flex items-center justify-between gap-2 px-1 pb-1 border-0 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs @sm:text-sm font-bold theme-text-primary">
              {t(`weekday_${WEEKDAY_NAMES_FULL[selectedWeekday].toUpperCase()}`, WEEKDAY_NAMES_FULL[selectedWeekday])},{' '}
              {formatNumber(selectedDay)} {t(`month_${viewMonth}`, MONTH_NAMES[viewMonth])}{' '}
              {formatNumber(viewYear, { useGrouping: false })}
            </span>
            {isHijriEnabled && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] @sm:text-[11px] font-bold theme-bg-accent-soft theme-accent border-0 shadow-2xs">
                {getLocalizedHijriDateString(
                  selectedDateStr,
                  language,
                  (n: number) => formatNumber(n, { useGrouping: false }),
                  ''
                )}
              </span>
            )}
          </div>
        </div>

        {/* Timeline Cards Container */}
        {selectedDayEvents.length === 0 ? (
          <EmptyState
            variant={embeddedSurface ? 'flat' : 'minimal'}
            size="compact"
            icon={selectedCategory === 'WORKING_HOURS' ? ClockIcon : CalendarIcon}
            iconVariant="accent"
            title={
              selectedCategory === 'WORKING_HOURS'
                ? t('noWorkingHoursForDate', 'No working hours for this date')
                : selectedCategory === 'ACADEMIC_EVENT'
                ? t('noAcademicEventsForDate', 'No academic events for this date')
                : t('noSchedulesForDate', 'No schedules or events for this date')
            }
            description={
              selectedCategory === 'WORKING_HOURS'
                ? t('noWorkingHoursForDateDesc', 'No operational work shifts or duty hours scheduled for this day.')
                : selectedCategory === 'ACADEMIC_EVENT'
                ? t('noAcademicEventsForDateDesc', 'No examinations, institutional milestones, or academy events on this date.')
                : t('noSchedulesForDateDesc', 'Choose an action below to add a working schedule or an academic event.')
            }
            actions={
              !readOnly
                ? [
                    ...(selectedCategory !== 'ACADEMIC_EVENT' && canAddWorkingHours
                      ? [
                          {
                            label: t('addWorkingHours', 'Add Working Hours'),
                            icon: PlusIcon,
                            variant: selectedCategory === 'WORKING_HOURS' ? 'primary' : 'soft',
                            onClick: () =>
                              onOpenAddShift
                                ? onOpenAddShift(selectedDateStr)
                                : onOpenAddDrawer(selectedDateStr),
                          },
                        ]
                      : []),
                    ...(selectedCategory !== 'WORKING_HOURS' && canAddEvents
                      ? [
                          {
                            label: t('addAcademicEvent', 'Add Academic Event'),
                            icon: selectedCategory === 'ACADEMIC_EVENT' ? PlusIcon : CalendarIcon,
                            variant: selectedCategory === 'ACADEMIC_EVENT' ? 'primary' : 'soft',
                            onClick: () =>
                              onOpenAddEvent
                                ? onOpenAddEvent(selectedDateStr)
                                : onOpenAddDrawer(selectedDateStr),
                          },
                        ]
                      : []),
                  ]
                : undefined
            }
          />
        ) : (
          <div className="space-y-2 @sm:space-y-3 pt-0.5 min-w-0">
            {selectedDayEvents.map((evt, idx) => (
              <TimelineEventCard
                key={evt.id}
                event={evt}
                idx={idx}
                totalEvents={selectedDayEvents.length}
                selectedDateStr={selectedDateStr}
                activeTenantId={activeTenantId}
                onOpenEventDetail={onOpenEventDetail}
              />
            ))}
          </div>
        )}

        {/* Daily Personal Tasks & Checklist for Selected Date */}
        {showPersonalTasks && (
          <DayTasksListSection
            tasks={selectedDayTasks}
            selectedDateStr={selectedDateStr}
            onToggleTaskStatus={onToggleTaskStatus}
            onOpenTaskDrawer={onOpenTaskDrawer}
          />
        )}
      </div>
    </div>
  );
};

export default React.memo(CalendarTimelineView);
