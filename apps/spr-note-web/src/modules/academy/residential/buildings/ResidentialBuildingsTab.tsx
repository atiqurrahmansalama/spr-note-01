import React, { useState, useMemo } from 'react';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import BranchSelect from '@/components/selectors/BranchSelect';
import ActionMenu from '@/components/ui/ActionMenu';
import {
  BuildingOfficeIcon,
  EditIcon,
  TrashIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import { getBranchDisplayName } from '@/utils/localStore';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useResidentialTranslation } from '../locales';
import type { ResidentialBuilding, DormitoryRoom, BedAllocation } from '@/types/residential';

export interface ResidentialBuildingsTabProps {
  buildings: ResidentialBuilding[];
  rooms: DormitoryRoom[];
  beds: BedAllocation[];
  loading?: boolean;
  onOpenBuildingDrawer: (building?: ResidentialBuilding | null) => void;
  onDeleteBuilding: (building: ResidentialBuilding) => void;
}

export default function ResidentialBuildingsTab({
  buildings,
  rooms,
  beds,
  loading = false,
  onOpenBuildingDrawer,
  onDeleteBuilding,
}: ResidentialBuildingsTabProps) {
  const { t, formatNumber } = useResidentialTranslation();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();
  const [viewMode, setViewMode] = useState<'grid' | 'table'>(() => {
    try {
      return localStorage.getItem('spr_residential_buildings_view') === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [buildingBranchFilter, setBuildingBranchFilter] = useState<string>('ALL');

  const handleViewModeChange = (mode: 'grid' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_residential_buildings_view', mode);
    } catch {}
  };

  const getBuildingMetrics = (row: ResidentialBuilding) => {
    const bldRooms = (Array.isArray(rooms) ? rooms : []).filter(
      (r) => String(r?.building) === String(row.id)
    );
    const roomCount = row.total_rooms_count ?? bldRooms.length;
    const totalCapacity =
      row.total_capacity ?? bldRooms.reduce((sum, r) => sum + (Number(r.max_capacity) || 0), 0);
    const bldBeds = (Array.isArray(beds) ? beds : []).filter(
      (b) => String(b?.building) === String(row.id) || (row.name && b?.building_name === row.name)
    );
    const occupied =
      row.occupied_seats_count ?? bldBeds.filter((b) => b?.status === 'OCCUPIED').length;
    const pct = totalCapacity > 0 ? Math.min(100, Math.round((occupied / totalCapacity) * 100)) : 0;
    return { roomCount, totalCapacity, occupied, pct };
  };

  const filteredBuildings = useMemo(() => {
    const safeBuildings = Array.isArray(buildings) ? buildings : [];
    const q = globalQuery.toLowerCase().trim();
    return safeBuildings.filter((b) => {
      if (!b) return false;
      if (buildingBranchFilter !== 'ALL' && String(b.branch || '') !== String(buildingBranchFilter)) {
        return false;
      }
      if (q) {
        return (
          (b.name || '').toLowerCase().includes(q) ||
          (b.code || '').toLowerCase().includes(q) ||
          (b.warden_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [buildings, buildingBranchFilter, globalQuery]);

  const hasActiveFilters = Boolean(globalQuery.trim()) || buildingBranchFilter !== 'ALL';
  const activeFilterCount = (globalQuery.trim() ? 1 : 0) + (buildingBranchFilter !== 'ALL' ? 1 : 0);

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (globalQuery.trim()) {
      items.push({ label: t('labels.searchBuildings', 'Search'), value: `"${globalQuery.trim()}"` });
    }
    if (buildingBranchFilter !== 'ALL') {
      items.push({ label: t('labels.campusBranch', 'Branch'), value: buildingBranchFilter });
    }
    return items;
  }, [buildingBranchFilter, globalQuery, t]);

  const handleResetFilters = () => {
    setGlobalQuery('');
    setBuildingBranchFilter('ALL');
  };

  const buildingColumns = useMemo<Column<ResidentialBuilding>[]>(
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
        label: t('labels.buildingName', 'Building Name'),
        sortable: true,
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl theme-bg-accent-soft flex items-center justify-center shrink-0">
              <BuildingOfficeIcon className="w-4 h-4 theme-accent" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-xs theme-text-primary block truncate">{row.name}</span>
              {row.code && (
                <span className="text-[10px] font-mono theme-text-secondary block truncate">
                  {row.code}
                </span>
              )}
            </div>
          </div>
        ),
      },
      {
        key: 'branch',
        label: t('labels.campusBranch', 'Campus / Branch'),
        render: (row) => (
          <span className="text-xs font-semibold theme-text-primary">
            {getBranchDisplayName(row.branch_name || row.branch) || t('labels.mainCampus', 'Main Campus')}
          </span>
        ),
      },
      {
        key: 'floors',
        label: t('labels.totalFloors', 'Total Floors'),
        render: (row) => (
          <span className="text-xs font-semibold theme-text-secondary">
            {t('labels.floorsCount', '{{count}} Floors', { count: formatNumber(row.total_floors || 1) })}
          </span>
        ),
      },
      {
        key: 'warden',
        label: t('labels.warden', 'Warden'),
        render: (row) => (
          <span className="text-xs font-medium theme-text-primary">
            {row.warden_name || t('labels.unassigned', 'Unassigned')}
          </span>
        ),
      },
      {
        key: 'rooms_count',
        label: t('labels.occupancyStatus', 'Occupancy Status'),
        render: (row) => {
          const { roomCount, totalCapacity, occupied, pct } = getBuildingMetrics(row);
          return (
            <div className="w-36 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="theme-text-secondary">
                  {formatNumber(roomCount)} · {formatNumber(occupied)}/{formatNumber(totalCapacity)}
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
                  label: t('actions.editBuilding', 'Edit Building'),
                  icon: EditIcon,
                  onClick: () => onOpenBuildingDrawer(row),
                },
                {
                  label: t('actions.removeBuilding', 'Remove Building'),
                  icon: TrashIcon,
                  variant: 'danger',
                  onClick: () => onDeleteBuilding(row),
                },
              ]}
            />
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rooms, beds, onOpenBuildingDrawer, onDeleteBuilding, formatNumber, t]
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
          <div className="flex flex-col @[560px]:flex-row @[560px]:items-end @[560px]:justify-between gap-3 w-full">
            <div className="w-full @[560px]:w-64">
              <BranchSelect
                label={t('labels.campusBranch', 'Campus / Branch')}
                value={buildingBranchFilter}
                onChange={(val: string) => setBuildingBranchFilter(val || 'ALL')}
                allowAll={true}
                allLabel={t('labels.allBranches', 'All Branches')}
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
          {t('loadingBuildings', 'Loading residential buildings...')}
        </div>
      ) : filteredBuildings.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="md"
          icon={BuildingOfficeIcon}
          iconVariant="accent"
          iconClassName="!border-0"
          title={t('empty.buildingsTitle', 'No Residential Buildings Found')}
          description={t(
            'empty.buildingsDesc',
            'Create your campus residential blocks to organize dormitory halls.'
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
            columns={buildingColumns}
            data={filteredBuildings}
            keyExtractor={(item) => item.id}
            onRowClick={(item) => onOpenBuildingDrawer(item)}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[900px]:grid-cols-3 gap-4">
          {filteredBuildings.map((row) => {
            const { roomCount, totalCapacity, occupied, pct } = getBuildingMetrics(row);
            return (
              <div
                key={row.id}
                onClick={() => onOpenBuildingDrawer(row)}
                className="p-4 rounded-3xl theme-bg-surface hover:shadow-md transition-all shadow-xs flex flex-col justify-between space-y-3.5 select-none border-0 cursor-pointer @container"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft flex items-center justify-center shrink-0">
                        <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold theme-text-primary leading-tight truncate">
                          {row.name}
                        </h4>
                        <p className="hidden @[480px]:block text-xs theme-text-secondary truncate mt-0.5">
                          {getBranchDisplayName(row.branch_name || row.branch) || t('labels.mainCampus', 'Main Campus')}
                        </p>
                      </div>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <ActionMenu
                        align="right"
                        variant="ghost"
                        items={[
                          {
                            label: t('actions.editBuilding', 'Edit Building'),
                            icon: EditIcon,
                            onClick: () => onOpenBuildingDrawer(row),
                          },
                          {
                            label: t('actions.removeBuilding', 'Remove Building'),
                            icon: TrashIcon,
                            variant: 'danger',
                            onClick: () => onDeleteBuilding(row),
                          },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-2xl theme-bg-app border-0">
                      <span className="text-[10px] theme-text-secondary block">
                        {t('labels.totalRooms', 'Total Rooms')}
                      </span>
                      <span className="font-bold theme-text-primary">
                        {t('labels.roomsCount', '{{count}} Rooms', { count: formatNumber(roomCount) })}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-2xl theme-bg-app border-0">
                      <span className="text-[10px] theme-text-secondary block">
                        {t('labels.activeOccupants', 'Active Occupants')}
                      </span>
                      <span className="font-bold theme-text-primary">
                        {formatNumber(occupied)}/{formatNumber(totalCapacity)}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full theme-bg-app overflow-hidden">
                    <div
                      className="h-full theme-bg-accent rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between text-[11px] theme-text-secondary gap-2">
                  <span className="truncate">
                    {t('labels.warden', 'Warden')}: {row.warden_name || t('labels.unassigned', 'Unassigned')}
                  </span>
                  <span className="font-semibold shrink-0">
                    {t('labels.floorsCount', '{{count}} Floors', { count: formatNumber(row.total_floors || 1) })}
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
