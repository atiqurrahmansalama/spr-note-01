import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { CalendarIcon, ClockIcon, SearchIcon } from '@/components/ui/Icons';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import DataTable, { type Column } from '@/components/ui/DataTable';
import {
  AttendanceScopeSelect,
  ALL_ATTENDANCE_SCOPES,
  ATTENDANCE_SCOPE_OPTIONS_DEF,
  type AttendanceScopeKey,
} from '@/components/selectors';
import {
  calendarWorkingSchedulesStore,
  calendarWorkingScheduleKindsStore,
  calendarEventTypesStore,
  calendarEventKindsStore,
} from '@/utils/localStore';
import {
  attendanceEventRestrictionsStore,
  expandSettingsScopesToModules,
  type AttendanceModuleKey,
} from '@/stores/calendar';
import { getEventColors, type CalendarEvent } from '@/modules/academy/calendar-events';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import './locales';

export interface ClassAttendanceOffEventsPanelProps {
  activeTenantId?: string | null;
}

interface OffEventRow {
  rowId: string;
  isParent: boolean;
  id: string;
  code?: string;
  name: string;
  groupKey: 'WORKING_HOURS' | 'EVENT_TYPES';
  parentTypeCode: string;
  colorHex: string;
  childItems?: OffEventRow[];
  syntheticEvent?: CalendarEvent & {
    workingScheduleId?: string;
    workingScheduleType?: string;
    eventTypeId?: string;
    code?: string;
  };
}

/**
 * Collapses the 4 internal attendance module keys into the 3 display scopes
 * (Student Class + Teacher Class share the single "Class" scope).
 */
function collapseModulesToSettingsScopes(modules: AttendanceModuleKey[]): AttendanceScopeKey[] {
  const result: AttendanceScopeKey[] = [];
  if (modules.includes('class_attendance') || modules.includes('teacher_attendance')) {
    result.push('class_attendance');
  }
  if (modules.includes('residential_attendance')) {
    result.push('residential_attendance');
  }
  if (modules.includes('staff_attendance')) {
    result.push('staff_attendance');
  }
  return result;
}

/**
 * Attendance Off Events Control Panel
 * Reuses the exact Progress Reports parent/child DataTable pattern (expandOnRowClick + renderExpandedRow nested DataTable).
 * Parent rows = Event Types & Working Schedule Types; Child rows = Events & Working Schedules.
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
  const [selectedScopes, setSelectedScopes] = useState<AttendanceScopeKey[]>([
    ...ALL_ATTENDANCE_SCOPES,
  ]);
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string | number>>(() => new Set());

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

  const activeExpandedModules = useMemo<AttendanceModuleKey[]>(
    () => expandSettingsScopesToModules(selectedScopes),
    [selectedScopes]
  );

  // Build Parent (Event Types / Working Types) -> Child (Events / Working Schedules) data
  const parentRows = useMemo<OffEventRow[]>(() => {
    const buildWorkingChildren = (typeCode: string, fallbackColor?: string): OffEventRow[] =>
      (workingSchedules || [])
        .filter((ws: any) => String(ws.type || '').toUpperCase() === typeCode)
        .map((ws: any) => {
          const itemId = String(ws.id || ws.code || ws.name);
          const colorStyle = getEventColors(
            { id: itemId, title: ws.name || '', category: 'WORKING_HOURS', color: ws.color || fallbackColor, startDate: '' },
            activeTenantId
          );
          return {
            rowId: `item_working_${itemId}`,
            isParent: false,
            id: itemId,
            code: ws.code,
            name: ws.name || ws.title || 'Working Schedule',
            groupKey: 'WORKING_HOURS' as const,
            parentTypeCode: typeCode,
            colorHex: colorStyle.hex,
            syntheticEvent: {
              id: itemId,
              workingScheduleId: ws.id,
              workingScheduleType: typeCode,
              code: ws.code,
              title: ws.name || ws.title || '',
              category: 'WORKING_HOURS',
              type: typeCode || 'WORKING_HOURS',
              color: ws.color || fallbackColor,
              startDate: '',
            },
          };
        });

    const buildEventChildren = (typeCode: string, fallbackColor?: string): OffEventRow[] =>
      (eventTypes || [])
        .filter((et: any) => String(et.type || '').toUpperCase() === typeCode)
        .map((et: any) => {
          const itemId = String(et.id || et.code || et.name);
          const colorStyle = getEventColors(
            { id: itemId, title: et.name || '', category: 'ACADEMIC_EVENT', type: typeCode, color: et.color || fallbackColor, startDate: '' },
            activeTenantId
          );
          return {
            rowId: `item_event_${itemId}`,
            isParent: false,
            id: itemId,
            code: et.code,
            name: et.name || et.title || 'Event',
            groupKey: 'EVENT_TYPES' as const,
            parentTypeCode: typeCode,
            colorHex: colorStyle.hex,
            syntheticEvent: {
              id: itemId,
              eventTypeId: et.id,
              code: et.code,
              title: et.name || et.title || '',
              category: 'ACADEMIC_EVENT',
              type: et.type || 'ACADEMIC',
              color: et.color || fallbackColor,
              startDate: '',
            },
          };
        });

    const eventParents: OffEventRow[] = (eventKinds || []).map((k: any) => {
      const code = String(k.value || k.id || '').toUpperCase();
      const colorStyle = getEventColors(
        { id: code, title: k.label || code, category: code, type: code, color: k.color, startDate: '' },
        activeTenantId
      );
      return {
        rowId: `type_event_${code}`,
        isParent: true,
        id: code,
        code,
        name: k.label || code,
        groupKey: 'EVENT_TYPES',
        parentTypeCode: code,
        colorHex: colorStyle.hex,
        childItems: buildEventChildren(code, k.color),
      };
    });

    const workingParents: OffEventRow[] = (scheduleKinds || []).map((k: any) => {
      const code = String(k.value || k.id || '').toUpperCase();
      const colorStyle = getEventColors(
        { id: code, title: k.label || code, category: 'WORKING_HOURS', color: k.color, startDate: '' },
        activeTenantId
      );
      return {
        rowId: `type_working_${code}`,
        isParent: true,
        id: code,
        code,
        name: k.label || code,
        groupKey: 'WORKING_HOURS',
        parentTypeCode: code,
        colorHex: colorStyle.hex,
        childItems: buildWorkingChildren(code, k.color),
      };
    });

    return [...eventParents, ...workingParents];
  }, [scheduleKinds, workingSchedules, eventKinds, eventTypes, activeTenantId]);

  const handleToggleExpand = useCallback((rowKey: string | number) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  }, []);

  const getRowDisabledModules = useCallback(
    (row: OffEventRow): AttendanceModuleKey[] => {
      if (row.isParent) {
        return attendanceEventRestrictionsStore.getDisabledModulesForType(activeTenantId, row.code || row.id);
      }
      return attendanceEventRestrictionsStore.getDisabledModulesForEvent(activeTenantId, row.syntheticEvent);
    },
    [activeTenantId, restrictions]
  );

  const isRowOffInSelectedScopes = useCallback(
    (row: OffEventRow): boolean => {
      const disabledMods = getRowDisabledModules(row);
      return activeExpandedModules.some((m) => disabledMods.includes(m));
    },
    [getRowDisabledModules, activeExpandedModules]
  );

  const filteredParents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return parentRows;
    return parentRows
      .map((parent) => {
        const parentMatches = parent.name.toLowerCase().includes(q);
        const matchingChildren = (parent.childItems || []).filter((child) =>
          child.name.toLowerCase().includes(q)
        );
        if (parentMatches) return parent;
        if (matchingChildren.length > 0) {
          return { ...parent, childItems: matchingChildren };
        }
        return null;
      })
      .filter(Boolean) as OffEventRow[];
  }, [parentRows, searchQuery]);

  const handleToggleRow = useCallback(
    (row: OffEventRow) => {
      const currentlyOff = isRowOffInSelectedScopes(row);
      const existingDisabled = getRowDisabledModules(row);
      const nextModulesSet = new Set<AttendanceModuleKey>(existingDisabled);

      if (currentlyOff) {
        activeExpandedModules.forEach((m) => nextModulesSet.delete(m));
      } else {
        activeExpandedModules.forEach((m) => nextModulesSet.add(m));
      }
      const nextModules = Array.from(nextModulesSet);
      const nextDisabled = nextModules.length > 0;

      if (row.isParent) {
        const childIdsToReset = (row.childItems || []).flatMap((c) => (c.code ? [c.id, c.code] : [c.id]));
        attendanceEventRestrictionsStore.setTypeDisabled(
          activeTenantId,
          row.code || row.id,
          nextDisabled,
          childIdsToReset,
          { eventName: row.name, disabledModules: nextModules }
        );
        showToast(
          !currentlyOff
            ? t('typeToggledToastOff', 'All items under "{{name}}" set to Attendance Off', { name: row.name })
            : t('typeToggledToastOn', 'All items under "{{name}}" set to Attendance Active', { name: row.name }),
          !currentlyOff ? 'warning' : 'success'
        );
      } else {
        attendanceEventRestrictionsStore.setEventDisabled(activeTenantId, row.id, nextDisabled, {
          auto_excuse: nextDisabled,
          code: row.code,
          eventName: row.name,
          eventType: row.parentTypeCode || (row.groupKey === 'WORKING_HOURS' ? 'WORKING_HOURS' : 'ACADEMIC'),
          disabledModules: nextModules,
        });
        showToast(
          !currentlyOff
            ? t('toggledToastOff', '"{{name}}" attendance set to Off', { name: row.name })
            : t('toggledToastOn', '"{{name}}" attendance set to Active', { name: row.name }),
          !currentlyOff ? 'warning' : 'success'
        );
      }
    },
    [activeTenantId, activeExpandedModules, getRowDisabledModules, isRowOffInSelectedScopes, showToast, t]
  );

  const renderScopesCell = useCallback(
    (row: OffEventRow) => {
      const disabledMods = getRowDisabledModules(row);
      const collapsed = collapseModulesToSettingsScopes(disabledMods);
      if (collapsed.length === 0) {
        return <span className="text-xs theme-text-secondary opacity-50">—</span>;
      }
      if (collapsed.length === 3) {
        return (
          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-accent-soft theme-accent whitespace-nowrap">
            {t('allScopes', 'All')}
          </span>
        );
      }
      return (
        <div className="flex items-center gap-1 flex-wrap">
          {collapsed.map((sc) => {
            const def = ATTENDANCE_SCOPE_OPTIONS_DEF.find((d) => d.value === sc);
            return (
              <span
                key={sc}
                className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold theme-bg-app theme-text-primary whitespace-nowrap"
              >
                {def ? t(def.labelKey, def.fallbackLabel) : sc}
              </span>
            );
          })}
        </div>
      );
    },
    [getRowDisabledModules, t]
  );

  const renderToggleCell = useCallback(
    (row: OffEventRow) => {
      const off = isRowOffInSelectedScopes(row);
      return (
        <div className="flex items-center justify-end" data-no-row-click="true">
          <button
            type="button"
            role="switch"
            aria-checked={off}
            onClick={() => handleToggleRow(row)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-0 transition-colors duration-200 focus:outline-none ${
              off ? 'theme-bg-danger' : 'theme-bg-elevated'
            }`}
            title={row.name}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full theme-bg-surface shadow-sm transition duration-200 mt-0.5 ${
                off ? 'translate-x-5.5 rtl:-translate-x-5.5' : 'translate-x-0.5 rtl:-translate-x-0.5'
              }`}
            />
          </button>
        </div>
      );
    },
    [handleToggleRow, isRowOffInSelectedScopes]
  );

  const parentColumns = useMemo<Column<OffEventRow>[]>(
    () => [
      {
        key: 'name',
        header: t('colName', 'Event Type / Event'),
        headerClassName: 'w-[42%]',
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: row.colorHex }}
            />
            <span className="text-xs @[520px]:text-sm font-bold theme-text-primary truncate">
              {row.name}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold theme-bg-app theme-text-secondary shrink-0">
              {formatNumber(row.childItems?.length || 0, { useGrouping: false })}
            </span>
          </div>
        ),
      },
      {
        key: 'groupKey',
        header: t('colGroup', 'Category'),
        headerClassName: 'w-[22%]',
        render: (row) => {
          const isWorking = row.groupKey === 'WORKING_HOURS';
          const Icon = isWorking ? ClockIcon : CalendarIcon;
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl theme-bg-app text-[11px] font-medium theme-text-secondary whitespace-nowrap">
              <Icon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>
                {isWorking
                  ? t('groupWorking', 'Working Hours')
                  : t('groupEvent', 'Calendar Event')}
              </span>
            </span>
          );
        },
      },
      {
        key: 'scopes',
        header: t('colScopes', 'Applies To'),
        headerClassName: 'w-[20%]',
        sortable: false,
        render: renderScopesCell,
      },
      {
        key: 'actions',
        header: t('colAction', 'Attendance Off'),
        headerClassName: 'w-[16%] text-right',
        sortable: false,
        align: 'right',
        render: renderToggleCell,
      },
    ],
    [formatNumber, renderScopesCell, renderToggleCell, t]
  );

  // Nested child table columns matching parent column widths 1:1 (single-line event name only, zero description/sublabel)
  const childColumns = useMemo<Column<OffEventRow>[]>(
    () => [
      {
        key: 'name',
        header: '',
        headerClassName: 'w-[42%]',
        cellClassName: 'w-[42%] ps-8 sm:ps-10',
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: row.colorHex }}
            />
            <span className="text-xs font-medium theme-text-primary truncate">{row.name}</span>
          </div>
        ),
      },
      {
        key: 'groupKey',
        header: '',
        headerClassName: 'w-[22%]',
        cellClassName: 'w-[22%]',
        render: () => null,
      },
      {
        key: 'scopes',
        header: '',
        headerClassName: 'w-[20%]',
        cellClassName: 'w-[20%]',
        sortable: false,
        render: renderScopesCell,
      },
      {
        key: 'actions',
        header: '',
        headerClassName: 'w-[16%]',
        cellClassName: 'w-[16%]',
        sortable: false,
        align: 'right',
        render: renderToggleCell,
      },
    ],
    [renderScopesCell, renderToggleCell]
  );

  return (
    <div className="@container space-y-5 animate-fade-in text-start">
      {/* Header Card with Reusable 3-Attendance Multi-Select Dropdown */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary">
              {t('title', 'Attendance Off Events')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'subtitle',
                'Select which attendance modules apply and toggle event types or individual events to turn attendance off.'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 @[540px]:grid-cols-2 gap-3 items-end">
          <AttendanceScopeSelect
            label={t('scopeFilterLabel', 'Attendance')}
            value={selectedScopes}
            onChange={setSelectedScopes}
            size="md"
          />
          {parentRows.length > 0 && (
            <CustomInput
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(val)}
              placeholder={t('searchPlaceholder', 'Search event types or events...')}
              icon={SearchIcon}
            />
          )}
        </div>
      </div>

      {/* Parent / Child DataTable (Reusing Progress Reports renderExpandedRow + nested DataTable pattern) */}
      {parentRows.length === 0 ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
          <EmptyState
            variant="minimal"
            size="md"
            icon={CalendarIcon}
            iconVariant="accent"
            title={t('emptyTitle', 'No Working Hours or Event Types Configured')}
            description={t(
              'emptyDescription',
              'Add Working Hours & Types or Calendar Events & Types in Institution Settings to manage attendance off rules here.'
            )}
          />
        </div>
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
          <DataTable
            columns={parentColumns}
            data={filteredParents}
            keyExtractor={(row) => row.rowId}
            idField="rowId"
            expandOnRowClick={true}
            expandedRowIds={expandedRowIds}
            onToggleExpand={handleToggleExpand}
            expandedDividerClassName="hidden"
            rowClassName={(row: OffEventRow) =>
              expandedRowIds.has(row.rowId)
                ? '[&>td]:!border-b-0 [&>td]:!shadow-[inset_0_1px_0_0_var(--accent-main)]'
                : ''
            }
            renderExpandedRow={(parent) => {
              const items = parent.childItems || [];
              if (items.length === 0) {
                return (
                  <div className="py-3 px-8 text-xs theme-text-secondary">
                    {t('noSearchResults', 'No matching event types or events found.')}
                  </div>
                );
              }
              return (
                <DataTable
                  nested={true}
                  hideHeader={true}
                  compact={true}
                  transparent={true}
                  sortable={false}
                  columns={childColumns}
                  data={items}
                  keyExtractor={(child) => child.rowId}
                  idField="rowId"
                />
              );
            }}
            compact={false}
            sortable={false}
            emptyTitle={t('noSearchResults', 'No matching event types or events found.')}
          />
        </div>
      )}
    </div>
  );
}
