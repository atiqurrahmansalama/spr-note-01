import React, { useState, useEffect, useCallback } from 'react';
import {
  BuildingOfficeIcon,
  EditIcon,
  TrashIcon,
  LocationIcon,
  TeacherIcon,
  CheckIcon,
  SleekCheckIcon,
  TableIcon,
  Squares2X2Icon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import DataTable from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import BranchForm from './BranchForm';
import { getBranches, deleteBranch } from '@/api/academy';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { getBranchDisplayName, branchCategoriesStore } from '@/utils/localStore';
import { useCampusStructureTranslation } from '../locales';
import type { BranchRecord, BranchManagementViewProps } from './types';

function resolveBranchesCacheKey(tenantId: string | number | null | undefined): string {
  return `spr_branches_cache_${tenantId || 'default'}_v1`;
}

export default function BranchManagementView({}: BranchManagementViewProps) {
  const { showToast } = useToast();
  const { t, formatNumber } = useCampusStructureTranslation();
  const { activeTenantId } = useTenant();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { activeBranch, setActiveBranch } = useAcademicSession();

  const initialCachedBranches = (() => {
    try {
      const raw = localStorage.getItem(resolveBranchesCacheKey(activeTenantId));
      return raw ? (JSON.parse(raw) as BranchRecord[]) : [];
    } catch {
      return [];
    }
  })();

  const [branches, setBranches] = useState<BranchRecord[]>(initialCachedBranches);
  const [loading, setLoading] = useState<boolean>(initialCachedBranches.length === 0);
  const [deletingBranch, setDeletingBranch] = useState<BranchRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      const saved = localStorage.getItem('spr_branches_view_mode');
      return saved === 'grid' ? 'grid' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'grid') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_branches_view_mode', mode);
    } catch {
      // ignore
    }
  };

  const loadData = useCallback(async () => {
    const cacheKey = resolveBranchesCacheKey(activeTenantId);
    let hasCached = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBranches(parsed);
          hasCached = true;
        }
      }
    } catch {
      // ignore
    }
    if (!hasCached) setLoading(true);

    try {
      const branchData = await getBranches({ type: 'ALL' });
      const list: BranchRecord[] = Array.isArray(branchData)
        ? branchData
        : branchData?.results || [];
      setBranches(list);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(list));
      } catch {
        // ignore quota errors
      }
    } catch {
      if (!hasCached) {
        showToast(t('branchSaveError', 'Could not load academic branches.'), 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, showToast, t]);

  useEffect(() => {
    loadData();
    const handleRefresh = () => loadData();
    window.addEventListener('spr_tenant_changed', handleRefresh);
    window.addEventListener('spr_branches_updated', handleRefresh);
    return () => {
      window.removeEventListener('spr_tenant_changed', handleRefresh);
      window.removeEventListener('spr_branches_updated', handleRefresh);
    };
  }, [loadData]);

  const handleSetActiveBranch = useCallback(
    (branchObj: BranchRecord) => {
      if (!branchObj) return;
      setActiveBranch(branchObj);
      showToast(
        t('branchSwitched', `Active campus switched to ${getBranchDisplayName(branchObj)}`, {
          name: getBranchDisplayName(branchObj),
        }),
        'info'
      );
    },
    [setActiveBranch, showToast, t]
  );

  useDrawerRegistration(
    'branch',
    (params) => {
      const mode = params.get('mode') || 'add';
      const branchId = params.get('id');
      const foundBranch = branchId
        ? branches.find((b) => String(b.id) === String(branchId)) || null
        : null;

      return {
        title:
          mode === 'add'
            ? t('registerBranchDrawer', 'Register Academic Branch')
            : `${t('editBranchDrawer', 'Edit Branch')}: ${getBranchDisplayName(foundBranch) || ''}`,
        category: t('drawerCategory', 'Institution & Campus'),
        size: 'lg',
        content: (
          <BranchForm
            key={branchId ? `edit-branch-${branchId}` : 'add-branch'}
            branch={foundBranch}
            editingBranch={foundBranch}
            onSaved={() => {
              loadData();
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [branches, loadData, closeDrawer, t]
  );

  const handleOpenEdit = (branch: BranchRecord) => {
    openDrawer('branch', { mode: 'edit', id: branch.id });
  };

  const confirmDelete = async () => {
    if (!deletingBranch) return;
    setIsDeleting(true);
    try {
      await deleteBranch(deletingBranch.id);
      const name = getBranchDisplayName(deletingBranch);
      showToast(
        t('branchDeleted', `Branch "${name}" removed successfully.`, { name }),
        'success'
      );
      setDeletingBranch(null);
      window.dispatchEvent(new CustomEvent('spr_branches_updated'));
      loadData();
    } catch (err: any) {
      showToast(
        err?.response?.data?.error || t('branchDeleteError', 'Failed to remove branch.'),
        'error'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const getActionMenuItems = (branch: BranchRecord) => {
    const isCurrentActive = String(branch.id) === String(activeBranch?.id);
    return [
      ...(!isCurrentActive
        ? [
            {
              label: t('makeActiveCampus', 'Make Active Campus'),
              icon: SleekCheckIcon,
              onClick: () => handleSetActiveBranch(branch),
            },
          ]
        : []),
      {
        label: t('editBranch', 'Edit Branch'),
        icon: EditIcon,
        onClick: () => handleOpenEdit(branch),
      },
      { divider: true },
      {
        label: t('deleteBranch', 'Delete Branch'),
        icon: TrashIcon,
        danger: true,
        onClick: () => setDeletingBranch(branch),
      },
    ];
  };

  const tableColumns = [
    {
      key: 'index',
      header: t('colNo', 'No'),
      align: 'center' as const,
      headerClassName: 'w-14 text-center font-mono text-xs',
      cellClassName: 'w-14 text-center font-mono text-xs',
      render: (_: BranchRecord, rowIdx: number) => (
        <span className="font-mono text-xs font-bold theme-text-secondary">
          {formatNumber(rowIdx + 1)}
        </span>
      ),
    },
    {
      key: 'name',
      header: t('colBranchNameCode', 'Branch Name & Code'),
      headerClassName: 'min-w-[220px]',
      cellClassName: 'min-w-[220px]',
      render: (branch: BranchRecord) => {
        const isCurrentActive = String(branch.id) === String(activeBranch?.id);
        return (
          <div className="space-y-1 py-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm theme-text-primary block">
                {getBranchDisplayName(branch)}
              </span>
              {isCurrentActive && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full theme-bg-accent theme-accent-text inline-flex items-center gap-1">
                  <CheckIcon className="w-2.5 h-2.5" />
                  <span>{t('activeBadge', 'Active')}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {(branch.branch_code || branch.code) && (
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0 inline-block">
                  {branch.branch_code || branch.code}
                </span>
              )}
              <span className="text-[11px] theme-text-secondary">
                {branchCategoriesStore.getCategoryLabel(branch.branch_type) || 'Main Campus'}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'in_charge',
      header: t('colInCharge', 'Branch In-Charge'),
      headerClassName: 'min-w-[180px]',
      cellClassName: 'min-w-[180px]',
      render: (branch: BranchRecord) => (
        <div className="flex items-center gap-1.5 text-xs theme-text-secondary py-1">
          <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span
            className={`font-semibold ${
              branch.in_charge_name ? 'theme-text-primary' : 'theme-text-muted italic'
            }`}
          >
            {branch.in_charge_name || t('unassigned', 'Unassigned')}
          </span>
        </div>
      ),
    },
    {
      key: 'location',
      header: t('colLocation', 'Location / City'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (branch: BranchRecord) => (
        <div className="flex items-center gap-1.5 text-xs theme-text-secondary py-1">
          <LocationIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span className="truncate">
            {branch.district || branch.city || branch.address || '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'capacity',
      header: t('colCapacity', 'Capacity'),
      align: 'center' as const,
      headerClassName: 'w-24 text-center',
      cellClassName: 'w-24 text-center',
      render: (branch: BranchRecord) => (
        <span className="text-xs font-bold font-mono theme-text-primary px-2.5 py-1 rounded-xl theme-bg-app border-0 inline-block">
          {branch.capacity ? formatNumber(branch.capacity) : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('colActions', 'Actions'),
      align: 'right' as const,
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (branch: BranchRecord) => (
        <div className="flex items-center justify-end">
          <ActionMenu items={getActionMenuItems(branch)} align="right" />
        </div>
      ),
    },
  ];

  const renderBranchCard = (branch: BranchRecord) => {
    const isCurrentActive = String(branch.id) === String(activeBranch?.id);
    return (
      <div
        key={branch.id}
        onClick={() => handleOpenEdit(branch)}
        className={`rounded-3xl p-5 shadow-xs flex flex-col justify-between transition-all space-y-4 group relative cursor-pointer border-0 ring-0 ${
          isCurrentActive
            ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/20'
            : 'theme-bg-surface hover:theme-bg-elevated/40'
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold theme-text-primary text-sm leading-tight truncate group-hover:theme-accent transition-colors">
                  {getBranchDisplayName(branch)}
                </h3>
                {isCurrentActive && (
                  <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                    <CheckIcon className="w-3 h-3" />
                  </div>
                )}
                {(branch.branch_code || branch.code) && (
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0">
                    {branch.branch_code || branch.code}
                  </span>
                )}
              </div>
              <p className="text-xs theme-text-secondary mt-0.5">
                {branchCategoriesStore.getCategoryLabel(branch.branch_type) || 'Main Campus'}
              </p>
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              <ActionMenu items={getActionMenuItems(branch)} align="right" />
            </div>
          </div>

          <div className="text-xs space-y-2 theme-text-secondary p-3 rounded-2xl theme-bg-app border-0">
            <div className="flex items-center justify-between gap-2">
              <span>{t('colInCharge', 'In-Charge')}:</span>
              <span className="font-semibold theme-text-primary truncate">
                {branch.in_charge_name || t('unassigned', 'Unassigned')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t('colLocation', 'Location')}:</span>
              <span className="font-medium theme-text-primary truncate">
                {branch.district || branch.city || branch.address || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t('colCapacity', 'Capacity')}:</span>
              <span className="font-mono font-bold theme-text-primary">
                {branch.capacity ? formatNumber(branch.capacity) : '—'}
              </span>
            </div>
          </div>
        </div>

        {!isCurrentActive && (
          <div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSetActiveBranch(branch);
              }}
              className="w-full py-2 px-3 rounded-2xl text-xs font-semibold theme-bg-app hover:bg-[var(--accent-main)]/15 hover:theme-accent theme-text-secondary border-0 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SleekCheckIcon className="w-3.5 h-3.5" />
              <span>{t('makeActiveCampus', 'Make Active Campus')}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col w-full space-y-4 @container">
      {/* Compact Header & Switcher Row */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2">
          <BuildingOfficeIcon className="w-4 h-4 theme-accent" />
          <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('campusBranchesTitle', 'Campus Branches')} ({formatNumber(branches.length)})
          </h5>
        </div>

        <button
          type="button"
          onClick={() => handleViewModeChange(viewMode === 'grid' ? 'table' : 'grid')}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold theme-bg-surface border-0 hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary transition flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 select-none"
          title={
            viewMode === 'grid'
              ? t('switchToTable', 'Switch to Table View')
              : t('switchToCards', 'Switch to Cards View')
          }
        >
          {viewMode === 'grid' ? (
            <>
              <TableIcon className="w-3.5 h-3.5 theme-accent" />
              <span>{t('tableView', 'Table View')}</span>
            </>
          ) : (
            <>
              <Squares2X2Icon className="w-3.5 h-3.5 theme-accent" />
              <span>{t('cardsView', 'Cards View')}</span>
            </>
          )}
        </button>
      </div>

      {viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={branches}
          loading={loading}
          loadingMessage={t('loadingBranches', 'Loading academic branches...')}
          keyExtractor={(b: BranchRecord, idx: number) => String(b.id || `branch_${idx}`)}
          cellPaddingClass="py-3.5 px-4 sm:px-5"
          headerCellClassName="py-3 px-4 sm:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={BuildingOfficeIcon}
          emptyTitle={t('noBranchesFound', 'No Branches Found')}
          emptySubMessage={t(
            'noBranchesSub',
            'Get started by creating your first campus branch or facility.'
          )}
          onRowClick={(branch: BranchRecord) => handleOpenEdit(branch)}
        />
      ) : (
        <DataCardGrid
          data={branches}
          renderCard={renderBranchCard}
          isLoading={loading}
          loadingMessage={t('loadingBranches', 'Loading academic branches...')}
          emptyIcon={BuildingOfficeIcon}
          emptyTitle={t('noBranchesFound', 'No Branches Found')}
          emptySubMessage={t(
            'noBranchesSub',
            'Get started by creating your first campus branch or facility.'
          )}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {deletingBranch && (
        <DeleteImpactModal
          isOpen={Boolean(deletingBranch)}
          onClose={() => setDeletingBranch(null)}
          onConfirm={confirmDelete}
          title={t('deleteBranch', 'Delete Branch')}
          subtitle={t(
            'deleteBranchConfirm',
            `Are you sure you want to remove "${getBranchDisplayName(deletingBranch)}"?`,
            { name: getBranchDisplayName(deletingBranch) }
          )}
          entityType="Branch"
          entityName={getBranchDisplayName(deletingBranch)}
          confirmButtonText={t('deleteBranch', 'Delete Branch')}
          requireAck={false}
          isDeleting={isDeleting}
        />
      )}
    </div>
  );
}
