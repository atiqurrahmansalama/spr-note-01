import React, { useCallback, useEffect, useMemo, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import DataCardGrid from '@/components/ui/DataCardGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import FilterBox from '@/components/ui/FilterBox';
import IconButton from '@/components/ui/IconButton';
import MediaViewerModal from '@/components/ui/MediaViewerModal';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import {
  CheckCircleIcon,
  ClockIcon,
  CloseIcon,
  DocumentTextIcon,
  EditIcon,
  RefreshIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import { getSubmittedStaffOnboardings } from '@/api/staffOnboarding';
import { useTenant } from '@/context/TenantContext';
import { ApprovalStatusBadge } from '@/modules/approvals/components/ApprovalStatusBadge';
import { useStaffTranslation } from '../../locales';

export interface SubmittedStaffRecord {
  submission_id: string;
  record_kind: 'APPROVAL_REQUEST' | 'DIRECT_STAFF';
  approval_request_id?: string | null;
  staff_id?: string | null;
  tracking_code: string;
  employee_id?: string;
  name: string;
  bangla_name?: string;
  phone_number?: string;
  email?: string;
  staff_type?: string;
  designation?: string;
  department_name?: string;
  employment_status?: string;
  joining_date?: string;
  photo_url?: string;
  form_mode?: string;
  source_mode?: string;
  status: string;
  current_stage?: number;
  total_stages?: number;
  rejection_reason?: string;
  submitted_at?: string;
}

export interface SubmittedStaffOnboardingsTabProps {
  onEditSubmission: (item: SubmittedStaffRecord) => void;
}

export const SubmittedStaffOnboardingsTab: React.FC<SubmittedStaffOnboardingsTabProps> = ({
  onEditSubmission,
}) => {
  const { t, formatDate, formatNumber, isRTL } = useStaffTranslation();
  const { activeTenantId } = useTenant();

  const [records, setRecords] = useState<SubmittedStaffRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [staffTypeFilter, setStaffTypeFilter] = useState('ALL');
  const [viewerMedia, setViewerMedia] = useState<{ src: string; title: string } | null>(null);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getSubmittedStaffOnboardings();
      const list = Array.isArray(data) ? data : data?.results || [];
      setRecords(list);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  useEffect(() => {
    const refresh = () => loadSubmissions();
    window.addEventListener('spr_staff_submissions_updated', refresh);
    window.addEventListener('spr_staff_updated', refresh);
    return () => {
      window.removeEventListener('spr_staff_submissions_updated', refresh);
      window.removeEventListener('spr_staff_updated', refresh);
    };
  }, [loadSubmissions]);

  const kpiStats = useMemo(() => {
    let pending = 0;
    let onboarded = 0;
    let declined = 0;

    for (const r of records) {
      const st = String(r.status || '').toUpperCase();
      if (st === 'PENDING' || st === 'IN_REVIEW' || st === 'CHANGES_REQUESTED') {
        pending += 1;
      } else if (st === 'APPROVED' || st === 'DIRECT') {
        onboarded += 1;
      } else if (st === 'REJECTED' || st === 'CANCELLED') {
        declined += 1;
      }
    }

    return {
      total: records.length,
      pending,
      onboarded,
      declined,
    };
  }, [records]);

  const kpiItems = useMemo<MetricItem[]>(
    () => [
      {
        id: 'total-submissions',
        label: t('submissions.kpiTotal', 'Total Submitted'),
        value: kpiStats.total,
        icon: DocumentTextIcon,
        accentColor: 'accent',
      },
      {
        id: 'pending-review',
        label: t('submissions.kpiPending', 'In Approval Queue'),
        value: kpiStats.pending,
        icon: ClockIcon,
        accentColor: 'amber',
      },
      {
        id: 'onboarded-total',
        label: t('submissions.kpiOnboarded', 'Onboarded / Active'),
        value: kpiStats.onboarded,
        icon: CheckCircleIcon,
        accentColor: 'emerald',
      },
      {
        id: 'declined-total',
        label: t('submissions.kpiRejected', 'Rejected'),
        value: kpiStats.declined,
        icon: CloseIcon,
        accentColor: 'rose',
      },
    ],
    [kpiStats, t]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('submissions.allStatuses', 'All Statuses') },
      { value: 'PENDING', label: t('submissions.statusPending', 'Pending Review') },
      { value: 'IN_REVIEW', label: t('submissions.statusInReview', 'In Review') },
      { value: 'CHANGES_REQUESTED', label: t('submissions.statusChanges', 'Changes Requested') },
      { value: 'APPROVED', label: t('submissions.statusApproved', 'Approved') },
      { value: 'DIRECT', label: t('submissions.statusDirect', 'Direct Onboarded') },
      { value: 'REJECTED', label: t('submissions.statusRejected', 'Rejected') },
    ],
    [t]
  );

  const staffTypeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('submissions.allCategories', 'All Categories') },
      { value: 'TEACHING', label: t('teachingFaculty', 'Teaching Faculty') },
      { value: 'ADMIN', label: t('adminStaff', 'Administrative Staff') },
      { value: 'FINANCE', label: t('financeStaff', 'Finance & Accounts') },
      { value: 'SUPPORT', label: t('supportStaff', 'Support & Operations') },
    ],
    [t]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      const itemStatus = String(item.status || '').toUpperCase();
      if (statusFilter !== 'ALL' && itemStatus !== statusFilter) {
        return false;
      }
      if (
        staffTypeFilter !== 'ALL' &&
        String(item.staff_type || '').toUpperCase() !== staffTypeFilter
      ) {
        return false;
      }
      if (q) {
        const hay = [
          item.name,
          item.bangla_name,
          item.employee_id,
          item.tracking_code,
          item.phone_number,
          item.email,
          item.designation,
          item.department_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, searchQuery, statusFilter, staffTypeFilter]);

  const activeFilterCount =
    (statusFilter !== 'ALL' ? 1 : 0) +
    (staffTypeFilter !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const resetFilters = () => {
    setStatusFilter('ALL');
    setStaffTypeFilter('ALL');
    setSearchQuery('');
  };

  const renderStatusPill = (item: SubmittedStaffRecord) => {
    const st = String(item.status || '').toUpperCase();
    if (st === 'DIRECT') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0">
          {t('submissions.directBadge', 'Direct Onboarded')}
        </span>
      );
    }
    return <ApprovalStatusBadge status={st} />;
  };

  const renderSourcePill = (item: SubmittedStaffRecord) => {
    const src = String(item.source_mode || '').toUpperCase();
    const label =
      src === 'PUBLIC_LINK' || src === 'QR_LINK'
        ? t('submissions.sourceOnline', 'Online Link')
        : src === 'ADMIN_QUICK'
          ? t('submissions.sourceQuick', 'Quick Form')
          : t('submissions.sourceWizard', 'Full Wizard');

    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-app theme-text-secondary border-0">
        {label}
      </span>
    );
  };

  const columns: Column<SubmittedStaffRecord>[] = useMemo(
    () => [
      {
        key: 'name',
        label: t('submissions.colCandidate', 'STAFF MEMBER & ID'),
        minWidth: 230,
        sortable: true,
        render: (item) => {
          const displayName = item.name || item.bangla_name || '--';
          const codeLabel = item.employee_id || item.tracking_code || '--';
          return (
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                disabled={!item.photo_url}
                onClick={(e) => {
                  e.stopPropagation();
                  if (item.photo_url) {
                    setViewerMedia({ src: item.photo_url, title: displayName });
                  }
                }}
                className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0 overflow-hidden border-0 cursor-pointer"
                title={item.photo_url ? t('viewPhoto', 'Preview Photo') : undefined}
              >
                {item.photo_url ? (
                  <img
                    src={item.photo_url}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <TeacherIcon className="w-4 h-4 theme-text-secondary" />
                )}
              </button>
              <div className="min-w-0 space-y-0.5 text-start">
                <div className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate">
                  {displayName}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono font-bold theme-accent truncate">
                    {codeLabel}
                  </span>
                  {item.tracking_code && item.employee_id && item.tracking_code !== item.employee_id && (
                    <span className="text-[10px] font-mono theme-text-secondary truncate">
                      ({item.tracking_code})
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'designation',
        label: t('submissions.colRole', 'ROLE & DEPARTMENT'),
        minWidth: 170,
        render: (item) => (
          <div className="min-w-0 space-y-0.5 text-start">
            <div className="text-xs font-semibold theme-text-primary truncate">
              {item.designation || '--'}
            </div>
            <div className="text-[11px] theme-text-secondary truncate">
              {[item.staff_type, item.department_name].filter(Boolean).join(' Â· ') || '--'}
            </div>
          </div>
        ),
      },
      {
        key: 'phone_number',
        label: t('submissions.colContact', 'CONTACT'),
        minWidth: 175,
        render: (item) => (
          <div className="min-w-0 space-y-0.5 text-start">
            <div className="text-xs font-mono font-semibold theme-text-primary truncate">
              {item.phone_number || '--'}
            </div>
            <div className="text-[11px] theme-text-secondary truncate">{item.email || '--'}</div>
          </div>
        ),
      },
      {
        key: 'source_mode',
        label: t('submissions.colSource', 'SOURCE'),
        minWidth: 115,
        align: 'center',
        render: (item) => renderSourcePill(item),
      },
      {
        key: 'status',
        label: t('submissions.colStatus', 'STATUS'),
        minWidth: 140,
        align: 'center',
        render: (item) => renderStatusPill(item),
      },
      {
        key: 'submitted_at',
        label: t('submissions.colSubmitted', 'SUBMITTED'),
        minWidth: 110,
        sortable: true,
        render: (item) => (
          <span className="text-xs font-mono theme-text-secondary whitespace-nowrap">
            {item.submitted_at ? formatDate(item.submitted_at) : '--'}
          </span>
        ),
      },
      {
        key: 'actions',
        label: t('submissions.colActions', 'ACTIONS'),
        width: 110,
        minWidth: 100,
        align: 'right',
        render: (item) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <CustomButton
              type="button"
              variant="secondary"
              size="xs"
              icon={EditIcon}
              onClick={() => onEditSubmission(item)}
            >
              {t('common.edit', 'Edit')}
            </CustomButton>
          </div>
        ),
      },
    ],
    [formatDate, onEditSubmission, t]
  );

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full space-y-5 border-0">
      {/* KPI Overview */}
      <MetricsGrid items={kpiItems} cols={4} variant="kpi" />

      {/* Reusable Search & Filters Bar */}
      <FilterBox
        variant="card"
        collapsible={false}
        hasActiveFilters={activeFilterCount > 0}
        activeFilterCount={activeFilterCount}
        onResetFilters={resetFilters}
        primaryRow={
          <div className="flex flex-col @[760px]:flex-row @[760px]:items-center gap-3 w-full">
            <div className="flex-1 min-w-0">
              <CustomInput
                name="submittedStaffSearch"
                placeholder={t(
                  'submissions.searchPlaceholder',
                  'Search by name, employee ID, phone, email, or designation...'
                )}
                value={searchQuery}
                onChange={(val) => setSearchQuery(String(val ?? ''))}
              />
            </div>

            <div className="w-full @[560px]:w-44 shrink-0">
              <CustomSelect
                options={staffTypeOptions}
                value={staffTypeFilter}
                onChange={(val) => setStaffTypeFilter(String(val || 'ALL'))}
                placeholder={t('submissions.allCategories', 'All Categories')}
                searchable={false}
              />
            </div>

            <div className="w-full @[560px]:w-44 shrink-0">
              <CustomSelect
                options={statusOptions}
                value={statusFilter}
                onChange={(val) => setStatusFilter(String(val || 'ALL'))}
                placeholder={t('submissions.allStatuses', 'All Statuses')}
                searchable={false}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0 justify-between @[760px]:justify-end">
              <span className="text-xs font-bold theme-text-secondary px-2">
                {formatNumber(filteredRecords.length)} {t('submissions.recordsUnit', 'forms')}
              </span>
              <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
              <IconButton
                icon={RefreshIcon}
                onClick={loadSubmissions}
                loading={loading}
                title={t('common.refresh', 'Refresh')}
                variant="app"
                size="sm"
              />
            </div>
          </div>
        }
      />

      {/* Submissions Data Table / Grid */}
      {!loading && filteredRecords.length === 0 ? (
        <EmptyState
          icon={DocumentTextIcon}
          title={t('submissions.emptyTitle', 'No Submitted Onboarding Forms Found')}
          description={t(
            'submissions.emptyDesc',
            'Submitted staff onboarding applications (pending, approved, rejected, or direct) will appear here.'
          )}
          action={
            activeFilterCount > 0
              ? {
                  label: t('common.resetFilters', 'Reset Filters'),
                  onClick: resetFilters,
                  variant: 'secondary',
                }
              : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <div className="theme-bg-surface rounded-3xl p-4 @[560px]:p-5 shadow-xs border-0">
          <DataTable
            columns={columns}
            data={filteredRecords}
            loading={loading}
            keyExtractor={(item) => item.submission_id}
            onRowClick={(item) => onEditSubmission(item)}
            pageSize={15}
          />
        </div>
      ) : (
        <DataCardGrid
          data={filteredRecords}
          isLoading={loading}
          keyExtractor={(item: SubmittedStaffRecord) => item.submission_id}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-4"
          renderCard={(item: SubmittedStaffRecord) => {
            const displayName = item.name || item.bangla_name || '--';
            const codeLabel = item.employee_id || item.tracking_code || '--';
            return (
              <div
                onClick={() => onEditSubmission(item)}
                className="p-4 rounded-3xl theme-bg-surface hover:theme-bg-elevated/50 border-0 shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={!item.photo_url}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.photo_url) {
                          setViewerMedia({ src: item.photo_url, title: displayName });
                        }
                      }}
                      className="w-11 h-11 rounded-2xl theme-bg-app flex items-center justify-center shrink-0 overflow-hidden border-0 cursor-pointer"
                    >
                      {item.photo_url ? (
                        <img
                          src={item.photo_url}
                          alt={displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <TeacherIcon className="w-5 h-5 theme-text-secondary" />
                      )}
                    </button>
                    <div className="min-w-0 text-start">
                      <div className="text-sm font-bold theme-text-primary truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] font-mono font-bold theme-accent truncate">
                        {codeLabel}
                      </div>
                    </div>
                  </div>
                  {renderStatusPill(item)}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs theme-bg-app rounded-2xl p-3 border-0">
                  <div className="min-w-0 text-start">
                    <span className="text-[10px] theme-text-secondary block">
                      {t('designation', 'Designation')}
                    </span>
                    <span className="font-semibold theme-text-primary truncate block">
                      {item.designation || '--'}
                    </span>
                  </div>
                  <div className="min-w-0 text-start">
                    <span className="text-[10px] theme-text-secondary block">
                      {t('phoneNumber', 'Phone')}
                    </span>
                    <span className="font-mono font-semibold theme-text-primary truncate block">
                      {item.phone_number || '--'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {renderSourcePill(item)}
                    <span className="text-[11px] font-mono theme-text-secondary">
                      {item.submitted_at ? formatDate(item.submitted_at) : '--'}
                    </span>
                  </div>
                  <CustomButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    icon={EditIcon}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditSubmission(item);
                    }}
                  >
                    {t('common.edit', 'Edit')}
                  </CustomButton>
                </div>
              </div>
            );
          }}
        />
      )}

      <MediaViewerModal
        isOpen={Boolean(viewerMedia)}
        onClose={() => setViewerMedia(null)}
        src={viewerMedia?.src || ''}
        title={viewerMedia?.title}
      />
    </div>
  );
};

export default SubmittedStaffOnboardingsTab;
