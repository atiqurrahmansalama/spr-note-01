import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import SegmentedSwitch from "@/components/ui/SegmentedSwitch";
import { CalendarIcon, ClockIcon } from "@/components/ui/Icons";
import { calendarEventKindsStore } from "@/utils/localStore";
import { WorkingSchedulesPanel } from "./work-schedule/WorkingSchedulesPanel";
import { EventTypesPanel } from "./events/EventTypesPanel";
import { useCalendarTranslation } from "./locales";

export type ScheduleTaxonomyTab = "working-schedules" | "event-types";

export interface CalendarSchedulesAndEventTypesPanelProps {
  activeTenantId?: string | null;
  eventKinds?: any[];
  defaultTab?: ScheduleTaxonomyTab;
}

/**
 * Unified Working Hours & Calendar Event Types Panel
 * Combines Working Hours & Operational Shifts alongside Schedule & Event Types
 * into a single tabbed settings view.
 */
export const CalendarSchedulesAndEventTypesPanel: React.FC<
  CalendarSchedulesAndEventTypesPanelProps
> = ({ activeTenantId, eventKinds: propEventKinds, defaultTab = "working-schedules" }) => {
  const { t } = useCalendarTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get("tab");

  const resolvedInitialTab: ScheduleTaxonomyTab =
    queryTab === "event-types" || queryTab === "working-schedules"
      ? queryTab
      : defaultTab;

  const [activeTab, setActiveTab] = useState<ScheduleTaxonomyTab>(resolvedInitialTab);
  const [liveEventKinds, setLiveEventKinds] = useState<any[]>(() =>
    Array.isArray(propEventKinds) && propEventKinds.length > 0
      ? propEventKinds
      : calendarEventKindsStore.getKinds(activeTenantId)
  );

  useEffect(() => {
    if (queryTab === "event-types" || queryTab === "working-schedules") {
      setActiveTab(queryTab);
    } else if (defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [queryTab, defaultTab]);

  useEffect(() => {
    if (Array.isArray(propEventKinds) && propEventKinds.length > 0) {
      setLiveEventKinds(propEventKinds);
      return;
    }
    setLiveEventKinds(calendarEventKindsStore.getKinds(activeTenantId));
  }, [propEventKinds, activeTenantId]);

  useEffect(() => {
    const syncKinds = () => {
      setLiveEventKinds(calendarEventKindsStore.getKinds(activeTenantId));
    };
    window.addEventListener("spr_calendar_event_kinds_updated", syncKinds);
    window.addEventListener("spr_tenant_changed", syncKinds);
    return () => {
      window.removeEventListener("spr_calendar_event_kinds_updated", syncKinds);
      window.removeEventListener("spr_tenant_changed", syncKinds);
    };
  }, [activeTenantId]);

  const tabOptions = useMemo(
    () => [
      {
        value: "working-schedules" as const,
        label: t("workingHoursAndShifts", "Working Hours & Shifts"),
        icon: ClockIcon,
      },
      {
        value: "event-types" as const,
        label: t("calendarEventTypes", "Calendar Event Types"),
        icon: CalendarIcon,
      },
    ],
    [t]
  );

  const handleTabChange = (nextTab: ScheduleTaxonomyTab) => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("tab", nextTab);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="@container space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedSwitch<ScheduleTaxonomyTab>
          options={tabOptions}
          value={activeTab}
          onChange={handleTabChange}
          size="sm"
          ariaLabel={t("workingHoursAndShifts", "Working Hours & Event Types")}
        />
      </div>

      {activeTab === "working-schedules" ? (
        <WorkingSchedulesPanel activeTenantId={activeTenantId} />
      ) : (
        <EventTypesPanel activeTenantId={activeTenantId} eventKinds={liveEventKinds} />
      )}
    </div>
  );
};

export default CalendarSchedulesAndEventTypesPanel;
