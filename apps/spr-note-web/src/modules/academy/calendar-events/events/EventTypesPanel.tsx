import React from "react";
import { CalendarIcon } from "../../../../components/ui/Icons";
import ClassAttendanceOffEventsPanel from "../../../attendance/components/ClassAttendanceOffEventsPanel";

export interface EventTypesPanelProps {
  activeTenantId?: string | null;
  eventKinds?: any[];
}

export const eventTypesSectionConfig = {
  id: "event-types",
  group: "Calendar & Schedules",
  title: "Calendar Events & Off Rules",
  description: "Manage event types, calendar events, and attendance off rules in one unified view",
  icon: CalendarIcon,
};

/**
 * Unified Calendar Events, Event Types & Attendance Off Rules Panel
 * Delegates directly to ClassAttendanceOffEventsPanel as the single source of truth.
 */
export const EventTypesPanel: React.FC<EventTypesPanelProps> = ({
  activeTenantId,
}) => {
  return <ClassAttendanceOffEventsPanel activeTenantId={activeTenantId} />;
};

export default EventTypesPanel;
