import React, { useState, useEffect, useMemo } from "react";
import CompactTaxonomyManager from "../../../../components/common/CompactTaxonomyManager";
import { CalendarIcon } from "../../../../components/ui/Icons";
import {
  calendarEventTypesStore,
  calendarEventKindsStore,
  masterCalendarStore,
} from "../../../../utils/localStore";
import {
  pushCalendarEventToServer,
  syncCalendarDeleteToServer,
  syncCalendarEventsFromServer,
} from "../../../../utils/sync/calendarSync";

const FALLBACK_EVENT_KINDS = [
  { id: "ACADEMIC", value: "ACADEMIC", label: "Academic", color: "eucalyptus" },
  { id: "HOLIDAY", value: "HOLIDAY", label: "Holiday", color: "radicchio" },
  { id: "EXAM", value: "EXAM", label: "Exam", color: "flamingo" },
  { id: "MEETING", value: "MEETING", label: "Meeting", color: "peacock" },
  { id: "ACTIVITY", value: "ACTIVITY", label: "Sports & Cultural", color: "amethyst" },
  { id: "GENERAL", value: "GENERAL", label: "General", color: "cocoa" },
];

export interface EventTypesPanelProps {
  activeTenantId?: string | null;
  eventKinds?: any[];
}

export const eventTypesSectionConfig = {
  id: "event-types",
  group: "Calendar & Schedules",
  title: "Calendar Events & Types",
  description: "Manage institutional event classifications, exam calendars, holidays, and event types",
  icon: CalendarIcon,
};

/**
 * Calendar Events & Types Taxonomy Panel
 */
export const EventTypesPanel: React.FC<EventTypesPanelProps> = ({
  activeTenantId,
  eventKinds: propEventKinds,
}) => {
  const [liveKinds, setLiveKinds] = useState<any[]>(() =>
    Array.isArray(propEventKinds) && propEventKinds.length > 0
      ? propEventKinds
      : calendarEventKindsStore.getKinds(activeTenantId)
  );

  useEffect(() => {
    if (Array.isArray(propEventKinds) && propEventKinds.length > 0) {
      setLiveKinds(propEventKinds);
      return;
    }
    setLiveKinds(calendarEventKindsStore.getKinds(activeTenantId));
  }, [propEventKinds, activeTenantId]);

  useEffect(() => {
    const syncKinds = () => {
      setLiveKinds(calendarEventKindsStore.getKinds(activeTenantId));
    };
    window.addEventListener("spr_calendar_event_kinds_updated", syncKinds);
    window.addEventListener("spr_tenant_changed", syncKinds);
    return () => {
      window.removeEventListener("spr_calendar_event_kinds_updated", syncKinds);
      window.removeEventListener("spr_tenant_changed", syncKinds);
    };
  }, [activeTenantId]);

  const mergedTypeOptions = useMemo(() => {
    const existing = Array.isArray(liveKinds) ? [...liveKinds] : [];
    const seen = new Set(existing.map((k: any) => String(k.value || k.id || "").toUpperCase()));
    FALLBACK_EVENT_KINDS.forEach((fb) => {
      if (!seen.has(fb.value)) existing.push(fb);
    });
    return existing;
  }, [liveKinds]);

  return (
    <CompactTaxonomyManager
      title="Calendar Events & Types"
      description="Pre-configured event titles and schedule categories available in the Calendar & Events picker dropdown."
      fetchItems={async () => {
        if (
          masterCalendarStore.getEvents(activeTenantId).length === 0 &&
          typeof navigator !== "undefined" &&
          navigator.onLine
        ) {
          await syncCalendarEventsFromServer(activeTenantId);
        }
        return calendarEventTypesStore.reconcileCalendarEventsIntoEventTypes(activeTenantId);
      }}
      createItem={async (payload: any) =>
        calendarEventTypesStore.addEventType(activeTenantId, payload)
      }
      updateItem={async (id: any, payload: any) => {
        const res = calendarEventTypesStore.updateEventType(activeTenantId, id, payload);
        const matchingCalEvents = masterCalendarStore
          .getEvents(activeTenantId)
          .filter(
            (evt: any) =>
              evt.eventTypeId === id ||
              evt.title === payload?.name ||
              String(evt.id) === String(payload?.sourceEventId || id)
          );
        if (matchingCalEvents.length > 0) {
          void pushCalendarEventToServer(activeTenantId, matchingCalEvents);
        }
        return res;
      }}
      deleteItem={async (id: any) => {
        const currentTypes: any[] = calendarEventTypesStore.getEventTypes(activeTenantId);
        const target = currentTypes.find((t) => String(t.id) === String(id));
        const calEvents = masterCalendarStore.getEvents(activeTenantId);
        const doomedCalEvents = calEvents.filter(
          (evt: any) =>
            (target?.name && evt.title === target.name) ||
            evt.eventTypeId === id ||
            (target?.sourceEventId && String(evt.id) === String(target.sourceEventId))
        );
        const res = calendarEventTypesStore.deleteEventType(activeTenantId, id);
        for (const evt of doomedCalEvents) {
          void syncCalendarDeleteToServer(activeTenantId, String(evt.id), { deleteScope: "ALL_EVENTS" });
        }
        return res;
      }}
      itemTypeName="Event Type"
      typeOptions={mergedTypeOptions}
      typeLabel="Event Type"
      onManageTypes={true}
      hideStatus={true}
      icon={CalendarIcon}
    />
  );
};

export default EventTypesPanel;
