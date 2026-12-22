import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import { readFinanceCache, writeFinanceCache } from '../../utils/financeCache';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { InvoiceIcon, ClockIcon, AlertTriangleIcon, SearchIcon } from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { DuesAgingReportData, StudentInvoice } from '../../types';

interface DuesAgingAnalysisReportProps {
  invoices?: StudentInvoice[];
  onOpenLedger?: (studentId: string, studentName: string) => void;
}

export const DuesAgingAnalysisReport: React.FC<DuesAgingAnalysisReportProps> = ({
  invoices = [],
  onOpenLedger,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { activeTenantId } = useTenant() as any;

  const [agingData, setAgingData] = useState<DuesAgingReportData | null>(
    () => readFinanceCache(activeTenantId).duesAging || null
  );
  const [selectedBucket, setSelectedBucket] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(
    () => !readFinanceCache(activeTenantId).duesAging
  );

  const load = useCallback(async () => {
    const hasCache = Boolean(readFinanceCache(activeTenantId).duesAging);
    if (!hasCache) setLoading(true);
    try {
      const data = await financeApi.getDuesAgingReport();
      setAgingData(data);
      writeFinanceCache(activeTenantId, { duesAging: data });
    } catch {
      if (!hasCache) setAgingData(null);
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const bucketCards: MetricItem[] = useMemo(
    () => [
      {
        id: '0_30',
        label: '0 - 30 Days',
        value: `৳ ${formatNumber(agingData?.days_0_30?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_0_30?.count || 0)} Invoices`,
        icon: ClockIcon,
        color: 'emerald',
        active: selectedBucket === '0_30',
        onClick: () => setSelectedBucket((b) => (b === '0_30' ? 'ALL' : '0_30')),
      },
      {
        id: '31_60',
        label: '31 - 60 Days',
        value: `৳ ${formatNumber(agingData?.days_31_60?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_31_60?.count || 0)} Invoices`,
        icon: ClockIcon,
        color: 'sky',
        active: selectedBucket === '31_60',
        onClick: () => setSelectedBucket((b) => (b === '31_60' ? 'ALL' : '31_60')),
      },
      {
        id: '61_90',
        label: '61 - 90 Days',
        value: `৳ ${formatNumber(agingData?.days_61_90?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_61_90?.count || 0)} Invoices`,
        icon: AlertTriangleIcon,
        color: 'amber',
        active: selectedBucket === '61_90',
        onClick: () => setSelectedBucket((b) => (b === '61_90' ? 'ALL' : '61_90')),
      },
      {
        id: '90_plus',
        label: '90+ Days (Critical)',
        value: `৳ ${formatNumber(agingData?.days_90_plus?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_90_plus?.count || 0)} Invoices`,
        icon: AlertTriangleIcon,
        color: 'rose',
        active: selectedBucket === '90_plus',
        onClick: () => setSelectedBucket((b) => (b === '90_plus' ? 'ALL' : '90_plus')),
      },
    ],
    [agingData, formatNumber, selectedBucket]
  );

  const overdueInvoices = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.toLowerCase().trim();
    return invoices
      .filter((inv) => ['UNPAID', 'PARTIAL', 'OVERDUE'].includes(inv.status) && Number(inv.due_amount || 0) > 0)
      .map((inv) => {
        const dueMs = new Date(inv.due_date).getTime();
        const days = Number.isNaN(dueMs) || now <= dueMs ? 0 : Math.floor((now - dueMs) / 86400000);
        const bucket =
          days <= 30 ? '0_30' : days <= 60 ? '31_60' : days <= 90 ? '61_90' : '90_plus';
        return { ...inv, daysOverdue: days, bucket };
      })
      .filter((row) => {
        const bucketOk = selectedBucket === 'ALL' || row.bucket === selectedBucket;
        const qOk =
          !q ||
          (row.student_name || '').toLowerCase().includes(q) ||
          (row.student_uniq_id || '').toLowerCase().includes(q) ||
          (row.invoice_number || '').toLowerCase().includes(q);
        return bucketOk && qOk;
      });
  }, [invoices, selectedBucket, searchQuery]);

  const columns: Column<StudentInvoice & { daysOverdue: number; bucket: string }>[] = useMemo(
    () => [
      {
        key: 'invoice_number',
        header: t('invoiceNumber', 'Invoice #'),
        render: (inv) => (
          <div>
            <span className="font-mono font-bold theme-accent block">{inv.invoice_number}</span>
            <span className="text-[10px] theme-text-secondary">{inv.billing_month}</span>
          </div>
        ),
      },
      {
        key: 'student_name',
        header: t('student', 'Student'),
        render: (inv) => (
          <div>
            <span className="font-semibold theme-text-primary block">
              {inv.student_name || inv.student_uniq_id}
            </span>
            <span className="text-[11px] theme-text-secondary">
              {[inv.student_uniq_id, inv.class_name].filter(Boolean).join(' • ')}
            </span>
          </div>
        ),
      },
      {
        key: 'due_date',
        header: t('dueDate', 'Due Date'),
        render: (inv) => (
          <div>
            <span className="text-xs font-mono theme-text-primary block">{inv.due_date}</span>
            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">
              {formatNumber(inv.daysOverdue)}d overdue
            </span>
          </div>
        ),
      },
      {
        key: 'due_amount',
        header: t('due', 'Due Amount'),
        align: 'right',
        render: (inv) => (
          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
            ৳ {formatNumber(Number(inv.due_amount || 0))}
          </span>
        ),
      },
      ...(onOpenLedger
        ? [
            {
              key: 'action',
              header: t('action', 'Action'),
              align: 'right' as const,
              render: (inv: StudentInvoice) => (
                <CustomButton
                  size="xs"
                  variant="sub"
                  onClick={() => onOpenLedger(inv.student, inv.student_name || 'Student')}
                >
                  {t('studentLedger', 'Ledger')}
                </CustomButton>
              ),
            },
          ]
        : []),
    ],
    [t, formatNumber, onOpenLedger]
  );

  return (
    <div className="@container space-y-4">
      {loading ? (
        <FinanceSkeleton compact />
      ) : (
        <>
          <MetricsGrid
            items={bucketCards}
            variant="kpi"
            cols={4}
            className="grid-cols-1 @[480px]:grid-cols-2 @[860px]:grid-cols-4 gap-3.5"
          />

          {invoices.length > 0 && (
            <FilterBox
              primaryRow={
                <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3 items-end">
                  <CustomInput
                    label={t('searchPlaceholder', 'Search')}
                    icon={SearchIcon}
                    value={searchQuery}
                    onChange={(val: string) => setSearchQuery(String(val ?? ''))}
                    placeholder="Search overdue invoice or student..."
                  />
                  <CustomSelect
                    label={t('agingBucket', 'Aging Bucket')}
                    value={selectedBucket}
                    onChange={(val: string) => setSelectedBucket(val || 'ALL')}
                    options={[
                      { value: 'ALL', label: t('allStatuses', 'All Aging Buckets') },
                      { value: '0_30', label: '0 - 30 Days' },
                      { value: '31_60', label: '31 - 60 Days' },
                      { value: '61_90', label: '61 - 90 Days' },
                      { value: '90_plus', label: '90+ Days (Critical)' },
                    ]}
                  />
                </div>
              }
              hasActiveFilters={Boolean(searchQuery || selectedBucket !== 'ALL')}
              onResetFilters={() => {
                setSearchQuery('');
                setSelectedBucket('ALL');
              }}
              onRefresh={load}
              isRefreshing={loading}
              footerActions={
                <div className="flex items-center gap-2 text-xs">
                  <span className="theme-text-secondary">
                    {t('outstandingDues', 'Outstanding Dues')}:
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    ৳ {formatNumber(agingData?.total_due || 0)}
                  </span>
                </div>
              }
            />
          )}

          {invoices.length > 0 && (
            overdueInvoices.length === 0 ? (
              <EmptyState
                icon={InvoiceIcon}
                title={t('noRecordsFound', 'No overdue invoices in this bucket')}
                description="All invoices in this aging period have been settled."
              />
            ) : (
              <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
                <DataTable data={overdueInvoices} columns={columns} rowKey="id" />
              </div>
            )
          )}
        </>
      )}
    </div>
  );
};
