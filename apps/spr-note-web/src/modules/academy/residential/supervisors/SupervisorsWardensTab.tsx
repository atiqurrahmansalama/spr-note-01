import React, { useState, useMemo } from 'react';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import BranchSelect from '@/components/selectors/BranchSelect';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import {
  TeacherIcon,
  BuildingOfficeIcon,
  UserIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import { getBranchDisplayName } from '@/utils/localStore';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useResidentialTranslation } from '../locales';
import type {
  ResidentialBuilding,
  DormitoryRoom,
  SupervisorPersonnel,
} from '@/types/residential';

export interface SupervisorsWardensTabProps {
  buildings: ResidentialBuilding[];
  rooms: DormitoryRoom[];
  loading?: boolean;
  onOpenRoomDetails: (room: DormitoryRoom) => void;
  onOpenBuildingDrawer: (building: ResidentialBuilding) => void;
}

export default function SupervisorsWardensTab({
  buildings,
  rooms,
  loading = false,
  onOpenRoomDetails,
  onOpenBuildingDrawer,
}: SupervisorsWardensTabProps) {
  const { t, formatNumber } = useResidentialTranslation();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();
  const [viewMode, setViewMode] = useState<'grid' | 'table'>(() => {
    try {
      return localStorage.getItem('spr_residential_supervisors_view') === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [supervisorBranchFilter, setSupervisorBranchFilter] = useState<string>('ALL');
  const [supervisorRoleFilter, setSupervisorRoleFilter] = useState<string>('ALL');

  const handleViewModeChange = (mode: 'grid' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_residential_supervisors_view', mode);
    } catch {}
  };

  const roleFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: t('labels.allRoles', 'All Roles') },
      { value: 'WARDEN', label: t('roles.WARDEN', 'Floor Warden') },
      { value: 'SUPERVISOR', label: t('roles.SUPERVISOR', 'Room Supervisor') },
      { value: 'PREFECT', label: t('roles.PREFECT', 'Student Prefect') },
    ],
    [t]
  );

  const supervisorsList = useMemo<SupervisorPersonnel[]>(() => {
    const list: SupervisorPersonnel[] = [];
    const safeBuildings = Array.isArray(buildings) ? buildings : [];
    const safeRooms = Array.isArray(rooms) ? rooms : [];

    safeBuildings.forEach((b) => {
      if (b && (b.warden_name || b.warden)) {
        const roomCount = b.total_rooms_count ?? safeRooms.filter((r) => String(r?.building) === String(b.id)).length;
        list.push({
          id: `warden_${b.id}`,
          name: b.warden_name || t('roles.WARDEN', 'Floor Warden'),
          role: t('roles.WARDEN', 'Floor Warden'),
          role_type: 'WARDEN',
          jurisdiction: b.name || t('tabs.buildings', 'Building'),
          sub_title: `${t('labels.floorsCount', '{{count}} Floors', {
            count: formatNumber(b.total_floors || 1),
          })} • ${t('labels.roomsCount', '{{count}} Rooms', { count: formatNumber(roomCount) })}`,
          branch: String(b.branch || ''),
          branch_name: b.branch_name || t('labels.mainCampus', 'Main Campus'),
          scope: t('labels.roomsManagedScope', '{{count}} Rooms Managed', {
            count: formatNumber(roomCount),
          }),
          raw_type: 'BUILDING',
          raw: b,
        });
      }
    });

    safeRooms.forEach((r) => {
      if (r && (r.supervisor_name || r.supervisor)) {
        list.push({
          id: `sup_${r.id}`,
          name: r.supervisor_name || t('roles.SUPERVISOR', 'Room Supervisor'),
          role: t('roles.SUPERVISOR', 'Room Supervisor'),
          role_type: 'SUPERVISOR',
          jurisdiction: `${t('labels.roomLabelPrefix', 'Room {{num}}', { num: r.room_number || '' })}${
            r.room_name ? ` (${r.room_name})` : ''
          }`,
          sub_title: `${r.building_name || t('labels.mainHall', 'Main Hall')} • ${t(
            'labels.floorShort',
            'Floor {{num}}',
            { num: formatNumber(r.floor_number || 1) }
          )}`,
          branch: String(r.branch || ''),
          branch_name: r.branch_name || t('labels.mainCampus', 'Main Campus'),
          scope: t('labels.bedCapacityScope', '{{count}} Bed Capacity', {
            count: formatNumber(r.max_capacity || 1),
          }),
          raw_type: 'ROOM',
          raw: r,
        });
      }

      if (r && (r.prefect_name || r.prefect)) {
        list.push({
          id: `prefect_${r.id}`,
          name: r.prefect_name || t('roles.PREFECT', 'Student Prefect'),
          role: t('roles.PREFECT', 'Student Prefect'),
          role_type: 'PREFECT',
          jurisdiction: `${t('labels.roomLabelPrefix', 'Room {{num}}', { num: r.room_number || '' })}${
            r.room_name ? ` (${r.room_name})` : ''
          }`,
          sub_title: `${r.building_name || t('labels.mainHall', 'Main Hall')} • ${t(
            'labels.floorShort',
            'Floor {{num}}',
            { num: formatNumber(r.floor_number || 1) }
          )}`,
          branch: String(r.branch || ''),
          branch_name: r.branch_name || t('labels.mainCampus', 'Main Campus'),
          scope: t('labels.studentMonitorScope', 'Room Student Monitor'),
          raw_type: 'ROOM',
          raw: r,
        });
      }
    });

    return list;
  }, [buildings, rooms, formatNumber, t]);

  const filteredSupervisors = useMemo(() => {
    const q = globalQuery.toLowerCase().trim();
    return supervisorsList.filter((s) => {
      if (!s) return false;
      if (supervisorBranchFilter !== 'ALL' && s.branch !== String(supervisorBranchFilter)) return false;
      if (supervisorRoleFilter !== 'ALL' && s.role_type !== supervisorRoleFilter) return false;
      if (q) {
        return (
          (s.name || '').toLowerCase().includes(q) ||
          (s.jurisdiction || '').toLowerCase().includes(q) ||
          (s.sub_title || '').toLowerCase().includes(q) ||
          (s.role || '').toLowerCase().includes(q) ||
          (s.branch_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [supervisorsList, supervisorBranchFilter, supervisorRoleFilter, globalQuery]);

  const hasActiveFilters =
    Boolean(globalQuery.trim()) ||
    supervisorBranchFilter !== 'ALL' ||
    supervisorRoleFilter !== 'ALL';

  const activeFilterCount = [
    Boolean(globalQuery.trim()),
    supervisorBranchFilter !== 'ALL',
    supervisorRoleFilter !== 'ALL',
  ].filter(Boolean).length;

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (globalQuery.trim()) items.push({ label: t('labels.searchSupervisors', 'Search'), value: `"${globalQuery.trim()}"` });
    if (supervisorRoleFilter !== 'ALL') {
      const m = roleFilterOptions.find((o) => o.value === supervisorRoleFilter);
      if (m) items.push({ label: t('labels.roleDesignation', 'Role'), value: m.label });
    }
    return items;
  }, [globalQuery, roleFilterOptions, supervisorRoleFilter, t]);

  const handleResetFilters = () => {
    setGlobalQuery('');
    setSupervisorBranchFilter('ALL');
    setSupervisorRoleFilter('ALL');
  };

  const handleOpenArea = (row: SupervisorPersonnel) => {
    if (row.raw_type === 'ROOM') {
      onOpenRoomDetails(row.raw as DormitoryRoom);
    } else if (row.raw_type === 'BUILDING') {
      onOpenBuildingDrawer(row.raw as ResidentialBuilding);
    }
  };

  const getRoleBadgeTone = (roleType: SupervisorPersonnel['role_type']) => {
    if (roleType === 'WARDEN') return 'bg-[var(--accent-main)]/15 theme-accent';
    if (roleType === 'SUPERVISOR') return 'bg-sky-500/15 text-sky-600 dark:text-sky-400';
    return 'theme-bg-app theme-text-secondary';
  };

  const supervisorColumns = useMemo<Column<SupervisorPersonnel>[]>(
    () => [
      {
        key: 'serial',
        label: t('labels.sl', 'SL'),
        width: 56,
        minWidth: 56,
        align: 'center',
        render: (_row, idx) => (
          <span className="text-xs font-mono font-semibold theme-text-secondary">
            {formatNumber((idx ?? 0) + 1)}
          </span>
        ),
      },
      {
        key: 'name',
        label: t('labels.personnelName', 'Personnel Name'),
        sortable: true,
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl theme-bg-accent-soft flex items-center justify-center shrink-0">
              {row.role_type === 'WARDEN' ? (
                <BuildingOfficeIcon className="w-4 h-4 theme-accent" />
              ) : row.role_type === 'SUPERVISOR' ? (
                <TeacherIcon className="w-4 h-4 theme-accent" />
              ) : (
                <UserIcon className="w-4 h-4 theme-accent" />
              )}
            </div>
            <div className="min-w-0">
              <span className="font-bold text-xs theme-text-primary block truncate">{row.name}</span>
              <span className="text-[11px] theme-text-secondary truncate block">
                {getBranchDisplayName(row.branch_name || row.branch)}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'role',
        label: t('labels.roleDesignation', 'Role / Designation'),
        sortable: true,
        render: (row) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 ${getRoleBadgeTone(
              row.role_type
            )}`}
          >
            {row.role}
          </span>
        ),
      },
      {
        key: 'jurisdiction',
        label: t('labels.assignedJurisdiction', 'Assigned Jurisdiction'),
        render: (row) => (
          <div className="text-xs">
            <span className="font-semibold theme-text-primary block">{row.jurisdiction}</span>
            <span className="text-[11px] theme-text-secondary">{row.sub_title}</span>
          </div>
        ),
      },
      {
        key: 'scope',
        label: t('labels.scopeOversight', 'Scope / Oversight'),
        render: (row) => (
          <span className="text-xs font-semibold theme-text-secondary">{row.scope}</span>
        ),
      },
      {
        key: 'actions',
        label: t('labels.actions', 'Actions'),
        width: 110,
        minWidth: 110,
        align: 'right',
        render: (row) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <CustomButton type="button" variant="sub" size="xs" onClick={() => handleOpenArea(row)}>
              {t('actions.viewDetails', 'View Details')}
            </CustomButton>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onOpenRoomDetails, onOpenBuildingDrawer, formatNumber, t]
  );

  return (
    <div className="space-y-4 @container animate-fade-in">
      <FilterBox
        variant="card"
        showCardWrapper={true}
        collapsible={false}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        scopeItems={scopeItems}
        className="!rounded-3xl p-3 @[520px]:p-4"
        primaryRow={
          <div className="flex flex-col @[680px]:flex-row @[680px]:items-end @[680px]:justify-between gap-3 w-full">
            <div className="grid grid-cols-2 gap-3 w-full @[680px]:w-auto @[680px]:flex-1 @[680px]:max-w-xl items-end">
              <BranchSelect
                label={t('labels.campusBranch', 'Campus / Branch')}
                value={supervisorBranchFilter}
                onChange={(val: string) => setSupervisorBranchFilter(val || 'ALL')}
                allowAll={true}
                allLabel={t('labels.allBranches', 'All Branches')}
                searchable={false}
                size="md"
              />
              <CustomSelect
                label={t('labels.roleDesignation', 'Role / Designation')}
                options={roleFilterOptions}
                value={supervisorRoleFilter}
                onChange={(val: string) => setSupervisorRoleFilter(val || 'ALL')}
                searchable={false}
                size="md"
              />
            </div>

            <div className="flex items-center justify-end shrink-0">
              <ViewModeToggle
                viewMode={viewMode}
                onChange={handleViewModeChange}
                className="!py-1.5 !px-3 !rounded-xl"
              />
            </div>
          </div>
        }
      />

      {loading ? (
        <div className="p-12 text-center text-xs theme-text-secondary">
          {t('loadingSupervisors', 'Loading supervisors & wardens...')}
        </div>
      ) : filteredSupervisors.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="md"
          icon={TeacherIcon}
          iconVariant="accent"
          iconClassName="!border-0"
          title={t('empty.supervisorsTitle', 'No Supervisors Assigned')}
          description={t(
            'empty.supervisorsDesc',
            'Assign wardens, room supervisors, or student prefects to see them here.'
          )}
          action={
            hasActiveFilters
              ? {
                  label: t('actions.cancel', 'Reset'),
                  icon: RefreshIcon,
                  variant: 'surface',
                  size: 'sm',
                  onClick: handleResetFilters,
                }
              : undefined
          }
          className="rounded-3xl theme-bg-surface shadow-xs py-10"
        />
      ) : viewMode === 'table' ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip">
          <DataTable
            columns={supervisorColumns}
            data={filteredSupervisors}
            keyExtractor={(item) => item.id}
            onRowClick={(item) => handleOpenArea(item)}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[900px]:grid-cols-3 gap-4">
          {filteredSupervisors.map((row) => (
            <div
              key={row.id}
              onClick={() => handleOpenArea(row)}
              className="p-4 rounded-3xl theme-bg-surface hover:shadow-md transition-all shadow-xs flex flex-col justify-between space-y-3 cursor-pointer group select-none border-0 @container"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft flex items-center justify-center shrink-0">
                      {row.role_type === 'WARDEN' ? (
                        <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
                      ) : row.role_type === 'SUPERVISOR' ? (
                        <TeacherIcon className="w-5 h-5 theme-accent" />
                      ) : (
                        <UserIcon className="w-5 h-5 theme-accent" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold theme-text-primary group-hover:theme-accent leading-tight truncate">
                        {row.name}
                      </h4>
                      <p className="hidden @[480px]:block text-xs theme-text-secondary truncate mt-0.5">
                        {getBranchDisplayName(row.branch_name || row.branch)}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 border-0 ${getRoleBadgeTone(
                      row.role_type
                    )}`}
                  >
                    {row.role}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl theme-bg-app space-y-0.5 border-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                    {t('labels.assignedArea', 'Assigned Area')}
                  </span>
                  <span className="text-xs font-bold theme-text-primary block truncate">
                    {row.jurisdiction}
                  </span>
                  <span className="hidden @[480px]:block text-[11px] theme-text-secondary truncate">
                    {row.sub_title}
                  </span>
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between text-[11px] theme-text-secondary gap-2">
                <span className="truncate">{row.scope}</span>
                <span className="font-semibold theme-accent shrink-0">
                  {t('actions.viewArea', 'View Area')} <span className="rtl:rotate-180 inline-block">&rarr;</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
