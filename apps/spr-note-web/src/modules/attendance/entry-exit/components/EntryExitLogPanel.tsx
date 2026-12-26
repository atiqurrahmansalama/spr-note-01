import React, { useState, useMemo, useRef, useCallback, Suspense, lazy } from 'react';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable, { type Column } from '@/components/ui/DataTable';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import SelectionActionBar from '@/components/ui/SelectionActionBar';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { ConfirmModal } from '@/components/ui/Modal';
import { DateRangePicker } from '@/components/selectors';
import { PeriodSlotsSkeleton } from '@/components/ui/ModuleSkeletons';
import {
  AttendanceIcon,
  CheckCircleIcon,
  ClockIcon,
  DownloadIcon,
  PlusIcon,
  PrintIcon,
  QrCodeIcon,
  SearchIcon,
  TrashIcon,
  UserCheckIcon,
} from '@/components/ui/Icons';
import { gateCheckpointsStore } from '@/stores/gateCheckpointsStore';
import { ATTENDANCE_STATUSES } from '@/constants/attendanceConstants';
import { useEntryExitTranslation } from '../locales';
import { useEntryExitLogs } from '../hooks/useEntryExitLogs';
import ManualGatePunchDrawer from './ManualGatePunchDrawer';
import type { EntryExitPanelProps, GatePersonType, PairedEntryExitRow } from '../types';

const QrQuickScanDrawer = lazy(() =>
  import('../../qr-scanner').then((m) => ({
    default: m.QrQuickScanDrawer,
  }))
);

function formatLocalIsoDate(d = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function EntryExitLogPanel({
  entityScope = 'ALL',
  personId = null,
  personName = '',
  lockedBarcode = '',
  defaultSearchQuery = '',
  defaultRemarks = '',
  compact = false,
  showMetrics = true,
  allowManualRecord = true,
  allowQrScanner = true,
  allowDelete = true,
  title,
  subtitle,
}: EntryExitPanelProps): React.JSX.Element {
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t, formatNumber, formatDate } = useEntryExitTranslation();

  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);
  const monthStartIso = useMemo(() => `${todayIso.slice(0, 7)}-01`, [todayIso]);

  const [startDate, setStartDate] = useState<string>(
    personId || defaultSearchQuery ? monthStartIso : todayIso
  );
  const [endDate, setEndDate] = useState<string>(todayIso);
  const [hasCustomDateOverride, setHasCustomDateOverride] = useState<boolean>(false);
  const [personTypeFilter, setPersonTypeFilter] = useState<GatePersonType>(entityScope);
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'INSIDE' | 'ENTRY' | 'EXIT'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>(defaultSearchQuery || '');
  const [gateFilter, setGateFilter] = useState<string>('ALL');
  const [checkpoints, setCheckpoints] = useState(() =>
    gateCheckpointsStore.getCheckpoints(activeTenantId)
  );
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [deleteTargetId, setDeleteTargetId] = useState<string | number | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState<boolean>(false);

  const drawerNamespace = personId
    ? `entry-exit-${String(personId)}`
    : lockedBarcode
    ? `entry-exit-${lockedBarcode}`
    : `entry-exit-${entityScope.toLowerCase()}`;

  const {
    pairedRows,
    students,
    staffList,
    loading,
    submitting,
    deleting,
    metrics,
    fetchLogs,
    recordManualPunch,
    quickCheckOutRow,
    bulkCheckOutRows,
    deletePunch,
    bulkDeleteRows,
    exportCsv,
  } = useEntryExitLogs({
    activeTenantId,
    entityScope: personId ? entityScope : personTypeFilter,
    personId,
    startDate,
    endDate,
    directionFilter,
    searchQuery,
    showToast,
    t,
  });

  const studentsRef = useRef(students);
  studentsRef.current = students;
  const staffRef = useRef(staffList);
  staffRef.current = staffList;
  const submittingRef = useRef(submitting);
  submittingRef.current = submitting;
  const recordPunchRef = useRef(recordManualPunch);
  recordPunchRef.current = recordManualPunch;
  const closeDrawerRef = useRef(closeDrawer);
  closeDrawerRef.current = closeDrawer;
  const fetchLogsRef = useRef(fetchLogs);
  fetchLogsRef.current = fetchLogs;

  useDrawerRegistration(
    `${drawerNamespace}-manual`,
    useCallback(
      () => ({
        title: t('drawerTitle', 'Record Campus Entry / Exit'),
        category: t('drawerCategory', 'Entry & Exit'),
        icon: ClockIcon,
        width: 500,
        content: (
          <ManualGatePunchDrawer
            key={`manual-gate-${drawerNamespace}`}
            defaultPersonType={personId ? entityScope : personTypeFilter}
            lockedPersonId={personId}
            lockedPersonName={personName}
            lockedBarcode={lockedBarcode}
            defaultRemarks={defaultRemarks}
            students={studentsRef.current}
            staffList={staffRef.current}
            submitting={submittingRef.current}
            t={t}
            onSubmit={(payload) => recordPunchRef.current(payload)}
            onCancel={() => closeDrawerRef.current()}
          />
        ),
      }),
      [drawerNamespace, personId, entityScope, personTypeFilter, personName, lockedBarcode, defaultRemarks, t]
    ),
    [students.length, staffList.length, submitting, personTypeFilter]
  );

  useDrawerRegistration(
    `${drawerNamespace}-qr`,
    useCallback(
      () => ({
        title: t('qrDrawerTitle', 'Gate Entry & Exit QR Scanner'),
        category: t('drawerCategory', 'Entry & Exit'),
        icon: QrCodeIcon,
        width: 520,
        content: (
          <Suspense fallback={null}>
            <QrQuickScanDrawer
              key={`gate-qr-${drawerNamespace}`}
              mode="GATE"
              entityScope={entityScope === 'STAFF' ? 'STAFF' : entityScope === 'STUDENT' ? 'STUDENT' : 'ALL'}
              onScanProcessed={(outcome) => {
                if (outcome?.success) {
                  void fetchLogsRef.current();
                  window.dispatchEvent(new CustomEvent('spr_gate_log_updated'));
                }
              }}
            />
          </Suspense>
        ),
      }),
      [drawerNamespace, entityScope, t]
    ),
    [entityScope]
  );

  const handleOpenManualDrawer = useCallback(() => {
    openDrawer(`${drawerNamespace}-manual`);
  }, [openDrawer, drawerNamespace]);

  const handleOpenQrDrawer = useCallback(() => {
    openDrawer(`${drawerNamespace}-qr`);
  }, [openDrawer, drawerNamespace]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTargetId) return;
    const ok = await deletePunch(deleteTargetId);
    if (ok) setDeleteTargetId(null);
  }, [deleteTargetId, deletePunch]);

  const displayedRows = useMemo(() => {
    if (gateFilter === 'ALL') return pairedRows;
    return pairedRows.filter(
      (r) => String(r.deviceName || '').toLowerCase() === gateFilter.toLowerCase()
    );
  }, [pairedRows, gateFilter]);

  const selectedRows = useMemo(
    () => displayedRows.filter((r) => selectedRowKeys.includes(r.rowKey)),
    [displayedRows, selectedRowKeys]
  );

  const selectedInsideCount = useMemo(
    () => selectedRows.filter((r) => r.status === 'INSIDE').length,
    [selectedRows]
  );

  const toggleSelectRow = useCallback((rowKey: string) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey) ? prev.filter((k) => k !== rowKey) : [...prev, rowKey]
    );
  }, []);

  const handleBulkCheckOut = useCallback(async () => {
    const ok = await bulkCheckOutRows(selectedRows);
    if (ok) setSelectedRowKeys([]);
  }, [bulkCheckOutRows, selectedRows]);

  const handleConfirmBulkDelete = useCallback(async () => {
    const ok = await bulkDeleteRows(selectedRows);
    if (ok) {
      setSelectedRowKeys([]);
      setBulkDeleteConfirmOpen(false);
    }
  }, [bulkDeleteRows, selectedRows]);

  const personTypeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('typeAll', 'All Members') },
      { value: 'STUDENT', label: t('typeStudent', 'Students') },
      { value: 'STAFF', label: t('typeStaff', 'Staff & Teachers') },
      { value: 'VISITOR', label: t('typeVisitor', 'Visitors / Pass') },
    ],
    [t]
  );

  const directionOptions = useMemo(
    () => [
      { value: 'ALL', label: t('filterAllMovements', 'All Movements') },
      { value: 'INSIDE', label: t('filterInsideOnly', 'Currently Inside') },
      { value: 'ENTRY', label: t('filterEntriesOnly', 'Entries Only') },
      { value: 'EXIT', label: t('filterExitsOnly', 'Exits Only') },
    ],
    [t]
  );

  const defaultStart = personId ? monthStartIso : todayIso;
  const hasActiveFilters = Boolean(
    hasCustomDateOverride ||
      (!personId && personTypeFilter !== entityScope) ||
      directionFilter !== 'ALL' ||
      gateFilter !== 'ALL' ||
      searchQuery.trim()
  );
  const activeFilterCount = [
    hasCustomDateOverride,
    !personId && personTypeFilter !== entityScope,
    directionFilter !== 'ALL',
    gateFilter !== 'ALL',
    Boolean(searchQuery.trim()),
  ].filter(Boolean).length;

  const handleResetFilters = useCallback(() => {
    setStartDate(defaultStart);
    setEndDate(todayIso);
    setHasCustomDateOverride(false);
    setPersonTypeFilter(entityScope);
    setDirectionFilter('ALL');
    setGateFilter('ALL');
    setSearchQuery('');
  }, [defaultStart, todayIso, entityScope]);

  const gateFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    checkpoints
      .filter((c) => c.isActive !== false)
      .forEach((c) => map.set(c.name.toLowerCase(), c.name));
    pairedRows.forEach((r) => {
      if (r.deviceName) map.set(r.deviceName.toLowerCase(), r.deviceName);
    });
    return [
      { value: 'ALL', label: 'All Gates / Checkpoints' },
      ...Array.from(map.values()).map((name) => ({ value: name, label: name })),
    ];
  }, [checkpoints, pairedRows]);

  React.useEffect(() => {
    setCheckpoints(gateCheckpointsStore.getCheckpoints(activeTenantId));
    const sync = () => setCheckpoints(gateCheckpointsStore.getCheckpoints(activeTenantId));
    window.addEventListener('spr_gate_checkpoints_updated', sync);
    return () => window.removeEventListener('spr_gate_checkpoints_updated', sync);
  }, [activeTenantId]);

  const kpiItems: MetricItem[] = useMemo(
    () => [
      {
        label: t('metricTotalLogs', 'Total Sessions'),
        value: formatNumber(metrics.totalSessions),
        icon: AttendanceIcon,
        color: 'accent',
      },
      {
        label: t('metricInsideNow', 'Inside Campus'),
        value: formatNumber(metrics.insideCount),
        icon: UserCheckIcon,
        color: 'emerald',
      },
      {
        label: t('metricCheckIns', 'Check-Ins'),
        value: formatNumber(metrics.entryCount),
        icon: CheckCircleIcon,
        color: 'sky',
      },
      {
        label: t('metricCheckOuts', 'Check-Outs'),
        value: formatNumber(metrics.exitCount),
        icon: ClockIcon,
        color: 'indigo',
      },
    ],
    [metrics, formatNumber, t]
  );

  const footerActions = (
    <div className="flex items-center gap-2 flex-wrap">
      {allowQrScanner && (
        <CustomButton
          type="button"
          variant="secondary"
          size="sm"
          icon={QrCodeIcon}
          onClick={handleOpenQrDrawer}
        >
          {t('qrScannerBtn', 'QR Check-In Scanner')}
        </CustomButton>
      )}
      {allowManualRecord && (
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={PlusIcon}
          onClick={handleOpenManualDrawer}
        >
          {t('recordMovementBtn', 'Record Entry / Exit')}
        </CustomButton>
      )}
      <ViewModeToggle
        viewMode={viewMode}
        onChange={setViewMode}
        tableLabel="Table View"
        cardsLabel="Card Grid"
      />
    </div>
  );

  const actionMenu = (
    <ActionMenu
      size="sm"
      align="right"
      items={[
        {
          label: t('exportCsvBtn', 'Export CSV'),
          icon: DownloadIcon,
          onClick: exportCsv,
        },
        {
          label: t('printSheetBtn', 'Print Sheet'),
          icon: PrintIcon,
          onClick: () => window.print(),
        },
      ]}
    />
  );

  const columns: Column<PairedEntryExitRow>[] = useMemo(() => {
    const cols: Column<PairedEntryExitRow>[] = [
      {
        header: t('colDate', 'Date'),
        key: 'date',
        render: (row) => (
          <span className="font-mono font-bold text-xs theme-text-primary whitespace-nowrap">
            {row.date ? formatDate(row.date) : '—'}
          </span>
        ),
      },
    ];

    if (!personId) {
      cols.push({
        header: t('colMember', 'Member / Visitor'),
        key: 'personName',
        render: (row) => (
          <div className="space-y-0.5 min-w-[140px]">
            <div className="font-bold text-xs theme-text-primary">{row.personName}</div>
            {(row.personSub || row.personCode) && (
              <div className="text-[11px] theme-text-secondary">
                {[row.personCode, row.personSub].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>
        ),
      });
    }

    cols.push(
      {
        header: t('colStatus', 'Status'),
        key: 'status',
        render: (row) => {
          const isInside = row.status === 'INSIDE';
          const isCompleted = row.status === 'COMPLETED';
          return (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                isInside
                  ? `${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`
                  : isCompleted
                  ? 'bg-[var(--accent-main)]/12 theme-accent'
                  : `${ATTENDANCE_STATUSES.LATE.bgSoftClass} ${ATTENDANCE_STATUSES.LATE.textClass}`
              }`}
            >
              {isInside
                ? t('statusInside', 'Inside Campus')
                : isCompleted
                ? t('statusCompleted', 'Checked Out')
                : t('statusExitOnly', 'Exit Logged')}
            </span>
          );
        },
      },
      {
        header: t('colCheckIn', 'Check In'),
        key: 'checkInTime',
        render: (row) => (
          <span className="font-mono font-semibold text-xs theme-text-primary whitespace-nowrap">
            {row.checkInTime}
          </span>
        ),
      },
      {
        header: t('colCheckOut', 'Check Out'),
        key: 'checkOutTime',
        render: (row) => (
          <div className="space-y-0.5 whitespace-nowrap">
            <span className="font-mono font-semibold text-xs theme-text-primary block">
              {row.checkOutTime}
            </span>
            {row.durationLabel !== '—' && (
              <span className="text-[10px] font-mono theme-accent font-semibold">
                {row.durationLabel}
              </span>
            )}
          </div>
        ),
      },
      {
        header: t('colGateDevice', 'Gate / Device'),
        key: 'deviceName',
        render: (row) => (
          <div className="space-y-0.5">
            <span className="text-xs font-medium theme-text-primary block">{row.deviceName}</span>
            {row.punchCount > 2 && (
              <span className="text-[10px] theme-text-secondary">
                {t('punchesCountLabel', '{{count}} punch(es)', {
                  count: formatNumber(row.punchCount),
                })}
              </span>
            )}
          </div>
        ),
      },
      {
        header: t('colRemarks', 'Remarks'),
        key: 'remarks',
        render: (row) => (
          <span className="text-xs theme-text-secondary max-w-[200px] truncate block" title={row.remarks}>
            {row.remarks}
          </span>
        ),
      },
      {
        header: t('colActions', 'Actions'),
        key: 'actions',
        align: 'right',
        render: (row) => {
          const latestPunch = row.rawPunches[row.rawPunches.length - 1];
          const menuItems = [
            ...(row.status === 'INSIDE' && allowManualRecord
              ? [
                  {
                    label: t('quickCheckOutBtn', 'Check Out'),
                    icon: CheckCircleIcon,
                    onClick: () => void quickCheckOutRow(row),
                  },
                ]
              : []),
            ...(allowDelete && latestPunch
              ? [
                  {
                    label: t('deleteEntryAction', 'Delete Log Entry'),
                    icon: TrashIcon,
                    danger: true,
                    onClick: () => setDeleteTargetId(latestPunch.id),
                  },
                ]
              : []),
          ];
          if (menuItems.length === 0) return null;
          return (
            <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
              <ActionMenu size="sm" align="right" items={menuItems} />
            </div>
          );
        },
      }
    );

    return cols;
  }, [personId, t, formatDate, formatNumber, allowManualRecord, allowDelete, quickCheckOutRow]);

  return (
    <div className="@container space-y-4">
      {/* Header + Filter Toolbar */}
      <div
        className={
          compact
            ? 'rounded-2xl theme-bg-app border-0 p-3.5 space-y-3 print:hidden'
            : 'rounded-3xl theme-bg-surface border-0 shadow-xs p-4 @[640px]:p-5 space-y-4 print:hidden'
        }
      >
        {(title || !compact) && (
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-[var(--accent-main)]/15 theme-accent shrink-0">
              <ClockIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base @[640px]:text-lg font-bold tracking-tight theme-text-primary">
                {title || t('title', 'Entry & Exit')}
              </h2>
              <p className="text-xs theme-text-secondary">
                {subtitle ||
                  t(
                    'subtitle',
                    'Unified gate movement tracking with check-in/out pairing, QR terminal integration, and pass remarks.'
                  )}
              </p>
            </div>
          </div>
        )}

        <FilterBox
          variant="card"
          showCardWrapper={false}
          collapsible={true}
          storageKey="entry_exit_more_filters_expanded"
          primaryRow={
            <div
              className={`grid grid-cols-1 @[480px]:grid-cols-2 ${
                personId ? '@[880px]:grid-cols-3' : '@[920px]:grid-cols-4'
              } gap-3 items-end`}
            >
              {!personId && (
                <CustomSelect
                  label={t('filterPersonType', 'Member Type')}
                  options={personTypeOptions}
                  value={personTypeFilter}
                  onChange={(val: string) => setPersonTypeFilter((val as GatePersonType) || 'ALL')}
                  searchable={false}
                />
              )}

              <CustomInput
                type="text"
                label={t('filterSearchLabel', 'Search Logs')}
                value={searchQuery}
                onChange={(val) => setSearchQuery(String(val ?? ''))}
                placeholder={t('filterSearchPlaceholder', 'Name, ID, gate, or remarks...')}
                icon={SearchIcon}
                size="md"
                fullWidth
              />

              <CustomSelect
                label={t('filterDirection', 'Movement Filter')}
                options={directionOptions}
                value={directionFilter}
                onChange={(val: string) =>
                  setDirectionFilter((val as 'ALL' | 'INSIDE' | 'ENTRY' | 'EXIT') || 'ALL')
                }
                searchable={false}
              />

              <DateRangePicker
                label={t('filterDateRange', 'Date Range')}
                startDate={startDate}
                endDate={endDate}
                onRangeSelect={(s: string, e: string) => {
                  setStartDate(s);
                  setEndDate(e);
                  setHasCustomDateOverride(true);
                }}
                onReset={() => {
                  setStartDate(defaultStart);
                  setEndDate(todayIso);
                  setHasCustomDateOverride(false);
                }}
                showReset={hasCustomDateOverride}
              />
            </div>
          }
          secondaryRow={
            <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[920px]:grid-cols-4 gap-3 items-end">
              <CustomSelect
                label={t('fieldGateDevice', 'Gate / Checkpoint')}
                options={gateFilterOptions}
                value={gateFilter}
                onChange={(val: string) => setGateFilter(String(val || 'ALL'))}
                searchable={false}
              />
            </div>
          }
          hasActiveFilters={hasActiveFilters}
          activeCount={activeFilterCount}
          onReset={handleResetFilters}
          resetLabel={t('resetFilters', 'Reset')}
          onRefresh={fetchLogs}
          isRefreshing={loading}
          refreshLabel={t('refreshLogs', 'Refresh Logs')}
          footerActions={footerActions}
          actionMenu={actionMenu}
        />
      </div>

      {showMetrics && <MetricsGrid items={kpiItems} variant="kpi" cols={4} />}

      {selectedRowKeys.length > 0 && (
        <SelectionActionBar
          fullWidth
          bordered={false}
          selectedCount={selectedRowKeys.length}
          totalCount={displayedRows.length}
          onToggleSelectAll={() =>
            setSelectedRowKeys((prev) =>
              prev.length === displayedRows.length ? [] : displayedRows.map((r) => r.rowKey)
            )
          }
          onClearSelection={() => setSelectedRowKeys([])}
          actions={[
            ...(selectedInsideCount > 0 && allowManualRecord
              ? [
                  {
                    id: 'bulk-checkout',
                    label: `${t('quickCheckOutBtn', 'Check Out')} (${selectedInsideCount})`,
                    icon: CheckCircleIcon,
                    variant: 'success-soft' as const,
                    loading: submitting,
                    onClick: () => void handleBulkCheckOut(),
                  },
                ]
              : []),
            ...(allowDelete
              ? [
                  {
                    id: 'bulk-delete',
                    label: t('deleteEntryAction', 'Delete'),
                    icon: TrashIcon,
                    variant: 'danger-soft' as const,
                    loading: deleting,
                    onClick: () => setBulkDeleteConfirmOpen(true),
                  },
                ]
              : []),
          ]}
        />
      )}

      {/* Borderless Logs Container (No outer wrapper card around Table or Card Grid) */}
      {loading && displayedRows.length === 0 ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4">
          <PeriodSlotsSkeleton viewMode={viewMode} count={5} />
        </div>
      ) : displayedRows.length === 0 ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-6">
          <EmptyState
            variant="minimal"
            size="md"
            icon={ClockIcon}
            iconVariant="accent"
            title={t('emptyTitle', 'No Entry & Exit Logs Found')}
            description={t(
              'emptyDesc',
              'Scan an ID card via QR Check-In Scanner or record an entry/exit manually to track campus movements.'
            )}
            action={
              allowManualRecord
                ? {
                    label: t('recordMovementBtn', 'Record Entry / Exit'),
                    icon: PlusIcon,
                    onClick: handleOpenManualDrawer,
                  }
                : undefined
            }
          />
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <DataTable
            columns={columns}
            data={displayedRows}
            idField="rowKey"
            selectable
            selectedIds={selectedRowKeys}
            onSelectRow={(id: string) => toggleSelectRow(String(id))}
            onSelectAll={(_ids: any[], checked: boolean) =>
              setSelectedRowKeys(checked ? displayedRows.map((r) => r.rowKey) : [])
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[960px]:grid-cols-3 gap-3.5">
          {displayedRows.map((row) => {
            const isInside = row.status === 'INSIDE';
            const isCompleted = row.status === 'COMPLETED';
            const latestPunch = row.rawPunches[row.rawPunches.length - 1];
            const isChecked = selectedRowKeys.includes(row.rowKey);
            const cardMenuItems = [
              ...(row.status === 'INSIDE' && allowManualRecord
                ? [
                    {
                      label: t('quickCheckOutBtn', 'Check Out'),
                      icon: CheckCircleIcon,
                      onClick: () => void quickCheckOutRow(row),
                    },
                  ]
                : []),
              ...(allowDelete && latestPunch
                ? [
                    {
                      label: t('deleteEntryAction', 'Delete Log Entry'),
                      icon: TrashIcon,
                      danger: true,
                      onClick: () => setDeleteTargetId(latestPunch.id),
                    },
                  ]
                : []),
            ];

            return (
              <div
                key={row.rowKey}
                className={`rounded-3xl p-4 shadow-xs space-y-3 border-0 transition-colors ${
                  isChecked ? 'bg-[var(--accent-main)]/15' : 'theme-bg-surface'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="pt-0.5 shrink-0">
                      <CustomCheckbox
                        checked={isChecked}
                        onChange={() => toggleSelectRow(row.rowKey)}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs theme-text-primary truncate">
                        {personId ? (row.date ? formatDate(row.date) : '—') : row.personName}
                      </div>
                      <div className="text-[11px] theme-text-secondary truncate">
                        {personId ? row.deviceName : `${row.date ? formatDate(row.date) : ''} • ${row.deviceName}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isInside
                          ? `${ATTENDANCE_STATUSES.PRESENT.bgSoftClass} ${ATTENDANCE_STATUSES.PRESENT.textClass}`
                          : isCompleted
                          ? 'bg-[var(--accent-main)]/12 theme-accent'
                          : `${ATTENDANCE_STATUSES.LATE.bgSoftClass} ${ATTENDANCE_STATUSES.LATE.textClass}`
                      }`}
                    >
                      {isInside
                        ? t('statusInside', 'Inside Campus')
                        : isCompleted
                        ? t('statusCompleted', 'Checked Out')
                        : t('statusExitOnly', 'Exit Logged')}
                    </span>
                    {cardMenuItems.length > 0 && (
                      <ActionMenu size="sm" align="right" items={cardMenuItems} />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-2xl theme-bg-app text-[11px]">
                  <div>
                    <span className="theme-text-secondary block">{t('colCheckIn', 'Check In')}</span>
                    <strong className="font-mono theme-text-primary">{row.checkInTime}</strong>
                  </div>
                  <div>
                    <span className="theme-text-secondary block">{t('colCheckOut', 'Check Out')}</span>
                    <strong className="font-mono theme-text-primary">
                      {row.checkOutTime}
                      {row.durationLabel !== '—' ? ` (${row.durationLabel})` : ''}
                    </strong>
                  </div>
                </div>

                {row.remarks !== '—' && (
                  <div className="text-[11px] theme-text-secondary leading-relaxed truncate" title={row.remarks}>
                    <strong className="theme-text-primary me-1">{t('colRemarks', 'Remarks')}:</strong>
                    {row.remarks}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleConfirmDelete}
        title={t('deleteConfirmTitle', 'Delete Gate Movement Log')}
        icon={TrashIcon}
        confirmText={t('confirmDeleteBtn', 'Delete')}
        cancelText={t('cancelBtn', 'Cancel')}
        confirmVariant="danger-solid"
        isLoading={deleting}
        size="sm"
      >
        <p className="text-xs theme-text-secondary leading-relaxed">
          {t('deleteConfirmDesc', 'Remove this check-in/check-out punch record from campus logs?')}
        </p>
      </ConfirmModal>

      <ConfirmModal
        isOpen={bulkDeleteConfirmOpen}
        onClose={() => setBulkDeleteConfirmOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        title={`${t('deleteConfirmTitle', 'Delete Gate Movement Log')} (${selectedRowKeys.length})`}
        icon={TrashIcon}
        confirmText={t('confirmDeleteBtn', 'Delete')}
        cancelText={t('cancelBtn', 'Cancel')}
        confirmVariant="danger-solid"
        isLoading={deleting}
        size="sm"
      >
        <p className="text-xs theme-text-secondary leading-relaxed">
          {t('deleteConfirmDesc', 'Remove selected check-in/check-out records from campus logs?')}
        </p>
      </ConfirmModal>
    </div>
  );
}
