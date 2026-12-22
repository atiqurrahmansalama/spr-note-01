import React, { useState, useMemo } from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import ProgressBar from '@/components/ui/ProgressBar';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  BuildingLibraryIcon,
  CalendarIcon,
  ChartBarIcon,
  LockIcon,
  LockOpenIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { InstitutionalFund, FiscalYear, DepartmentBudget } from '../../types';

interface FundsAndBudgetsDeskProps {
  funds: InstitutionalFund[];
  fiscalYears: FiscalYear[];
  budgets: DepartmentBudget[];
  loading?: boolean;
  onRefresh?: () => void;
  onOpenCreateFund: () => void;
  onOpenCreateFiscalYear: () => void;
  onOpenCreateBudget: () => void;
  onToggleFiscalYearLock: (fy: FiscalYear) => Promise<unknown>;
  onDeleteBudget: (id: string) => Promise<void>;
}

export const FundsAndBudgetsDesk: React.FC<FundsAndBudgetsDeskProps> = ({
  funds,
  fiscalYears,
  budgets,
  loading = false,
  onRefresh,
  onOpenCreateFund,
  onOpenCreateFiscalYear,
  onOpenCreateBudget,
  onToggleFiscalYearLock,
  onDeleteBudget,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [subView, setSubView] = useState<'funds' | 'budgets' | 'fiscal_years'>('funds');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DepartmentBudget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredFunds = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return funds.filter(
      (f) =>
        !q ||
        f.fund_code.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        (f.fund_type || '').toLowerCase().includes(q)
    );
  }, [funds, searchTerm]);

  const filteredBudgets = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return budgets.filter(
      (b) =>
        !q ||
        (b.department_name || '').toLowerCase().includes(q) ||
        (b.fiscal_year_name || '').toLowerCase().includes(q)
    );
  }, [budgets, searchTerm]);

  const filteredFiscalYears = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return fiscalYears.filter((fy) => !q || fy.name.toLowerCase().includes(q));
  }, [fiscalYears, searchTerm]);

  const handleToggleLock = async (fy: FiscalYear) => {
    setTogglingId(fy.id);
    try {
      await onToggleFiscalYearLock(fy);
      showToast(t('savedSuccess', 'Saved successfully'), 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update fiscal year', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDeleteBudget = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteBudget(deleteTarget.id);
      showToast(t('deletedSuccess', 'Deleted successfully'), 'success');
      setDeleteTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const fundColumns: Column<InstitutionalFund>[] = useMemo(
    () => [
      {
        key: 'fund_code',
        header: t('feeHeadCode', 'Code'),
        render: (f) => <span className="font-mono font-bold theme-accent">{f.fund_code}</span>,
      },
      {
        key: 'name',
        header: t('fund', 'Fund Name'),
        render: (f) => (
          <div>
            <span className="font-semibold theme-text-primary block">{f.name}</span>
            {f.description && (
              <span className="text-[11px] theme-text-secondary line-clamp-1">{f.description}</span>
            )}
          </div>
        ),
      },
      {
        key: 'fund_type',
        header: t('voucherType', 'Type'),
        render: (f) => (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-app theme-text-secondary">
            {f.fund_type}
          </span>
        ),
      },
      {
        key: 'current_balance',
        header: t('treasuryBalance', 'Balance'),
        align: 'right',
        render: (f) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(f.current_balance || 0))}
          </span>
        ),
      },
    ],
    [t, formatNumber]
  );

  const budgetColumns: Column<DepartmentBudget>[] = useMemo(
    () => [
      {
        key: 'department_name',
        header: 'Department',
        render: (b) => (
          <div>
            <span className="font-semibold theme-text-primary block">
              {b.department_name || b.department}
            </span>
            <span className="text-[11px] theme-text-secondary">{b.fiscal_year_name || '—'}</span>
          </div>
        ),
      },
      {
        key: 'allocated_amount',
        header: t('allocated', 'Allocated'),
        align: 'right',
        render: (b) => (
          <span className="font-mono font-semibold theme-text-primary">
            ৳ {formatNumber(Number(b.allocated_amount || 0))}
          </span>
        ),
      },
      {
        key: 'spent_amount',
        header: t('spent', 'Utilization'),
        render: (b) => {
          const alloc = Number(b.allocated_amount || 0);
          const spent = Number(b.spent_amount || 0);
          const pct = alloc > 0 ? Math.min(100, Math.round((spent / alloc) * 100)) : 0;
          const variant =
            pct >= 95 ? 'danger' : pct >= (b.alert_threshold_percent || 80) ? 'warning' : 'success';
          return (
            <div className="min-w-[140px] space-y-1">
              <ProgressBar
                value={pct}
                size="sm"
                variant={variant}
                label={`৳ ${formatNumber(spent)}`}
                valueLabel={`${formatNumber(pct)}%`}
              />
            </div>
          );
        },
      },
      {
        key: 'remaining_budget',
        header: t('remaining', 'Remaining'),
        align: 'right',
        render: (b) => {
          const rem =
            b.remaining_budget ??
            Number(b.allocated_amount || 0) - Number(b.spent_amount || 0);
          return (
            <span
              className={`font-mono font-bold ${
                rem >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              ৳ {formatNumber(rem)}
            </span>
          );
        },
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (b) => (
          <ActionMenu
            items={[
              {
                label: t('deleteAction', 'Delete'),
                icon: TrashIcon,
                danger: true,
                onClick: () => setDeleteTarget(b),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber]
  );

  const fyColumns: Column<FiscalYear>[] = useMemo(
    () => [
      {
        key: 'name',
        header: t('fiscalYears', 'Fiscal Year'),
        render: (fy) => <span className="font-bold theme-text-primary">{fy.name}</span>,
      },
      {
        key: 'start_date',
        header: 'Period',
        render: (fy) => (
          <span className="text-xs font-mono theme-text-secondary">
            {fy.start_date} — {fy.end_date}
          </span>
        ),
      },
      {
        key: 'is_closed',
        header: t('status', 'Status'),
        align: 'center',
        render: (fy) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              fy.is_closed
                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {fy.is_closed ? t('lockedYear', 'Locked / Closed') : t('openYear', 'Active Open')}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (fy) => (
          <CustomButton
            size="xs"
            variant="sub"
            icon={fy.is_closed ? LockOpenIcon : LockIcon}
            loading={togglingId === fy.id}
            onClick={() => handleToggleLock(fy)}
          >
            {fy.is_closed ? 'Reopen' : 'Lock Year'}
          </CustomButton>
        ),
      },
    ],
    [t, togglingId]
  );

  const handlePrimaryAdd = () => {
    if (subView === 'funds') onOpenCreateFund();
    else if (subView === 'budgets') onOpenCreateBudget();
    else onOpenCreateFiscalYear();
  };

  const addLabel =
    subView === 'funds'
      ? t('newFund', 'New Fund')
      : subView === 'budgets'
      ? t('newBudget', 'Allocate Budget')
      : t('newFiscalYear', 'New Fiscal Year');

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchTerm}
              onChange={(val: string) => setSearchTerm(String(val ?? ''))}
              placeholder="Search fund, department budget, or fiscal year..."
            />
            <div className="flex items-end">
              <SegmentedSwitch
                value={subView}
                onChange={(v: any) => setSubView(v)}
                options={[
                  { value: 'funds', label: `${t('fundAllocation', 'Funds')} (${funds.length})` },
                  { value: 'budgets', label: `${t('departmentBudgets', 'Budgets')} (${budgets.length})` },
                  { value: 'fiscal_years', label: `${t('fiscalYears', 'Fiscal Years')} (${fiscalYears.length})` },
                ]}
              />
            </div>
          </div>
        }
        hasActiveFilters={Boolean(searchTerm)}
        onResetFilters={() => setSearchTerm('')}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          <CustomButton size="sm" variant="primary" icon={PlusIcon} onClick={handlePrimaryAdd}>
            {addLabel}
          </CustomButton>
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : subView === 'funds' ? (
        filteredFunds.length === 0 ? (
          <EmptyState
            icon={BuildingLibraryIcon}
            title={t('noRecordsFound', 'No segregated funds created')}
            description="Create Zakat, General, Waqf, or Examination funds for strict capital tracking."
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
            <DataTable data={filteredFunds} columns={fundColumns} rowKey="id" />
          </div>
        )
      ) : subView === 'budgets' ? (
        filteredBudgets.length === 0 ? (
          <EmptyState
            icon={ChartBarIcon}
            title={t('noRecordsFound', 'No department budgets allocated')}
            description="Allocate departmental spending limits per fiscal year."
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
            <DataTable data={filteredBudgets} columns={budgetColumns} rowKey="id" />
          </div>
        )
      ) : filteredFiscalYears.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title={t('noRecordsFound', 'No fiscal years configured')}
          description="Define accounting fiscal years and closing locks."
        />
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
          <DataTable data={filteredFiscalYears} columns={fyColumns} rowKey="id" />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteBudget}
        title="Delete Department Budget"
        message={`Remove allocated budget for "${deleteTarget?.department_name || 'Department'}"?`}
        confirmText="Delete"
        variant="danger"
        confirmLoading={deleting}
      />
    </div>
  );
};
