import React, { useState, useEffect } from "react";
import CompactTaxonomyManager from "../../../../components/common/CompactTaxonomyManager";
import { ClockIcon } from "../../../../components/ui/Icons";
import {
  calendarWorkingSchedulesStore,
  calendarWorkingScheduleKindsStore,
} from "../../../../utils/localStore";

export interface WorkingSchedulesPanelProps {
  activeTenantId?: string | null;
  scheduleKinds?: any[];
}

export const workingSchedulesSectionConfig = {
  id: "working-schedules",
  group: "Calendar & Schedules",
  title: "Working Hours & Types",
  description: "Manage operational shifts, faculty timing presets, and working schedule types",
  icon: ClockIcon,
};

/**
 * Working Hours & Types Taxonomy Panel
 * Supports configurable Working Types (Regular Shift, Morning Shift, Evening Shift, etc.)
 * via inline type management mirroring Calendar Events & Types.
 */
export const WorkingSchedulesPanel: React.FC<WorkingSchedulesPanelProps> = ({
  activeTenantId,
  scheduleKinds: propScheduleKinds,
}) => {
  const [liveKinds, setLiveKinds] = useState<any[]>(() =>
    Array.isArray(propScheduleKinds) && propScheduleKinds.length > 0
      ? propScheduleKinds
      : calendarWorkingScheduleKindsStore.getKinds(activeTenantId)
  );

  useEffect(() => {
    if (Array.isArray(propScheduleKinds) && propScheduleKinds.length > 0) {
      setLiveKinds(propScheduleKinds);
      return;
    }
    setLiveKinds(calendarWorkingScheduleKindsStore.getKinds(activeTenantId));
  }, [propScheduleKinds, activeTenantId]);

  useEffect(() => {
    const syncKinds = () => {
      setLiveKinds(calendarWorkingScheduleKindsStore.getKinds(activeTenantId));
    };
    window.addEventListener("spr_calendar_working_schedule_kinds_updated", syncKinds);
    window.addEventListener("spr_tenant_changed", syncKinds);
    return () => {
      window.removeEventListener("spr_calendar_working_schedule_kinds_updated", syncKinds);
      window.removeEventListener("spr_tenant_changed", syncKinds);
    };
  }, [activeTenantId]);

  return (
    <CompactTaxonomyManager
      title="Working Hours & Types"
      description="Manage operational shifts, lecture sessions, faculty duty hours, and configurable working schedule types."
      fetchItems={async () => calendarWorkingSchedulesStore.getSchedules(activeTenantId)}
      createItem={async (payload: any) =>
        calendarWorkingSchedulesStore.addSchedule(activeTenantId, payload)
      }
      updateItem={async (id: any, payload: any) =>
        calendarWorkingSchedulesStore.updateSchedule(activeTenantId, id, payload)
      }
      deleteItem={async (id: any) =>
        calendarWorkingSchedulesStore.deleteSchedule(activeTenantId, id)
      }
      itemTypeName="Working Schedule"
      typeOptions={liveKinds}
      typeLabel="Working Type"
      onManageTypes={true}
      hideStatus={true}
      icon={ClockIcon}
    />
  );
};

export default WorkingSchedulesPanel;
