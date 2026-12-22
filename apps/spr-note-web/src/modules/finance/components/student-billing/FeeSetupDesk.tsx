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
import { InvoiceIcon, PlusIcon, SearchIcon, TrashIcon, EditIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { FeeHead, FeeStructure } from '../../types';

interface FeeSetupDeskProps {
  feeHeads: FeeHead[];
  feeStructures: FeeStructure[];
  loading?: boolean;
  onRefresh?: () => void;
  onOpenCreateFeeHead: (editItem?: FeeHead) => void;
  onOpenCreateFeeStructure: (editItem?: FeeStructure) => void;
  onDeleteFeeHead: (id: string) => Promise<void>;
  onDeleteFeeStructure: (id: string) => Promise<void>;
}

export const FeeSetupDesk: React.FC<FeeSetupDeskProps> = ({
  feeHeads,
  feeStructures,
  loading = false,
  onRefresh,
  onOpenCreateFeeHead,
  onOpenCreateFeeStructure,
  onDeleteFeeHead,
  onDeleteFeeStructure,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const { showToast } = useToast() as any;

  const [mode, setMode] = useState<'structures' | 'heads'>('structures');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [secondaryFilter, setSecondaryFilter] = useState<string>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'head' | 'structure'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredHeads = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return feeHeads.filter((fh) => {
      const freqOk = secondaryFilter === 'ALL' || fh.frequency === secondaryFilter;
      const searchOk =
        !q ||
        fh.code.toLowerCase().includes(q) ||
        fh.name.toLowerCase().includes(q) ||
        (fh.name_bn || '').toLowerCase().includes(q) ||
        (fh.gl_account_name || '').toLowerCase().includes(q);
      return freqOk && searchOk;
    });
  }, [feeHeads, searchTerm, secondaryFilter]);

  const filteredStructures = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return feeStructures.filter((fs) => {
      const statusOk =
        secondaryFilter === 'ALL' ||
        (secondaryFilter === 'ACTIVE' && fs.is_active) ||
        (secondaryFilter === 'INACTIVE' && !fs.is_active);
      const searchOk =
        !q ||
        (fs.fee_head_name || '').toLowerCase().includes(q) ||
        (fs.class_name || '').toLowerCase().includes(q) ||
        (fs.department_name || '').toLowerCase().includes(q) ||
        (fs.group_name || '').toLowerCase().includes(q);
      return statusOk && searchOk;
    });
  }, [feeStructures, searchTerm, secondaryFilter]);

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
          <ActionMenu
            items={[
              {
                label: t('editAction', 'Edit'),
                icon: EditIcon,
                onClick: () => onOpenCreateFeeHead(fh),
              },
              {
                label: t('deleteAction', 'Delete'),
                icon: TrashIcon,
                danger: true,
                onClick: () => setDeleteTarget({ type: 'head', id: fh.id, label: fh.name }),
              },
            ]}
          />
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
          <ActionMenu
            items={[
              {
                label: t('editAction', 'Edit'),
                icon: EditIcon,
                onClick: () => onOpenCreateFeeStructure(fs),
              },
              {
                label: t('deleteAction', 'Delete'),
                icon: TrashIcon,
                danger: true,
                onClick: () =>
                  setDeleteTarget({
                    type: 'structure',
                    id: fs.id,
                    label: `${fs.fee_head_name || 'Schedule'} (${fs.class_name || 'All'})`,
                  }),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber, onOpenCreateFeeStructure]
  );

  const secondaryFilterOptions = useMemo(() => {
    if (mode === 'heads') {
      return [
        { value: 'ALL', label: t('allFrequencies', 'All Frequencies') },
        { value: 'MONTHLY', label: 'Monthly' },
        { value: 'ONCE', label: 'One-Time / Admission' },
        { value: 'TERMLY', label: 'Termly' },
        { value: 'ANNUAL', label: 'Annual' },
        { value: 'AD_HOC', label: 'Ad-Hoc' },
      ];
    }
    return [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      { value: 'ACTIVE', label: 'Active' },
      { value: 'INACTIVE', label: 'Inactive' },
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
              placeholder="Search fee heads, classes, or accounts..."
            />
            <CustomSelect
              label={mode === 'heads' ? t('frequency', 'Frequency') : t('status', 'Status')}
              value={secondaryFilter}
              onChange={(val: string) => setSecondaryFilter(val || 'ALL')}
              options={secondaryFilterOptions}
            />
            <div className="flex items-end">
              <SegmentedSwitch
                value={mode}
                onChange={(v: any) => {
                  setMode(v);
                  setSecondaryFilter('ALL');
                }}
                options={[
                  { value: 'structures', label: `${t('feeStructures', 'Schedules')} (${feeStructures.length})` },
                  { value: 'heads', label: `${t('feeHeads', 'Fee Heads')} (${feeHeads.length})` },
                ]}
              />
            </div>
          </div>
        }
        hasActiveFilters={Boolean(searchTerm || secondaryFilter !== 'ALL')}
        onResetFilters={() => {
          setSearchTerm('');
          setSecondaryFilter('ALL');
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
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
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : mode === 'heads' ? (
        filteredHeads.length === 0 ? (
          <EmptyState
            icon={InvoiceIcon}
            title={t('noRecordsFound', 'No fee heads configured')}
            description="Create fee heads (Tuition, Exam, Admission, Hostel) linked to Revenue accounts."
          />
        ) : (
          <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-2 overflow-hidden">
            <DataTable data={filteredHeads} columns={headColumns} rowKey="id" />
          </div>
        )
      ) : filteredStructures.length === 0 ? (
        <EmptyState
          icon={InvoiceIcon}
          title={t('noRecordsFound', 'No fee schedules defined')}
          description="Assign fee amounts to classes and groups for automated batch billing."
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
        title="Delete Fee Configuration"
        message={`Delete "${deleteTarget?.label || ''}" permanently?`}
        confirmText="Delete"
        variant="danger"
        confirmLoading={deleting}
      />
    </div>
  );
};
