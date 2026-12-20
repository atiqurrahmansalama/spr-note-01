import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { financeApi } from '@/api/financeApi';
import { useTenant } from '@/context/TenantContext';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { InvoiceIcon, RefreshIcon, ClockIcon, AlertTriangleIcon } from '@/components/ui/Icons';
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

  const [agingData, setAgingData] = useState<DuesAgingReportData | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<string>('ALL');
  const [loading, setLoading] = useState<boolean>(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await financeApi.getDuesAgingReport();
      setAgingData(data);
    } catch {
      setAgingData(null);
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
        onClick: () => setSelectedBucket((b) => (b === '0_30' ? 'ALL' : '0_30')),
      },
      {
        id: '31_60',
        label: '31 - 60 Days',
        value: `৳ ${formatNumber(agingData?.days_31_60?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_31_60?.count || 0)} Invoices`,
        icon: ClockIcon,
        color: 'sky',
        onClick: () => setSelectedBucket((b) => (b === '31_60' ? 'ALL' : '31_60')),
      },
      {
        id: '61_90',
        label: '61 - 90 Days',
        value: `৳ ${formatNumber(agingData?.days_61_90?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_61_90?.count || 0)} Invoices`,
        icon: AlertTriangleIcon,
        color: 'amber',
        onClick: () => setSelectedBucket((b) => (b === '61_90' ? 'ALL' : '61_90')),
      },
      {
        id: '90_plus',
        label: '90+ Days (Critical)',
        value: `৳ ${formatNumber(agingData?.days_90_plus?.amount || 0)}`,
        subLabel: `${formatNumber(agingData?.days_90_plus?.count || 0)} Invoices`,
        icon: AlertTriangleIcon,
        color: 'rose',
        onClick: () => setSelectedBucket((b) => (b === '90_plus' ? 'ALL' : '90_plus')),
      },
    ],
    [agingData, formatNumber]
  );

  const overdueInvoices = useMemo(() => {
    const now = Date.now();
    return invoices
      .filter((inv) => ['UNPAID', 'PARTIAL', 'OVERDUE'].includes(inv.status) && Number(inv.due_amount || 0) > 0)
      .map((inv) => {
        const dueMs = new Date(inv.due_date).getTime();
        const days = Number.isNaN(dueMs) || now <= dueMs ? 0 : Math.floor((now - dueMs) / 86400000);
        const bucket =
          days <= 30 ? '0_30' : days <= 60 ? '31_60' : days <= 90 ? '61_90' : '90_plus';
        return { ...inv, daysOverdue: days, bucket };
      })
      .filter((row) => selectedBucket === 'ALL' || row.bucket === selectedBucket);
  }, [invoices, selectedBucket]);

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
    <div className="@container rounded-3xl border-0 theme-bg-surface shadow-xs p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl theme-bg-amber-soft text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <InvoiceIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t('duesAging', 'Dues Aging Analysis')}
            </h3>
            <p className="text-xs theme-text-secondary">
              Click any aging bucket to filter overdue invoices
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-[11px] theme-text-secondary block">
              {t('outstandingDues', 'Outstanding Dues')}
            </span>
            <span className="text-base font-bold text-amber-600 dark:text-amber-400 font-mono">
              ৳ {formatNumber(agingData?.total_due || 0)}
            </span>
          </div>
          <CustomButton size="sm" variant="sub" icon={RefreshIcon} onClick={load}>
            {t('refreshData', 'Refresh')}
          </CustomButton>
        </div>
      </div>

      {loading ? (
        <FinanceSkeleton compact />
      ) : (
        <>
          <MetricsGrid
            items={bucketCards}
            cols={4}
            className="grid-cols-1 @[480px]:grid-cols-2 @[860px]:grid-cols-4 gap-3.5"
          />

          {invoices.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold theme-text-secondary">
                  {selectedBucket === 'ALL'
                    ? 'All Outstanding Invoices'
                    : `Filtered Bucket (${selectedBucket.replace('_', ' - ')})`}
                </span>
                {selectedBucket !== 'ALL' && (
                  <CustomButton size="xs" variant="ghost" onClick={() => setSelectedBucket('ALL')}>
                    Show All
                  </CustomButton>
                )}
              </div>
              {overdueInvoices.length === 0 ? (
                <EmptyState
                  icon={InvoiceIcon}
                  title={t('noRecordsFound', 'No overdue invoices in this bucket')}
                  description="All invoices in this aging period have been settled."
                />
              ) : (
                <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
                  <DataTable data={overdueInvoices} columns={columns} rowKey="id" />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
