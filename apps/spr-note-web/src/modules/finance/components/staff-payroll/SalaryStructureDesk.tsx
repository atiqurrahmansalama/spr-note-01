import React, { useState, useMemo } from 'react';
import ActionMenu from '@/components/ui/ActionMenu';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import { CalculatorIcon, PlusIcon, SearchIcon, TrashIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { StaffPayHead, StaffSalaryStructureItem } from '../../types';

interface SalaryStructureDeskProps {
  payHeads: StaffPayHead[];
  salaryStructures: StaffSalaryStructureItem[];
  loading?: boolean;
  onRefresh?: () => void;
  onOpenCreatePayHead: () => void;
  onOpenCreateSalaryItem: () => void;
  onDeletePayHead: (id: string) => Promise<void>;
  onDeleteSalaryItem: (id: string) => Promise<void>;
}

export const SalaryStructureDesk: React.FC<SalaryStructureDeskProps> = ({
  payHeads,
  salaryStructures,
  loading = false,
  onRefresh,
  onOpenCreatePayHead,
  onOpenCreateSalaryItem,
  onDeletePayHead,
  onDeleteSalaryItem,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [mode, setMode] = useState<'structures' | 'pay_heads'>('structures');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'head' | 'item'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredPayHeads = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return payHeads.filter((ph) => {
      const typeOk = typeFilter === 'ALL' || ph.head_type === typeFilter;
      const qOk =
        !q ||
        ph.code.toLowerCase().includes(q) ||
        ph.name.toLowerCase().includes(q);
      return typeOk && qOk;
    });
  }, [payHeads, searchTerm, typeFilter]);

  const filteredStructures = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return salaryStructures.filter((item) => {
      const typeOk = typeFilter === 'ALL' || item.calculation_type === typeFilter;
      const qOk =
        !q ||
        (item.pay_head_name || '').toLowerCase().includes(q) ||
        (item.pay_head_type || '').toLowerCase().includes(q);
      return typeOk && qOk;
    });
  }, [salaryStructures, searchTerm, typeFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'head') {
        await onDeletePayHead(deleteTarget.id);
      } else {
        await onDeleteSalaryItem(deleteTarget.id);
      }
      showToast(t('deletedSuccess', 'Deleted successfully'), 'success');
      setDeleteTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const payHeadColumns: Column<StaffPayHead>[] = useMemo(
    () => [
      {
        key: 'code',
        header: t('feeHeadCode', 'Code'),
        render: (ph) => <span className="font-mono font-bold theme-accent">{ph.code}</span>,
      },
      {
        key: 'name',
        header: t('payHeads', 'Pay Head'),
        render: (ph) => <span className="font-semibold theme-text-primary">{ph.name}</span>,
      },
      {
        key: 'head_type',
        header: t('voucherType', 'Type'),
        render: (ph) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              ph.head_type === 'EARNING'
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
            }`}
          >
            {ph.head_type}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (ph) => (
          <ActionMenu
            items={[
              {
                label: t('deleteAction', 'Delete'),
                icon: TrashIcon,
                danger: true,
                onClick: () => setDeleteTarget({ type: 'head', id: ph.id, label: ph.name }),
              },
            ]}
          />
        ),
      },
    ],
    [t]
  );

  const structureColumns: Column<StaffSalaryStructureItem>[] = useMemo(
    () => [
      {
        key: 'pay_head_name',
        header: t('payHeads', 'Pay Component'),
        render: (item) => (
          <div>
            <span className="font-semibold theme-text-primary block">
              {item.pay_head_name || item.pay_head}
            </span>
            <span className="text-[11px] theme-text-secondary">
              {item.pay_head_type || 'EARNING'}
            </span>
          </div>
        ),
      },
      {
        key: 'calculation_type',
        header: t('calculationType', 'Calculation'),
        render: (item) => (
          <span className="text-xs theme-text-secondary">{item.calculation_type}</span>
        ),
      },
      {
        key: 'amount_or_percent',
        header: t('amountOrPercent', 'Amount / %'),
        align: 'right',
        render: (item) => (
          <span className="font-mono font-bold theme-accent">
            {item.calculation_type === 'PERCENTAGE_OF_BASIC'
              ? `${formatNumber(Number(item.amount_or_percent || 0))}%`
              : `৳ ${formatNumber(Number(item.amount_or_percent || 0))}`}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (item) => (
          <ActionMenu
            items={[
              {
                label: t('deleteAction', 'Delete'),
                icon: TrashIcon,
                danger: true,
                onClick: () =>
                  setDeleteTarget({
                    type: 'item',
                    id: item.id,
                    label: item.pay_head_name || 'Salary Item',
                  }),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber]
  );

  const typeFilterOptions = useMemo(() => {
    if (mode === 'pay_heads') {
      return [
        { value: 'ALL', label: t('allTypes', 'All Types') },
        { value: 'EARNING', label: 'Earning / Allowance' },
        { value: 'DEDUCTION', label: 'Deduction' },
      ];
    }
    return [
      { value: 'ALL', label: t('allTypes', 'All Types') },
      { value: 'FIXED', label: 'Fixed Amount' },
      { value: 'PERCENTAGE_OF_BASIC', label: '% of Basic' },
    ];
  }, [mode, t]);

  return (
    <div className="@container space-y-4">
      <FilterBox
        primaryRow={
          <div className="grid grid-cols-1 @[580px]:grid-cols-3 gap-3 items-end">
            <CustomInput
              label={t('searchPlaceholder', 'Search')}
              icon={SearchIcon}
              value={searchTerm}
              onChange={(val: string) => setSearchTerm(String(val ?? ''))}
              placeholder="Search pay head or rule..."
            />
            <CustomSelect
              label={t('calculationType', 'Filter Type')}
              value={typeFilter}
              onChange={(val: string) => setTypeFilter(val || 'ALL')}
              options={typeFilterOptions}
            />
            <div className="flex items-end">
              <SegmentedSwitch
                value={mode}
                onChange={(v: any) => {
                  setMode(v);
                  setTypeFilter('ALL');
                }}
                options={[
                  {
                    value: 'structures',
                    label: `${t('salaryStructures', 'Staff Rules')} (${salaryStructures.length})`,
                  },
                  { value: 'pay_heads', label: `${t('payHeads', 'Pay Heads')} (${payHeads.length})` },
                ]}
              />
            </div>
          </div>
        }
        hasActiveFilters={Boolean(searchTerm || typeFilter !== 'ALL')}
        onResetFilters={() => {
          setSearchTerm('');
          setTypeFilter('ALL');
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          <CustomButton
            size="sm"
            variant="primary"
            icon={PlusIcon}
            onClick={() =>
              mode === 'pay_heads' ? onOpenCreatePayHead() : onOpenCreateSalaryItem()
            }
          >
            {mode === 'pay_heads'
              ? t('payHeads', 'Add Pay Head')
              : t('configureSalary', 'Add Staff Rule')}
          </CustomButton>
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : mode === 'pay_heads' ? (
        filteredPayHeads.length === 0 ? (
          <EmptyState
            icon={CalculatorIcon}
            title={t('noRecordsFound', 'No pay heads defined')}
            description="Create Allowance or Deduction heads (e.g. House Rent, Medical, Provident Fund)."
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
            <DataTable data={filteredPayHeads} columns={payHeadColumns} rowKey="id" />
          </div>
        )
      ) : filteredStructures.length === 0 ? (
        <EmptyState
          icon={CalculatorIcon}
          title={t('noRecordsFound', 'No staff salary rules configured')}
          description="Attach pay heads to individual staff members for automated monthly payroll."
        />
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
          <DataTable data={filteredStructures} columns={structureColumns} rowKey="id" />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Salary Configuration"
        message={`Delete "${deleteTarget?.label || ''}" permanently?`}
        confirmText="Delete"
        variant="danger"
        confirmLoading={deleting}
      />
    </div>
  );
};
