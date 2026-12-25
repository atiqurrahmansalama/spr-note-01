import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BuildingOfficeIcon,
  EditIcon,
  TrashIcon,
  LocationIcon,
  TeacherIcon,
  CheckIcon,
  SleekCheckIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import FilterBox from '@/components/ui/FilterBox';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import BranchForm, { getBranchLocalizedMap } from './BranchForm';
import { getBranches, deleteBranch } from '@/api/academy';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { getBranchDisplayName, branchCategoriesStore } from '@/utils/localStore';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useCampusStructureTranslation } from '../locales';
import type { BranchRecord, BranchManagementViewProps } from './types';

function resolveBranchesCacheKey(tenantId: string | number | null | undefined): string {
  return `spr_branches_cache_${tenantId || 'default'}_v1`;
}

export default function BranchManagementView({}: BranchManagementViewProps) {
  const { showToast } = useToast();
  const { t, formatNumber, language } = useCampusStructureTranslation();
  const { activeTenantId } = useTenant();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { activeBranch, setActiveBranch } = useAcademicSession();

  const resolveBranchTitle = useCallback(
    (branch: BranchRecord | null | undefined): string => {
      if (!branch) return '';
      const storedMap = branch.branch_name_i18n || getBranchLocalizedMap(activeTenantId, branch.id);
      if (storedMap) {
        const localized = getLocalizedValue(storedMap, language);
        if (localized) return localized;
      }
      return getBranchDisplayName(branch);
    },
    [activeTenantId, language]
  );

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
  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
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

  const categoryOptions = useMemo(() => {
    const categories = branchCategoriesStore.getCategories(activeTenantId);
    return [
      { value: 'ALL', label: t('allBranchTypes', 'All Branch Categories') },
      ...categories.map((c: any) => ({
        value: String(c.code || c.id || ''),
        label: c.name || String(c.code || ''),
      })),
    ];
  }, [activeTenantId, t]);

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branches.filter((b) => {
      if (categoryFilter !== 'ALL' && b.branch_type !== categoryFilter) return false;
      if (!q) return true;
      const title = resolveBranchTitle(b).toLowerCase();
      return (
        title.includes(q) ||
        (b.branch_name || '').toLowerCase().includes(q) ||
        (b.branch_code || b.code || '').toLowerCase().includes(q) ||
        (b.in_charge_name || '').toLowerCase().includes(q) ||
        (b.district || b.city || b.address || '').toLowerCase().includes(q)
      );
    });
  }, [branches, searchQuery, categoryFilter, resolveBranchTitle]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, activeTenantId]);

  const paginatedBranches = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredBranches.slice(startIdx, startIdx + pageSize);
  }, [filteredBranches, currentPage, pageSize]);

  const hasFilters = Boolean(searchQuery.trim() || categoryFilter !== 'ALL');
  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
  };

  useDrawerRegistration(
    'branch',
    (params: any) => {
      const mode = (typeof params?.get === 'function' ? params.get('mode') : params?.mode) || 'add';
      const branchId = typeof params?.get === 'function' ? params.get('id') : params?.id;
      const foundBranch = branchId
        ? branches.find((b) => String(b.id) === String(branchId)) || null
        : null;

      return {
        title:
          mode === 'add'
            ? t('registerBranchDrawer', 'Register Academic Branch')
            : `${t('editBranchDrawer', 'Edit Branch')}: ${resolveBranchTitle(foundBranch)}`,
        category: t('drawerCategory', 'Institution & Campus'),
        width: 'md',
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
    [branches, loadData, closeDrawer, t, resolveBranchTitle]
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
      isCurrentActive
        ? {
            label: t('activeBranchBadge', 'Current Active Branch'),
            icon: CheckIcon,
            active: true,
            disabled: true,
            onClick: () => {},
          }
        : {
            label: t('switchToThisBranch', 'Switch to This Branch'),
            icon: SleekCheckIcon,
            onClick: () => handleSetActiveBranch(branch),
          },
      { divider: true },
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
                {resolveBranchTitle(branch)}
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
      header: t('activeStudents', 'Students / Sections'),
      align: 'center' as const,
      headerClassName: 'w-36 text-center',
      cellClassName: 'w-36 text-center',
      render: (branch: BranchRecord) => {
        const stuCount = branch.total_students ?? 0;
        const secCount = branch.total_sections ?? 0;
        return (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold font-mono theme-text-primary px-2.5 py-1 rounded-xl theme-bg-app border-0">
            <span>{formatNumber(stuCount)}</span>
            <span className="text-[10px] font-normal theme-text-secondary">/ {formatNumber(secCount)}s</span>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: t('colActions', 'Actions'),
      align: 'right' as const,
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (branch: BranchRecord) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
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
                  {resolveBranchTitle(branch)}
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
              <span>{t('activeStudents', 'Students & Sections')}:</span>
              <span className="font-mono font-bold theme-text-primary">
                {formatNumber(branch.total_students ?? 0)} ({formatNumber(branch.total_sections ?? 0)}s)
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

  useGlobalRefreshListener(() => {
    void loadData();
  });

  return (
    <div className="flex flex-col w-full space-y-4 @container">
      {/* Compact Borderless FilterBox Toolbar (Search powered by Global Search) */}
      <FilterBox
        variant="card"
        showCardWrapper={true}
        collapsible={false}
        inlineActions={true}
        hasActiveFilters={hasFilters}
        onResetFilters={handleResetFilters}
        resetLabel={t('clearFilters', 'Reset')}
        className="!rounded-3xl p-3 @[520px]:p-4"
        primaryRow={
          <div className="w-full @[560px]:max-w-xs">
            <CustomSelect
              label={t('branchCategoryLabel', 'Branch Category')}
              options={categoryOptions}
              value={categoryFilter}
              onChange={(val: any) => setCategoryFilter(String(val || 'ALL'))}
              placeholder={t('allBranchTypes', 'All Branch Categories')}
              searchable={false}
              showBadge={false}
            />
          </div>
        }
        footerActions={
          <ViewModeToggle
            viewMode={viewMode}
            onChange={handleViewModeChange}
            tableLabel={t('tableView', 'Table')}
            cardsLabel={t('cardsView', 'Cards')}
            className="!py-1.5 !px-3 !rounded-xl"
          />
        }
      />

      {!loading && filteredBranches.length === 0 ? (
        <EmptyState
          icon={BuildingOfficeIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? t('noMatchingBranches', 'No Matching Branches')
              : t('noBranchesFound', 'No Branches Found')
          }
          description={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('noBranchesSub', 'Get started by creating your first campus branch or facility.')
          }
          action={
            hasFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : {
                  label: t('actionAddBranch', 'Add Academic Branch'),
                  icon: PlusIcon,
                  onClick: () => openDrawer('branch', { mode: 'add' }),
                }
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedBranches}
          loading={loading}
          loadingMessage={t('loadingBranches', 'Loading academic branches...')}
          keyExtractor={(b: BranchRecord, idx: number) => String(b.id || `branch_${idx}`)}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerCellClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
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
          data={paginatedBranches}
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

      {!loading && filteredBranches.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredBranches.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          itemLabel={t('branchesFooterLabel', 'branches')}
          className="mt-2"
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
