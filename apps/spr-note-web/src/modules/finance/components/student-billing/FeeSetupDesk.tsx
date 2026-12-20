import React, { useState, useMemo } from 'react';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import { InvoiceIcon, PlusIcon, TrashIcon, EditIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { FeeHead, FeeStructure } from '../../types';

interface FeeSetupDeskProps {
  feeHeads: FeeHead[];
  feeStructures: FeeStructure[];
  loading?: boolean;
  onOpenCreateFeeHead: (editItem?: FeeHead) => void;
  onOpenCreateFeeStructure: (editItem?: FeeStructure) => void;
  onDeleteFeeHead: (id: string) => Promise<void>;
  onDeleteFeeStructure: (id: string) => Promise<void>;
}

export const FeeSetupDesk: React.FC<FeeSetupDeskProps> = ({
  feeHeads,
  feeStructures,
  loading = false,
  onOpenCreateFeeHead,
  onOpenCreateFeeStructure,
  onDeleteFeeHead,
  onDeleteFeeStructure,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [mode, setMode] = useState<'structures' | 'heads'>('structures');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'head' | 'structure'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'head') {
        await onDeleteFeeHead(deleteTarget.id);
      } else {
        await onDeleteFeeStructure(deleteTarget.id);
      }
      showToast(t('deletedSuccess', 'Deleted successfully'), 'success');
      setDeleteTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const headColumns: Column<FeeHead>[] = useMemo(
    () => [
      {
        key: 'code',
        header: t('feeHeadCode', 'Code'),
        render: (fh) => <span className="font-mono font-bold theme-accent">{fh.code}</span>,
      },
      {
        key: 'name',
        header: t('feeHeadName', 'Fee Head'),
        render: (fh) => (
          <div>
            <span className="font-semibold theme-text-primary block">{fh.name}</span>
            {fh.name_bn && <span className="text-[11px] theme-text-secondary">{fh.name_bn}</span>}
          </div>
        ),
      },
      {
        key: 'frequency',
        header: t('frequency', 'Frequency'),
        render: (fh) => (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium theme-bg-app theme-text-secondary">
            {fh.frequency}
          </span>
        ),
      },
      {
        key: 'default_amount',
        header: t('amount', 'Default Amount'),
        align: 'right',
        render: (fh) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(fh.default_amount || 0))}
          </span>
        ),
      },
      {
        key: 'gl_account_name',
        header: t('glAccount', 'Revenue Account'),
        render: (fh) => (
          <span className="text-xs theme-text-secondary">{fh.gl_account_name || 'Auto GL'}</span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (fh) => (
          <div className="flex items-center justify-end gap-1.5">
            <CustomButton
              size="xs"
              variant="sub"
              icon={EditIcon}
              onClick={() => onOpenCreateFeeHead(fh)}
            >
              Edit
            </CustomButton>
            <CustomButton
              size="xs"
              variant="danger"
              icon={TrashIcon}
              onClick={() => setDeleteTarget({ type: 'head', id: fh.id, label: fh.name })}
            >
              Delete
            </CustomButton>
          </div>
        ),
      },
    ],
    [t, formatNumber, onOpenCreateFeeHead]
  );

  const structureColumns: Column<FeeStructure>[] = useMemo(
    () => [
      {
        key: 'fee_head_name',
        header: t('feeHeads', 'Fee Head'),
        render: (fs) => (
          <span className="font-semibold theme-text-primary">{fs.fee_head_name || fs.fee_head}</span>
        ),
      },
      {
        key: 'class_name',
        header: t('classLabel', 'Class / Department'),
        render: (fs) => (
          <div>
            <span className="text-xs font-medium theme-text-primary block">
              {fs.class_name || t('allClasses', 'All Classes')}
            </span>
            <span className="text-[11px] theme-text-secondary">
              {[fs.department_name, fs.group_name].filter(Boolean).join(' • ') || 'Standard'}
            </span>
          </div>
        ),
      },
      {
        key: 'amount',
        header: t('amount', 'Amount'),
        align: 'right',
        render: (fs) => (
          <span className="font-mono font-bold theme-accent">
            ৳ {formatNumber(Number(fs.amount || 0))}
          </span>
        ),
      },
      {
        key: 'is_active',
        header: t('status', 'Status'),
        align: 'center',
        render: (fs) => (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              fs.is_active
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'theme-bg-app theme-text-secondary'
            }`}
          >
            {fs.is_active ? 'ACTIVE' : 'INACTIVE'}
          </span>
        ),
      },
      {
        key: 'action',
        header: t('action', 'Action'),
        align: 'right',
        render: (fs) => (
          <div className="flex items-center justify-end gap-1.5">
            <CustomButton
              size="xs"
              variant="sub"
              icon={EditIcon}
              onClick={() => onOpenCreateFeeStructure(fs)}
            >
              Edit
            </CustomButton>
            <CustomButton
              size="xs"
              variant="danger"
              icon={TrashIcon}
              onClick={() =>
                setDeleteTarget({
                  type: 'structure',
                  id: fs.id,
                  label: `${fs.fee_head_name || 'Schedule'} (${fs.class_name || 'All'})`,
                })
              }
            >
              Delete
            </CustomButton>
          </div>
        ),
      },
    ],
    [t, formatNumber, onOpenCreateFeeStructure]
  );

  return (
    <div className="@container rounded-3xl border-0 theme-bg-surface shadow-xs p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <InvoiceIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t('feeSetup', 'Fee Heads & Class Schedules')}
            </h3>
            <p className="text-xs theme-text-secondary">
              Configure recurring tuition heads and class-level pricing
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedSwitch
            value={mode}
            onChange={(v: any) => setMode(v)}
            options={[
              { value: 'structures', label: `${t('feeStructures', 'Schedules')} (${feeStructures.length})` },
              { value: 'heads', label: `${t('feeHeads', 'Fee Heads')} (${feeHeads.length})` },
            ]}
          />
          <CustomButton
            size="sm"
            variant="primary"
            icon={PlusIcon}
            onClick={() =>
              mode === 'heads' ? onOpenCreateFeeHead() : onOpenCreateFeeStructure()
            }
          >
            {mode === 'heads' ? t('feeHeads', 'Add Fee Head') : t('configureFee', 'Add Schedule')}
          </CustomButton>
        </div>
      </div>

      {loading ? (
        <FinanceSkeleton compact />
      ) : mode === 'heads' ? (
        feeHeads.length === 0 ? (
          <EmptyState
            icon={InvoiceIcon}
            title={t('noRecordsFound', 'No fee heads configured')}
            description="Create fee heads (Tuition, Exam, Admission, Hostel) linked to Revenue accounts."
          />
        ) : (
          <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
            <DataTable data={feeHeads} columns={headColumns} rowKey="id" />
          </div>
        )
      ) : feeStructures.length === 0 ? (
        <EmptyState
          icon={InvoiceIcon}
          title={t('noRecordsFound', 'No fee schedules defined')}
          description="Assign fee amounts to classes and groups for automated batch billing."
        />
      ) : (
        <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
          <DataTable data={feeStructures} columns={structureColumns} rowKey="id" />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Fee Configuration"
        message={`Delete "${deleteTarget?.label || ''}" permanently?`}
        confirmText="Delete"
        variant="danger"
        confirmLoading={deleting}
      />
    </div>
  );
};
