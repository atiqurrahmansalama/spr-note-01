import React, { useState, useEffect } from "react";
import CompactTaxonomyManager from "../../../../components/common/CompactTaxonomyManager";
import { CalendarIcon } from "../../../../components/ui/Icons";
import {
  calendarEventTypesStore,
  calendarEventKindsStore,
} from "../../../../utils/localStore";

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

  return (
    <CompactTaxonomyManager
      title="Calendar Events & Types"
      description="Pre-configured event titles and schedule categories available in the Calendar & Events picker dropdown."
      fetchItems={async () => calendarEventTypesStore.getEventTypes(activeTenantId)}
      createItem={async (payload: any) =>
        calendarEventTypesStore.addEventType(activeTenantId, payload)
      }
      updateItem={async (id: any, payload: any) =>
        calendarEventTypesStore.updateEventType(activeTenantId, id, payload)
      }
      deleteItem={async (id: any) =>
        calendarEventTypesStore.deleteEventType(activeTenantId, id)
      }
      itemTypeName="Event Type"
      typeOptions={liveKinds}
      typeLabel="Event Type"
      onManageTypes={true}
      hideStatus={true}
      icon={CalendarIcon}
    />
  );
};

export default EventTypesPanel;
