import React, { useMemo, useState } from 'react';
import { PageContainer } from '@/components/layout';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  AlertTriangleIcon,
  BugIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useBugReports } from './hooks';
import {
  BugReportDetailDrawer,
  BugReportFormDrawer,
  BugSeverityBadge,
  BugStatusBadge,
} from './components';
import {
  BUG_SEVERITIES,
  BUG_STATUSES,
  type BugReportItem,
} from './types';
import { useBugReportingTranslation } from './locales';

/**
 * BugReportingHubView
 * Headerless enterprise Bug Reporting & Technical Feedback hub reusing core primitives:
 * MetricsGrid + FilterBox (global search synced) + DataTable / DataCardGrid + RightSidebar drawers.
 */
export const BugReportingHubView: React.FC = () => {
  const { t, formatDate, formatNumber } = useBugReportingTranslation();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();

  const {
    reports,
    summary,
    loading,
    isAdmin,
    globalQuery,
    statusFilter,
    setStatusFilter,
    severityFilter,
    setSeverityFilter,
    hasActiveFilters,
    activeFilterCount,
    resetFilters,
    handleSaveReport,
    handleTriage,
    handleDelete,
  } = useBugReports();

  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');
  const [deleteTarget, setDeleteTarget] = useState<BugReportItem | null>(null);

  const openCreateDrawer = () => {
    openRightSidebar({
      drawerKey: 'bug-create',
      title: t('drawerCreateTitle', 'Report Software Issue'),
      width: 'md',
      content: (
        <BugReportFormDrawer
          key="bug-report-new"
          onSave={handleSaveReport}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const openEditDrawer = (report: BugReportItem) => {
    openRightSidebar({
      drawerKey: `bug-edit-${report.id}`,
      title: `${t('editBug', 'Edit Bug Report')} — ${report.report_code}`,
      width: 'md',
      content: (
        <BugReportFormDrawer
          key={`bug-report-edit-${report.id}-${report.updated_at}`}
          initialReport={report}
          onSave={handleSaveReport}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const openDetailDrawer = (report: BugReportItem) => {
    openRightSidebar({
      drawerKey: `bug-detail-${report.id}`,
      title: `${report.report_code} — ${t('bugDetails', 'Bug Report Details')}`,
      width: 'lg',
      content: (
        <BugReportDetailDrawer
          key={`bug-report-detail-${report.id}-${report.updated_at}`}
          report={report}
          isAdmin={isAdmin}
          onTriage={handleTriage}
        />
      ),
    });
  };

  const kpiItems = useMemo<MetricItem[]>(
    () => [
      {
        id: 'new',
        label: t('newCount', 'New / Reported'),
        value: formatNumber(summary.new_count),
        subLabel: t('newSub', 'Awaiting triage'),
        icon: AlertTriangleIcon,
        color: 'amber',
      },
      {
        id: 'investigating',
        label: t('investigatingCount', 'Investigating'),
        value: formatNumber(summary.investigating_count),
        subLabel: t('investigatingSub', 'Root-cause analysis'),
        icon: ClockIcon,
        color: 'accent',
      },
      {
        id: 'resolved',
        label: t('resolvedCount', 'Resolved & Closed'),
        value: formatNumber(summary.resolved_count),
        subLabel: t('resolvedSub', 'Patched or closed'),
        icon: CheckCircleIcon,
        color: 'emerald',
      },
      {
        id: 'blocker',
        label: t('blockerCount', 'Active Blockers'),
        value: formatNumber(summary.blocker_count),
        subLabel: t('blockerSub', 'Critical priority'),
        icon: BugIcon,
        color: 'rose',
      },
    ],
    [formatNumber, summary, t]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      ...Object.values(BUG_STATUSES).map((s) => ({
        value: s.value,
        label: t(s.i18nKey, s.defaultLabel),
      })),
    ],
    [t]
  );

  const severityOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allSeverities', 'All Severities') },
      ...Object.values(BUG_SEVERITIES).map((s) => ({
        value: s.value,
        label: t(s.i18nKey, s.defaultLabel),
      })),
    ],
    [t]
  );

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (globalQuery.trim()) {
      items.push({ label: t('searchLabel', 'Search'), value: `"${globalQuery.trim()}"` });
    }
    if (statusFilter !== 'ALL') {
      const m = statusOptions.find((s) => s.value === statusFilter);
      if (m) items.push({ label: t('statusLabel', 'Status'), value: m.label });
    }
    if (severityFilter !== 'ALL') {
      const m = severityOptions.find((s) => s.value === severityFilter);
      if (m) items.push({ label: t('severityLabel', 'Severity'), value: m.label });
    }
    return items;
  }, [globalQuery, statusFilter, statusOptions, severityFilter, severityOptions, t]);

  const buildMenuItems = (item: BugReportItem) => [
    {
      label: t('viewAction', 'View Details'),
      icon: BugIcon,
      onClick: () => openDetailDrawer(item),
    },
    {
      label: t('editBug', 'Edit Bug Report'),
      icon: EditIcon,
      onClick: () => openEditDrawer(item),
    },
    {
      label: t('deleteBtn', 'Delete Report'),
      icon: TrashIcon,
      danger: true,
      divider: true,
      onClick: () => setDeleteTarget(item),
    },
  ];

  const columns = useMemo<Column<BugReportItem>[]>(
    () => [
      {
        key: 'report',
        header: t('colReport', 'Report'),
        minWidth: 260,
        render: (item) => (
          <div className="space-y-0.5 min-w-0 py-1">
            <span className="text-[10px] font-mono font-bold theme-accent block">
              {item.report_code}
            </span>
            <div className="text-xs @[520px]:text-sm font-bold theme-text-primary truncate">
              {item.title}
            </div>
            <div className="text-[11px] theme-text-secondary truncate">
              {item.client_metadata?.url || item.description}
            </div>
          </div>
        ),
      },
      {
        key: 'severity',
        header: t('colSeverity', 'Severity'),
        align: 'center',
        width: 115,
        render: (item) => <BugSeverityBadge severity={item.severity} />,
      },
      {
        key: 'status',
        header: t('colStatus', 'Status'),
        align: 'center',
        width: 130,
        render: (item) => <BugStatusBadge status={item.status} />,
      },
      {
        key: 'reporter',
        header: t('colReporter', 'Reporter'),
        minWidth: 140,
        render: (item) => (
          <span className="text-xs theme-text-secondary truncate block">
            {item.reporter_name || '—'}
          </span>
        ),
      },
      {
        key: 'updated_at',
        header: t('colUpdated', 'Updated'),
        minWidth: 115,
        render: (item) => (
          <span className="text-xs font-mono theme-text-secondary whitespace-nowrap">
            {formatDate(item.updated_at)}
          </span>
        ),
      },
      {
        key: 'actions',
        header: t('colActions', 'Actions'),
        align: 'right',
        width: 72,
        render: (item) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={buildMenuItems(item)} size="sm" align="right" />
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formatDate, t]
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    await handleDelete(id);
    closeRightSidebar();
  };

  return (
    <PageContainer className="pb-12 sm:pb-16 text-start">
      <div className="@container space-y-5">
        <MetricsGrid items={kpiItems} cols={4} variant="kpi" />

        <FilterBox
          variant="card"
          showCardWrapper={true}
          collapsible={false}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterCount}
          onResetFilters={resetFilters}
          resetLabel={t('resetFilters', 'Reset Filters')}
          scopeItems={scopeItems}
          className="!rounded-3xl p-3 @[520px]:p-4"
          primaryRow={
            <div className="grid grid-cols-2 gap-2.5 @[520px]:gap-3 w-full items-end">
              <CustomSelect
                label={t('statusLabel', 'Status')}
                value={statusFilter}
                onChange={(val: string) => setStatusFilter(val || 'ALL')}
                options={statusOptions}
                searchable={false}
              />
              <CustomSelect
                label={t('severityLabel', 'Severity')}
                value={severityFilter}
                onChange={(val: string) => setSeverityFilter(val || 'ALL')}
                options={severityOptions}
                searchable={false}
              />
            </div>
          }
          footerActions={
            <div className="flex items-center gap-2 flex-wrap">
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={openCreateDrawer}
              >
                {t('reportBug', 'Report Bug')}
              </CustomButton>
              <ViewModeToggle
                viewMode={viewMode === 'card' ? 'grid' : 'table'}
                onChange={(next) => setViewMode(next === 'grid' ? 'card' : 'table')}
                tableLabel={t('tableView', 'Table')}
                cardsLabel={t('cardView', 'Cards')}
                className="!py-1.5 !px-3 !rounded-xl"
              />
            </div>
          }
        />

        {loading && reports.length === 0 ? (
          <div className="space-y-3 animate-pulse">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-20 rounded-3xl theme-bg-surface shadow-xs border-0" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <EmptyState
            variant="flat"
            size="lg"
            icon={BugIcon}
            iconVariant="accent"
            title={t('noBugsTitle', 'No Bug Reports Found')}
            description={
              hasActiveFilters
                ? t('noBugsFilteredDesc', 'No bug reports match your current filter or search criteria.')
                : t(
                    'noBugsDesc',
                    'Submit a bug report with automatic browser diagnostics whenever you encounter a technical issue.'
                  )
            }
            className="theme-bg-surface rounded-3xl shadow-xs border-0"
            action={
              hasActiveFilters
                ? {
                    label: t('resetFilters', 'Reset Filters'),
                    icon: RefreshIcon,
                    variant: 'secondary',
                    onClick: resetFilters,
                  }
                : {
                    label: t('reportBug', 'Report Bug'),
                    icon: PlusIcon,
                    variant: 'primary',
                    onClick: openCreateDrawer,
                  }
            }
          />
        ) : viewMode === 'table' ? (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip">
            <DataTable
              columns={columns}
              data={reports}
              keyExtractor={(item) => item.id}
              onRowClick={openDetailDrawer}
              transparent
            />
          </div>
        ) : (
          <DataCardGrid
            data={reports}
            keyExtractor={(item) => item.id}
            gridClassName="grid grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3 gap-4"
            renderCard={(item) => (
              <article
                key={item.id}
                onClick={() => openDetailDrawer(item)}
                className="p-4 @[480px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-mono font-bold theme-accent">
                        {item.report_code}
                      </span>
                      <BugSeverityBadge severity={item.severity} />
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <BugStatusBadge status={item.status} />
                      <ActionMenu items={buildMenuItems(item)} size="xs" align="right" />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold theme-text-primary truncate">{item.title}</h4>
                    <p className="text-xs theme-text-secondary line-clamp-2 mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
                <div className="pt-1 flex items-center justify-between gap-2 text-[11px] theme-text-secondary">
                  <span className="truncate">{item.reporter_name || '—'}</span>
                  <span className="font-mono shrink-0">{formatDate(item.updated_at)}</span>
                </div>
              </article>
            )}
          />
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={t('confirmDeleteTitle', 'Delete Bug Report?')}
        message={t('confirmDeleteDesc', 'This bug report will be permanently removed.')}
        confirmText={t('deleteBtn', 'Delete Report')}
        confirmVariant="danger"
      />
    </PageContainer>
  );
};

export default BugReportingHubView;
