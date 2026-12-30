import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CalendarIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DotsVerticalIcon,
  EditIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import ActionMenu, { type ActionMenuItem } from '@/components/ui/ActionMenu';
import { ConfirmModal } from '@/components/ui/Modal';
import DataTable, { type Column } from '@/components/ui/DataTable';
import {
  AttendanceScopeSelect,
  ALL_ATTENDANCE_SCOPES,
  ATTENDANCE_SCOPE_OPTIONS_DEF,
  type AttendanceScopeKey,
} from '@/components/selectors';
import {
  calendarEventTypesStore,
  calendarEventKindsStore,
  masterCalendarStore,
} from '@/utils/localStore';
import {
  pushCalendarEventToServer,
  syncCalendarDeleteToServer,
  syncCalendarEventsFromServer,
} from '@/utils/sync/calendarSync';
import {
  ALL_ATTENDANCE_MODULE_KEYS,
  attendanceEventRestrictionsStore,
  expandSettingsScopesToModules,
  getDisabledModulesForEntry,
  type AttendanceModuleKey,
} from '@/stores/calendar';
import { getEventColors, type CalendarEvent } from '@/modules/academy/calendar-events';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useTranslation } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { EventRulesDrawerForm, type EventRuleDrawerMode } from './EventRulesDrawerForm';
import './locales';

export interface ClassAttendanceOffEventsPanelProps {
  activeTenantId?: string | null;
}

const FALLBACK_EVENT_KINDS = [
  { id: 'ACADEMIC', value: 'ACADEMIC', label: 'Academic', color: 'eucalyptus' },
  { id: 'HOLIDAY', value: 'HOLIDAY', label: 'Holiday', color: 'radicchio' },
  { id: 'EXAM', value: 'EXAM', label: 'Exam', color: 'flamingo' },
  { id: 'MEETING', value: 'MEETING', label: 'Meeting', color: 'peacock' },
  { id: 'ACTIVITY', value: 'ACTIVITY', label: 'Sports & Cultural', color: 'amethyst' },
  { id: 'GENERAL', value: 'GENERAL', label: 'General', color: 'cocoa' },
];

interface OffEventRow {
  rowId: string;
  isParent: boolean;
  id: string;
  code?: string;
  name: string;
  groupKey: 'EVENT_TYPES';
  parentTypeCode: string;
  colorHex: string;
  rawRecord: any;
  childItems?: OffEventRow[];
  syntheticEvent?: CalendarEvent & {
    eventTypeId?: string;
    code?: string;
  };
}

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
 * Unified Calendar Events, Event Types & Attendance Off Rules Panel.
 * Merges the former "Calendar Events & Types" and "Attendance Off Events" screens
 * into one borderless, @container-responsive parent/child DataTable.
 */
export default function ClassAttendanceOffEventsPanel({
  activeTenantId: propTenantId,
}: ClassAttendanceOffEventsPanelProps): React.JSX.Element {
  const { activeTenantId: contextTenantId } = useTenant();
  const activeTenantId = propTenantId !== undefined ? propTenantId : contextTenantId;
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t, language, formatNumber } = useTranslation('classAttendanceOffEvents');

  const [eventTypes, setEventTypes] = useState<any[]>(() =>
    calendarEventTypesStore.getEventTypes(activeTenantId) || []
  );
  const [eventKinds, setEventKinds] = useState<any[]>(() => {
    const existing = calendarEventKindsStore.getKinds(activeTenantId) || [];
    return existing.length > 0 ? existing : FALLBACK_EVENT_KINDS;
  });
  const [restrictions, setRestrictions] = useState<Record<string, any>>(() =>
    attendanceEventRestrictionsStore.getRestrictions(activeTenantId) || {}
  );
  const [selectedScopes, setSelectedScopes] = useState<AttendanceScopeKey[]>([
    ...ALL_ATTENDANCE_SCOPES,
  ]);
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string | number>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'type' | 'event'; row: OffEventRow } | null>(null);
  const [reassignTypeCode, setReassignTypeCode] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState(false);

  const reloadDynamicTaxonomies = useCallback(() => {
    setEventTypes(calendarEventTypesStore.getEventTypes(activeTenantId) || []);
    const existingKinds = calendarEventKindsStore.getKinds(activeTenantId) || [];
    const seen = new Set(existingKinds.map((k: any) => String(k.value || k.id || '').toUpperCase()));
    const merged = [...existingKinds];
    FALLBACK_EVENT_KINDS.forEach((fb) => {
      if (!seen.has(fb.value)) merged.push(fb);
    });
    setEventKinds(existingKinds.length > 0 ? merged : FALLBACK_EVENT_KINDS);
    setRestrictions(attendanceEventRestrictionsStore.getRestrictions(activeTenantId) || {});
  }, [activeTenantId]);

  // Initial reconciliation from live calendar events (matching legacy EventTypesPanel behavior)
  useEffect(() => {
    let active = true;
    const reconcile = async () => {
      try {
        if (
          masterCalendarStore.getEvents(activeTenantId).length === 0 &&
          typeof navigator !== 'undefined' &&
          navigator.onLine
        ) {
          await syncCalendarEventsFromServer(activeTenantId);
        }
        const reconciled = calendarEventTypesStore.reconcileCalendarEventsIntoEventTypes(activeTenantId);
        if (active && Array.isArray(reconciled)) {
          setEventTypes(reconciled);
        }
      } catch {
        // Safe non-blocking fallback to cached taxonomies
      }
    };
    void reconcile();
    return () => {
      active = false;
    };
  }, [activeTenantId]);

  useEffect(() => {
    reloadDynamicTaxonomies();

    const handleEventTypesUpdate = () =>
      setEventTypes(calendarEventTypesStore.getEventTypes(activeTenantId) || []);
    const handleEventKindsUpdate = () => reloadDynamicTaxonomies();
    const handleRestrictionsUpdate = () =>
      setRestrictions(attendanceEventRestrictionsStore.getRestrictions(activeTenantId) || {});

    window.addEventListener('spr_calendar_event_types_updated', handleEventTypesUpdate);
    window.addEventListener('spr_calendar_event_kinds_updated', handleEventKindsUpdate);
    window.addEventListener('spr_attendance_event_restrictions_updated', handleRestrictionsUpdate);
    window.addEventListener('spr_tenant_changed', reloadDynamicTaxonomies);

    return () => {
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

  // Refs for drawer handlers so drawer registration never goes stale
  const eventKindsRef = useRef(eventKinds);
  eventKindsRef.current = eventKinds;
  const eventTypesRef = useRef(eventTypes);
  eventTypesRef.current = eventTypes;

  const handleSaveType = useCallback(
    async (payload: {
      mode: 'add' | 'edit';
      oldValue?: string;
      value: string;
      label: string;
      label_i18n: Record<string, string>;
      color: string;
    }): Promise<string | false> => {
      if (!payload.label.trim()) {
        showToast(t('validationNameRequired', 'Please enter a name before saving.'), 'error');
        return false;
      }
      const existing = calendarEventKindsStore.getKinds(activeTenantId);
      const duplicate = existing.find(
        (k: any) =>
          String(k.value || '').toUpperCase() === payload.value &&
          (payload.mode === 'add' || String(k.value || '').toUpperCase() !== String(payload.oldValue || '').toUpperCase())
      );
      if (duplicate) {
        showToast(t('validationDuplicateCode', 'An event type with this code already exists.'), 'error');
        return false;
      }

      if (payload.mode === 'add') {
        const created = calendarEventKindsStore.addKind(activeTenantId, {
          value: payload.value,
          label: payload.label,
          label_i18n: payload.label_i18n,
          color: payload.color,
        });
        showToast(
          t('typeCreatedToast', 'Event type "{{name}}" created.', {
            name: getLocalizedValue(payload.label_i18n, language) || payload.label,
          }),
          'success'
        );
        return String(created.value || payload.value).toUpperCase();
      } else {
        calendarEventKindsStore.updateKind(activeTenantId, String(payload.oldValue || payload.value), {
          value: payload.value,
          label: payload.label,
          label_i18n: payload.label_i18n,
          color: payload.color,
        });
        showToast(
          t('typeUpdatedToast', 'Event type "{{name}}" updated.', {
            name: getLocalizedValue(payload.label_i18n, language) || payload.label,
          }),
          'success'
        );
        return String(payload.value).toUpperCase();
      }
    },
    [activeTenantId, language, showToast, t]
  );

  const handleDeleteTypeInline = useCallback(
    async (code: string, replacementCode?: string): Promise<boolean> => {
      const target = eventKindsRef.current.find(
        (k: any) => String(k.value || k.id || '').toUpperCase() === code.toUpperCase()
      );
      const targetName = target ? getLocalizedValue(target.label_i18n, language) || target.label || code : code;
      calendarEventKindsStore.deleteKind(activeTenantId, code, replacementCode || undefined);
      showToast(t('typeDeletedToast', 'Event type "{{name}}" deleted.', { name: targetName }), 'success');
      return true;
    },
    [activeTenantId, language, showToast, t]
  );

  const handleSaveEvent = useCallback(
    async (payload: {
      mode: 'add' | 'edit';
      id?: string;
      name: string;
      name_i18n: Record<string, string>;
      type: string;
      color: string;
      description: string;
      description_i18n: Record<string, string>;
      sourceEventId?: string;
    }): Promise<boolean> => {
      if (!payload.name.trim()) {
        showToast(t('validationNameRequired', 'Please enter a name before saving.'), 'error');
        return false;
      }
      if (!payload.type) {
        showToast(t('validationTypeRequired', 'Please select an event type.'), 'error');
        return false;
      }

      const displayName = getLocalizedValue(payload.name_i18n, language) || payload.name;
      if (payload.mode === 'add') {
        calendarEventTypesStore.addEventType(activeTenantId, {
          name: payload.name,
          name_i18n: payload.name_i18n,
          type: payload.type,
          color: payload.color,
          description: payload.description,
          description_i18n: payload.description_i18n,
        } as any);
        showToast(t('eventCreatedToast', 'Event "{{name}}" created.', { name: displayName }), 'success');
      } else if (payload.id) {
        calendarEventTypesStore.updateEventType(activeTenantId, payload.id, {
          name: payload.name,
          name_i18n: payload.name_i18n,
          type: payload.type,
          color: payload.color,
          description: payload.description,
          description_i18n: payload.description_i18n,
        } as any);
        const matchingCalEvents = masterCalendarStore
          .getEvents(activeTenantId)
          .filter(
            (evt: any) =>
              evt.eventTypeId === payload.id ||
              evt.title === payload.name ||
              String(evt.id) === String(payload.sourceEventId || payload.id)
          );
        if (matchingCalEvents.length > 0) {
          void pushCalendarEventToServer(activeTenantId, matchingCalEvents);
        }
        showToast(t('eventUpdatedToast', 'Event "{{name}}" updated.', { name: displayName }), 'success');
      }
      return true;
    },
    [activeTenantId, language, showToast, t]
  );

  const DRAWER_KEY = 'calendar-event-rules-editor';

  useDrawerRegistration(
    DRAWER_KEY,
    (params: URLSearchParams) => {
      const mode = (params.get('mode') === 'edit-event' ? 'edit-event' : 'add-event') as EventRuleDrawerMode;
      const targetId = params.get('id') || '';
      const presetTypeCode = params.get('type') || '';
      const manageTypes = params.get('manageTypes') === 'true';
      const editTypeCode = params.get('editType') || '';

      const initialData =
        mode === 'edit-event' && targetId
          ? eventTypesRef.current.find((et: any) => String(et.id) === String(targetId)) || null
          : null;

      return {
        title: mode === 'edit-event' ? t('editEvent', 'Edit Event') : t('addEvent', 'Add Event'),
        category: t('groupEvent', 'Calendar Event'),
        width: 480,
        content: (
          <EventRulesDrawerForm
            key={`${DRAWER_KEY}-${mode}-${targetId || presetTypeCode || editTypeCode || 'new'}-${Date.now()}`}
            mode={mode}
            initialData={initialData}
            presetTypeCode={presetTypeCode}
            initialManageTypesOpen={manageTypes}
            initialEditTypeCode={editTypeCode}
            eventKinds={eventKindsRef.current}
            onSaveType={handleSaveType}
            onDeleteType={handleDeleteTypeInline}
            onSaveEvent={handleSaveEvent}
            onCancel={() => closeDrawer()}
          />
        ),
      };
    },
    [t, handleSaveType, handleDeleteTypeInline, handleSaveEvent, closeDrawer]
  );

  // Build Parent (Event Types) -> Child (Events) data
  const parentRows = useMemo<OffEventRow[]>(() => {
    const buildEventChildren = (typeCode: string, fallbackColor?: string): OffEventRow[] =>
      (eventTypes || [])
        .filter((et: any) => String(et.type || '').toUpperCase() === typeCode)
        .map((et: any) => {
          const rawId = String(et.id || '').trim();
          const fallbackSlug = String(et.code || et.name || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_');
          // Prevent a child override key from colliding with its parent type code (e.g. "HOLIDAY").
          const itemId =
            rawId && rawId.toUpperCase() !== typeCode
              ? rawId
              : `event_${fallbackSlug || Date.now()}`;
          const localizedName =
            getLocalizedValue(et.name_i18n, language) || et.name || et.title || t('groupEvent', 'Calendar Event');
          const colorStyle = getEventColors(
            {
              id: itemId,
              title: localizedName,
              category: 'ACADEMIC_EVENT',
              type: typeCode,
              color: et.color || fallbackColor,
              startDate: '',
            },
            activeTenantId
          );
          return {
            rowId: `item_event_${itemId}`,
            isParent: false,
            id: itemId,
            code: et.code,
            name: localizedName,
            groupKey: 'EVENT_TYPES' as const,
            parentTypeCode: typeCode,
            colorHex: colorStyle.hex,
            rawRecord: et,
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

    return (eventKinds || []).map((k: any) => {
      const code = String(k.value || k.id || '').toUpperCase();
      const localizedLabel = getLocalizedValue(k.label_i18n, language) || k.label || code;
      const colorStyle = getEventColors(
        { id: code, title: localizedLabel, category: code, type: code, color: k.color, startDate: '' },
        activeTenantId
      );
      return {
        rowId: `type_event_${code}`,
        isParent: true,
        id: code,
        code,
        name: localizedLabel,
        groupKey: 'EVENT_TYPES',
        parentTypeCode: code,
        colorHex: colorStyle.hex,
        rawRecord: k,
        childItems: buildEventChildren(code, k.color),
      };
    });
  }, [eventKinds, eventTypes, activeTenantId, language, t]);

  const totalEventsCount = useMemo(() => (eventTypes || []).length, [eventTypes]);

  const allParentRowIds = useMemo(() => parentRows.map((row) => row.rowId), [parentRows]);
  const isAllExpanded =
    allParentRowIds.length > 0 && allParentRowIds.every((id) => expandedRowIds.has(id));

  // Single-row accordion toggle: expanding one row collapses any other expanded row.
  const handleToggleExpand = useCallback((rowKey: string | number) => {
    setExpandedRowIds((prev) => {
      if (prev.has(rowKey)) {
        const next = new Set(prev);
        next.delete(rowKey);
        return next;
      }
      return new Set([rowKey]);
    });
  }, []);

  const handleToggleExpandAll = useCallback(() => {
    setExpandedRowIds((prev) => {
      const currentlyAllOpen =
        allParentRowIds.length > 0 && allParentRowIds.every((id) => prev.has(id));
      return currentlyAllOpen ? new Set() : new Set(allParentRowIds);
    });
  }, [allParentRowIds]);

  // Pure Single-Source-of-Truth lookup against live React `restrictions` state so child overrides
  // always toggle independently from their parent type rule with zero stale-cache desync.
  const getRowDisabledModules = useCallback(
    (row: OffEventRow): AttendanceModuleKey[] => {
      const typeCode = String(row.parentTypeCode || row.code || row.id || '').trim().toUpperCase();
      if (row.isParent) {
        if (restrictions[typeCode] !== undefined) {
          return getDisabledModulesForEntry(restrictions[typeCode]);
        }
        return typeCode === 'HOLIDAY' ? [...ALL_ATTENDANCE_MODULE_KEYS] : [];
      }

      // 1. Explicit child override takes priority over parent type (independent toggle)
      if (row.id && restrictions[row.id] !== undefined) {
        return getDisabledModulesForEntry(restrictions[row.id]);
      }
      if (row.code && String(row.code).toUpperCase() !== typeCode && restrictions[row.code] !== undefined) {
        return getDisabledModulesForEntry(restrictions[row.code]);
      }

      // 2. Otherwise inherit from parent type rule
      if (typeCode && restrictions[typeCode] !== undefined) {
        return getDisabledModulesForEntry(restrictions[typeCode]);
      }
      return typeCode === 'HOLIDAY' ? [...ALL_ATTENDANCE_MODULE_KEYS] : [];
    },
    [restrictions]
  );

  const isRowOffInSelectedScopes = useCallback(
    (row: OffEventRow): boolean => {
      const disabledMods = getRowDisabledModules(row);
      return activeExpandedModules.some((m) => disabledMods.includes(m));
    },
    [getRowDisabledModules, activeExpandedModules]
  );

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
        const updatedRestrictions = attendanceEventRestrictionsStore.setTypeDisabled(
          activeTenantId,
          row.code || row.id,
          nextDisabled,
          childIdsToReset,
          { eventName: row.name, disabledModules: nextModules }
        );
        setRestrictions({ ...updatedRestrictions });
        showToast(
          !currentlyOff
            ? t('typeToggledToastOff', 'All items under "{{name}}" set to Attendance Off', { name: row.name })
            : t('typeToggledToastOn', 'All items under "{{name}}" set to Attendance Active', { name: row.name }),
          !currentlyOff ? 'warning' : 'success'
        );
      } else {
        const updatedRestrictions = attendanceEventRestrictionsStore.setEventDisabled(
          activeTenantId,
          row.id,
          nextDisabled,
          {
            auto_excuse: nextDisabled,
            code: row.code,
            eventName: row.name,
            eventType: row.parentTypeCode || 'ACADEMIC',
            disabledModules: nextModules,
          }
        );
        setRestrictions({ ...updatedRestrictions });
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

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'type') {
        const codeToDelete = deleteTarget.row.code || deleteTarget.row.id;
        calendarEventKindsStore.deleteKind(activeTenantId, codeToDelete, reassignTypeCode || undefined);
        showToast(
          t('typeDeletedToast', 'Event type "{{name}}" deleted.', { name: deleteTarget.row.name }),
          'success'
        );
      } else {
        const target = deleteTarget.row.rawRecord;
        const calEvents = masterCalendarStore.getEvents(activeTenantId);
        const doomedCalEvents = calEvents.filter(
          (evt: any) =>
            (target?.name && evt.title === target.name) ||
            evt.eventTypeId === deleteTarget.row.id ||
            (target?.sourceEventId && String(evt.id) === String(target.sourceEventId))
        );
        calendarEventTypesStore.deleteEventType(activeTenantId, deleteTarget.row.id);
        for (const evt of doomedCalEvents) {
          void syncCalendarDeleteToServer(activeTenantId, String(evt.id), { deleteScope: 'ALL_EVENTS' });
        }
        showToast(
          t('eventDeletedToast', 'Event "{{name}}" deleted.', { name: deleteTarget.row.name }),
          'success'
        );
      }
      setDeleteTarget(null);
      setReassignTypeCode('');
    } finally {
      setIsDeleting(false);
    }
  }, [activeTenantId, deleteTarget, reassignTypeCode, showToast, t]);

  const reassignOptions = useMemo(() => {
    if (!deleteTarget || deleteTarget.kind !== 'type') return [];
    const targetCode = String(deleteTarget.row.code || deleteTarget.row.id).toUpperCase();
    return [
      { value: '', label: t('moveEventsNone', 'Unassigned') },
      ...eventKinds
        .filter((k: any) => String(k.value || k.id || '').toUpperCase() !== targetCode)
        .map((k: any) => ({
          value: String(k.value || k.id || '').toUpperCase(),
          label: getLocalizedValue(k.label_i18n, language) || k.label || k.value,
        })),
    ];
  }, [deleteTarget, eventKinds, language, t]);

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
      const isChild = !row.isParent;
      return (
        <div
          className="flex items-center justify-end"
          data-no-row-click="true"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="switch"
            aria-checked={off}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleRow(row);
            }}
            className={`relative inline-flex items-center shrink-0 cursor-pointer rounded-full border-0 transition-colors duration-200 focus:outline-none ${
              isChild ? 'h-5 w-9' : 'h-6 w-11'
            } ${off ? 'theme-bg-danger' : 'theme-bg-elevated'}`}
            title={row.name}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block transform rounded-full theme-bg-surface shadow-sm transition-transform duration-200 ${
                isChild
                  ? `h-4 w-4 ${off ? 'translate-x-[18px] rtl:-translate-x-[18px]' : 'translate-x-[2px] rtl:-translate-x-[2px]'}`
                  : `h-5 w-5 ${off ? 'translate-x-[22px] rtl:-translate-x-[22px]' : 'translate-x-[2px] rtl:-translate-x-[2px]'}`
              }`}
            />
          </button>
        </div>
      );
    },
    [handleToggleRow, isRowOffInSelectedScopes]
  );

  const renderActionsCell = useCallback(
    (row: OffEventRow) => {
      const items: ActionMenuItem[] = row.isParent
        ? [
            {
              id: 'add-event',
              label: t('addEventUnderType', 'Add Event Under Type'),
              icon: PlusIcon,
              onClick: () => openDrawer(DRAWER_KEY, { mode: 'add-event', type: row.code || row.id }),
            },
            {
              id: 'edit-type',
              label: t('editEventType', 'Edit Event Type'),
              icon: EditIcon,
              onClick: () =>
                openDrawer(DRAWER_KEY, {
                  mode: 'add-event',
                  type: row.code || row.id,
                  manageTypes: 'true',
                  editType: row.code || row.id,
                }),
            },
            { label: 'divider', divider: true },
            {
              id: 'delete-type',
              label: t('deleteEventType', 'Delete Event Type'),
              icon: TrashIcon,
              variant: 'danger',
              onClick: () => {
                setReassignTypeCode('');
                setDeleteTarget({ kind: 'type', row });
              },
            },
          ]
        : [
            {
              id: 'edit-event',
              label: t('editEvent', 'Edit Event'),
              icon: EditIcon,
              onClick: () => openDrawer(DRAWER_KEY, { mode: 'edit-event', id: row.id }),
            },
            { label: 'divider', divider: true },
            {
              id: 'delete-event',
              label: t('deleteEvent', 'Delete Event'),
              icon: TrashIcon,
              variant: 'danger',
              onClick: () => setDeleteTarget({ kind: 'event', row }),
            },
          ];

      return (
        <div className="flex items-center justify-center" data-no-row-click="true" onClick={(e) => e.stopPropagation()}>
          <ActionMenu
            align="right"
            variant="ghost"
            size="xs"
            showChevron={false}
            icon={DotsVerticalIcon}
            buttonClassName="p-1.5 rounded-lg theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated"
            items={items}
            ariaLabel={t('colActions', 'Actions')}
          />
        </div>
      );
    },
    [openDrawer, t]
  );

  const parentColumns = useMemo<Column<OffEventRow>[]>(
    () => [
      {
        key: 'name',
        header: t('colName', 'Event Type / Event'),
        headerClassName: 'w-[40%]',
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border-0"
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
        key: 'scopes',
        header: t('colScopes', 'Applies To'),
        headerClassName: 'w-[28%]',
        sortable: false,
        render: renderScopesCell,
      },
      {
        key: 'toggle',
        header: t('colAction', 'Attendance Off'),
        headerClassName: 'w-[20%] text-right',
        sortable: false,
        align: 'right',
        render: renderToggleCell,
      },
      {
        key: 'actions',
        header: t('colActions', 'Actions'),
        headerClassName: 'w-[12%] text-center',
        sortable: false,
        align: 'center',
        render: renderActionsCell,
      },
    ],
    [formatNumber, renderActionsCell, renderScopesCell, renderToggleCell, t]
  );

  const childColumns = useMemo<Column<OffEventRow>[]>(
    () => [
      {
        key: 'name',
        header: '',
        headerClassName: 'w-[40%]',
        cellClassName: 'w-[40%] ps-8 sm:ps-10 !py-3',
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0 border-0"
              style={{ backgroundColor: row.colorHex }}
            />
            <span className="text-xs font-medium theme-text-primary truncate">{row.name}</span>
          </div>
        ),
      },
      {
        key: 'scopes',
        header: '',
        headerClassName: 'w-[28%]',
        cellClassName: 'w-[28%] !py-3',
        sortable: false,
        render: renderScopesCell,
      },
      {
        key: 'toggle',
        header: '',
        headerClassName: 'w-[20%]',
        cellClassName: 'w-[20%] !py-3',
        sortable: false,
        align: 'right',
        render: renderToggleCell,
      },
      {
        key: 'actions',
        header: '',
        headerClassName: 'w-[12%]',
        cellClassName: 'w-[12%] !py-3',
        sticky: false,
        sortable: false,
        align: 'center',
        render: renderActionsCell,
      },
    ],
    [renderActionsCell, renderScopesCell, renderToggleCell]
  );

  return (
    <div className="@container space-y-5 animate-fade-in text-start">
      {/* Unified Borderless Header Card with Attendance Filter & Primary Actions */}
      <div className="p-4 @[520px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary">
                {t('title', 'Calendar Events & Off Rules')}
              </h3>
              <span className="px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold theme-bg-app theme-text-secondary">
                {formatNumber(totalEventsCount, { useGrouping: false })}
              </span>
            </div>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'subtitle',
                'Manage event types, calendar events, and which attendance registers turn off automatically for each.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-col @[560px]:flex-row @[560px]:items-end gap-3">
          <AttendanceScopeSelect
            label={t('scopeFilterLabel', 'Attendance')}
            value={selectedScopes}
            onChange={setSelectedScopes}
            size="md"
            className="flex-1 min-w-0"
          />
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <CustomButton
              type="button"
              variant="app"
              size="sm"
              icon={isAllExpanded ? ChevronUpIcon : ChevronDownIcon}
              disabled={allParentRowIds.length === 0}
              onClick={handleToggleExpandAll}
              className="min-h-[44px] h-[44px] px-4 whitespace-nowrap"
            >
              {isAllExpanded
                ? t('collapseAll', 'Collapse All')
                : t('expandAll', 'Expand All')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={() => openDrawer(DRAWER_KEY, { mode: 'add-event' })}
              className="min-h-[44px] h-[44px] px-4 whitespace-nowrap"
            >
              {t('addEvent', 'Add Event')}
            </CustomButton>
          </div>
        </div>
      </div>

      {/* Unified Parent/Child DataTable */}
      {parentRows.length === 0 ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
          <EmptyState
            variant="minimal"
            size="md"
            icon={CalendarIcon}
            iconVariant="accent"
            title={t('emptyTitle', 'No Event Types Configured')}
            description={t(
              'emptyDescription',
              'Add an event type and calendar events to organize your schedule and manage attendance off rules here.'
            )}
          />
        </div>
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-hidden">
          <DataTable
            columns={parentColumns}
            data={parentRows}
            keyExtractor={(row) => row.rowId}
            idField="rowId"
            expandOnRowClick={true}
            expandedRowIds={expandedRowIds}
            onToggleExpand={handleToggleExpand}
            expandedDividerClassName="hidden"
            rowClassName={(row: OffEventRow, idx: number) => {
              const isSelfExpanded = expandedRowIds.has(row.rowId);
              const prevRow = idx > 0 ? parentRows[idx - 1] : null;
              const isAfterExpanded = Boolean(prevRow && expandedRowIds.has(prevRow.rowId));

              if (isSelfExpanded || isAfterExpanded) {
                return '[&>td]:!shadow-[inset_0_1.5px_0_0_var(--accent-main)]';
              }
              return '';
            }}
            renderExpandedRow={(parent) => {
              const items = parent.childItems || [];
              if (items.length === 0) {
                return (
                  <div className="py-3.5 px-8 text-xs theme-text-secondary">
                    {t('emptyChildren', 'No events added under this type yet.')}
                  </div>
                );
              }
              return (
                <DataTable
                  nested={true}
                  hideHeader={true}
                  compact={false}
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

      {/* Confirm Delete Modal */}
      {deleteTarget && (
        <ConfirmModal
          isOpen={Boolean(deleteTarget)}
          onClose={() => !isDeleting && setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
          confirmLoading={isDeleting}
          title={
            deleteTarget.kind === 'type'
              ? t('confirmDeleteTypeTitle', 'Delete Event Type')
              : t('confirmDeleteEventTitle', 'Delete Event')
          }
          subtitle={
            deleteTarget.kind === 'type'
              ? t(
                  'confirmDeleteTypeSubtitle',
                  'Are you sure you want to delete "{{name}}"? Existing events under it can be moved to another type.',
                  { name: deleteTarget.row.name }
                )
              : t(
                  'confirmDeleteEventSubtitle',
                  'Are you sure you want to permanently delete "{{name}}"? This also removes matching synced calendar presets.',
                  { name: deleteTarget.row.name }
                )
          }
          confirmText={t('delete', 'Delete')}
          cancelText={t('cancel', 'Cancel')}
          confirmVariant="danger"
          confirmIcon={TrashIcon}
          summaryItems={
            deleteTarget.kind === 'type'
              ? [
                  {
                    label: t('affectedEventsCount', 'Affected events'),
                    value: formatNumber(deleteTarget.row.childItems?.length || 0, { useGrouping: false }),
                  },
                ]
              : undefined
          }
        >
          {deleteTarget.kind === 'type' &&
            (deleteTarget.row.childItems?.length || 0) > 0 && (
              <div className="pt-2">
                <CustomSelect
                  label={t('moveEventsToLabel', 'Move existing events to')}
                  options={reassignOptions}
                  value={reassignTypeCode}
                  onChange={(val: any) => setReassignTypeCode(String(val || ''))}
                  searchable={false}
                  size="sm"
                />
              </div>
            )}
        </ConfirmModal>
      )}
    </div>
  );
}
