import React from 'react';
import type { CalendarEvent } from '../../../types';
import { formatTime12, getEventColors, resolveLocalizedEventTitle } from '../utils/calendarUtils';
import { useCalendarTranslation } from '../../../locales';

interface TimelineEventCardProps {
  event: CalendarEvent;
  idx: number;
  totalEvents: number;
  selectedDateStr: string;
  activeTenantId?: string;
  onOpenEventDetail: (evt: CalendarEvent, dateStr?: string) => void;
}

export const TimelineEventCard: React.FC<TimelineEventCardProps> = ({
  event: evt,
  idx,
  totalEvents,
  selectedDateStr,
  activeTenantId,
  onOpenEventDetail,
}) => {
  const { t, language } = useCalendarTranslation();
  const style = getEventColors(evt, activeTenantId);
  const isAllDay = evt.isFullDay || !evt.startTime || !evt.endTime;
  const timeText = isAllDay ? t('allDay', 'All Day') : formatTime12(evt.startTime);

  return (
    <div className="flex items-start gap-2 @sm:gap-3 group min-w-0">
      {/* Left Time Column */}
      <div className="flex flex-col items-end w-10 @sm:w-12 @md:w-16 shrink-0 pt-2.5">
        <span className={`text-[10px] @sm:text-xs font-mono font-bold ${style.text} text-right leading-tight`}>
          {timeText}
        </span>
        {!isAllDay && evt.endTime && (
          <span className="text-[9px] @sm:text-[10px] font-mono theme-text-secondary opacity-70 mt-0.5 text-right leading-tight">
            {formatTime12(evt.endTime)}
          </span>
        )}
      </div>

      {/* Timeline Spine Line & Event Color Dot Indicator */}
      <div className="flex flex-col items-center self-stretch shrink-0 relative pt-3.5">
        <div className={`w-2.5 h-2.5 rounded-full ${style.dot} group-hover:scale-125 transition-transform z-10`} />
        {idx < totalEvents - 1 && (
          <div className="w-px flex-1 bg-current opacity-15 mt-1.5" />
        )}
      </div>

      {/* Clean Minimal Event Card: Subject + Description (Time & Color Dot live on Timeline Spine; Full details in Detail Drawer) */}
      <div
        onClick={() => onOpenEventDetail(evt, selectedDateStr)}
        className="flex-1 min-w-0 p-3 @sm:p-3.5 rounded-2xl border-0 theme-bg-tile hover:theme-bg-elevated/80 transition-all duration-150 cursor-pointer shadow-2xs"
      >
        <div className="min-w-0 space-y-0.5">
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
    </div>
  );
};

export default React.memo(TimelineEventCard);
