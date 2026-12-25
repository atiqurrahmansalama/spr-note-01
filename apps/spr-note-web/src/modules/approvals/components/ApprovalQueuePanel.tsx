import React, { useEffect, useMemo, useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import FilterBox, { type FilterBoxScopeItem } from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import DataTable, { type Column } from '@/components/ui/DataTable';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import {
  CheckIcon,
  ChecklistIcon,
  CloseIcon,
  EditIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import { useApprovalQueue } from '../hooks';
import { ApprovalStatusBadge } from './ApprovalStatusBadge';
import { ApprovalReviewDrawer } from './ApprovalReviewDrawer';
import { useApprovalsTranslation } from '../locales';
import type { ApprovalDomain, ApprovalRequestItem } from '../types';

export interface ApprovalQueuePanelProps {
  domain?: ApprovalDomain;
}

export const ApprovalQueuePanel: React.FC<ApprovalQueuePanelProps> = ({
  domain = 'ALL',
}) => {
  const { t, formatDate, formatNumber } = useApprovalsTranslation();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [activeDomainFilter, setActiveDomainFilter] = useState<string>(domain);

  const {
    requests,
    statusFilter,
    setStatusFilter,
    setSearchQuery,
    loading,
    loadQueue,
    handleApprove,
    handleReject,
  } = useApprovalQueue({
    domain: activeDomainFilter as ApprovalDomain,
    initialStatus: 'PENDING,IN_REVIEW',
  });

  // Mirror top Global Search input directly into the approval queue query
  useEffect(() => {
    setSearchQuery(globalQuery);
  }, [globalQuery, setSearchQuery]);

  useGlobalRefreshListener(() => {
    void loadQueue();
  });

  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequestItem | null>(null);

  useDrawerRegistration(
    'approval_review_drawer',
    (params) => {
      const reqId = params.get('id');
      const targetReq = reqId ? requests.find((r) => String(r.id) === String(reqId)) : selectedRequest;
      if (!targetReq) return null;

      return {
        title: `${t('reviewAction', 'Review & Adjust')} — ${targetReq.tracking_code}`,
        category: t('queueTitle', 'Approvals & Decisions'),
        size: 'md' as const,
        content: (
          <ApprovalReviewDrawer
            key={`review-req-${targetReq.id}`}
            request={targetReq}
            onApprove={handleApprove}
            onReject={handleReject}
            onClose={closeDrawer}
          />
        ),
      };
    },
    [requests, selectedRequest, handleApprove, handleReject, closeDrawer, t]
  );

  const handleOpenReviewDrawer = (item: ApprovalRequestItem) => {
    setSelectedRequest(item);
    openDrawer('approval_review_drawer', { id: String(item.id) });
  };

  const statusOptions = useMemo(
    () => [
      { value: 'PENDING,IN_REVIEW', label: t('statusActiveQueue', 'Active Queue') },
      { value: 'PENDING', label: t('statusPending', 'Pending Review') },
      { value: 'IN_REVIEW', label: t('statusInReview', 'Under Review') },
      { value: 'APPROVED', label: t('statusApproved', 'Approved') },
      { value: 'REJECTED', label: t('statusRejected', 'Rejected') },
      { value: 'SCHEDULED', label: t('statusScheduled', 'Scheduled') },
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
    ],
    [t]
  );

  const domainFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allDomains', 'All Domains') },
      { value: 'STAFF_ONBOARDING', label: t('domainStaffOnboarding', 'Staff Onboarding') },
      { value: 'STUDENT_ADMISSION', label: t('domainStudentAdmission', 'Student Admission') },
      { value: 'STAFF_LEAVE', label: t('domainStaffLeave', 'Staff Leave') },
      { value: 'FINANCE_REQUEST', label: t('domainFinanceRequest', 'Finance Request') },
    ],
    [t]
  );

  const hasActiveFilters =
    Boolean(globalQuery.trim()) ||
    activeDomainFilter !== domain ||
    statusFilter !== 'PENDING,IN_REVIEW';

  const activeFilterCount =
    (globalQuery.trim() ? 1 : 0) +
    (activeDomainFilter !== domain ? 1 : 0) +
    (statusFilter !== 'PENDING,IN_REVIEW' ? 1 : 0);

  const handleResetFilters = () => {
    setGlobalQuery('');
    setActiveDomainFilter(domain);
    setStatusFilter('PENDING,IN_REVIEW');
  };

  const scopeItems = useMemo<FilterBoxScopeItem[]>(() => {
    const items: FilterBoxScopeItem[] = [];
    if (globalQuery.trim()) {
      items.push({ label: t('searchLabel', 'Search'), value: `"${globalQuery.trim()}"` });
    }
    if (activeDomainFilter !== 'ALL') {
      const matched = domainFilterOptions.find((o) => o.value === activeDomainFilter);
      if (matched) items.push({ label: t('colDomain', 'Domain'), value: matched.label });
    }
    const statusMatch = statusOptions.find((o) => o.value === statusFilter);
    if (statusMatch) items.push({ label: t('colStatus', 'Status'), value: statusMatch.label });
    return items;
  }, [activeDomainFilter, domainFilterOptions, globalQuery, statusFilter, statusOptions, t]);

  const buildActionItems = (item: ApprovalRequestItem) => {
    const isPending = item.status === 'PENDING' || item.status === 'IN_REVIEW';
    return [
      {
        label: t('reviewAction', 'Review & Adjust'),
        icon: EditIcon,
        onClick: () => handleOpenReviewDrawer(item),
      },
      ...(isPending
        ? [
            {
              label: t('approveAction', 'Approve Now'),
              icon: CheckIcon,
              onClick: () => handleApprove(item.id),
            },
            {
              label: t('rejectAction', 'Reject'),
              icon: CloseIcon,
              variant: 'danger' as const,
              divider: true,
              onClick: () => handleOpenReviewDrawer(item),
            },
          ]
        : []),
    ];
  };

  const tableColumns: Column<ApprovalRequestItem>[] = useMemo(
    () => [
      {
        key: 'serial',
        label: 'SL',
        width: 56,
        minWidth: 56,
        align: 'center',
        render: (_item, idx) => (
          <span className="text-xs font-mono font-semibold theme-text-secondary">
            {formatNumber((idx ?? 0) + 1)}
          </span>
        ),
      },
      {
        key: 'applicant_name',
        label: t('colTracking', 'TRACKING & APPLICANT'),
        minWidth: 220,
        sortable: true,
        render: (item) => (
          <div className="min-w-0 space-y-0.5">
            <span className="text-[10px] font-mono font-bold theme-text-secondary tracking-wider block">
              {item.tracking_code}
            </span>
            <div className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate">
              {item.applicant_name || 'Applicant'}
            </div>
            <div className="text-[11px] theme-text-secondary truncate">
              {item.phone_number || item.email || ''}
            </div>
          </div>
        ),
      },
      ...(domain === 'ALL'
        ? [
            {
              key: 'domain' as const,
              label: t('colDomain', 'DOMAIN'),
              minWidth: 150,
              render: (item: ApprovalRequestItem) => (
                <span className="text-xs font-semibold theme-text-secondary">
                  {item.domain.replace(/_/g, ' ')}
                </span>
              ),
            },
          ]
        : []),
      {
        key: 'summary_meta',
        label: t('colDetails', 'DETAILS'),
        minWidth: 180,
        render: (item) => {
          const desig = item.summary_meta?.designation || item.payload?.designation || '—';
          const type = item.summary_meta?.staff_type || item.payload?.staff_type || '';
          return (
            <div className="min-w-0 space-y-0.5 text-start">
              <span className="text-xs font-semibold theme-text-primary truncate block">
                {desig}
              </span>
              {type && (
                <span className="text-[10px] font-mono theme-text-secondary uppercase">
                  {type}
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'created_at',
        label: t('colSubmitted', 'SUBMITTED'),
        minWidth: 120,
        sortable: true,
        render: (item) => (
          <span className="text-xs font-mono theme-text-secondary whitespace-nowrap">
            {formatDate(item.created_at)}
          </span>
        ),
      },
      {
        key: 'status',
        label: t('colStatus', 'STATUS'),
        minWidth: 150,
        align: 'center',
        render: (item) => {
          const totalStages = item.total_stages || item.approval_chain?.length || 1;
          const currentStage = item.current_stage || 1;
          const activeStage = item.approval_chain?.find((s) => Number(s.stage_order) === Number(currentStage));
          const activeAssignee =
            activeStage?.approver_type === 'USER'
              ? activeStage?.approver_user_name
              : activeStage?.approver_role_name;

          return (
            <div className="flex flex-col items-center gap-1">
              <ApprovalStatusBadge status={item.status} />
              {(totalStages > 1 || activeAssignee) && (item.status === 'PENDING' || item.status === 'IN_REVIEW') && (
                <span className="text-[10px] font-semibold theme-text-secondary px-2 py-0.5 rounded-lg theme-bg-app truncate max-w-[160px]">
                  {totalStages > 1
                    ? `${t('stageProgressBadge', 'Stage {{current}}/{{total}}', {
                        current: formatNumber(currentStage),
                        total: formatNumber(totalStages),
                      })}${activeAssignee ? ` · ${activeAssignee}` : ''}`
                    : activeAssignee}
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'actions',
        label: t('colActions', 'ACTIONS'),
        width: 80,
        minWidth: 80,
        align: 'right',
        render: (item) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <ActionMenu
              align="right"
              size="md"
              variant="ghost"
              items={buildActionItems(item)}
            />
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [domain, formatDate, formatNumber, t]
  );

  return (
    <div className="space-y-4 @container animate-fade-in text-start">
      {/* Reused FilterBox (Compact inline layout for 2 filters + ViewModeToggle) */}
      <FilterBox
        variant="card"
        showCardWrapper={true}
        collapsible={false}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        resetLabel={t('resetFilters', 'Reset Filters')}
        scopeItems={scopeItems}
        className="!rounded-3xl p-3 @[520px]:p-4"
        primaryRow={
          <div className="flex flex-col @[680px]:flex-row @[680px]:items-end @[680px]:justify-between gap-3 w-full">
            <div className={`grid gap-3 items-end w-full @[680px]:w-auto @[680px]:flex-1 @[680px]:max-w-xl ${domain === 'ALL' ? 'grid-cols-2' : 'grid-cols-1 @[680px]:max-w-xs'}`}>
              {domain === 'ALL' && (
                <CustomSelect
                  label={t('colDomain', 'Domain')}
                  value={activeDomainFilter}
                  onChange={(val: string) => setActiveDomainFilter(val || 'ALL')}
                  options={domainFilterOptions}
                  searchable={false}
                />
              )}
              <CustomSelect
                label={t('colStatus', 'Status')}
                value={statusFilter}
                onChange={(val: string) => setStatusFilter(val || 'PENDING,IN_REVIEW')}
                options={statusOptions}
                searchable={false}
              />
            </div>

            <div className="flex items-center justify-end shrink-0">
              <ViewModeToggle
                viewMode={viewMode}
                onChange={setViewMode}
                tableLabel={t('tableView', 'Table')}
                cardsLabel={t('cardGrid', 'Cards')}
                className="!py-1.5 !px-3 !rounded-xl"
              />
            </div>
          </div>
        }
      />

      {loading ? (
        <div className="p-12 text-center text-xs theme-text-secondary">
          {t('loadingQueue', 'Loading approval queue...')}
        </div>
      ) : requests.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="md"
          icon={ChecklistIcon}
          iconVariant="accent"
          iconClassName="!border-0"
          title={t('allCaughtUp', 'All Caught Up')}
          description={t('noRequestsFound', 'No approval requests match your criteria')}
          action={
            hasActiveFilters
              ? {
                  label: t('resetFilters', 'Reset Filters'),
                  icon: RefreshIcon,
                  variant: 'surface',
                  size: 'sm',
                  onClick: handleResetFilters,
                }
              : undefined
          }
          className="rounded-3xl theme-bg-surface shadow-xs py-10 @[560px]:py-12"
        />
      ) : viewMode === 'table' ? (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip">
          <DataTable
            columns={tableColumns}
            data={requests}
            keyExtractor={(item) => item.id}
            onRowClick={(item) => handleOpenReviewDrawer(item)}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[900px]:grid-cols-3 gap-4 border-0">
          {requests.map((item) => (
            <div
              key={item.id}
              onClick={() => handleOpenReviewDrawer(item)}
              className="p-4 @[420px]:p-5 rounded-3xl theme-bg-surface shadow-xs space-y-4 hover:shadow-md transition-all border-0 flex flex-col justify-between cursor-pointer"
            >
              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold theme-text-secondary">
                    {item.tracking_code}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {(item.total_stages || 1) > 1 && (item.status === 'PENDING' || item.status === 'IN_REVIEW') && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[var(--accent-main)]/15 theme-accent">
                        {t('stageProgressBadge', 'Stage {{current}}/{{total}}', {
                          current: formatNumber(item.current_stage || 1),
                          total: formatNumber(item.total_stages || 1),
                        })}
                      </span>
                    )}
                    <ApprovalStatusBadge status={item.status} />
                    <ActionMenu
                      align="right"
                      size="md"
                      variant="ghost"
                      items={buildActionItems(item)}
                    />
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-sm font-bold theme-text-primary truncate">
                    {item.applicant_name || 'Applicant'}
                  </h4>
                  <p className="text-xs theme-text-secondary truncate">
                    {item.summary_meta?.designation || item.payload?.designation || item.domain}
                  </p>
                  <p className="text-[11px] font-mono theme-text-secondary truncate">
                    {item.phone_number || item.email || ''}
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between text-xs">
                <span className="text-[10px] uppercase font-bold theme-text-secondary">
                  {formatDate(item.created_at)}
                </span>
                <span className="text-[11px] font-semibold theme-accent">
                  {t('reviewAction', 'Review & Adjust')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ApprovalQueuePanel;
