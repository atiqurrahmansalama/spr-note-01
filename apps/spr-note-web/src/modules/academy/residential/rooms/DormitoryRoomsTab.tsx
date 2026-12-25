import React, { useState, useMemo } from 'react';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import CustomSelect from '@/components/ui/CustomSelect';
import BranchSelect from '@/components/selectors/BranchSelect';
import ResidentialBuildingSelect from '@/components/selectors/ResidentialBuildingSelect';
import ActionMenu from '@/components/ui/ActionMenu';
import {
  HomeIcon,
  UsersIcon,
  UserIcon,
  BuildingOfficeIcon,
  ChecklistIcon,
  EditIcon,
  TrashIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import { getBranchDisplayName } from '@/utils/localStore';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useResidentialTranslation } from '../locales';
import { getBedStatusTone } from '../utils';
import type { ResidentialBuilding, DormitoryRoom, BedAllocation } from '@/types/residential';

export interface DormitoryRoomsTabProps {
  buildings?: ResidentialBuilding[];
  rooms: DormitoryRoom[];
  beds: BedAllocation[];
  loading?: boolean;
  onOpenRoomDrawer: (room?: DormitoryRoom | null) => void;
  onOpenRoomDetails: (room: DormitoryRoom) => void;
  onDeleteRoom: (room: DormitoryRoom) => void;
}

export default function DormitoryRoomsTab({
  buildings = [],
  rooms,
  beds,
  loading = false,
  onOpenRoomDrawer,
  onOpenRoomDetails,
  onDeleteRoom,
}: DormitoryRoomsTabProps) {
  const { t, formatNumber } = useResidentialTranslation();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();
  const [viewMode, setViewMode] = useState<'grid' | 'table'>(() => {
    try {
      return localStorage.getItem('spr_residential_rooms_view') === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [buildingFilter, setBuildingFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const handleViewModeChange = (mode: 'grid' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_residential_rooms_view', mode);
    } catch {}
  };

  const roomTypeFilters = useMemo(
    () => [
      { value: 'ALL', label: t('labels.allCategories', 'All Categories') },
      { value: 'STUDENT_DORM', label: t('roomTypes.STUDENT_DORM', 'Student Dormitory') },
      { value: 'FACULTY_QUARTER', label: t('roomTypes.FACULTY_QUARTER', 'Faculty Quarter') },
      { value: 'GUEST_ROOM', label: t('roomTypes.GUEST_ROOM', 'Guest Room') },
      { value: 'STUDY_HALL', label: t('roomTypes.STUDY_HALL', 'Study Hall') },
    ],
    [t]
  );

  const statusFilters = useMemo(
    () => [
      { value: 'ALL', label: t('labels.allStatuses', 'All Statuses') },
      { value: 'AVAILABLE', label: t('occupancyFilters.AVAILABLE', 'Available Vacancies') },
      { value: 'FULL', label: t('occupancyFilters.FULL', 'Fully Occupied') },
    ],
    [t]
  );

  const getRoomBeds = (room: DormitoryRoom) => {
    const fromState = (Array.isArray(beds) ? beds : []).filter(
      (b) => b && String(b.room) === String(room.id)
    );
    if (fromState.length > 0) return fromState;
    return Array.isArray(room.beds) ? room.beds : [];
  };

  // Reused project KPI MetricsGrid (variant="kpi", identical to Finance & Progress Reports)
  const kpiItems = useMemo<MetricItem[]>(() => {
    const safeRooms = Array.isArray(rooms) ? rooms : [];
    const totalRooms = safeRooms.length;
    const totalCapacity = safeRooms.reduce((acc, r) => acc + (Number(r?.max_capacity) || 0), 0);
    const occupiedCount = (Array.isArray(beds) ? beds : []).filter(
      (b) => b?.status === 'OCCUPIED'
    ).length;
    const vacantCount = Math.max(0, totalCapacity - occupiedCount);
    const occupancyRate = totalCapacity > 0 ? Math.round((occupiedCount / totalCapacity) * 100) : 0;

    return [
      {
        id: 'total_rooms',
        label: t('labels.totalRooms', 'Total Rooms'),
        value: formatNumber(totalRooms),
        icon: HomeIcon,
        color: 'indigo',
      },
      {
        id: 'total_capacity',
        label: t('labels.totalBedCapacity', 'Total Bed Capacity'),
        value: formatNumber(totalCapacity),
        icon: UsersIcon,
        color: 'sky',
      },
      {
        id: 'occupied_beds',
        label: t('labels.occupiedBeds', 'Occupied Beds'),
        value: formatNumber(occupiedCount),
        icon: UserIcon,
        color: 'emerald',
      },
      {
        id: 'vacant_beds',
        label: t('labels.vacantBeds', 'Vacant Beds'),
        value: formatNumber(vacantCount),
        icon: BuildingOfficeIcon,
        color: 'accent',
      },
      {
        id: 'occupancy_rate',
        label: t('labels.occupancyRate', 'Occupancy Rate'),
        value: `${formatNumber(occupancyRate)}%`,
        icon: ChecklistIcon,
        color: occupancyRate > 90 ? 'amber' : 'purple',
      },
    ];
  }, [rooms, beds, formatNumber, t]);

  const filteredRooms = useMemo(() => {
    const safeRooms = Array.isArray(rooms) ? rooms : [];
    const q = globalQuery.toLowerCase().trim();
    return safeRooms.filter((r) => {
      if (!r) return false;
      if (branchFilter !== 'ALL' && String(r.branch || '') !== String(branchFilter)) return false;
      if (buildingFilter !== 'ALL' && String(r.building || '') !== String(buildingFilter)) return false;
      if (typeFilter !== 'ALL' && r.room_type !== typeFilter) return false;

      const roomBeds = getRoomBeds(r);
      const occ = r.occupied_seats_count ?? roomBeds.filter((b) => b.status === 'OCCUPIED').length;
      const cap = Number(r.max_capacity) || 1;

      if (statusFilter === 'AVAILABLE' && occ >= cap) return false;
      if (statusFilter === 'FULL' && occ < cap) return false;

      if (q) {
        return (
          (r.room_number || '').toLowerCase().includes(q) ||
          (r.room_name || '').toLowerCase().includes(q) ||
          (r.building_name || '').toLowerCase().includes(q) ||
          (r.supervisor_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rooms, beds, branchFilter, buildingFilter, typeFilter, statusFilter, globalQuery]);

  const hasActiveFilters =
    Boolean(globalQuery.trim()) ||
    branchFilter !== 'ALL' ||
    buildingFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const activeFilterCount = [
    Boolean(globalQuery.trim()),
    branchFilter !== 'ALL',
    buildingFilter !== 'ALL',
    typeFilter !== 'ALL',
    statusFilter !== 'ALL',
  ].filter(Boolean).length;

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (globalQuery.trim()) items.push({ label: t('labels.searchRooms', 'Search'), value: `"${globalQuery.trim()}"` });
    if (typeFilter !== 'ALL') {
      const m = roomTypeFilters.find((o) => o.value === typeFilter);
      if (m) items.push({ label: t('labels.category', 'Category'), value: m.label });
    }
    if (statusFilter !== 'ALL') {
      const m = statusFilters.find((o) => o.value === statusFilter);
      if (m) items.push({ label: t('labels.occupancy', 'Occupancy'), value: m.label });
    }
    return items;
  }, [globalQuery, roomTypeFilters, statusFilter, statusFilters, t, typeFilter]);

  const handleResetFilters = () => {
    setGlobalQuery('');
    setBranchFilter('ALL');
    setBuildingFilter('ALL');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
  };

  const roomColumns = useMemo<Column<DormitoryRoom>[]>(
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
        key: 'room_number',
        label: t('labels.room', 'Room'),
        sortable: true,
        render: (row) => (
          <div
            onClick={() => onOpenRoomDetails(row)}
            className="cursor-pointer group flex items-center gap-2.5"
          >
            <div className="w-8 h-8 rounded-xl theme-bg-accent-soft flex items-center justify-center font-bold text-xs theme-accent shrink-0">
              {row.room_number}
            </div>
            <div className="min-w-0">
              <span className="font-bold text-xs theme-text-primary group-hover:theme-accent block truncate">
                {t('labels.roomLabelPrefix', 'Room {{num}}', { num: row.room_number })}
              </span>
              {row.room_name && (
                <span className="text-[11px] theme-text-secondary block truncate">
                  {row.room_name}
                </span>
              )}
            </div>
          </div>
        ),
      },
      {
        key: 'building',
        label: t('labels.buildingAndFloor', 'Building & Floor'),
        sortable: true,
        render: (row) => (
          <div className="text-xs">
            <span className="font-semibold theme-text-primary block">
              {row.building_name || t('labels.mainHall', 'Main Hall')}
            </span>
            <span className="text-[11px] theme-text-secondary">
              {t('labels.floorShort', 'Floor {{num}}', { num: formatNumber(row.floor_number || 1) })} •{' '}
              {getBranchDisplayName(row.branch_name || row.branch) || t('labels.mainCampus', 'Main Campus')}
            </span>
          </div>
        ),
      },
      {
        key: 'category',
        label: t('labels.category', 'Category'),
        render: (row) => (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider theme-bg-app theme-text-secondary border-0">
            {t(`roomTypes.${row.room_type}`, row.room_type ? row.room_type.replace(/_/g, ' ') : 'STUDENT DORM')}
          </span>
        ),
      },
      {
        key: 'capacity',
        label: t('labels.occupancyStatus', 'Occupancy Status'),
        render: (row) => {
          const roomBeds = getRoomBeds(row);
          const occ = row.occupied_seats_count ?? roomBeds.filter((b) => b.status === 'OCCUPIED').length;
          const cap = Number(row.max_capacity) || 1;
          const pct = Math.min(100, Math.round((occ / cap) * 100));

          return (
            <div className="w-36 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="theme-text-secondary">
                  {t('labels.bedsCount', '{{occ}}/{{cap}} Beds', {
                    occ: formatNumber(occ),
                    cap: formatNumber(cap),
                  })}
                </span>
                <span className="theme-text-primary">{formatNumber(pct)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full theme-bg-app overflow-hidden">
                <div
                  className="h-full theme-bg-accent rounded-full transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        key: 'supervisor',
        label: t('labels.supervisor', 'Supervisor'),
        render: (row) => (
          <div className="text-xs">
            <span className="font-medium theme-text-primary block">
              {row.supervisor_name || t('labels.unassigned', 'Unassigned')}
            </span>
            {row.prefect_name && (
              <span className="text-[10px] theme-text-secondary">
                {t('labels.prefect', 'Prefect')}: {row.prefect_name}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'actions',
        label: t('labels.actions', 'Actions'),
        width: 80,
        minWidth: 80,
        align: 'right',
        render: (row) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <ActionMenu
              align="right"
              variant="ghost"
              items={[
                {
                  label: t('actions.viewBedMatrix', 'View Bed Matrix'),
                  icon: ChecklistIcon,
                  onClick: () => onOpenRoomDetails(row),
                },
                {
                  label: t('actions.editRoom', 'Edit Room'),
                  icon: EditIcon,
                  onClick: () => onOpenRoomDrawer(row),
                },
                {
                  label: t('actions.removeRoom', 'Remove Room'),
                  icon: TrashIcon,
                  variant: 'danger',
                  onClick: () => onDeleteRoom(row),
                },
              ]}
            />
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [beds, onOpenRoomDetails, onOpenRoomDrawer, onDeleteRoom, formatNumber, t]
  );

  return (
    <div className="space-y-4 @container animate-fade-in">
      {/* Reused Project KPI Grid */}
      <MetricsGrid items={kpiItems} variant="kpi" cols={5} />

      {/* Reused FilterBox (No search bar — powered by Global Search; all dropdowns searchable=false) */}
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
          <div className="grid grid-cols-2 @[760px]:grid-cols-4 gap-3 w-full items-end">
            <BranchSelect
              label={t('labels.campusBranch', 'Campus / Branch')}
              value={branchFilter}
              onChange={(val: string) => setBranchFilter(val || 'ALL')}
              allowAll={true}
              allLabel={t('labels.allBranches', 'All Branches')}
              searchable={false}
              size="md"
            />
            <ResidentialBuildingSelect
              label={t('tabs.buildings', 'Building')}
              buildings={buildings}
              value={buildingFilter}
              onChange={(val: string) => setBuildingFilter(val || 'ALL')}
              allowAll={true}
              allLabel={t('labels.allBuildings', 'All Buildings')}
              branchId={branchFilter}
              searchable={false}
              size="md"
            />
            <CustomSelect
              label={t('labels.category', 'Category')}
              options={roomTypeFilters}
              value={typeFilter}
              onChange={(val: string) => setTypeFilter(val || 'ALL')}
              searchable={false}
              size="md"
            />
            <CustomSelect
              label={t('labels.occupancy', 'Occupancy')}
              options={statusFilters}
              value={statusFilter}
              onChange={(val: string) => setStatusFilter(val || 'ALL')}
              searchable={false}
              size="md"
            />
          </div>
        }
        footerActions={
          <ViewModeToggle
            viewMode={viewMode}
            onChange={handleViewModeChange}
            className="!py-1.5 !px-3 !rounded-xl"
          />
        }
      />

      {loading ? (
        <div className="p-12 text-center text-xs theme-text-secondary">
          {t('loadingRooms', 'Loading residential room records...')}
        </div>
      ) : filteredRooms.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="md"
          icon={HomeIcon}
          iconVariant="accent"
          iconClassName="!border-0"
          title={t('empty.roomsTitle', 'No Dormitory Rooms Found')}
          description={t(
            'empty.roomsDesc',
            'Start by adding residential rooms and allocating student beds.'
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
            columns={roomColumns}
            data={filteredRooms}
            keyExtractor={(item) => item.id}
            onRowClick={(item) => onOpenRoomDetails(item)}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[900px]:grid-cols-3 gap-4">
          {filteredRooms.map((row) => {
            const roomBeds = getRoomBeds(row);
            const occ = row.occupied_seats_count ?? roomBeds.filter((b) => b.status === 'OCCUPIED').length;
            const cap = Number(row.max_capacity) || 1;
            const pct = Math.min(100, Math.round((occ / cap) * 100));

            return (
              <div
                key={row.id}
                onClick={() => onOpenRoomDetails(row)}
                className="p-4 rounded-3xl theme-bg-surface hover:shadow-md transition-all shadow-xs flex flex-col justify-between space-y-3 cursor-pointer group select-none border-0 @container"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft flex items-center justify-center font-bold text-sm theme-accent shrink-0">
                        {row.room_number}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold theme-text-primary group-hover:theme-accent leading-tight truncate">
                          {t('labels.roomLabelPrefix', 'Room {{num}}', { num: row.room_number })}
                        </h4>
                        <p className="hidden @[480px]:block text-xs theme-text-secondary truncate mt-0.5">
                          {row.room_name || row.building_name || t('labels.mainHall', 'Main Hall')}
                        </p>
                      </div>
                    </div>

                    <div onClick={(e) => e.stopPropagation()}>
                      <ActionMenu
                        align="right"
                        variant="ghost"
                        items={[
                          {
                            label: t('actions.viewBedMatrix', 'View Bed Matrix'),
                            icon: ChecklistIcon,
                            onClick: () => onOpenRoomDetails(row),
                          },
                          {
                            label: t('actions.editRoom', 'Edit Room'),
                            icon: EditIcon,
                            onClick: () => onOpenRoomDrawer(row),
                          },
                          {
                            label: t('actions.removeRoom', 'Remove Room'),
                            icon: TrashIcon,
                            variant: 'danger',
                            onClick: () => onDeleteRoom(row),
                          },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="theme-text-secondary truncate">
                      {row.building_name || t('labels.mainHall', 'Main Hall')} •{' '}
                      {t('labels.floorShort', 'Floor {{num}}', { num: formatNumber(row.floor_number || 1) })}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider theme-bg-app theme-text-secondary shrink-0 border-0">
                      {t(`roomTypes.${row.room_type}`, row.room_type ? row.room_type.replace(/_/g, ' ') : 'STUDENT DORM')}
                    </span>
                  </div>

                  {roomBeds.length > 0 && (
                    <div className="grid grid-cols-4 @[440px]:grid-cols-6 gap-1">
                      {roomBeds.slice(0, 8).map((bed) => (
                        <div
                          key={bed.id}
                          className={`py-1 rounded-lg text-center text-[9px] font-mono font-bold border-0 ${getBedStatusTone(
                            bed.status
                          )}`}
                          title={`${bed.bed_number}: ${
                            bed.status === 'OCCUPIED'
                              ? bed.student_name || bed.staff_name || t('bedStatuses.OCCUPIED', 'Occupied')
                              : t(`bedStatuses.${bed.status}`, bed.status)
                          }`}
                        >
                          {bed.bed_number.replace('Bed-', '')}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="theme-text-secondary">
                        {t('labels.bedsCount', '{{occ}}/{{cap}} Beds', {
                          occ: formatNumber(occ),
                          cap: formatNumber(cap),
                        })}
                      </span>
                      <span className="theme-text-primary">{formatNumber(pct)}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full theme-bg-app overflow-hidden">
                      <div
                        className="h-full theme-bg-accent rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between text-[11px] theme-text-secondary gap-2">
                  <span className="truncate">
                    {t('labels.supervisor', 'Supervisor')}: {row.supervisor_name || t('labels.unassigned', 'Unassigned')}
                  </span>
                  <span className="font-semibold theme-accent shrink-0">
                    {t('actions.details', 'Details')} <span className="rtl:rotate-180 inline-block">&rarr;</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
