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
  StudentIcon,
} from '@/components/ui/Icons';
import { getSubmittedAdmissions } from '@/api/admissions';
import { useTenant } from '@/context/TenantContext';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { ApprovalStatusBadge } from '@/modules/approvals/components/ApprovalStatusBadge';
import { useStudentAdmissionTranslation } from '../locales';

export interface SubmittedAdmissionRecord {
  submission_id: string;
  record_kind: 'APPROVAL_REQUEST' | 'DIRECT_STUDENT';
  approval_request_id?: string | null;
  student_id?: number | null;
  tracking_code: string;
  student_id_card_number?: string;
  uniq_id?: string;
  roll_number?: number | string | null;
  name: string;
  bangla_name?: string;
  name_i18n?: Record<string, string>;
  class_name?: string;
  section_name?: string;
  session_year?: string;
  branch_name?: string;
  guardian_name?: string;
  guardian_phone?: string;
  photo_url?: string;
  form_mode?: string;
  source_mode?: string;
  status: string;
  current_stage?: number;
  total_stages?: number;
  rejection_reason?: string;
  submitted_at?: string;
}

export interface SubmittedAdmissionsTabProps {
  onEditSubmission: (item: SubmittedAdmissionRecord) => void;
}

export default function SubmittedAdmissionsTab({
  onEditSubmission,
}: SubmittedAdmissionsTabProps) {
  const { activeTenantId } = useTenant() as any;
  const { t, language, formatNumber, formatDate } = useStudentAdmissionTranslation();

  const [records, setRecords] = useState<SubmittedAdmissionRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modeFilter, setModeFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [viewerMedia, setViewerMedia] = useState<{ src: string; title: string } | null>(null);

  const loadSubmissions = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getSubmittedAdmissions();
      setRecords(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load submitted admissions:', err);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    loadSubmissions();
    const handleRefresh = () => loadSubmissions();
    window.addEventListener('spr_admissions_updated', handleRefresh);
    window.addEventListener('spr_approvals_updated', handleRefresh);
    window.addEventListener('spr_students_updated', handleRefresh);
    return () => {
      window.removeEventListener('spr_admissions_updated', handleRefresh);
      window.removeEventListener('spr_approvals_updated', handleRefresh);
      window.removeEventListener('spr_students_updated', handleRefresh);
    };
  }, [loadSubmissions]);

  const metrics = useMemo(() => {
    let total = records.length;
    let enrolled = 0;
    let pending = 0;
    let rejected = 0;
    records.forEach((r) => {
      const st = String(r.status || '').toUpperCase();
      if (st === 'APPROVED' || st === 'DIRECT') enrolled += 1;
      else if (st === 'REJECTED' || st === 'REVOKED') rejected += 1;
      else pending += 1;
    });
    return { total, enrolled, pending, rejected };
  }, [records]);

  const kpiItems: MetricItem[] = useMemo(
    () => [
      {
        id: 'total',
        label: t('submissions.metricTotal', 'Total Forms'),
        value: formatNumber(metrics.total),
        icon: DocumentTextIcon,
        color: 'accent',
        onClick: () => setStatusFilter('ALL'),
      },
      {
        id: 'enrolled',
        label: t('submissions.metricEnrolled', 'Approved / Enrolled'),
        value: formatNumber(metrics.enrolled),
        icon: CheckCircleIcon,
        color: 'emerald',
        onClick: () => setStatusFilter('ENROLLED_ALL'),
      },
      {
        id: 'pending',
        label: t('submissions.metricPending', 'Pending Review'),
        value: formatNumber(metrics.pending),
        icon: ClockIcon,
        color: 'amber',
        onClick: () => setStatusFilter('PENDING'),
      },
      {
        id: 'rejected',
        label: t('submissions.metricRejected', 'Rejected'),
        value: formatNumber(metrics.rejected),
        icon: CloseIcon,
        color: 'rose',
        onClick: () => setStatusFilter('REJECTED'),
      },
    ],
    [metrics, formatNumber, t]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      const st = String(item.status || '').toUpperCase();
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'ENROLLED_ALL') {
          if (st !== 'APPROVED' && st !== 'DIRECT') return false;
        } else if (st !== statusFilter) {
          return false;
        }
      }

      if (modeFilter !== 'ALL') {
        const fm = String(item.form_mode || '').toUpperCase();
        const sm = String(item.source_mode || '').toUpperCase();
        if (modeFilter === 'ONLINE_PORTAL') {
          if (fm !== 'ONLINE_PORTAL' && sm !== 'PUBLIC_PORTAL') return false;
        } else if (fm !== modeFilter) {
          return false;
        }
      }

      if (q) {
        const displayName =
          getLocalizedValue(item.name_i18n, language) || item.name || item.bangla_name || '';
        const haystack = [
          displayName,
          item.name,
          item.bangla_name,
          item.tracking_code,
          item.student_id_card_number,
          item.uniq_id,
          item.guardian_name,
          item.guardian_phone,
          item.class_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [records, statusFilter, modeFilter, searchQuery, language]);

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('submissions.allStatuses', 'All Submissions') },
      { value: 'PENDING', label: t('submissions.statusPending', 'Pending Review') },
      { value: 'IN_REVIEW', label: t('submissions.statusInReview', 'Under Review') },
      { value: 'ENROLLED_ALL', label: t('submissions.statusEnrolledAll', 'Approved & Enrolled') },
      { value: 'APPROVED', label: t('submissions.statusApproved', 'Approved') },
      { value: 'DIRECT', label: t('submissions.statusDirect', 'Direct Enrolled') },
      { value: 'REJECTED', label: t('submissions.statusRejected', 'Rejected') },
    ],
    [t]
  );

  const modeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('submissions.allModes', 'All Forms') },
      { value: 'FULL', label: t('submissions.modeFull', 'Full Form') },
      { value: 'QUICK', label: t('submissions.modeQuick', 'Quick Admission') },
      { value: 'ONLINE_PORTAL', label: t('submissions.modeOnline', 'Online Portal') },
    ],
    [t]
  );

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0) + (modeFilter !== 'ALL' ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setModeFilter('ALL');
  };

  const renderStatusPill = (item: SubmittedAdmissionRecord) => {
    const st = String(item.status || '').toUpperCase();
    if (st === 'DIRECT') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border-0 whitespace-nowrap bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          {t('submissions.statusDirect', 'Direct Enrolled')}
        </span>
      );
    }
    return (
      <div className="flex flex-col items-center gap-1">
        <ApprovalStatusBadge status={st} />
        {(item.total_stages || 1) > 1 && (st === 'PENDING' || st === 'IN_REVIEW') && (
          <span className="text-[10px] font-semibold theme-text-secondary">
            {t('submissions.stageLabel', 'Stage')} {formatNumber(item.current_stage || 1)}/
            {formatNumber(item.total_stages || 1)}
          </span>
        )}
      </div>
    );
  };

  const renderModePill = (item: SubmittedAdmissionRecord) => {
    const fm = String(item.form_mode || 'FULL').toUpperCase();
    const sm = String(item.source_mode || '').toUpperCase();
    const label =
      fm === 'ONLINE_PORTAL' || sm === 'PUBLIC_PORTAL'
        ? t('submissions.modeOnline', 'Online Portal')
        : fm === 'QUICK'
        ? t('submissions.modeQuick', 'Quick Admission')
        : t('submissions.modeFull', 'Full Form');
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider theme-bg-app theme-text-secondary">
        {label}
      </span>
    );
  };

  const columns: Column<SubmittedAdmissionRecord>[] = useMemo(
    () => [
      {
        key: 'serial',
        label: 'SL',
        width: 52,
        minWidth: 52,
        align: 'center',
        render: (_item, idx) => (
          <span className="text-xs font-mono font-semibold theme-text-secondary">
            {formatNumber((idx ?? 0) + 1)}
          </span>
        ),
      },
      {
        key: 'name',
        label: t('submissions.colApplicant', 'APPLICANT & REGISTRATION NO.'),
        minWidth: 230,
        sortable: true,
        render: (item) => {
          const displayName =
            getLocalizedValue(item.name_i18n, language) || item.name || item.bangla_name || '--';
          const regCode =
            item.student_id_card_number || item.tracking_code || item.uniq_id || '--';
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
                className={`w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center shrink-0 overflow-hidden border-0 ${
                  item.photo_url ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                }`}
              >
                {item.photo_url ? (
                  <img
                    src={item.photo_url}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <StudentIcon className="w-4 h-4 theme-text-secondary" />
                )}
              </button>
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate">
                  {displayName}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono font-bold theme-accent truncate">
                    {regCode}
                  </span>
                  {item.tracking_code && item.tracking_code !== regCode && (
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
        key: 'class_name',
        label: t('submissions.colAcademic', 'CLASS & SESSION'),
        minWidth: 160,
        render: (item) => (
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-semibold theme-text-primary truncate">
              {[item.class_name, item.section_name].filter(Boolean).join(' â€¢ ') || '--'}
            </div>
            <div className="text-[11px] theme-text-secondary truncate">
              {[item.session_year, item.branch_name].filter(Boolean).join(' Â· ') || '--'}
            </div>
          </div>
        ),
      },
      {
        key: 'guardian_name',
        label: t('submissions.colGuardian', 'GUARDIAN & PHONE'),
        minWidth: 170,
        render: (item) => (
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-semibold theme-text-primary truncate">
              {item.guardian_name || '--'}
            </div>
            <div className="text-[11px] font-mono theme-text-secondary truncate">
              {item.guardian_phone || '--'}
            </div>
          </div>
        ),
      },
      {
        key: 'form_mode',
        label: t('submissions.colSource', 'SOURCE'),
        minWidth: 120,
        align: 'center',
        render: (item) => renderModePill(item),
      },
      {
        key: 'status',
        label: t('submissions.colStatus', 'STATUS'),
        minWidth: 135,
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
    [t, language, formatNumber, formatDate, onEditSubmission]
  );

  const selectedStatusLabel = statusOptions.find((o) => o.value === statusFilter)?.label;
  const selectedModeLabel = modeOptions.find((o) => o.value === modeFilter)?.label;

  return (
    <div className="@container space-y-5 pt-2 animate-fade-in">
      {/* Project Reusable KPI Cards */}
      <MetricsGrid items={kpiItems} cols={4} variant="kpi" />

      {/* Project Reusable FilterBox */}
      <FilterBox
        variant="card"
        collapsible={false}
        hasActiveFilters={activeFilterCount > 0}
        activeFilterCount={activeFilterCount}
        onResetFilters={resetFilters}
        scopeItems={[
          {
            label: t('submissions.colStatus', 'STATUS'),
            value: statusFilter !== 'ALL' ? selectedStatusLabel : null,
          },
          {
            label: t('submissions.colSource', 'SOURCE'),
            value: modeFilter !== 'ALL' ? selectedModeLabel : null,
          },
        ]}
        primaryRow={
          <div className="flex flex-col @[720px]:flex-row items-stretch @[720px]:items-center gap-3">
            <div className="flex-1 min-w-[220px]">
              <CustomInput
                type="search"
                size="sm"
                variant="app"
                value={searchQuery}
                onChange={(val: string) => setSearchQuery(val)}
                placeholder={t(
                  'submissions.searchPlaceholder',
                  'Search by student name, registration no., tracking ID, or phone...'
                )}
                clearable
              />
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="min-w-[165px]">
                <CustomSelect
                  size="sm"
                  options={statusOptions}
                  value={statusFilter}
                  onChange={(val: string) => setStatusFilter(val || 'ALL')}
                />
              </div>

              <div className="min-w-[150px]">
                <CustomSelect
                  size="sm"
                  options={modeOptions}
                  value={modeFilter}
                  onChange={(val: string) => setModeFilter(val || 'ALL')}
                />
              </div>

              <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />

              <IconButton
                icon={RefreshIcon}
                onClick={loadSubmissions}
                variant="sub"
                size="md"
                loading={loading}
                title={t('common.refresh', 'Refresh')}
              />
            </div>
          </div>
        }
      />

      {/* Project Reusable Table / Card Grid / EmptyState */}
      {!loading && filteredRecords.length === 0 ? (
        <EmptyState
          icon={DocumentTextIcon}
          iconVariant="accent"
          variant="card"
          className="border-0 rounded-3xl"
          title={t('submissions.emptyTitle', 'No Submitted Forms Found')}
          description={t(
            'submissions.emptyDesc',
            'Submitted admission applications (pending, approved, rejected, or direct) will appear here.'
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
          keyExtractor={(item: SubmittedAdmissionRecord) => item.submission_id}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-4"
          renderCard={(item: SubmittedAdmissionRecord) => {
            const displayName =
              getLocalizedValue(item.name_i18n, language) ||
              item.name ||
              item.bangla_name ||
              '--';
            const regCode =
              item.student_id_card_number || item.tracking_code || item.uniq_id || '--';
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
                        <StudentIcon className="w-5 h-5 theme-text-secondary" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className="text-sm font-bold theme-text-primary truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] font-mono font-bold theme-accent truncate">
                        {regCode}
                      </div>
                    </div>
                  </div>
                  {renderStatusPill(item)}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs theme-bg-app rounded-2xl p-3 border-0">
                  <div className="min-w-0">
                    <span className="text-[10px] theme-text-secondary block">
                      {t('step2.enrollingClass', 'Class')}
                    </span>
                    <span className="font-semibold theme-text-primary truncate block">
                      {[item.class_name, item.section_name].filter(Boolean).join(' â€¢ ') || '--'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] theme-text-secondary block">
                      {t('step3.guardianPhone', 'Guardian Phone')}
                    </span>
                    <span className="font-mono font-semibold theme-text-primary truncate block">
                      {item.guardian_phone || '--'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {renderModePill(item)}
                    <span className="text-[11px] font-mono theme-text-secondary">
                      {item.submitted_at ? formatDate(item.submitted_at) : ''}
                    </span>
                  </div>
                  <CustomButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    icon={EditIcon}
                    onClick={(e: any) => {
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

      {viewerMedia && (
        <MediaViewerModal
          isOpen={Boolean(viewerMedia)}
          onClose={() => setViewerMedia(null)}
          src={viewerMedia.src}
          title={viewerMedia.title}
          enableCrop={false}
        />
      )}
    </div>
  );
}
