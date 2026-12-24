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
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  HeadsetIcon,
  MessageSquareIcon,
  PlusIcon,
  RefreshIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useHelpdesk } from './hooks';
import {
  TicketDetailDrawer,
  TicketFormDrawer,
  TicketPriorityBadge,
  TicketStatusBadge,
} from './components';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type HelpdeskTicket,
} from './types';
import { useHelpdeskTranslation } from './locales';

/**
 * HelpdeskHubView
 * Headerless, enterprise Institutional Helpdesk & Issues console reusing project core primitives:
 * MetricsGrid + FilterBox (global search synced) + DataTable / DataCardGrid + RightSidebar drawers.
 */
export const HelpdeskHubView: React.FC = () => {
  const { t, formatDate, formatNumber } = useHelpdeskTranslation();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();

  const {
    tickets,
    summary,
    assignees,
    loading,
    isManager,
    globalQuery,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    priorityFilter,
    setPriorityFilter,
    hasActiveFilters,
    activeFilterCount,
    resetFilters,
    handleSaveTicket,
    handleTransition,
    handleReply,
    handleDelete,
  } = useHelpdesk();

  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');
  const [deleteTarget, setDeleteTarget] = useState<HelpdeskTicket | null>(null);

  const openCreateDrawer = () => {
    openRightSidebar({
      drawerKey: 'helpdesk-create',
      title: t('drawerCreateTitle', 'Create Support Ticket'),
      width: 'md',
      content: (
        <TicketFormDrawer
          key="helpdesk-ticket-new"
          assignees={assignees}
          onSave={handleSaveTicket}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const openEditDrawer = (ticket: HelpdeskTicket) => {
    openRightSidebar({
      drawerKey: `helpdesk-edit-${ticket.id}`,
      title: `${t('editTicket', 'Edit Ticket')} — ${ticket.ticket_number}`,
      width: 'md',
      content: (
        <TicketFormDrawer
          key={`helpdesk-ticket-edit-${ticket.id}-${ticket.updated_at}`}
          initialTicket={ticket}
          assignees={assignees}
          onSave={handleSaveTicket}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const openDetailDrawer = (ticket: HelpdeskTicket) => {
    openRightSidebar({
      drawerKey: `helpdesk-detail-${ticket.id}`,
      title: `${ticket.ticket_number} — ${t('ticketDetails', 'Ticket Details')}`,
      width: 'lg',
      content: (
        <TicketDetailDrawer
          key={`helpdesk-ticket-detail-${ticket.id}`}
          ticketId={ticket.id}
          initialTicket={ticket}
          isManager={isManager}
          onTransition={handleTransition}
          onReply={handleReply}
        />
      ),
    });
  };

  const kpiItems = useMemo<MetricItem[]>(
    () => [
      {
        id: 'open',
        label: t('openTickets', 'Open Tickets'),
        value: formatNumber(summary.open_count),
        subLabel: t('awaitingAction', 'Awaiting action'),
        icon: ClockIcon,
        color: 'amber',
      },
      {
        id: 'in_progress',
        label: t('inProgressTickets', 'In Progress'),
        value: formatNumber(summary.in_progress_count),
        subLabel: t('activeResolution', 'Being resolved'),
        icon: SparklesIcon,
        color: 'accent',
      },
      {
        id: 'resolved',
        label: t('resolvedTickets', 'Resolved'),
        value: formatNumber(summary.resolved_count + summary.closed_count),
        subLabel: t('successfullyClosed', 'Resolved tickets'),
        icon: CheckCircleIcon,
        color: 'emerald',
      },
      {
        id: 'urgent',
        label: t('urgentPriority', 'Urgent Priority'),
        value: formatNumber(summary.urgent_count),
        subLabel: t('criticalAttention', 'Needs immediate attention'),
        icon: AlertTriangleIcon,
        color: 'rose',
      },
    ],
    [formatNumber, summary, t]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      ...Object.values(TICKET_STATUSES).map((s) => ({
        value: s.value,
        label: t(s.i18nKey, s.defaultLabel),
      })),
    ],
    [t]
  );

  const categoryOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allCategories', 'All Categories') },
      ...Object.values(TICKET_CATEGORIES).map((c) => ({
        value: c.value,
        label: t(c.i18nKey, c.defaultLabel),
      })),
    ],
    [t]
  );

  const priorityOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allPriorities', 'All Priorities') },
      ...Object.values(TICKET_PRIORITIES).map((p) => ({
        value: p.value,
        label: t(p.i18nKey, p.defaultLabel),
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
    if (categoryFilter !== 'ALL') {
      const m = categoryOptions.find((c) => c.value === categoryFilter);
      if (m) items.push({ label: t('categoryLabel', 'Category'), value: m.label });
    }
    if (priorityFilter !== 'ALL') {
      const m = priorityOptions.find((p) => p.value === priorityFilter);
      if (m) items.push({ label: t('priorityLabel', 'Priority'), value: m.label });
    }
    return items;
  }, [globalQuery, statusFilter, statusOptions, categoryFilter, categoryOptions, priorityFilter, priorityOptions, t]);

  const buildMenuItems = (item: HelpdeskTicket) => [
    {
      label: t('viewAction', 'View & Reply'),
      icon: MessageSquareIcon,
      onClick: () => openDetailDrawer(item),
    },
    {
      label: t('editTicket', 'Edit Ticket'),
      icon: EditIcon,
      onClick: () => openEditDrawer(item),
    },
    {
      label: t('deleteBtn', 'Delete Ticket'),
      icon: TrashIcon,
      danger: true,
      divider: true,
      onClick: () => setDeleteTarget(item),
    },
  ];

  const columns = useMemo<Column<HelpdeskTicket>[]>(
    () => [
      {
        key: 'ticket',
        header: t('colTicket', 'Ticket'),
        minWidth: 250,
        render: (item) => (
          <div className="space-y-0.5 min-w-0 py-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold theme-accent">
                {item.ticket_number}
              </span>
              {item.is_confidential && (
                <ShieldCheckIcon className="w-3 h-3 theme-accent shrink-0" />
              )}
              {item.message_count > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-mono theme-text-secondary">
                  <MessageSquareIcon className="w-3 h-3" />
                  {formatNumber(item.message_count)}
                </span>
              )}
            </div>
            <div className="text-xs @[520px]:text-sm font-bold theme-text-primary truncate">
              {item.subject}
            </div>
            <div className="text-[11px] theme-text-secondary truncate">
              {item.created_by_name || '—'}
            </div>
          </div>
        ),
      },
      {
        key: 'category',
        header: t('colCategory', 'Category'),
        minWidth: 160,
        render: (item) => {
          const cfg = TICKET_CATEGORIES[item.category] || TICKET_CATEGORIES.GENERAL;
          return (
            <span className="text-xs font-medium theme-text-secondary">
              {t(cfg.i18nKey, cfg.defaultLabel)}
            </span>
          );
        },
      },
      {
        key: 'priority',
        header: t('colPriority', 'Priority'),
        align: 'center',
        width: 110,
        render: (item) => <TicketPriorityBadge priority={item.priority} />,
      },
      {
        key: 'status',
        header: t('colStatus', 'Status'),
        align: 'center',
        width: 125,
        render: (item) => <TicketStatusBadge status={item.status} />,
      },
      {
        key: 'assignee',
        header: t('colAssignee', 'Assignee'),
        minWidth: 140,
        render: (item) => (
          <span className="text-xs theme-text-secondary truncate block">
            {item.assigned_to_name || t('unassigned', 'Unassigned')}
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
    [formatDate, formatNumber, t]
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
        {/* Live 4 KPI Summary Cards */}
        <MetricsGrid items={kpiItems} cols={4} variant="kpi" />

        {/* Reused FilterBox (Search powered by top Global Search bar) */}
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
            <div className="grid grid-cols-2 @[720px]:grid-cols-3 gap-2.5 @[520px]:gap-3 w-full items-end">
              <CustomSelect
                label={t('statusLabel', 'Status')}
                value={statusFilter}
                onChange={(val: string) => setStatusFilter(val || 'ALL')}
                options={statusOptions}
                searchable={false}
              />
              <CustomSelect
                label={t('categoryLabel', 'Category')}
                value={categoryFilter}
                onChange={(val: string) => setCategoryFilter(val || 'ALL')}
                options={categoryOptions}
                searchable={false}
              />
              <div className="col-span-2 @[720px]:col-span-1">
                <CustomSelect
                  label={t('priorityLabel', 'Priority')}
                  value={priorityFilter}
                  onChange={(val: string) => setPriorityFilter(val || 'ALL')}
                  options={priorityOptions}
                  searchable={false}
                />
              </div>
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
                {t('newTicket', 'New Ticket')}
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

        {/* Tickets Content */}
        {loading && tickets.length === 0 ? (
          <div className="space-y-3 animate-pulse">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-20 rounded-3xl theme-bg-surface shadow-xs border-0" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <EmptyState
            variant="flat"
            size="lg"
            icon={HeadsetIcon}
            iconVariant="accent"
            title={t('noTicketsTitle', 'No Service Tickets Found')}
            description={
              hasActiveFilters
                ? t('noTicketsFilteredDesc', 'No tickets match your current filter or search criteria.')
                : t(
                    'noTicketsDesc',
                    'Create a ticket to report maintenance issues, academic requests, or internal inquiries.'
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
                    label: t('newTicket', 'New Ticket'),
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
              data={tickets}
              keyExtractor={(item) => item.id}
              onRowClick={openDetailDrawer}
              transparent
            />
          </div>
        ) : (
          <DataCardGrid
            data={tickets}
            keyExtractor={(item) => item.id}
            gridClassName="grid grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3 gap-4"
            renderCard={(item) => {
              const catCfg = TICKET_CATEGORIES[item.category] || TICKET_CATEGORIES.GENERAL;
              return (
                <article
                  key={item.id}
                  onClick={() => openDetailDrawer(item)}
                  className="p-4 @[480px]:p-5 rounded-3xl theme-bg-surface border-0 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-mono font-bold theme-accent">
                          {item.ticket_number}
                        </span>
                        <TicketPriorityBadge priority={item.priority} />
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <TicketStatusBadge status={item.status} />
                        <ActionMenu items={buildMenuItems(item)} size="xs" align="right" />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-sm font-bold theme-text-primary truncate flex items-center gap-1.5">
                        {item.is_confidential && (
                          <ShieldCheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                        )}
                        <span className="truncate">{item.subject}</span>
                      </h4>
                      <p className="text-xs theme-text-secondary line-clamp-2 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2 text-[11px] theme-text-secondary">
                    <span className="truncate">{t(catCfg.i18nKey, catCfg.defaultLabel)}</span>
                    <div className="flex items-center gap-2 shrink-0 font-mono">
                      {item.message_count > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <MessageSquareIcon className="w-3 h-3" />
                          {formatNumber(item.message_count)}
                        </span>
                      )}
                      <span>{formatDate(item.updated_at)}</span>
                    </div>
                  </div>
                </article>
              );
            }}
          />
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={t('confirmDeleteTitle', 'Delete Ticket?')}
        message={t(
          'confirmDeleteDesc',
          'This support ticket and its conversation history will be permanently deleted.'
        )}
        confirmText={t('deleteBtn', 'Delete Ticket')}
        confirmVariant="danger"
      />
    </PageContainer>
  );
};

export default HelpdeskHubView;
