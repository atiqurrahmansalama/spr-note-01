import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CalendarIcon,
  ClockIcon,
  SearchIcon,
  ChevronIcon,
  TagIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import {
  calendarWorkingSchedulesStore,
  calendarWorkingScheduleKindsStore,
  calendarEventTypesStore,
  calendarEventKindsStore,
  attendanceEventRestrictionsStore,
} from '@/utils/localStore';
import {
  getEventColors,
  getEventDisplayType,
  type CalendarEvent,
} from '@/modules/academy/calendar-events';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import './locales';

export interface ClassAttendanceOffEventsPanelProps {
  activeTenantId?: string | null;
}

interface ConfigurableTypeRule {
  code: string;
  label: string;
  colorHex: string;
  itemCount: number;
  groupKey: 'WORKING_HOURS' | 'EVENT_TYPES';
}

interface ConfigurableOffItem {
  id: string;
  code?: string;
  name: string;
  description?: string;
  groupKey: 'WORKING_HOURS' | 'EVENT_TYPES';
  parentTypeCode: string;
  typeLabelOverride?: string;
  isActive: boolean;
  syntheticEvent: CalendarEvent & {
    workingScheduleId?: string;
    workingScheduleType?: string;
    eventTypeId?: string;
    code?: string;
  };
}

/**
 * Class Attendance Off Events Control Panel
 * Separately renders configurable Types (auto-inherited by all items under that Type)
 * alongside individual Working Schedules and Calendar Events from Institution Settings.
 */
export default function ClassAttendanceOffEventsPanel({
  activeTenantId: propTenantId,
}: ClassAttendanceOffEventsPanelProps): React.JSX.Element {
  const { activeTenantId: contextTenantId } = useTenant();
  const activeTenantId = propTenantId !== undefined ? propTenantId : contextTenantId;
  const { showToast } = useToast() as any;
  const { t, formatNumber } = useTranslation('classAttendanceOffEvents');

  const [workingSchedules, setWorkingSchedules] = useState<any[]>(() =>
    calendarWorkingSchedulesStore.getSchedules(activeTenantId) || []
  );
  const [scheduleKinds, setScheduleKinds] = useState<any[]>(() =>
    calendarWorkingScheduleKindsStore.getKinds(activeTenantId) || []
  );
  const [eventTypes, setEventTypes] = useState<any[]>(() =>
    calendarEventTypesStore.getEventTypes(activeTenantId) || []
  );
  const [eventKinds, setEventKinds] = useState<any[]>(() =>
    calendarEventKindsStore.getKinds(activeTenantId) || []
  );
  const [restrictions, setRestrictions] = useState<Record<string, any>>(() =>
    attendanceEventRestrictionsStore.getRestrictions(activeTenantId) || {}
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    WORKING_HOURS: true,
    EVENT_TYPES: true,
  });

  const reloadDynamicTaxonomies = useCallback(() => {
    setWorkingSchedules(calendarWorkingSchedulesStore.getSchedules(activeTenantId) || []);
    setScheduleKinds(calendarWorkingScheduleKindsStore.getKinds(activeTenantId) || []);
    setEventTypes(calendarEventTypesStore.getEventTypes(activeTenantId) || []);
    setEventKinds(calendarEventKindsStore.getKinds(activeTenantId) || []);
    setRestrictions(attendanceEventRestrictionsStore.getRestrictions(activeTenantId) || {});
  }, [activeTenantId]);

  useEffect(() => {
    reloadDynamicTaxonomies();

    const handleSchedulesUpdate = () =>
      setWorkingSchedules(calendarWorkingSchedulesStore.getSchedules(activeTenantId) || []);
    const handleScheduleKindsUpdate = () =>
      setScheduleKinds(calendarWorkingScheduleKindsStore.getKinds(activeTenantId) || []);
    const handleEventTypesUpdate = () =>
      setEventTypes(calendarEventTypesStore.getEventTypes(activeTenantId) || []);
    const handleEventKindsUpdate = () =>
      setEventKinds(calendarEventKindsStore.getKinds(activeTenantId) || []);
    const handleRestrictionsUpdate = () =>
      setRestrictions(attendanceEventRestrictionsStore.getRestrictions(activeTenantId) || {});

    window.addEventListener('spr_calendar_working_schedules_updated', handleSchedulesUpdate);
    window.addEventListener('spr_calendar_working_schedule_kinds_updated', handleScheduleKindsUpdate);
    window.addEventListener('spr_calendar_event_types_updated', handleEventTypesUpdate);
    window.addEventListener('spr_calendar_event_kinds_updated', handleEventKindsUpdate);
    window.addEventListener('spr_attendance_event_restrictions_updated', handleRestrictionsUpdate);
    window.addEventListener('spr_tenant_changed', reloadDynamicTaxonomies);

    return () => {
      window.removeEventListener('spr_calendar_working_schedules_updated', handleSchedulesUpdate);
      window.removeEventListener('spr_calendar_working_schedule_kinds_updated', handleScheduleKindsUpdate);
      window.removeEventListener('spr_calendar_event_types_updated', handleEventTypesUpdate);
      window.removeEventListener('spr_calendar_event_kinds_updated', handleEventKindsUpdate);
      window.removeEventListener('spr_attendance_event_restrictions_updated', handleRestrictionsUpdate);
      window.removeEventListener('spr_tenant_changed', reloadDynamicTaxonomies);
    };
  }, [activeTenantId, reloadDynamicTaxonomies]);

  // Normalize Working Types & Event Types
  const normalizedTypes = useMemo<ConfigurableTypeRule[]>(() => {
    const workingTypeRules: ConfigurableTypeRule[] = (scheduleKinds || []).map((k: any) => {
      const code = String(k.value || k.id || '').toUpperCase();
      const count = (workingSchedules || []).filter(
        (ws: any) => String(ws.type || '').toUpperCase() === code
      ).length;
      const colorStyle = getEventColors(
        {
          id: code,
          title: k.label || code,
          category: 'WORKING_HOURS',
          color: k.color,
          startDate: '',
        },
        activeTenantId
      );
      return {
        code,
        label: k.label || code,
        colorHex: colorStyle.hex,
        itemCount: count,
        groupKey: 'WORKING_HOURS',
      };
    });

    const eventTypeRules: ConfigurableTypeRule[] = (eventKinds || []).map((k: any) => {
      const code = String(k.value || k.id || '').toUpperCase();
      const count = (eventTypes || []).filter(
        (et: any) => String(et.type || '').toUpperCase() === code
      ).length;
      const colorStyle = getEventColors(
        {
          id: code,
          title: k.label || code,
          category: code,
          type: code,
          color: k.color,
          startDate: '',
        },
        activeTenantId
      );
      return {
        code,
        label: k.label || code,
        colorHex: colorStyle.hex,
        itemCount: count,
        groupKey: 'EVENT_TYPES',
      };
    });

    return [...workingTypeRules, ...eventTypeRules];
  }, [scheduleKinds, workingSchedules, eventKinds, eventTypes, activeTenantId]);

  // Normalize Individual Working Schedules & Calendar Events
  const normalizedItems = useMemo<ConfigurableOffItem[]>(() => {
    const scheduleItems: ConfigurableOffItem[] = (workingSchedules || []).map((ws: any) => {
      const parentTypeCode = String(ws.type || '').toUpperCase();
      const matchedKind = (scheduleKinds || []).find(
        (k: any) => String(k.value || k.id || '').toUpperCase() === parentTypeCode
      );
      return {
        id: String(ws.id || ws.code || ws.name),
        code: ws.code,
        name: ws.name || ws.title || 'Working Schedule',
        description: ws.description || '',
        groupKey: 'WORKING_HOURS',
        parentTypeCode,
        typeLabelOverride: matchedKind?.label || ws.type || undefined,
        isActive: ws.is_active !== false,
        syntheticEvent: {
          id: String(ws.id || ws.code || ws.name),
          workingScheduleId: ws.id,
          workingScheduleType: parentTypeCode,
          code: ws.code,
          title: ws.name || ws.title || '',
          category: 'WORKING_HOURS',
          type: parentTypeCode || 'WORKING_HOURS',
          color: ws.color || matchedKind?.color,
          startDate: '',
        },
      };
    });

    const eventTypeItems: ConfigurableOffItem[] = (eventTypes || []).map((et: any) => {
      const parentTypeCode = String(et.type || '').toUpperCase();
      return {
        id: String(et.id || et.code || et.name),
        code: et.code,
        name: et.name || et.title || 'Event Type',
        description: et.description || '',
        groupKey: 'EVENT_TYPES',
        parentTypeCode,
        isActive: et.is_active !== false,
        syntheticEvent: {
          id: String(et.id || et.code || et.name),
          eventTypeId: et.id,
          code: et.code,
          title: et.name || et.title || '',
          category: 'ACADEMIC_EVENT',
          type: et.type || 'ACADEMIC',
          color: et.color,
          startDate: '',
        },
      };
    });

    return [...scheduleItems, ...eventTypeItems];
  }, [workingSchedules, scheduleKinds, eventTypes]);

  const isTypeOff = useCallback(
    (typeCode: string): boolean => {
      return Boolean(
        attendanceEventRestrictionsStore.isAttendanceDisabledForType(activeTenantId, typeCode)
      );
    },
    [activeTenantId, restrictions]
  );

  const isItemOff = useCallback(
    (item: ConfigurableOffItem): boolean => {
      return Boolean(
        attendanceEventRestrictionsStore.isAttendanceDisabledForEvent(
          activeTenantId,
          item.syntheticEvent
        )
      );
    },
    [activeTenantId, restrictions]
  );

  const hasExplicitItemOverride = useCallback(
    (item: ConfigurableOffItem): boolean => {
      return Boolean(
        restrictions[item.id] !== undefined ||
          (item.code && restrictions[item.code] !== undefined)
      );
    },
    [restrictions]
  );

  const searchLower = searchQuery.trim().toLowerCase();

  const filteredTypes = useMemo(() => {
    if (!searchLower) return normalizedTypes;
    return normalizedTypes.filter((tr) => tr.label.toLowerCase().includes(searchLower));
  }, [normalizedTypes, searchLower]);

  const filteredItems = useMemo(() => {
    if (!searchLower) return normalizedItems;
    return normalizedItems.filter((item) => {
      const nameStr = item.name.toLowerCase();
      const descStr = String(item.description || '').toLowerCase();
      const typeLabel = String(
        item.typeLabelOverride || getEventDisplayType(item.syntheticEvent, activeTenantId) || ''
      ).toLowerCase();
      return nameStr.includes(searchLower) || descStr.includes(searchLower) || typeLabel.includes(searchLower);
    });
  }, [normalizedItems, searchLower, activeTenantId]);

  const sections = useMemo(() => {
    const result: Array<{
      key: 'WORKING_HOURS' | 'EVENT_TYPES';
      title: string;
      typesSubTitle: string;
      itemsSubTitle: string;
      icon: React.ComponentType<{ className?: string }>;
      typeRules: ConfigurableTypeRule[];
      items: ConfigurableOffItem[];
    }> = [];

    const workingTypeRules = filteredTypes.filter((tr) => tr.groupKey === 'WORKING_HOURS');
    const workingItemList = filteredItems.filter((i) => i.groupKey === 'WORKING_HOURS');
    if (workingTypeRules.length > 0 || workingItemList.length > 0) {
      result.push({
        key: 'WORKING_HOURS',
        title: t('workingHoursGroup', 'Working Hours & Types'),
        typesSubTitle: t(
          'workingTypesListTitle',
          'Working Types (Auto-applies to all matching schedules)'
        ),
        itemsSubTitle: t('workingItemsListTitle', 'Working Schedules'),
        icon: ClockIcon,
        typeRules: workingTypeRules,
        items: workingItemList,
      });
    }

    const eventTypeRules = filteredTypes.filter((tr) => tr.groupKey === 'EVENT_TYPES');
    const eventItemList = filteredItems.filter((i) => i.groupKey === 'EVENT_TYPES');
    if (eventTypeRules.length > 0 || eventItemList.length > 0) {
      result.push({
        key: 'EVENT_TYPES',
        title: t('eventTypesGroup', 'Calendar Events & Types'),
        typesSubTitle: t(
          'eventTypesListTitle',
          'Event Types (Auto-applies to all matching events)'
        ),
        itemsSubTitle: t('eventItemsListTitle', 'Calendar Events'),
        icon: CalendarIcon,
        typeRules: eventTypeRules,
        items: eventItemList,
      });
    }

    return result;
  }, [filteredTypes, filteredItems, t]);

  const handleToggleType = (typeRule: ConfigurableTypeRule) => {
    const currentlyOff = isTypeOff(typeRule.code);
    const nextOff = !currentlyOff;

    const childIdsToReset = normalizedItems
      .filter((i) => i.groupKey === typeRule.groupKey && i.parentTypeCode === typeRule.code)
      .flatMap((i) => (i.code ? [i.id, i.code] : [i.id]));

    attendanceEventRestrictionsStore.setTypeDisabled(
      activeTenantId,
      typeRule.code,
      nextOff,
      childIdsToReset,
      { eventName: typeRule.label }
    );

    showToast(
      nextOff
        ? t('typeToggledToastOff', 'All items under type "{{name}}" set to Attendance OFF', {
            name: typeRule.label,
          })
        : t('typeToggledToastOn', 'All items under type "{{name}}" set to Attendance Active', {
            name: typeRule.label,
          }),
      nextOff ? 'warning' : 'success'
    );
  };

  const handleToggleItem = (item: ConfigurableOffItem) => {
    if (!item?.id) return;
    const currentlyOff = isItemOff(item);
    const nextOff = !currentlyOff;
    attendanceEventRestrictionsStore.setEventDisabled(activeTenantId, item.id, nextOff, {
      auto_excuse: nextOff,
      code: item.code,
      eventName: item.name,
      eventType: item.parentTypeCode || (item.groupKey === 'WORKING_HOURS' ? 'WORKING_HOURS' : 'ACADEMIC'),
    });
    showToast(
      nextOff
        ? t('toggledToastOff', '"{{name}}" class attendance set to OFF', { name: item.name })
        : t('toggledToastOn', '"{{name}}" class attendance set to Active', { name: item.name }),
      nextOff ? 'warning' : 'success'
    );
  };

  const totalCount = normalizedTypes.length + normalizedItems.length;

  return (
    <div className="@container space-y-5 animate-fade-in text-start">
      {/* Clean Overview Header (No Action Buttons) */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary">
              {t('title', 'Class Attendance Off Events')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'subtitle',
                'Configure which Working Types, Working Schedules, Event Types, and Calendar Events automatically turn Class Attendance off.'
              )}
            </p>
          </div>
        </div>

        {totalCount > 0 && (
          <div className="max-w-sm">
            <CustomInput
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(val)}
              placeholder={t('searchPlaceholder', 'Search types, working schedules, or events...')}
              icon={SearchIcon}
            />
          </div>
        )}
      </div>

      {/* Content */}
      {totalCount === 0 ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
          <EmptyState
            variant="minimal"
            size="md"
            icon={CalendarIcon}
            iconVariant="accent"
            title={t('emptyTitle', 'No Working Hours or Event Types Configured')}
            description={t(
              'emptyDescription',
              'Add Working Hours & Types or Calendar Events & Types in Institution Settings to configure automatic class attendance restrictions here.'
            )}
          />
        </div>
      ) : sections.length === 0 ? (
        <div className="p-10 rounded-3xl theme-bg-surface border-0 shadow-xs text-center text-xs theme-text-secondary">
          {t('noSearchResults', 'No matching types, working schedules, or events found.')}
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => {
            const SectionIcon = section.icon;
            const isExpanded = expandedGroups[section.key] !== false;
            const sectionTotal = section.typeRules.length + section.items.length;
            const countWord =
              sectionTotal === 1 ? t('itemSingular', 'item') : t('itemPlural', 'items');

            return (
              <div
                key={section.key}
                className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden"
              >
                {/* Collapsible Section Header */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [section.key]: !isExpanded }))
                  }
                  className="w-full p-4 flex items-center justify-between gap-3 hover:theme-bg-app/40 transition cursor-pointer select-none border-0 text-start"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ChevronIcon
                      isOpen={isExpanded}
                      className="w-4 h-4 theme-text-secondary shrink-0"
                    />
                    <div className="w-8 h-8 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
                      <SectionIcon className="w-4 h-4" />
                    </div>
                    <h4 className="text-sm font-bold theme-text-primary truncate">
                      {section.title}
                    </h4>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold theme-bg-app theme-text-secondary shrink-0">
                      {formatNumber(sectionTotal)} {countWord}
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 space-y-5 animate-fade-in">
                    {/* Sub-list A: Type-Level Auto Rules */}
                    {section.typeRules.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 px-1">
                          <TagIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                          <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                            {section.typesSubTitle}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {section.typeRules.map((typeRule) => {
                            const off = isTypeOff(typeRule.code);
                            const typeCountWord =
                              typeRule.itemCount === 1
                                ? t('itemSingular', 'item')
                                : t('itemPlural', 'items');

                            return (
                              <div
                                key={`${section.key}-type-${typeRule.code}`}
                                className="p-3.5 rounded-2xl theme-bg-app/80 hover:theme-bg-app transition flex flex-col @[540px]:flex-row @[540px]:items-center justify-between gap-3 border-0"
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: typeRule.colorHex }}
                                  />
                                  <span className="text-xs @[520px]:text-sm font-bold theme-text-primary truncate">
                                    {typeRule.label}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-semibold theme-bg-surface theme-text-secondary shrink-0">
                                    {formatNumber(typeRule.itemCount)} {typeCountWord}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between @[540px]:justify-end gap-3 shrink-0">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border-0 ${
                                      off
                                        ? 'theme-danger-badge'
                                        : 'theme-bg-accent-soft theme-accent'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        off ? 'theme-bg-danger' : 'theme-bg-accent'
                                      }`}
                                    />
                                    <span>
                                      {off
                                        ? t('offBadge', 'Attendance OFF')
                                        : t('activeBadge', 'Attendance Active')}
                                    </span>
                                  </span>

                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={off}
                                    onClick={() => handleToggleType(typeRule)}
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-0 transition-colors duration-200 focus:outline-none ${
                                      off ? 'theme-bg-danger' : 'theme-bg-elevated'
                                    }`}
                                    title={typeRule.label}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full theme-bg-surface shadow-sm transition duration-200 mt-0.5 ${
                                        off
                                          ? 'translate-x-5.5 rtl:-translate-x-5.5'
                                          : 'translate-x-0.5 rtl:-translate-x-0.5'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Sub-list B: Individual Working Schedules / Calendar Events */}
                    {section.items.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 px-1">
                          <SectionIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                          <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                            {section.itemsSubTitle}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {section.items.map((item) => {
                            const style = getEventColors(item.syntheticEvent, activeTenantId);
                            const typeLabel =
                              item.typeLabelOverride ||
                              getEventDisplayType(item.syntheticEvent, activeTenantId);
                            const isOff = isItemOff(item);
                            const inheritedFromParent =
                              !hasExplicitItemOverride(item) &&
                              Boolean(item.parentTypeCode) &&
                              isTypeOff(item.parentTypeCode);

                            return (
                              <div
                                key={`${item.groupKey}-${item.id}`}
                                className="p-3.5 rounded-2xl theme-bg-app/60 hover:theme-bg-app transition flex flex-col @[560px]:flex-row @[560px]:items-center justify-between gap-3 border-0"
                              >
                                <div className="flex items-start gap-3 min-w-0 flex-1">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                                    style={{ backgroundColor: style.hex }}
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs @[520px]:text-sm font-bold theme-text-primary break-words">
                                        {item.name}
                                      </span>
                                      {typeLabel && (
                                        <span
                                          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border-0 ${style.bg} ${style.text}`}
                                        >
                                          {typeLabel}
                                        </span>
                                      )}
                                      {inheritedFromParent && (
                                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold theme-bg-surface theme-text-secondary border-0">
                                          {t('inheritedFromType', 'From Type')}
                                        </span>
                                      )}
                                      {!item.isActive && (
                                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold theme-bg-surface theme-text-secondary border-0">
                                          {t('inactivePreset', 'Inactive')}
                                        </span>
                                      )}
                                    </div>
                                    {item.description && (
                                      <p className="text-[11px] theme-text-secondary line-clamp-2">
                                        {item.description}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between @[560px]:justify-end gap-3 shrink-0">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border-0 ${
                                      isOff
                                        ? 'theme-danger-badge'
                                        : 'theme-bg-accent-soft theme-accent'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        isOff ? 'theme-bg-danger' : 'theme-bg-accent'
                                      }`}
                                    />
                                    <span>
                                      {isOff
                                        ? t('offBadge', 'Attendance OFF')
                                        : t('activeBadge', 'Attendance Active')}
                                    </span>
                                  </span>

                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={isOff}
                                    onClick={() => handleToggleItem(item)}
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-0 transition-colors duration-200 focus:outline-none ${
                                      isOff ? 'theme-bg-danger' : 'theme-bg-elevated'
                                    }`}
                                    title={item.name}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full theme-bg-surface shadow-sm transition duration-200 mt-0.5 ${
                                        isOff
                                          ? 'translate-x-5.5 rtl:-translate-x-5.5'
                                          : 'translate-x-0.5 rtl:-translate-x-0.5'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
