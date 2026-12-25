import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  TimerIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  ClockIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import EmptyState from '@/components/ui/EmptyState';
import MetricsGrid from '@/components/ui/MetricsGrid';
import ActionMenu from '@/components/ui/ActionMenu';
import { ClassSelect } from '@/components/selectors';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { PageContainer } from '@/components/layout';
import Pagination from '@/components/ui/Pagination';
import { PeriodSlotsSkeleton } from '@/components/ui/ModuleSkeletons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { periodCategoriesStore } from '@/utils/localStore';
import { getOrdinalPeriodLabel } from '@/stores/academic/routinePeriodStore';
import RoutineCurriculumToolbar from '../components/RoutineCurriculumToolbar';
import {
  buildRoutineCurriculumKpiCards,
  computeCurriculumMetrics,
  computePeriodMetrics,
  computeRoutineMetrics,
  getCleanPeriodTitle,
} from '../hooks';
import { useRoutineCurriculumTranslation } from '../locales';
import type { PeriodCategory, PeriodSlot } from '../types';

export interface PeriodSlotsManagementViewProps {
  periodSlots?: PeriodSlot[];
  departments?: any[];
  classes?: any[];
  sections?: any[];
  periodCategories?: PeriodCategory[];
  activeTenantId?: string;
  loading?: boolean;
  onRefresh?: () => void;
  onOpenAddSlot?: () => void;
  onEditSlot?: (slot: PeriodSlot) => void;
  onDeleteSlot?: (slot: PeriodSlot) => void;
  deletingSlot?: PeriodSlot | null;
  isDeleting?: boolean;
  onConfirmDelete?: () => void;
  onCloseDeleteModal?: () => void;
  getSequenceLabel?: (orderNum: number) => string;
  getCategoryLabel?: (typeCode?: string) => string;
  hideHeader?: boolean;
  hideMetrics?: boolean;
  isEmbedded?: boolean;
}

export default function PeriodSlotsManagementView({
  periodSlots = [],
  departments = [],
  classes = [],
  sections = [],
  periodCategories = [],
  activeTenantId = 'default',
  loading = false,
  onRefresh,
  onOpenAddSlot,
  onEditSlot,
  onDeleteSlot,
  deletingSlot = null,
  isDeleting = false,
  onConfirmDelete,
  onCloseDeleteModal,
  getSequenceLabel,
  getCategoryLabel,
  hideHeader = true,
  hideMetrics = false,
  isEmbedded = true,
}: PeriodSlotsManagementViewProps) {
  const { t, formatNumber, language } = useRoutineCurriculumTranslation();

  // Filters, Pagination & View Mode
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [slotTypeFilter, setSlotTypeFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      const saved = localStorage.getItem('spr_periods_view_mode');
      return saved === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'grid') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_periods_view_mode', mode);
    } catch {}
  };

  const filteredClassesForFilter = useMemo(() => {
    if (!deptFilter || deptFilter === 'ALL') return classes;
    return classes.filter(
      (c) =>
        String(c.department) === String(deptFilter) ||
        String(c.department_id) === String(deptFilter)
    );
  }, [classes, deptFilter]);

  const availableSectionsForFilter = useMemo(() => {
    if (classFilter && classFilter !== 'ALL') {
      return sections.filter((sec) => {
        const rawSecClass = sec.student_class !== undefined ? sec.student_class : sec.student_class_id;
        const secClassId = rawSecClass
          ? typeof rawSecClass === 'object'
            ? String(rawSecClass.id || '')
            : String(rawSecClass)
          : '';
        return secClassId === String(classFilter);
      });
    }
    return sections;
  }, [sections, classFilter]);

  const showSectionFilter = availableSectionsForFilter.length > 0 && classFilter !== 'ALL';

  const resolveSlotName = useCallback(
    (slot: PeriodSlot) => {
      const i18nName = getLocalizedValue((slot as any)?.period_name_i18n, language);
      return (i18nName && i18nName.trim()) || slot.period_name || '';
    },
    [language]
  );

  const filteredSlots = useMemo(() => {
    const list = periodSlots.filter((slot) => {
      if (deptFilter !== 'ALL') {
        const slotDeptId = slot.department || slot.department_id;
        if (String(slotDeptId) !== String(deptFilter)) return false;
      }
      if (classFilter !== 'ALL') {
        const slotClassId = slot.student_class || slot.student_class_id;
        if (String(slotClassId) !== String(classFilter)) return false;
      }
      if (sectionFilter !== 'ALL') {
        const slotSecId = slot.section || slot.section_id;
        if (String(slotSecId) !== String(sectionFilter)) return false;
      }
      if (slotTypeFilter !== 'ALL') {
        if (slot.slot_type !== slotTypeFilter) return false;
      }
      return true;
    });

    return [...list].sort(
      (a, b) => (Number(a.period_order) || 99) - (Number(b.period_order) || 99)
    );
  }, [periodSlots, deptFilter, classFilter, sectionFilter, slotTypeFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [deptFilter, classFilter, sectionFilter, slotTypeFilter, activeTenantId]);

  const paginatedSlots = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSlots.slice(start, start + pageSize);
  }, [filteredSlots, currentPage, pageSize]);

  const pageSizeOptions = useMemo(() => {
    const base = [12, 24, 48, 96];
    const total = filteredSlots.length;
    if (total <= 12) return [12];
    const nextAbove = base.find((n) => n >= total);
    const filtered = base.filter((n) => n < total || n === nextAbove);
    return filtered.length > 0 ? filtered : [12];
  }, [filteredSlots.length]);

  const kpiCards = useMemo(() => {
    const periodMetrics = computePeriodMetrics(periodSlots, activeTenantId);
    const curriculumMetrics = computeCurriculumMetrics([]);
    const routineMetrics = computeRoutineMetrics([], 0, 6);
    return buildRoutineCurriculumKpiCards(
      'periods',
      { curriculumMetrics, periodMetrics, routineMetrics },
      t,
      formatNumber
    );
  }, [periodSlots, activeTenantId, t, formatNumber]);

  const handleResetFilters = () => {
    setDeptFilter('ALL');
    setClassFilter('ALL');
    setSectionFilter('ALL');
    setSlotTypeFilter('ALL');
  };

  useEffect(() => {
    setDeptFilter('ALL');
    setClassFilter('ALL');
    setSectionFilter('ALL');
    setSlotTypeFilter('ALL');
  }, [activeTenantId]);

  const hasActiveFilters = Boolean(
    deptFilter !== 'ALL' ||
      classFilter !== 'ALL' ||
      sectionFilter !== 'ALL' ||
      slotTypeFilter !== 'ALL'
  );

  const activeFilterCount = [
    deptFilter !== 'ALL',
    classFilter !== 'ALL',
    sectionFilter !== 'ALL',
    slotTypeFilter !== 'ALL',
  ].filter(Boolean).length;

  const getActionMenuItems = useCallback(
    (slot: PeriodSlot) => [
      {
        label: t('editPeriodSlotTitle', 'Edit Period Slot'),
        icon: EditIcon,
        onClick: () => onEditSlot?.(slot),
      },
      { divider: true },
      {
        label: t('deletePeriodAction', 'Delete Period'),
        icon: TrashIcon,
        danger: true,
        onClick: () => onDeleteSlot?.(slot),
      },
    ],
    [onEditSlot, onDeleteSlot, t]
  );

  const tableColumns = useMemo(
    () => [
      {
        header: t('slotColumnLabel', 'Slot'),
        key: 'period_order',
        align: 'left' as const,
        headerClassName: 'py-3 px-4 min-w-[110px]',
        cellClassName: 'py-3.5 px-4',
        render: (slot: PeriodSlot) => {
          const orderNum = slot.period_order || 1;
          const slotLabel = getSequenceLabel?.(orderNum);
          const displayOrdinal =
            slotLabel && !slotLabel.startsWith('#') ? slotLabel : getOrdinalPeriodLabel(orderNum);
          return (
            <span className="text-xs font-semibold theme-text-primary whitespace-nowrap">
              {displayOrdinal}
            </span>
          );
        },
      },
      {
        header: t('periodNameCategoryColumn', 'Period Name & Category'),
        key: 'period_name',
        render: (slot: PeriodSlot) => {
          const categoryLabel = slot.slot_type ? getCategoryLabel?.(slot.slot_type) || '' : '';
          const isAttendanceTracked = periodCategoriesStore.isAttendanceTrackedForSlot(
            activeTenantId,
            slot
          );

          const rawName = resolveSlotName(slot);
          const cleanName = getCleanPeriodTitle(rawName) || rawName;

          return (
            <div className="space-y-1">
              <div className="font-bold theme-text-primary text-xs @[480px]:text-sm">
                {cleanName}
              </div>
              {(categoryLabel || !isAttendanceTracked) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryLabel && (
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent border-0">
                      {categoryLabel}
                    </span>
                  )}
                  {!isAttendanceTracked && (
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider theme-bg-app theme-text-secondary border-0">
                      {t('noAttendanceBadge', 'No Attendance')}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        },
      },
      {
        header: t('timingsDurationColumn', 'Timings & Duration'),
        key: 'timings',
        align: 'left' as const,
        render: (slot: PeriodSlot) => (
          <div className="space-y-0.5">
            <div className="font-mono font-bold text-xs theme-text-primary">
              {slot.start_time?.slice(0, 5) || '--:--'} {t('timeRangeTo', 'to')} {slot.end_time?.slice(0, 5) || '--:--'}
            </div>
            <div className="text-[11px] font-mono theme-accent font-semibold">
              {formatNumber(slot.duration_minutes || 0)} {t('minutesUnit', 'min')}
            </div>
          </div>
        ),
      },
      {
        header: t('targetScopeColumn', 'Target Class / Scope'),
        key: 'scope',
        render: (slot: PeriodSlot) => {
          if (!slot.student_class_name) {
            return (
              <span className="text-xs font-semibold theme-text-primary">
                {slot.department_name || t('institutionWideAllClasses', 'Institution-Wide (All Classes)')}
              </span>
            );
          }

          return (
            <div className="space-y-1 text-xs">
              <span className="font-semibold theme-text-primary block">
                {slot.student_class_name}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold theme-bg-app theme-text-secondary border-0 inline-block">
                  {slot.section_name
                    ? `${t('section', 'Section')}: ${slot.section_name}`
                    : t('allSections', 'All Sections')}
                </span>
                {slot.teacher_name && (
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[var(--accent-main)]/12 theme-accent border-0 inline-block">
                    {slot.teacher_name}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        header: t('actionsColumn', 'Actions'),
        key: 'actions',
        align: 'right' as const,
        headerClassName: 'w-16 text-right',
        render: (slot: PeriodSlot) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={getActionMenuItems(slot)} align="right" />
          </div>
        ),
      },
    ],
    [activeTenantId, getSequenceLabel, getCategoryLabel, getActionMenuItems, resolveSlotName, formatNumber, t]
  );

  const renderPeriodCard = useCallback(
    (slot: PeriodSlot) => {
      const categoryLabel = slot.slot_type ? getCategoryLabel?.(slot.slot_type) || '' : '';
      const orderNum = slot.period_order || 1;
      const rawSequence = getSequenceLabel?.(orderNum);
      const ordinal =
        rawSequence && !rawSequence.startsWith('#') ? rawSequence : getOrdinalPeriodLabel(orderNum);
      const cleanName = getCleanPeriodTitle(resolveSlotName(slot)) || resolveSlotName(slot);
      const targetScopeDisplay = slot.student_class_name
        ? `${slot.student_class_name}${slot.section_name ? ` • ${slot.section_name}` : ` (${t('allSections', 'All Sections')})`}`
        : slot.department_name || t('institutionWide', 'Institution-Wide');

      return (
        <div
          key={slot.id}
          onClick={() => onEditSlot?.(slot)}
          className="rounded-3xl theme-bg-surface border-0 ring-0 p-5 shadow-xs flex flex-col justify-between hover:theme-bg-elevated/40 transition-all space-y-3.5 group text-left cursor-pointer"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold theme-bg-app theme-text-primary border-0">
                    {ordinal}
                  </span>
                  {categoryLabel && (
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent border-0">
                      {categoryLabel}
                    </span>
                  )}
                </div>
                <h4 className="font-bold theme-text-primary text-sm leading-tight truncate group-hover:theme-accent transition-colors">
                  {cleanName}
                </h4>
              </div>

              <div onClick={(e) => e.stopPropagation()}>
                <ActionMenu items={getActionMenuItems(slot)} align="right" />
              </div>
            </div>

            <div className="text-xs space-y-2 p-3 rounded-2xl theme-bg-app border-0 theme-text-secondary">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <ClockIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                  <span>{t('timeLabel', 'Time')}</span>
                </span>
                <span className="font-mono font-bold theme-text-primary">
                  {slot.start_time?.slice(0, 5)} {t('timeRangeTo', 'to')} {slot.end_time?.slice(0, 5)} (
                  {formatNumber(slot.duration_minutes || 0)}{t('minShort', 'm')})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t('scopeLabel', 'Scope')}</span>
                <span className="font-semibold theme-text-primary truncate max-w-[180px]">
                  {targetScopeDisplay}
                </span>
              </div>
              {slot.teacher_name && (
                <div className="flex items-center justify-between gap-2">
                  <span>{t('teacherLabel', 'Teacher')}</span>
                  <span className="font-semibold theme-accent truncate max-w-[180px]">
                    {slot.teacher_name}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    },
    [getCategoryLabel, getSequenceLabel, getActionMenuItems, resolveSlotName, onEditSlot, formatNumber, t]
  );

  const deptOptions = useMemo(
    () => [
      { label: t('allDepartments', 'All Departments'), value: 'ALL' },
      ...departments.map((d) => ({ label: d.name, value: String(d.id) })),
    ],
    [departments, t]
  );

  const slotTypeOptions = useMemo(
    () => [
      { label: t('allCategories', 'All Period Categories'), value: 'ALL' },
      ...periodCategories.map((c) => ({
        label: getLocalizedValue(c.name_i18n, language) || c.name,
        value: String(c.code || c.id),
      })),
    ],
    [periodCategories, language, t]
  );

  const scopeItems = useMemo(() => {
    const items: Array<{ label: string; value?: string }> = [];
    if (deptFilter !== 'ALL') {
      const m = departments.find((d) => String(d.id) === String(deptFilter));
      if (m) items.push({ label: t('department', 'Department'), value: m.name });
    }
    if (classFilter !== 'ALL') {
      const m = classes.find((c) => String(c.id) === String(classFilter));
      if (m) items.push({ label: t('class', 'Class'), value: m.name });
    }
    if (sectionFilter !== 'ALL') {
      const m = availableSectionsForFilter.find((s) => String(s.id) === String(sectionFilter));
      if (m) items.push({ label: t('section', 'Section'), value: m.section_name || m.name });
    }
    if (slotTypeFilter !== 'ALL') {
      const m = periodCategories.find((c) => String(c.code || c.id) === String(slotTypeFilter));
      if (m) {
        items.push({
          label: t('category', 'Category'),
          value: getLocalizedValue(m.name_i18n, language) || m.name,
        });
      }
    }
    return items;
  }, [
    deptFilter,
    classFilter,
    sectionFilter,
    slotTypeFilter,
    departments,
    classes,
    availableSectionsForFilter,
    periodCategories,
    language,
    t,
  ]);

  return (
    <PageContainer
      isEmbedded={isEmbedded}
      maxWidth="7xl"
      animate={!isEmbedded}
      className="@container space-y-5"
    >
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <TimerIcon className="w-4 h-4 theme-accent" />
            <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('periodSlots', 'Period Slots')} ({formatNumber(periodSlots.length)})
            </h5>
          </div>
          {onOpenAddSlot && (
            <CustomButton variant="primary" size="sm" icon={PlusIcon} onClick={onOpenAddSlot}>
              {t('addPeriod', 'Add Period')}
            </CustomButton>
          )}
        </div>
      )}

      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <RoutineCurriculumToolbar
        showSearch={false}
        primaryGridClassName="grid grid-cols-2 @[760px]:grid-cols-4 gap-3 w-full items-end"
        primaryFilters={
          <>
            <CustomSelect
              label={t('department', 'Department')}
              options={deptOptions}
              value={deptFilter}
              onChange={(val: string) => {
                setDeptFilter(val || 'ALL');
                setClassFilter('ALL');
                setSectionFilter('ALL');
              }}
              placeholder={t('allDepartments', 'All Departments')}
              size="md"
            />

            <ClassSelect
              label={t('class', 'Class')}
              classes={filteredClassesForFilter}
              value={classFilter}
              onChange={(val: string) => {
                setClassFilter(val || 'ALL');
                setSectionFilter('ALL');
              }}
              allowAll={true}
              allLabel={t('allClasses', 'All Classes')}
              placeholder={t('allClasses', 'All Classes')}
              size="md"
            />

            {showSectionFilter && (
              <CustomSelect
                label={t('section', 'Section')}
                options={[
                  { label: t('allSections', 'All Sections'), value: 'ALL' },
                  ...availableSectionsForFilter.map((s) => ({
                    label: s.section_name || s.name || 'Section',
                    value: String(s.id),
                  })),
                ]}
                value={sectionFilter}
                onChange={(val: string) => setSectionFilter(val || 'ALL')}
                placeholder={t('allSections', 'All Sections')}
                size="md"
              />
            )}

            <CustomSelect
              label={t('category', 'Category')}
              options={slotTypeOptions}
              value={slotTypeFilter}
              onChange={(val: string) => setSlotTypeFilter(val || 'ALL')}
              placeholder={t('allCategories', 'All Categories')}
              size="md"
            />
          </>
        }
        scopeItems={scopeItems}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onRefresh={onRefresh}
        loading={loading}
        totalCount={filteredSlots.length}
        entityName={t('periodSlots', 'Period Slots')}
      />

      {/* Explicit Loader, EmptyState or Table / Card Grid */}
      {loading && periodSlots.length === 0 ? (
        <PeriodSlotsSkeleton viewMode={viewMode} />
      ) : !loading && filteredSlots.length === 0 ? (
        <EmptyState
          icon={TimerIcon}
          iconVariant="sub"
          title={
            hasActiveFilters
              ? t('noMatchingPeriods', 'No Matching Period Slots')
              : t('noPeriodsFound', 'No Period Slots Found')
          }
          description={
            hasActiveFilters
              ? t('emptyFilterMatchDesc', 'No period slots match your selected filter criteria.')
              : t(
                  'emptyPeriodsDesc',
                  'Create daily period slots and routine schedules to organize classes and attendance.'
                )
          }
          action={
            hasActiveFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : onOpenAddSlot
                ? {
                    label: t('addPeriod', 'Add Period'),
                    icon: PlusIcon,
                    onClick: onOpenAddSlot,
                  }
                : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedSlots}
          showSerial={true}
          serialHeader={t('slLabel', 'SL')}
          startIndex={(currentPage - 1) * pageSize + 1}
          isLoading={loading}
          loadingMessage={t('loadingPeriodSlots', 'Loading period schedule slots...')}
          keyExtractor={(s: PeriodSlot, idx: number) => s.id || `slot_${idx}`}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={TimerIcon}
          emptyTitle={t('noPeriodsFound', 'No Period Slots Found')}
          emptySubMessage={t(
            'emptyPeriodsDesc',
            'Create daily period slots and routine schedules to organize classes and attendance.'
          )}
          onRowClick={(slot: PeriodSlot) => onEditSlot?.(slot)}
        />
      ) : (
        <DataCardGrid
          data={paginatedSlots}
          renderCard={renderPeriodCard}
          isLoading={loading}
          loadingMessage={t('loadingPeriodSlots', 'Loading period schedule slots...')}
          emptyIcon={TimerIcon}
          emptyTitle={t('noPeriodsFound', 'No Period Slots Found')}
          emptySubMessage={t(
            'emptyPeriodsDesc',
            'Create daily period slots and routine schedules to organize classes and attendance.'
          )}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && filteredSlots.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredSlots.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={pageSizeOptions}
          itemLabel={t('periodSlots', 'Period Slots')}
        />
      )}

      {/* Delete Impact Confirmation Modal */}
      {deletingSlot && (
        <DeleteImpactModal
          isOpen={Boolean(deletingSlot)}
          onClose={onCloseDeleteModal}
          onConfirm={onConfirmDelete}
          title={t('deletePeriodSlotTitle', 'Delete Period Slot')}
          subtitle={t('deletePeriodSlotSubtitle', 'You are about to delete routine period "{{name}}".', {
            name: resolveSlotName(deletingSlot),
          })}
          entityName={resolveSlotName(deletingSlot)}
          entityType={t('periodSlotEntityType', 'Period Slot')}
          requireAck={false}
          requireNameMatch={false}
          isDeleting={isDeleting}
          confirmButtonText={t('deleteSlotConfirmBtn', 'Delete Slot')}
          warningMessage={t(
            'deletePeriodWarning',
            'Deleting this period slot will permanently remove it from institutional routines, teacher timetables, and period schedules.'
          )}
        />
      )}
    </PageContainer>
  );
}
