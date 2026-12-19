import React, { useCallback, useRef, useState } from 'react';
import { CalendarIcon, TimerIcon } from '@/components/ui/Icons';
import EmptyState from '@/components/ui/EmptyState';
import { DrawerContainer } from '@/components/layout';
import { masterCalendarStore, isEventImpactedForModule } from '@/utils/localStore';
import { weeklyHolidaysStore, WEEKDAY_OPTIONS } from '@/stores/calendar';
import {
  pushCalendarEventToServer,
  syncCalendarDeleteToServer,
} from '@/utils/sync/calendarSync';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useToast } from '@/context/ToastContext';
import { useCalendarTranslation } from '../locales';
import TimeScheduleDetailDrawer from '../components/TimeScheduleDetailDrawer';
import TimeScheduleDrawerForm from '../components/TimeScheduleDrawerForm';
import type { CalendarEvent } from '../types';

function resolveEventsForDate(
  tenantId: string | null | undefined,
  dateStr: string,
  fallbackEvent?: CalendarEvent | null,
  moduleType = 'ALL',
  matchedDayHeader?: any
): CalendarEvent[] {
  const safeFallback =
    fallbackEvent && isEventImpactedForModule(fallbackEvent, moduleType) ? fallbackEvent : null;
  if (!dateStr) return safeFallback ? [safeFallback] : [];

  const parts = String(dateStr).split('-').map(Number);
  const dObj =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0)
      : new Date(dateStr);
  const weekdayNum = isNaN(dObj.getDay()) ? 0 : dObj.getDay();

  const stored = masterCalendarStore.getEvents(tenantId) || [];
  const matched = stored.filter((evt: any) => {
    if (!isEventImpactedForModule(evt, moduleType)) return false;
    if (Array.isArray(evt.exceptions) && evt.exceptions.includes(dateStr)) return false;
    if (evt.startDate === dateStr && (!evt.endDate || evt.endDate === dateStr)) return true;
    if (evt.startDate && evt.endDate && dateStr >= evt.startDate && dateStr <= evt.endDate) return true;
    if (evt.repeats && Array.isArray(evt.repeatDays) && evt.repeatDays.includes(weekdayNum)) {
      if (!evt.startDate || dateStr >= evt.startDate) {
        if (evt.until === 'DATE' && evt.untilDate && dateStr > evt.untilDate) return false;
        return true;
      }
    }
    return false;
  });

  if (matched.length > 0) {
    return [...matched].sort((a: any, b: any) => {
      const rankA =
        a.priorityRank !== undefined && a.priorityRank !== null
          ? Number(a.priorityRank)
          : a.rank !== undefined
          ? Number(a.rank)
          : 999;
      const rankB =
        b.priorityRank !== undefined && b.priorityRank !== null
          ? Number(b.priorityRank)
          : b.rank !== undefined
          ? Number(b.rank)
          : 999;
      return rankA - rankB;
    });
  }

  if (safeFallback) return [safeFallback];

  // Fallback for Weekly Holidays synced via AttendancePolicySetting before local calendar cache refreshes
  const weekdayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const weeklyCfg = weeklyHolidaysStore.getHolidays(tenantId);
  const isPolicyWeekend = Boolean(
    matchedDayHeader?.is_weekend ||
      (weeklyCfg.affectsAttendance &&
        weeklyHolidaysStore.isWeekendDay(tenantId, weekdayNames[weekdayNum]))
  );

  if (isPolicyWeekend && moduleType !== 'RESIDENTIAL') {
    const dayLabels = (weeklyCfg.weekendDays || [weekdayNames[weekdayNum]])
      .map((code) => WEEKDAY_OPTIONS.find((w) => w.code === code)?.label || code)
      .join(', ');
    return [
      {
        id: `weekly_holidays_sync_${tenantId || 'default'}`,
        title: matchedDayHeader?.holiday_title && matchedDayHeader.holiday_title !== 'Weekend'
          ? matchedDayHeader.holiday_title
          : `Weekly Holiday (${dayLabels})`,
        category: 'HOLIDAY',
        color: 'radicchio',
        audience: 'ALL',
        startDate: `${dObj.getFullYear()}-01-01`,
        isFullDay: true,
        repeats: true,
        frequency: 'WEEKLY',
        repeatDays: [weekdayNum],
        until: 'ONGOING',
        priorityRank: 2,
        impacts: ['ALL'],
        description: `Official recurring weekly holiday on ${dayLabels} with automatic attendance excuse.`,
        isWeeklyHolidayEvent: true,
        auto_excuse: true,
      } as CalendarEvent,
    ];
  }

  return [];
}

interface MatchedDateScheduleContentProps {
  events: CalendarEvent[];
  dateStr: string;
  initialEventId?: string | null;
  readOnly: boolean;
  onSelectEvent?: (evt: CalendarEvent) => void;
  onEdit: (evt: CalendarEvent) => void;
  onDelete: (deleteInfo: any, targetEvt: CalendarEvent) => void;
  onClose: () => void;
}

function MatchedDateScheduleContent({
  events,
  dateStr,
  initialEventId,
  readOnly,
  onSelectEvent,
  onEdit,
  onDelete,
  onClose,
}: MatchedDateScheduleContentProps) {
  const initialIndex = initialEventId
    ? Math.max(
        0,
        events.findIndex((e) => String(e.id) === String(initialEventId))
      )
    : 0;
  const [selectedIdx, setSelectedIdx] = useState(initialIndex);
  const activeEvent =
    (initialEventId && events.find((e) => String(e.id) === String(initialEventId))) ||
    events[selectedIdx] ||
    events[0];
  if (!activeEvent) return null;

  if (events.length === 1) {
    return (
      <TimeScheduleDetailDrawer
        key={`att-detail-${activeEvent.id}-${dateStr}`}
        event={activeEvent}
        currentDate={dateStr}
        initialDate={dateStr}
        readOnly={readOnly}
        onEdit={readOnly ? undefined : () => onEdit(activeEvent)}
        onDelete={readOnly ? undefined : (info) => onDelete(info, activeEvent)}
        onClose={onClose}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 flex-wrap">
        {events.map((evt, idx) => {
          const isActive = String(evt.id) === String(activeEvent.id);
          return (
            <button
              key={evt.id || idx}
              type="button"
              onClick={() => {
                setSelectedIdx(idx);
                onSelectEvent?.(evt);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border-0 ${
                isActive
                  ? 'theme-bg-accent theme-accent-text shadow-xs'
                  : 'theme-bg-surface theme-text-secondary hover:theme-text-primary'
              }`}
            >
              {evt.title}
            </button>
          );
        })}
      </div>

      <TimeScheduleDetailDrawer
        key={`att-detail-${activeEvent.id}-${dateStr}`}
        event={activeEvent}
        currentDate={dateStr}
        initialDate={dateStr}
        readOnly={readOnly}
        onEdit={readOnly ? undefined : () => onEdit(activeEvent)}
        onDelete={readOnly ? undefined : (info) => onDelete(info, activeEvent)}
        onClose={onClose}
      />
    </div>
  );
}

export interface UseAttendanceDateScheduleDrawerParams {
  activeTenantId?: string | null;
  daysHeader?: any[];
  isAdmin?: boolean;
  defaultCategory?: 'WORKING_HOURS' | 'ACADEMIC_EVENT';
  moduleType?: string;
  defaultImpacts?: string[];
  onCalendarUpdated?: () => void;
}

/**
 * Shared URL-synced drawer hook for Attendance date-header clicks:
 * opens Calendar & Events' own Working Hours Details / Academic Event Details drawer
 * with `?drawer=schedule&mode=...&date=...&eventId=...` URL persistence across refreshes.
 */
export function useAttendanceDateScheduleDrawer({
  activeTenantId,
  daysHeader = [],
  isAdmin = true,
  defaultCategory = 'ACADEMIC_EVENT',
  moduleType = 'ALL',
  defaultImpacts,
  onCalendarUpdated,
}: UseAttendanceDateScheduleDrawerParams) {
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { showToast } = useToast() as any;
  const { t } = useCalendarTranslation();
  const daysHeaderRef = useRef<any[]>(daysHeader);
  daysHeaderRef.current = daysHeader;
  const onCalendarUpdatedRef = useRef<(() => void) | undefined>(onCalendarUpdated);
  onCalendarUpdatedRef.current = onCalendarUpdated;

  useDrawerRegistration(
    'schedule',
    (params: any) => {
      const mode = params.get('mode') || 'detail';
      const dateStr = params.get('date') || new Date().toISOString().split('T')[0];
      const eventId = params.get('eventId');
      const paramCategory = params.get('category');

      const matchedDay = (daysHeaderRef.current || []).find((d: any) => d?.date === dateStr);
      const dayEvents = resolveEventsForDate(
        activeTenantId,
        dateStr,
        matchedDay?.calendar_event,
        moduleType,
        matchedDay
      );

      const storedAll = masterCalendarStore.getEvents(activeTenantId) || [];
      const eventById = eventId
        ? dayEvents.find((e) => String(e.id) === String(eventId)) ||
          storedAll.find((e) => String(e.id) === String(eventId)) ||
          null
        : null;

      if (mode === 'detail') {
        const eventsToShow =
          dayEvents.length > 0 ? dayEvents : eventById ? [eventById as CalendarEvent] : [];

        if (eventsToShow.length === 0) {
          const isWorkingHoursEmpty = (paramCategory || defaultCategory) === 'WORKING_HOURS';
          return {
            title: isWorkingHoursEmpty
              ? t('workingHoursDetails', 'Working Hours Details')
              : t('academicEventDetails', 'Academic Event Details'),
            subtitle: dateStr,
            category: t('scheduleDetails', 'Schedule & Calendar'),
            icon: isWorkingHoursEmpty ? TimerIcon : CalendarIcon,
            size: 'md' as const,
            content: (
              <DrawerContainer padding="none" spacing="normal">
                <div className="pt-2 pb-6 @container">
                  <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
                    <EmptyState
                      variant="minimal"
                      size="md"
                      icon={isWorkingHoursEmpty ? TimerIcon : CalendarIcon}
                      iconVariant="accent"
                      title={t('noAttendanceEventsTitle', 'No Attendance-Related Events')}
                      description={t(
                        'noAttendanceEventsSubtitle',
                        'There are no attendance-related schedules or events for this date.'
                      )}
                    />
                  </div>
                </div>
              </DrawerContainer>
            ),
          };
        }

        const primaryEvent = eventById || eventsToShow[0];
        const isWorkingHours = primaryEvent?.category === 'WORKING_HOURS';

        return {
          title: isWorkingHours
            ? t('workingHoursDetails', 'Working Hours Details')
            : t('academicEventDetails', 'Academic Event Details'),
          subtitle: dateStr,
          category: t('scheduleDetails', 'Schedule & Calendar'),
          icon: CalendarIcon,
          size: 'md' as const,
          content: (
            <MatchedDateScheduleContent
              events={eventsToShow}
              dateStr={dateStr}
              initialEventId={eventId}
              readOnly={!isAdmin}
              onSelectEvent={(evt) => {
                openDrawer('schedule', {
                  mode: 'detail',
                  date: dateStr,
                  eventId: evt.id,
                  category: evt.category || defaultCategory,
                });
              }}
              onEdit={(evt) => {
                openDrawer('schedule', {
                  mode: 'edit',
                  date: dateStr,
                  eventId: evt.id,
                  category: evt.category || defaultCategory,
                });
              }}
              onDelete={(deleteInfo, targetEvt) => {
                const id =
                  typeof deleteInfo === 'object' ? deleteInfo?.id : deleteInfo || targetEvt.id;
                const opts = typeof deleteInfo === 'object' ? deleteInfo : {};
                masterCalendarStore.deleteEvent(activeTenantId, id, opts);
                showToast(t('deleteSuccess', 'Schedule removed successfully.'), 'info');
                closeDrawer();
                onCalendarUpdated?.();
                void syncCalendarDeleteToServer(activeTenantId, id, opts);
              }}
              onClose={closeDrawer}
            />
          ),
        };
      }

      const targetCategory = eventById?.category || paramCategory || defaultCategory;
      const isWorkingHours = targetCategory === 'WORKING_HOURS';
      const eventToEdit = mode === 'edit' ? eventById : null;

      return {
        title: eventToEdit
          ? isWorkingHours
            ? t('editWorkingHours', 'Edit Working Hours')
            : t('editAcademicEvent', 'Edit Academic Event')
          : isWorkingHours
          ? t('addWorkingHours', 'Add Working Hours')
          : t('addAcademicEvent', 'Add Academic Event'),
        subtitle: dateStr,
        category: isWorkingHours
          ? t('workingHours', 'Working Hours')
          : t('academicEvents', 'Academic Events'),
        icon: CalendarIcon,
        size: 'md' as const,
        content: (
          <TimeScheduleDrawerForm
            key={`att-cal-form-${mode}-${eventToEdit?.id || 'new'}-${dateStr}-${targetCategory}`}
            event={eventToEdit}
            initialDate={dateStr}
            defaultCategory={targetCategory}
            defaultImpacts={defaultImpacts}
            onSave={(savedData: any) => {
              let savedRecord: any = null;
              if (savedData?.id) {
                savedRecord = masterCalendarStore.updateEvent(activeTenantId, savedData.id, savedData);
                showToast(t('saveSuccess', 'Schedule updated successfully!'), 'success');
              } else {
                savedRecord = masterCalendarStore.addEvent(activeTenantId, savedData);
                showToast(
                  t('createSuccess', 'New schedule / event created successfully!'),
                  'success'
                );
              }
              closeDrawer();
              onCalendarUpdatedRef.current?.();
              void pushCalendarEventToServer(activeTenantId, savedRecord);
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [
      activeTenantId,
      isAdmin,
      defaultCategory,
      moduleType,
      defaultImpacts,
      openDrawer,
      closeDrawer,
      showToast,
      t,
    ]
  );

  const openDateScheduleDetail = useCallback(
    (dateStr: string) => {
      if (!dateStr) return;
      const matchedDay = (daysHeaderRef.current || []).find((d: any) => d?.date === dateStr);
      const matchedEvents = resolveEventsForDate(
        activeTenantId,
        dateStr,
        matchedDay?.calendar_event,
        moduleType
      );

      const primaryEvent = matchedEvents[0] || null;
      openDrawer('schedule', {
        mode: 'detail',
        date: dateStr,
        ...(primaryEvent ? { eventId: primaryEvent.id } : {}),
        category: primaryEvent?.category || defaultCategory,
      });
    },
    [activeTenantId, defaultCategory, moduleType, openDrawer]
  );

  return { openDateScheduleDetail };
}
