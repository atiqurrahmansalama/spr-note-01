import React, { useState, useMemo } from 'react';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import { ChecklistIcon, UserIcon, RefreshIcon } from '@/components/ui/Icons';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useResidentialTranslation } from '../locales';
import { getBedStatusTone } from '../utils';
import type { BedAllocation } from '@/types/residential';

export interface BedAllocationsTabProps {
  beds: BedAllocation[];
  loading?: boolean;
  onEditBed: (bed: BedAllocation) => void;
}

export default function BedAllocationsTab({
  beds,
  loading = false,
  onEditBed,
}: BedAllocationsTabProps) {
  const { t, formatNumber } = useResidentialTranslation();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();
  const [viewMode, setViewMode] = useState<'grid' | 'table'>(() => {
    try {
      return localStorage.getItem('spr_residential_beds_view') === 'grid' ? 'grid' : 'table';
    } catch {
      return 'table';
    }
  });
  const [bedStatusFilter, setBedStatusFilter] = useState<string>('ALL');

  const handleViewModeChange = (mode: 'grid' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_residential_beds_view', mode);
    } catch {}
  };

  const statusFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: t('labels.allStatuses', 'All Statuses') },
      { value: 'OCCUPIED', label: t('bedStatuses.OCCUPIED', 'Occupied') },
      { value: 'VACANT', label: t('bedStatuses.VACANT', 'Vacant') },
      { value: 'RESERVED', label: t('bedStatuses.RESERVED', 'Reserved') },
      { value: 'MAINTENANCE', label: t('bedStatuses.MAINTENANCE', 'Under Maintenance') },
    ],
    [t]
  );

  const filteredBeds = useMemo(() => {
    const safeBeds = Array.isArray(beds) ? beds : [];
    const q = globalQuery.toLowerCase().trim();
    return safeBeds.filter((b) => {
      if (!b) return false;
      if (bedStatusFilter !== 'ALL' && b.status !== bedStatusFilter) return false;
      if (q) {
        return (
          (b.bed_number || '').toLowerCase().includes(q) ||
          (b.room_number || '').toLowerCase().includes(q) ||
          (b.building_name || '').toLowerCase().includes(q) ||
          (b.student_name || '').toLowerCase().includes(q) ||
          (b.student_uniq_id || '').toLowerCase().includes(q) ||
          (b.staff_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [beds, bedStatusFilter, globalQuery]);

  const hasActiveFilters = Boolean(globalQuery.trim()) || bedStatusFilter !== 'ALL';
  const activeFilterCount = (globalQuery.trim() ? 1 : 0) + (bedStatusFilter !== 'ALL' ? 1 : 0);

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (globalQuery.trim()) {
      items.push({ label: t('labels.searchBeds', 'Search'), value: `"${globalQuery.trim()}"` });
    }
    if (bedStatusFilter !== 'ALL') {
      const matched = statusFilterOptions.find((o) => o.value === bedStatusFilter);
      if (matched) items.push({ label: t('labels.seatStatus', 'Status'), value: matched.label });
    }
    return items;
  }, [bedStatusFilter, globalQuery, statusFilterOptions, t]);

  const handleResetFilters = () => {
    setGlobalQuery('');
    setBedStatusFilter('ALL');
  };

  const bedColumns = useMemo<Column<BedAllocation>[]>(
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
        key: 'bed_number',
        label: t('labels.seatBed', 'Seat / Bed'),
        sortable: true,
        render: (row) => (
          <span className="font-bold text-xs font-mono theme-text-primary">{row.bed_number}</span>
        ),
      },
      {
        key: 'room',
        label: t('labels.roomAndBuilding', 'Room & Building'),
        render: (row) => (
          <div className="text-xs">
            <span className="font-semibold theme-text-primary block">
              {t('labels.roomLabelPrefix', 'Room {{num}}', { num: row.room_number || '—' })}
            </span>
            <span className="text-[11px] theme-text-secondary">
              {row.building_name || t('labels.mainHall', 'Main Hall')}
            </span>
          </div>
        ),
      },
      {
        key: 'occupant',
        label: t('labels.assignedOccupant', 'Assigned Occupant'),
        render: (row) => (
          <div className="text-xs">
            {row.status === 'OCCUPIED' ? (
              <>
                <span className="font-bold theme-text-primary block">
                  {row.student_name || row.staff_name || '—'}
                </span>
                <span className="text-[11px] theme-text-secondary">
                  {row.student_uniq_id ? `${row.student_uniq_id} • ` : ''}
                  {row.student_class_name || ''}
                </span>
              </>
            ) : (
              <span className="text-xs theme-text-secondary italic">
                {t(`bedStatuses.${row.status}`, row.status)}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        label: t('labels.status', 'Status'),
        align: 'center',
        render: (row) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 ${getBedStatusTone(
              row.status
            )}`}
          >
            {t(`bedStatuses.${row.status}`, row.status)}
          </span>
        ),
      },
      {
        key: 'actions',
        label: t('labels.actions', 'Actions'),
        width: 96,
        minWidth: 96,
        align: 'right',
        render: (row) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <CustomButton type="button" variant="sub" size="xs" onClick={() => onEditBed(row)}>
              {row.status === 'OCCUPIED'
                ? t('actions.manage', 'Manage')
                : t('actions.assign', 'Assign')}
            </CustomButton>
          </div>
        ),
      },
    ],
    [onEditBed, formatNumber, t]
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
              <CustomSelect
                label={t('labels.seatStatus', 'Seat Status')}
                options={statusFilterOptions}
                value={bedStatusFilter}
                onChange={(val: string) => setBedStatusFilter(val || 'ALL')}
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
          {t('loadingBeds', 'Loading bed allocations...')}
        </div>
      ) : filteredBeds.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="md"
          icon={ChecklistIcon}
          iconVariant="accent"
          iconClassName="!border-0"
          title={t('empty.bedsTitle', 'No Bed Allocations Found')}
          description={t(
            'empty.bedsDesc',
            'Bed slots are created automatically when you add dormitory rooms.'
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
            columns={bedColumns}
            data={filteredBeds}
            keyExtractor={(item) => item.id}
            onRowClick={(item) => onEditBed(item)}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-3 @[1150px]:grid-cols-4 gap-3.5">
          {filteredBeds.map((row) => {
            const isOccupied = row.status === 'OCCUPIED';
            return (
              <div
                key={row.id}
                onClick={() => onEditBed(row)}
                className="p-4 rounded-3xl theme-bg-surface hover:shadow-md transition-all shadow-xs flex flex-col justify-between space-y-3 border-0 cursor-pointer @container"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-2xl theme-bg-app flex items-center justify-center shrink-0">
                      <UserIcon className="w-4 h-4 theme-accent" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-mono font-bold theme-text-primary truncate">
                        {row.bed_number}
                      </h4>
                      <p className="text-[11px] theme-text-secondary truncate">
                        {t('labels.roomLabelPrefix', 'Room {{num}}', { num: row.room_number || '—' })}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border-0 ${getBedStatusTone(
                      row.status
                    )}`}
                  >
                    {t(`bedStatuses.${row.status}`, row.status)}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl theme-bg-app space-y-0.5 border-0">
                  <span className="text-xs font-bold theme-text-primary block truncate">
                    {isOccupied
                      ? row.student_name || row.staff_name || '—'
                      : t('labels.vacantSeat', 'Vacant Seat')}
                  </span>
                  <span className="hidden @[480px]:block text-[11px] theme-text-secondary truncate">
                    {row.building_name || t('labels.mainHall', 'Main Hall')}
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
