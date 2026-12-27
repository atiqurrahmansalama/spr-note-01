import React, { useMemo, useState } from 'react';
import type { CalendarEvent } from '../../../types';
import { formatTime12, getEventColors, isEventOnDate, resolveLocalizedEventTitle } from '../utils/calendarUtils';
import { useCalendarTranslation } from '../../../locales';
import { getClassroomTodayDate } from '../../../../../../constants/calendarConstants';
import EmptyState from '../../../../../../components/ui/EmptyState';
import SegmentedSwitch from '../../../../../../components/ui/SegmentedSwitch';
import { ClockIcon, CalendarIcon, PlusIcon } from '../../../../../../components/ui/Icons';

type AgendaRangeFilter = 'all' | 'today' | 'tomorrow' | 'this_week' | 'this_month';

function formatLocalISO(d: Date): string {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dy = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${dy}`;
}

interface CalendarAgendaListViewProps {
  filteredEvents: CalendarEvent[];
  isHijriEnabled?: boolean;
  embeddedSurface?: boolean;
  activeTenantId?: string;
  selectedCategory?: string;
  readOnly?: boolean;
  canAddWorkingHours?: boolean;
  canAddEvents?: boolean;
  onOpenEventDetail: (evt: CalendarEvent) => void;
  onOpenAddShift?: () => void;
  onOpenAddEvent?: () => void;
}

export const CalendarAgendaListView: React.FC<CalendarAgendaListViewProps> = ({
  filteredEvents,
  isHijriEnabled = false,
  embeddedSurface = false,
  activeTenantId,
  selectedCategory,
  readOnly = false,
  canAddWorkingHours = true,
  canAddEvents = true,
  onOpenEventDetail,
  onOpenAddShift,
  onOpenAddEvent,
}) => {
  const { t, formatNumber, language } = useCalendarTranslation();
  const [rangeFilter, setRangeFilter] = useState<AgendaRangeFilter>('all');

  const rangeOptions = useMemo(
    () => [
      { value: 'all' as AgendaRangeFilter, label: t('agendaFilterAll', 'All') },
      { value: 'today' as AgendaRangeFilter, label: t('agendaFilterToday', 'Today') },
      { value: 'tomorrow' as AgendaRangeFilter, label: t('agendaFilterTomorrow', 'Tomorrow') },
      { value: 'this_week' as AgendaRangeFilter, label: t('agendaFilterThisWeek', 'This Week') },
      { value: 'this_month' as AgendaRangeFilter, label: t('agendaFilterThisMonth', 'This Month') },
    ],
    [t]
  );

  // Filter agenda items by quick date range using canonical isEventOnDate resolver
  const rangedEvents = useMemo(() => {
    if (rangeFilter === 'all') return filteredEvents;

    const todayStr = getClassroomTodayDate();
    const [y, m, d] = todayStr.split('-').map(Number);
    const todayDate = new Date(y, m - 1, d, 12, 0, 0);

    const checkDates: Array<{ dateStr: string; weekday: number }> = [];
    if (rangeFilter === 'today') {
      checkDates.push({ dateStr: todayStr, weekday: todayDate.getDay() });
    } else if (rangeFilter === 'tomorrow') {
      const tom = new Date(y, m - 1, d + 1, 12, 0, 0);
      checkDates.push({ dateStr: formatLocalISO(tom), weekday: tom.getDay() });
    } else if (rangeFilter === 'this_week') {
      for (let i = 0; i < 7; i++) {
        const dt = new Date(y, m - 1, d + i, 12, 0, 0);
        checkDates.push({ dateStr: formatLocalISO(dt), weekday: dt.getDay() });
      }
    } else if (rangeFilter === 'this_month') {
      const lastDay = new Date(y, m, 0, 12, 0, 0).getDate();
      for (let day = 1; day <= lastDay; day++) {
        const dt = new Date(y, m - 1, day, 12, 0, 0);
        checkDates.push({ dateStr: formatLocalISO(dt), weekday: dt.getDay() });
      }
    }

    return filteredEvents.filter((evt) =>
      checkDates.some(({ dateStr, weekday }) => isEventOnDate(evt, dateStr, weekday))
    );
  }, [filteredEvents, rangeFilter]);

  const workingHoursEvents = useMemo(
    () => rangedEvents.filter((evt) => evt.category === 'WORKING_HOURS'),
    [rangedEvents]
  );

  const academicEvents = useMemo(
    () => rangedEvents.filter((evt) => evt.category !== 'WORKING_HOURS'),
    [rangedEvents]
  );

  const isWorkingHoursOnly = selectedCategory === 'WORKING_HOURS';
  const isAcademicEventsOnly = selectedCategory === 'ACADEMIC_EVENT';
  const isAllOrAgenda = !isWorkingHoursOnly && !isAcademicEventsOnly;

  const renderEventRow = (evt: CalendarEvent) => {
    const style = getEventColors(evt, activeTenantId);
    const isAllDay = evt.isFullDay || !evt.startTime || !evt.endTime;

    return (
      <div
        key={evt.id}
        onClick={() => onOpenEventDetail(evt)}
        className="p-3 @sm:p-3.5 rounded-2xl border-0 theme-bg-tile hover:theme-bg-elevated/80 transition-all duration-150 cursor-pointer flex items-start justify-between gap-3 @sm:gap-4 shadow-2xs"
      >
        <div className="flex items-start gap-2.5 @sm:gap-3 min-w-0 flex-1">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${style.dot}`} />
          <div className="min-w-0 flex-1 space-y-0.5">
            <h4 className="text-xs @sm:text-sm font-bold theme-text-primary leading-snug truncate">
              {resolveLocalizedEventTitle(evt, t, language)}
            </h4>
            {evt.description && (
              <p className="text-[11px] @sm:text-xs theme-text-secondary line-clamp-2 leading-relaxed">
                {evt.description}
              </p>
            )}
          </div>
        </div>

        {!isAllDay && (
          <div className="text-end shrink-0 pt-0.5">
            <div className={`font-mono font-bold text-[11px] @sm:text-xs whitespace-nowrap ${style.text}`}>
              {formatTime12(evt.startTime)} – {formatTime12(evt.endTime)}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`@container ${embeddedSurface ? 'p-0 pb-4' : 'p-3 @sm:p-4 pb-5 @sm:pb-6'} space-y-5`}>
      {/* Quick Range Segmented Switch Filter */}
      <div className="flex items-center justify-start overflow-x-auto scrollbar-none pb-0.5">
        <SegmentedSwitch<AgendaRangeFilter>
          options={rangeOptions}
          value={rangeFilter}
          onChange={setRangeFilter}
          size="sm"
          ariaLabel={t('agendaRangeFilterLabel', 'Filter agenda by date range')}
        />
      </div>

      {rangedEvents.length === 0 ? (
        <EmptyState
          variant={embeddedSurface ? 'flat' : 'minimal'}
          size="md"
          icon={selectedCategory === 'WORKING_HOURS' ? ClockIcon : CalendarIcon}
          iconVariant="accent"
          title={
            selectedCategory === 'WORKING_HOURS'
              ? t('noWorkingHoursFound', 'No working hours or shifts scheduled yet.')
              : selectedCategory === 'ACADEMIC_EVENT'
              ? t('noAcademicEventsFound', 'No academic events or milestones yet.')
              : t('noEventsOrWorkingHours', 'Your agenda is completely clear.')
          }
          description={
            selectedCategory === 'WORKING_HOURS'
              ? t('noWorkingHoursEmptyDesc', 'Define your institution operational shifts, lecture sessions, or staff working hours to see them on the calendar.')
              : selectedCategory === 'ACADEMIC_EVENT'
              ? t('noAcademicEventsEmptyDesc', 'Add holidays, examinations, seminars, or important institutional milestones for your campus.')
              : t('noAgendaEmptyDesc', 'Create working hours or add academic events to organize your institutional schedule.')
          }
          actions={
            !readOnly
              ? [
                  ...(selectedCategory !== 'ACADEMIC_EVENT' && canAddWorkingHours && onOpenAddShift
                    ? [
                        {
                          label: t('addWorkingHours', 'Add Working Hours'),
                          icon: PlusIcon,
                          variant: selectedCategory === 'WORKING_HOURS' ? 'primary' : 'soft',
                          onClick: onOpenAddShift,
                        },
                      ]
                    : []),
                  ...(selectedCategory !== 'WORKING_HOURS' && canAddEvents && onOpenAddEvent
                    ? [
                        {
                          label: t('addAcademicEvent', 'Add Academic Event'),
                          icon: selectedCategory === 'ACADEMIC_EVENT' ? PlusIcon : CalendarIcon,
                          variant: selectedCategory === 'ACADEMIC_EVENT' ? 'primary' : 'soft',
                          onClick: onOpenAddEvent,
                        },
                      ]
                    : []),
                ]
              : undefined
          }
        />
      ) : isWorkingHoursOnly ? (
        /* Working Hours Only View */
        <div className="space-y-2.5 @sm:space-y-3">
          <div className="flex items-center justify-between px-1 pb-1">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                <ClockIcon className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                  {t('workingHoursTitle', 'Working Hours & Shifts')}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold theme-bg-tile theme-text-secondary shadow-2xs">
                  {formatNumber(workingHoursEvents.length)}
                </span>
              </div>
            </div>
          </div>
          {workingHoursEvents.map(renderEventRow)}
        </div>
      ) : isAcademicEventsOnly ? (
        /* Academic Events Only View */
        <div className="space-y-2.5 @sm:space-y-3">
          <div className="flex items-center justify-between px-1 pb-1">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                <CalendarIcon className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                  {t('academicEventsTitle', 'Academic Events & Milestones')}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold theme-bg-tile theme-text-secondary shadow-2xs">
                  {formatNumber(academicEvents.length)}
                </span>
              </div>
            </div>
          </div>
          {academicEvents.map(renderEventRow)}
        </div>
      ) : (
        /* Agenda View: Separated into Working Hours & Academic Events Sub-Headers */
        <div className="space-y-6">
          {/* 1. Working Hours Section */}
          <div className="space-y-2.5 @sm:space-y-3">
            <div className="flex items-center justify-between px-1 pb-1">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                  <ClockIcon className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                    {t('workingHoursTitle', 'Working Hours & Shifts')}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold theme-bg-tile theme-text-secondary shadow-2xs">
                    {formatNumber(workingHoursEvents.length)}
                  </span>
                </div>
              </div>
            </div>

            {workingHoursEvents.length === 0 ? (
              <EmptyState
                variant="flat"
                size="compact"
                icon={ClockIcon}
                iconVariant="muted"
                title={t('noWorkingHoursFound', 'No working hours or shifts scheduled yet.')}
                description={t('noWorkingHoursEmptyDesc', 'Define your institution operational shifts, lecture sessions, or staff working hours to see them on the calendar.')}
                action={
                  !readOnly && canAddWorkingHours && onOpenAddShift
                    ? { label: t('addWorkingHours', 'Add Working Hours'), icon: PlusIcon, variant: 'soft', onClick: onOpenAddShift }
                    : undefined
                }
              />
            ) : (
              workingHoursEvents.map(renderEventRow)
            )}
          </div>

          {/* 2. Academic Events Section */}
          <div className="space-y-2.5 @sm:space-y-3">
            <div className="flex items-center justify-between px-1 pb-1">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                  <CalendarIcon className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                    {t('academicEventsTitle', 'Academic Events & Milestones')}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold theme-bg-tile theme-text-secondary shadow-2xs">
                    {formatNumber(academicEvents.length)}
                  </span>
                </div>
              </div>
            </div>

            {academicEvents.length === 0 ? (
              <EmptyState
                variant="flat"
                size="compact"
                icon={CalendarIcon}
                iconVariant="muted"
                title={t('noAcademicEventsFound', 'No academic events or milestones yet.')}
                description={t('noAcademicEventsEmptyDesc', 'Add holidays, examinations, seminars, or important institutional milestones for your campus.')}
                action={
                  !readOnly && canAddEvents && onOpenAddEvent
                    ? { label: t('addAcademicEvent', 'Add Academic Event'), icon: PlusIcon, variant: 'soft', onClick: onOpenAddEvent }
                    : undefined
                }
              />
            ) : (
              academicEvents.map(renderEventRow)
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default React.memo(CalendarAgendaListView);
