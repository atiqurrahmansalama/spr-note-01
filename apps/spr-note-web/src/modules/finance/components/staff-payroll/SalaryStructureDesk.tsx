import React, { useState, useMemo } from 'react';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import { CalculatorIcon, PlusIcon, TrashIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { StaffPayHead, StaffSalaryStructureItem } from '../../types';

interface SalaryStructureDeskProps {
  payHeads: StaffPayHead[];
  salaryStructures: StaffSalaryStructureItem[];
  loading?: boolean;
  onOpenCreatePayHead: () => void;
  onOpenCreateSalaryItem: () => void;
  onDeletePayHead: (id: string) => Promise<void>;
  onDeleteSalaryItem: (id: string) => Promise<void>;
}

export const SalaryStructureDesk: React.FC<SalaryStructureDeskProps> = ({
  payHeads,
  salaryStructures,
  loading = false,
  onOpenCreatePayHead,
  onOpenCreateSalaryItem,
  onDeletePayHead,
  onDeleteSalaryItem,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [mode, setMode] = useState<'structures' | 'pay_heads'>('structures');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'head' | 'item'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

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
          <CustomButton
            size="xs"
            variant="danger"
            icon={TrashIcon}
            onClick={() => setDeleteTarget({ type: 'head', id: ph.id, label: ph.name })}
          >
            Delete
          </CustomButton>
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
          <CustomButton
            size="xs"
            variant="danger"
            icon={TrashIcon}
            onClick={() =>
              setDeleteTarget({
                type: 'item',
                id: item.id,
                label: item.pay_head_name || 'Salary Item',
              })
            }
          >
            Delete
          </CustomButton>
        ),
      },
    ],
    [t, formatNumber]
  );

  return (
    <div className="@container rounded-3xl border-0 theme-bg-surface shadow-xs p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl theme-bg-sky-soft text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <CalculatorIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t('salaryStructures', 'Salary Components & Pay Heads')}
            </h3>
            <p className="text-xs theme-text-secondary">
              Configure recurring staff allowances, provident deductions, and fixed pay rules
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedSwitch
            value={mode}
            onChange={(v: any) => setMode(v)}
            options={[
              {
                value: 'structures',
                label: `${t('salaryStructures', 'Staff Rules')} (${salaryStructures.length})`,
              },
              { value: 'pay_heads', label: `${t('payHeads', 'Pay Heads')} (${payHeads.length})` },
            ]}
          />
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
        </div>
      </div>

      {loading ? (
        <FinanceSkeleton compact />
      ) : mode === 'pay_heads' ? (
        payHeads.length === 0 ? (
          <EmptyState
            icon={CalculatorIcon}
            title={t('noRecordsFound', 'No pay heads defined')}
            description="Create Allowance or Deduction heads (e.g. House Rent, Medical, Provident Fund)."
          />
        ) : (
          <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
            <DataTable data={payHeads} columns={payHeadColumns} rowKey="id" />
          </div>
        )
      ) : salaryStructures.length === 0 ? (
        <EmptyState
          icon={CalculatorIcon}
          title={t('noRecordsFound', 'No staff salary rules configured')}
          description="Attach pay heads to individual staff members for automated monthly payroll."
        />
      ) : (
        <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
          <DataTable data={salaryStructures} columns={structureColumns} rowKey="id" />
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
