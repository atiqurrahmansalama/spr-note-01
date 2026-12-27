import React, { useState, useMemo } from 'react';
import {
  CalendarIcon,
  TimerIcon,
  ClockIcon,
  ChevronIcon,
  EditIcon,
  TrashIcon,
} from '../../../../components/ui/Icons';
import CustomSelect from '../../../../components/ui/CustomSelect';
import CustomButton from '../../../../components/ui/CustomButton';
import { getEventColors, getEventDisplayType } from './MasterTimeCalendar';
import { DEFAULT_SYSTEM_IMPACT_SCOPES } from '../../../../utils/localStore';
import { useTenant } from '../../../../context/TenantContext';
import { DrawerContainer } from '../../../../components/layout';
import { useCalendarTranslation } from '../locales';
import type { CalendarEvent } from '../types';

function formatTime12(timeStr?: string): string {
  if (!timeStr) return '';
  const parts = String(timeStr).split(':');
  let h = parseInt(parts[0], 10);
  const m = String(parts[1] || '00').padStart(2, '0');
  if (isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m}${ampm}`;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface TimeScheduleDetailDrawerProps {
  event: CalendarEvent;
  currentDate?: string;
  initialDate?: string;
  onEdit?: () => void;
  onDelete?: (deleteInfo: any) => void;
  onClose?: () => void;
  readOnly?: boolean;
}

export const TimeScheduleDetailDrawer: React.FC<TimeScheduleDetailDrawerProps> = ({
  event,
  currentDate,
  initialDate,
  onEdit,
  onDelete,
  onClose,
  readOnly = false,
}) => {
  const { activeTenantId, isAdmin } = useTenant() as any;
  const { t, formatDate } = useCalendarTranslation();
  const rawStartDate = event?.startDate || (event as any)?.start_date || '';
  const rawEndDate = event?.untilDate || (event as any)?.until_date || event?.endDate || (event as any)?.end_date || '';
  const isMultiDayRange = Boolean(!event?.repeats && rawStartDate && rawEndDate && rawEndDate !== rawStartDate);
  const effectiveDate = isMultiDayRange
    ? rawStartDate
    : currentDate || initialDate || rawStartDate || new Date().toISOString().split('T')[0];

  const [showMoreDetails, setShowMoreDetails] = useState<boolean>(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState<boolean>(false);
  const [deleteScope, setDeleteScope] = useState<string>('THIS_EVENT');

  const deleteScopeOptions = useMemo(() => [
    {
      value: 'THIS_EVENT',
      label: `This day only (${effectiveDate})`,
      description: 'Delete only this specific day occurrence. Past and future schedules will remain intact.',
    },
    {
      value: 'THIS_AND_FOLLOWING',
      label: 'This and following days',
      description: `Delete from ${effectiveDate} onwards. Preserves all past attendance and logs.`,
    },
    {
      value: 'ALL_EVENTS',
      label: 'All days in series',
      description: 'Delete the entire recurring schedule series completely.',
    },
  ], [effectiveDate]);

  if (!event) return null;

  const style = getEventColors(event, activeTenantId);
  const isWorkingHours = event.category === 'WORKING_HOURS';
  const isAllDay = event.isFullDay || !event.startTime || !event.endTime;
  const isRecurringOrMultiDay = Boolean(
    event.repeats || (event.endDate && event.endDate !== event.startDate)
  );
  const formattedEffectiveDate = effectiveDate
    ? formatDate(effectiveDate, { year: 'numeric', month: 'short', day: 'numeric' }) || effectiveDate
    : '';
  const formattedEndDate = rawEndDate
    ? formatDate(rawEndDate, { year: 'numeric', month: 'short', day: 'numeric' }) || rawEndDate
    : '';
  const displayDate =
    isMultiDayRange && formattedEndDate && rawEndDate !== effectiveDate
      ? `${formattedEffectiveDate} – ${formattedEndDate}`
      : formattedEffectiveDate;
  const displayTime = isAllDay
    ? t('fullDay', 'Full Day')
    : `${formatTime12(event.startTime)} – ${formatTime12(event.endTime)}`;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-4 pt-2 pb-6 @container">
        {/* Primary Header & Summary (Plain inline Date/Time + Active Days, zero boxed cards) */}
        <div className="p-4 @[440px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3.5">
          <div className="flex items-start gap-3.5">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${style.bg} border-0 shadow-xs`}>
              {isWorkingHours ? (
                <TimerIcon className={`w-5 h-5 ${style.text}`} />
              ) : (
                <CalendarIcon className={`w-5 h-5 ${style.text}`} />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold theme-text-primary leading-snug break-words">
                  {event.title}
                </h3>
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: style.hex }}
                />
              </div>

              {/* Line 2: Date & Session Timing as clean inline text */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs theme-text-secondary">
                <span className="inline-flex items-center gap-1.5 font-medium theme-text-primary">
                  <CalendarIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                  <span>{displayDate || t('notSpecified', 'Not Specified')}</span>
                </span>
                <span className="opacity-40 select-none">•</span>
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold theme-text-primary">
                  <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                  <span>{displayTime}</span>
                </span>
              </div>
            </div>
          </div>

          {event.description && (
            <p className="text-xs theme-text-secondary leading-relaxed break-words pt-0.5">
              {event.description}
            </p>
          )}

          {/* Active Days brought directly into main header summary */}
          {event.repeats && Array.isArray(event.repeatDays) && event.repeatDays.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs pt-0.5">
              <span className="theme-text-secondary font-medium shrink-0">
                {t('activeDays', 'Active Days')}:
              </span>
              <span className="font-semibold theme-accent">
                {event.repeatDays
                  .map((d: number) => {
                    const keys = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
                    return t(`weekday_${keys[d]}`, WEEKDAY_NAMES[d] || `Day ${d}`);
                  })
                  .join(', ')}
              </span>
            </div>
          )}
        </div>

        {/* Plain Text More / Hide Details Toggle (Zero background card) */}
        <div className="px-1">
          <button
            type="button"
            onClick={() => setShowMoreDetails((prev) => !prev)}
            aria-expanded={showMoreDetails}
            className="inline-flex items-center gap-1.5 text-xs font-semibold theme-accent hover:opacity-80 transition cursor-pointer select-none border-0 bg-transparent p-0"
          >
            <span>
              {showMoreDetails
                ? t('hideDetails', 'Hide Details')
                : t('moreDetails', 'More Details')}
            </span>
            <ChevronIcon
              isOpen={showMoreDetails}
              className="w-3.5 h-3.5 shrink-0 transition-transform"
            />
          </button>

          {/* Expandable Extended Schedule Metadata (Clean plain text rows, zero bg cards) */}
          {showMoreDetails && (
            <div className="mt-3 space-y-2 text-xs animate-fade-in">
              <div className="flex items-baseline justify-between gap-4">
                <span className="theme-text-secondary font-medium shrink-0">
                  {t('eventTypeLabel', 'Event Type')}
                </span>
                <span className="font-semibold theme-text-primary text-end">
                  {getEventDisplayType(event, activeTenantId)}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-4">
                <span className="theme-text-secondary font-medium shrink-0">
                  {t('audience', 'Audience')}
                </span>
                <span className="font-semibold theme-text-primary text-end break-words">
                  {Array.isArray(event.audience) ? event.audience.join(', ') : event.audience || 'ALL'}
                </span>
              </div>

              {isAdmin && Array.isArray(event.impacts) && event.impacts.length > 0 && (
                <div className="flex items-baseline justify-between gap-4">
                  <span className="theme-text-secondary font-medium shrink-0">
                    {t('impacts', 'System Impacts')}
                  </span>
                  <span className="font-semibold theme-text-primary text-end break-words">
                    {event.impacts
                      .map((impactId: string) => {
                        if (String(impactId).toUpperCase() === 'ALL') {
                          return t('allIntegrations', 'All Attendance');
                        }
                        const matched = DEFAULT_SYSTEM_IMPACT_SCOPES.find(
                          (i) => i.id === impactId || i.code === impactId
                        );
                        if (matched?.id) {
                          return t(`impact_${matched.id}`, matched.name || matched.badge || impactId);
                        }
                        return t(`impact_${impactId}`, impactId);
                      })
                      .join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline Delete Confirmation Block with CustomSelect Scope */}
        {!readOnly && isConfirmingDelete ? (
          <div className="p-4 rounded-3xl bg-rose-500/10 dark:bg-rose-950/30 border-0 space-y-3.5 animate-fade-in shadow-xs">
            <div className="flex items-center gap-2">
              <TrashIcon className="w-4 h-4 theme-danger shrink-0" />
              <h4 className="text-xs font-bold theme-text-primary">
                {t('confirmDeletion', 'Confirm Schedule Deletion')}
              </h4>
            </div>

            {isRecurringOrMultiDay ? (
              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-semibold theme-text-secondary">
                  {t('applyDeletionTo', 'Apply Deletion To')}
                </label>
                <CustomSelect
                  value={deleteScope}
                  onChange={(val: any) => setDeleteScope(String(val))}
                  options={deleteScopeOptions}
                  placeholder={t('applyDeletionTo', 'Select delete scope...')}
                  showDescription={true}
                  direction="up"
                />
              </div>
            ) : (
              <p className="text-xs theme-text-secondary leading-relaxed">
                {t('confirmDeleteSingle', 'Are you sure you want to permanently delete this item?')} ({event.title})
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-0">
              <CustomButton
                type="button"
                variant="surface"
                size="sm"
                onClick={() => setIsConfirmingDelete(false)}
              >
                {t('cancel', 'Cancel')}
              </CustomButton>
              <CustomButton
                type="button"
                variant="danger-solid"
                size="sm"
                icon={TrashIcon}
                onClick={() => {
                  if (onDelete) {
                    onDelete({
                      id: event.id,
                      deleteScope: isRecurringOrMultiDay ? deleteScope : 'ALL_EVENTS',
                      targetDate: effectiveDate,
                    });
                  }
                }}
              >
                {t('confirmDeleteBtn', 'Confirm Delete')}
              </CustomButton>
            </div>
          </div>
        ) : (
          /* Action Buttons (Read-Only shows only Close button) */
          <div className={`pt-2 border-0 flex items-center ${readOnly || (!onEdit && !onDelete) ? 'justify-end' : 'justify-between'} gap-2.5 flex-wrap`}>
            {!readOnly && onDelete && (
              <CustomButton
                type="button"
                variant="danger"
                size="md"
                icon={TrashIcon}
                onClick={() => setIsConfirmingDelete(true)}
              >
                {t('deleteBtn', 'Delete')}
              </CustomButton>
            )}

            <div className="flex items-center gap-2 ml-auto">
              {!readOnly && onEdit && (
                <CustomButton
                  type="button"
                  variant="primary"
                  size="md"
                  icon={EditIcon}
                  onClick={onEdit}
                >
                  {t('editScheduleBtn', 'Edit Schedule')}
                </CustomButton>
              )}
            </div>
          </div>
        )}
      </div>
    </DrawerContainer>
  );
};

export default TimeScheduleDetailDrawer;

