import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AcademicCapIcon,
  BuildingOfficeIcon,
  CheckIcon,
  CopyIcon,
  EditIcon,
  GlobeIcon,
  LocationIcon,
  PhoneIcon,
  PlusIcon,
  ShieldIcon,
  SleekCheckIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomSelect from '@/components/ui/CustomSelect';
import DataCardGrid from '@/components/ui/DataCardGrid';
import DataTable from '@/components/ui/DataTable';
import DataViewToolbar from '@/components/ui/DataViewToolbar';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import {
  deleteInstitution,
  getInstitutionCategories,
  getInstitutions,
} from '@/api/institutions';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useDrawerRegistration, useRightSidebar } from '@/context/RightSidebarContext';
import {
  getPublicAdmissionUrl,
  getPublicPortalUrl,
  getPublicStaffApplyUrl,
} from '@/utils/tenantUrlUtils';
import { useCampusStructureTranslation } from '../locales';
import { DecommissionAcademyModal } from './components';
import InstitutionEditForm from './InstitutionEditForm';
import InstitutionOnboardingForm from './InstitutionOnboardingForm';
import type {
  InstitutionCategoryRecord,
  InstitutionListViewProps,
  InstitutionRecord,
} from './types';

function resolveInstitutionsCacheKey(tenantId: string | number | null | undefined): string {
  return `spr_academies_list_cache_${tenantId || 'ALL'}_v1`;
}

export default function InstitutionListView({
  hideHeader = false,
  isEmbedded = false,
  showStructureQuotas = false,
}: InstitutionListViewProps) {
  const { showToast } = useToast();
  const { t, formatNumber, localizeEntity } = useCampusStructureTranslation();
  const { activeTenantId, switchInstitution, refreshInstitutions } = useTenant();
  const { openDrawer, closeDrawer } = useRightSidebar();

  const initialCachedList = (() => {
    try {
      const raw = localStorage.getItem(resolveInstitutionsCacheKey(activeTenantId));
      return raw ? (JSON.parse(raw) as InstitutionRecord[]) : [];
    } catch {
      return [];
    }
  })();

  const [institutions, setInstitutions] = useState<InstitutionRecord[]>(initialCachedList);
  const [categories, setCategories] = useState<InstitutionCategoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(initialCachedList.length === 0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [selectedIds, setSelectedIds] = useState<Array<string | number>>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [decommissionTarget, setDecommissionTarget] = useState<InstitutionRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [viewMode, setViewMode] = useState<'grid' | 'table'>(() => {
    try {
      return localStorage.getItem('spr_inst_view_mode') === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleViewModeChange = (mode: 'grid' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_inst_view_mode', mode);
    } catch {
      // ignore
    }
  };

  const fetchList = useCallback(async () => {
    const cacheKey = resolveInstitutionsCacheKey(activeTenantId);
    let hasCached = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setInstitutions(parsed);
          hasCached = true;
        }
      }
    } catch {
      // ignore
    }
    if (!hasCached) setLoading(true);

    try {
      const [instData, catData] = await Promise.all([
        getInstitutions(),
        getInstitutionCategories().catch(() => []),
      ]);
      const list: InstitutionRecord[] = Array.isArray(instData)
        ? instData
        : instData?.results || [];
      setInstitutions(list);
      if (Array.isArray(catData)) {
        setCategories(catData);
      }
      try {
        localStorage.setItem(cacheKey, JSON.stringify(list));
      } catch {
        // ignore quota errors
      }
    } catch (err: any) {
      if (!hasCached) {
        showToast(err?.message || 'Could not load academies directory.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, showToast]);

  useEffect(() => {
    fetchList();
    const handleRefresh = () => fetchList();
    window.addEventListener('spr_institutions_updated', handleRefresh);
    return () => {
      window.removeEventListener('spr_institutions_updated', handleRefresh);
    };
  }, [fetchList]);

  useDrawerRegistration(
    'institution',
    (payload: { mode?: 'add' | 'edit'; institution?: InstitutionRecord } = {}) => ({
      title:
        payload.mode === 'edit'
          ? t('editAcademyDrawer', 'Edit Academy')
          : t('onboardAcademyDrawer', 'Onboard New Academy'),
      subtitle: payload.institution?.name || t('academiesTitle', 'Academies'),
      category: t('drawerCategory', 'Institution & Campus'),
      width: 'md',
      content:
        payload.mode === 'edit' && payload.institution ? (
          <InstitutionEditForm
            key={`edit-inst-${payload.institution.id}`}
            institution={payload.institution}
            showStructureQuotas={showStructureQuotas}
            onSuccess={() => {
              closeDrawer();
              fetchList();
              refreshInstitutions?.();
            }}
            onCancel={() => closeDrawer()}
          />
        ) : (
          <InstitutionOnboardingForm
            key="onboard-inst-new"
            isEmbedded={true}
            onSuccess={() => {
              closeDrawer();
              fetchList();
              refreshInstitutions?.();
            }}
            onCancel={() => closeDrawer()}
          />
        ),
    }),
    [showStructureQuotas, t, closeDrawer, fetchList, refreshInstitutions]
  );

  const categoryLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      if (c.code) map[c.code] = c.label_en || c.name || c.label || c.code;
    });
    return map;
  }, [categories]);

  const typeFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allAcademyTypes', 'All Academy Types') },
      ...categories.map((c) => ({
        value: c.code,
        label: c.label_en || c.name || c.label || c.code,
      })),
    ],
    [categories, t]
  );

  const filteredInstitutions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return institutions.filter((inst) => {
      if (typeFilter !== 'ALL' && inst.institution_type !== typeFilter) return false;
      if (!q) return true;
      const localizedName = localizeEntity(inst, ['name', 'name_i18n'], inst.name || '');
      return (
        (localizedName || '').toLowerCase().includes(q) ||
        (inst.name || '').toLowerCase().includes(q) ||
        (inst.bangla_name || '').toLowerCase().includes(q) ||
        (inst.slug || '').toLowerCase().includes(q) ||
        (inst.code || '').toLowerCase().includes(q) ||
        (inst.phone || '').toLowerCase().includes(q)
      );
    });
  }, [institutions, searchQuery, typeFilter, localizeEntity]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, typeFilter, activeTenantId]);

  const paginatedInstitutions = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredInstitutions.slice(startIdx, startIdx + pageSize);
  }, [filteredInstitutions, currentPage, pageSize]);

  const hasFilters = Boolean(searchQuery.trim() || typeFilter !== 'ALL');
  const handleResetFilters = () => {
    setSearchQuery('');
    setTypeFilter('ALL');
  };

  const handleSwitchContext = (val: any) => {
    const targetId = val ? String(val) : 'ALL';
    switchInstitution?.(targetId);
    const found = institutions.find((i) => String(i.id) === targetId);
    if (found) {
      showToast(`${t('activeAcademyLabel', 'Active Academy')}: ${found.name}`, 'success');
    }
  };

  const handleCopyUrl = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(`${label} copied!`, 'success');
    } catch {
      showToast('Failed to copy link to clipboard.', 'error');
    }
  };

  const handleConfirmDecommission = async (password: string) => {
    if (!decommissionTarget) return;
    setIsDeleting(true);
    try {
      await deleteInstitution(decommissionTarget.id, { password });
      showToast(`${decommissionTarget.name} decommissioned successfully.`, 'success');
      setDecommissionTarget(null);
      fetchList();
      refreshInstitutions?.();
    } catch (err: any) {
      showToast(err?.message || 'Failed to decommission academy.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const getActionMenuItems = (inst: InstitutionRecord) => [
    ...(String(activeTenantId) !== String(inst.id)
      ? [
          {
            label: t('makeActiveAcademy', 'Make Active Academy'),
            icon: SleekCheckIcon,
            onClick: () => handleSwitchContext(inst.id),
          },
        ]
      : []),
    {
      label: t('editAcademyProfile', 'Edit Academy Profile'),
      icon: EditIcon,
      onClick: () => openDrawer('institution', { mode: 'edit', institution: inst }),
    },
    {
      label: t('copyAdmissionLink', 'Copy Public Admission Link'),
      icon: CopyIcon,
      onClick: () =>
        handleCopyUrl(
          getPublicAdmissionUrl(inst),
          t('copyAdmissionLink', 'Copy Public Admission Link')
        ),
    },
    {
      label: t('copyStaffLink', 'Copy Staff Application Link'),
      icon: CopyIcon,
      onClick: () =>
        handleCopyUrl(
          getPublicStaffApplyUrl(inst),
          t('copyStaffLink', 'Copy Staff Application Link')
        ),
    },
    {
      label: t('copyPortalLink', 'Copy Public Academy Portal'),
      icon: GlobeIcon,
      onClick: () =>
        handleCopyUrl(
          getPublicPortalUrl(inst),
          t('copyPortalLink', 'Copy Public Academy Portal')
        ),
    },
    {
      label: t('decommissionAcademy', 'Decommission Academy'),
      icon: TrashIcon,
      variant: 'danger' as const,
      onClick: () => setDecommissionTarget(inst),
    },
  ];

  const tableColumns = [
    {
      key: 'name',
      header: t('academiesTitle', 'Academies'),
      headerClassName: 'min-w-[230px]',
      cellClassName: 'min-w-[230px]',
      render: (inst: InstitutionRecord) => {
        const isCurrentActive = String(activeTenantId) === String(inst.id);
        return (
          <div className="flex items-center gap-3 py-1">
            <div className="w-9 h-9 rounded-2xl theme-bg-app flex items-center justify-center shrink-0 overflow-hidden border-0">
              {inst.logo_url || inst.logo_data ? (
                <img
                  src={inst.logo_url || inst.logo_data}
                  alt={inst.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <AcademicCapIcon className="w-4 h-4 theme-accent" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm theme-text-primary truncate">
                  {localizeEntity(inst, ['name', 'name_i18n'], inst.name)}
                </span>
                {isCurrentActive && (
                  <div className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                    <CheckIcon className="w-2.5 h-2.5" />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] theme-text-secondary">
                <span>{categoryLabelMap[inst.institution_type || ''] || inst.institution_type || 'Academy'}</span>
                {inst.slug && (
                  <span className="font-mono px-1.5 py-0.2 rounded-md theme-bg-app text-[10px]">
                    {inst.slug}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'contact',
      header: t('officialPhoneLabel', 'Contact'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (inst: InstitutionRecord) => (
        <div className="space-y-0.5 text-xs theme-text-secondary">
          <div className="flex items-center gap-1.5">
            <PhoneIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span className="font-medium theme-text-primary">{inst.phone || '—'}</span>
          </div>
          {inst.district && (
            <div className="flex items-center gap-1.5 text-[11px]">
              <LocationIcon className="w-3 h-3 opacity-70 shrink-0" />
              <span className="truncate">{inst.district}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'stats',
      header: t('activeStudents', 'Active Students'),
      align: 'center' as const,
      headerClassName: 'w-32 text-center',
      cellClassName: 'w-32 text-center',
      render: (inst: InstitutionRecord) => (
        <span className="text-xs font-bold font-mono theme-text-primary px-2.5 py-1 rounded-xl theme-bg-app border-0 inline-block">
          {formatNumber(inst.total_students || 0)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('colActions', 'Actions'),
      align: 'right' as const,
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (inst: InstitutionRecord) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <ActionMenu items={getActionMenuItems(inst)} align="right" />
        </div>
      ),
    },
  ];

  const renderAcademyCard = (inst: InstitutionRecord) => {
    const isCurrentActive = String(activeTenantId) === String(inst.id);
    return (
      <div
        key={inst.id}
        onClick={() => openDrawer('institution', { mode: 'edit', institution: inst })}
        className={`rounded-3xl p-5 shadow-xs flex flex-col justify-between transition-all space-y-4 group relative cursor-pointer border-0 ring-0 ${
          isCurrentActive
            ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/20'
            : 'theme-bg-surface hover:theme-bg-elevated/40'
        }`}
      >
        <div className="space-y-3.5">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-11 h-11 rounded-2xl theme-bg-app flex items-center justify-center shrink-0 overflow-hidden border-0">
                {inst.logo_url || inst.logo_data ? (
                  <img
                    src={inst.logo_url || inst.logo_data}
                    alt={inst.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <AcademicCapIcon className="w-5 h-5 theme-accent" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold theme-text-primary text-sm leading-tight truncate group-hover:theme-accent transition-colors">
                    {localizeEntity(inst, ['name', 'name_i18n'], inst.name)}
                  </h3>
                  {isCurrentActive && (
                    <div className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                      <CheckIcon className="w-3 h-3" />
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  <span className="text-[11px] font-medium theme-text-secondary">
                    {categoryLabelMap[inst.institution_type || ''] || inst.institution_type || 'Academy'}
                  </span>
                  {inst.is_verified && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-0">
                      <ShieldIcon className="w-3 h-3" />
                      Verified
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div onClick={(e) => e.stopPropagation()}>
              <ActionMenu items={getActionMenuItems(inst)} align="right" />
            </div>
          </div>

          {/* Info Metrics Block */}
          <div className="p-3.5 rounded-2xl theme-bg-app space-y-2 text-xs theme-text-secondary border-0">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <PhoneIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span>{t('officialPhoneLabel', 'Phone')}</span>
              </span>
              <span className="font-semibold theme-text-primary truncate">{inst.phone || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <LocationIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span>{t('colLocation', 'Location')}</span>
              </span>
              <span className="font-medium theme-text-primary truncate">
                {inst.district || inst.address || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <UsersIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span>{t('activeStudents', 'Students')}</span>
              </span>
              <span className="font-mono font-bold theme-text-primary">
                {formatNumber(inst.total_students || 0)}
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
                handleSwitchContext(inst.id);
              }}
              className="w-full py-2 px-3 rounded-2xl text-xs font-semibold theme-bg-app hover:bg-[var(--accent-main)]/15 hover:theme-accent theme-text-secondary border-0 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SleekCheckIcon className="w-3.5 h-3.5" />
              <span>{t('makeActiveAcademy', 'Make Active Academy')}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col w-full space-y-4 @container">
      {!hideHeader && !isEmbedded && (
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5">
            <BuildingOfficeIcon className="w-5 h-5 theme-accent" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold theme-text-primary">
                  {t('academiesTitle', 'Academies')}
                </h2>
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent border-0">
                  {t('multiTenantBadge', 'Multi-Tenant')}
                </span>
              </div>
              <p className="text-xs theme-text-secondary">
                {t(
                  'academiesSubtitle',
                  'Multi-tenant academic workspace directory & isolated database branches'
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      <DataViewToolbar
        searchLabel={t('searchAcademiesLabel', 'Search Academies')}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('searchAcademiesPlaceholder', 'Search academies by name, slug, phone...')}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        tableLabel={t('tableView', 'Table View')}
        cardsLabel={t('cardsView', 'Cards View')}
        onRefresh={fetchList}
        loading={loading}
        selectedCount={selectedIds.length}
        selectedLabel={t('selectedCount', `${selectedIds.length} selected`, {
          count: formatNumber(selectedIds.length),
        })}
        onClearSelection={() => setSelectedIds([])}
        hasActiveFilters={hasFilters}
        onResetFilters={handleResetFilters}
        filteredCount={filteredInstitutions.length}
        totalCount={institutions.length}
        itemLabel={t('academiesTitle', 'Academies')}
        filterElement={
          <div className="w-full @[480px]:max-w-[260px]">
            <CustomSelect
              label={t('academyTypeLabel', 'Academy Type')}
              options={typeFilterOptions}
              value={typeFilter}
              onChange={(val: any) => setTypeFilter(String(val || 'ALL'))}
              showBadge={false}
            />
          </div>
        }
      />

      {!loading && filteredInstitutions.length === 0 ? (
        <EmptyState
          icon={BuildingOfficeIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? t('noMatchingAcademies', 'No Matching Academies')
              : t('noAcademiesFound', 'No Academies Found')
          }
          description={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('noAcademiesSub', 'Onboard your first multi-tenant academy to get started.')
          }
          action={
            hasFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : {
                  label: t('actionOnboardAcademy', 'Onboard Academy'),
                  icon: PlusIcon,
                  onClick: () => openDrawer('institution', { mode: 'add' }),
                }
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedInstitutions}
          loading={loading}
          keyExtractor={(inst: InstitutionRecord, idx: number) =>
            String(inst.id || `inst_${idx}`)
          }
          emptyIcon={BuildingOfficeIcon}
          emptyTitle={t('noAcademiesFound', 'No Academies Found')}
          emptySubMessage={
            searchQuery.trim()
              ? t(
                  'noAcademiesMatch',
                  `No academies matched "${searchQuery}". Try adjusting your search query.`,
                  { query: searchQuery }
                )
              : t('noAcademiesSub', 'Onboard your first multi-tenant academy to get started.')
          }
          onRowClick={(inst: InstitutionRecord) =>
            openDrawer('institution', { mode: 'edit', institution: inst })
          }
        />
      ) : (
        <DataCardGrid
          data={paginatedInstitutions}
          renderCard={renderAcademyCard}
          isLoading={loading}
          emptyIcon={BuildingOfficeIcon}
          emptyTitle={t('noAcademiesFound', 'No Academies Found')}
          emptySubMessage={
            searchQuery.trim()
              ? t(
                  'noAcademiesMatch',
                  `No academies matched "${searchQuery}". Try adjusting your search query.`,
                  { query: searchQuery }
                )
              : t('noAcademiesSub', 'Onboard your first multi-tenant academy to get started.')
          }
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && filteredInstitutions.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredInstitutions.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[12, 24, 50]}
          itemLabel={t('academiesFooterLabel', 'academies & organizations')}
          className="mt-2"
        />
      )}

      <DecommissionAcademyModal
        institution={decommissionTarget}
        isOpen={Boolean(decommissionTarget)}
        isDeleting={isDeleting}
        onClose={() => setDecommissionTarget(null)}
        onConfirm={handleConfirmDecommission}
      />
    </div>
  );
}
