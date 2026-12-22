import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageContainer, DrawerContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import { DepartmentSelect } from '@/components/selectors';
import MetricsGrid from '@/components/ui/MetricsGrid';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import Pagination from '@/components/ui/Pagination';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import {
  ArrowsRightLeftIcon,
  BanIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  EyeIcon,
  KeyIcon,
  MailIcon,
  MessageSquareIcon,
  PhoneIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  StudentIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { EntryExitLogPanel } from '@/modules/attendance/entry-exit';
import { fetchWithAuth } from '@/utils/authService';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useGuardianTranslation } from '../locales';
import { useGuardianDirectory } from '../hooks/useGuardianDirectory';
import { GuardianDrawerForm } from './GuardianDrawerForm';
import { FamilyMergeModal } from './FamilyMergeModal';
import { CredentialSlipModal } from './CredentialSlipModal';
import { usePasswordResetDrawer } from '@/components/common/password-reset';
import type { GuardianCredentialResetPayload, GuardianRecord } from '../types';

/**
 * Main Guardian Directory orchestrating live KPI metrics, multi-dimensional filters,
 * unified DataTable, credential reset slips, family merging, and RightSidebar add/edit drawer.
 */
export const GuardianDirectoryView: React.FC = () => {
  const navigate = useNavigate();
  const { t, language, formatNumber } = useGuardianTranslation();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();
  const [classes, setClasses] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const clsRes = await fetchWithAuth('/api/v1/classes/');
        if (!active) return;
        if (clsRes.ok) {
          const data = await clsRes.json();
          setClasses(Array.isArray(data) ? data : data?.results || []);
        }
      } catch {
        // Optional lookup failure
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const classDepartmentMap = useMemo(() => {
    const map: Record<string, string> = {};
    classes.forEach((c: any) => {
      const deptId = c.department_id || c.department;
      if (c.id && deptId) {
        map[String(c.id)] = String(deptId);
      }
    });
    return map;
  }, [classes]);

  const {
    guardians,
    filteredGuardians,
    kpis,
    loading,
    isRefreshing,
    isSyncingAccounts,
    filters,
    setFilter,
    resetFilters,
    hasActiveFilters,
    activeFilterCount,
    reload,
    handleTogglePortal,
    handleDeleteGuardian,
    handleSyncAdmissionAccounts,
  } = useGuardianDirectory({ classDepartmentMap });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [credentialPayload, setCredentialPayload] = useState<GuardianCredentialResetPayload | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GuardianRecord | null>(null);
  const openPasswordResetDrawer = usePasswordResetDrawer();

  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  const paginatedGuardians = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredGuardians.slice(start, start + pageSize);
  }, [filteredGuardians, currentPage, pageSize]);

  const classOptions = useMemo(() => {
    const scoped =
      filters.department_id !== 'ALL'
        ? classes.filter(
            (c: any) => String(c.department_id || c.department || '') === String(filters.department_id)
          )
        : classes;
    return [
      { value: 'ALL', label: t('allClasses', 'All Classes') },
      ...scoped.map((c: any) => ({
        value: String(c.id),
        label: getLocalizedValue(c.name_i18n, language) || c.name || 'Class',
      })),
    ];
  }, [classes, filters.department_id, language, t]);

  const openGuardianDrawer = (target?: GuardianRecord | null) => {
    openRightSidebar({
      title: target
        ? t('drawerEditTitle', 'Update Guardian Profile')
        : t('drawerAddTitle', 'Register New Guardian'),
      size: 'md',
      drawerKey: target ? `guardian-edit-${target.id}` : 'guardian-add',
      content: (
        <GuardianDrawerForm
          key={target ? `grd-form-${target.id}` : 'grd-form-new'}
          guardian={target || null}
          onClose={closeRightSidebar}
          onSuccess={(saved) => {
            closeRightSidebar();
            reload(true);
            if (saved?.initial_credentials?.initial_password) {
              setCredentialPayload({
                guardian_id: saved.id,
                guardian_code: saved.guardian_code,
                name: saved.name_en || saved.name_bn || 'Guardian',
                login_id: saved.initial_credentials.login_id,
                phone_number: saved.initial_credentials.phone_number,
                email: saved.initial_credentials.email,
                new_password: saved.initial_credentials.initial_password,
              });
            }
          }}
        />
      ),
    });
  };

  const columns: Column<GuardianRecord>[] = [
    {
      key: 'guardian',
      header: t('colGuardian', 'Guardian'),
      sortable: true,
      sortValue: (g) => g.name_en || g.name_bn || '',
      render: (g) => {
        const displayName =
          getLocalizedValue(g.name_i18n, language) || g.name_en || g.name_bn || 'Guardian';
        const initials = displayName.slice(0, 2).toUpperCase();
        return (
          <div className="flex items-center gap-3 min-w-[200px]">
            <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center font-black text-xs shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold theme-text-primary truncate">{displayName}</div>
              <div className="text-[11px] theme-text-secondary flex items-center gap-1.5 font-mono truncate">
                <span>{g.guardian_code}</span>
                {g.relation_default && (
                  <>
                    <span>·</span>
                    <span className="font-sans">{g.relation_default}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'contact',
      header: t('colContact', 'Contact & Login'),
      render: (g) => (
        <div className="space-y-0.5 min-w-[170px]">
          <div className="text-xs font-mono font-semibold theme-text-primary flex items-center gap-1.5">
            <PhoneIcon className="w-3 h-3 theme-accent shrink-0" />
            <span className="truncate">{g.phone_number || '--'}</span>
          </div>
          {g.email && (
            <div className="text-[11px] theme-text-secondary flex items-center gap-1.5 truncate">
              <MailIcon className="w-3 h-3 shrink-0 opacity-70" />
              <span className="truncate">{g.email}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'wards',
      header: t('colWards', 'Linked Wards'),
      sortable: true,
      sortValue: (g) => g.wards_count,
      render: (g) => (
        <div className="flex flex-wrap gap-1.5 min-w-[200px] max-w-[280px]">
          {g.wards && g.wards.length > 0 ? (
            <>
              {g.wards.slice(0, 2).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/students/${w.id}/profile`);
                  }}
                  className="px-2 py-0.5 rounded-lg theme-bg-app hover:theme-bg-accent-soft theme-text-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer border-0 transition-colors"
                >
                  <StudentIcon className="w-3 h-3 theme-accent shrink-0" />
                  <span className="truncate max-w-[120px]">
                    {getLocalizedValue(w.name_i18n, language) || w.name_en || w.name}
                  </span>
                </button>
              ))}
              {g.wards.length > 2 && (
                <span className="px-2 py-0.5 rounded-lg theme-bg-sub text-[10px] font-bold theme-text-secondary">
                  +{formatNumber(g.wards.length - 2)}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs theme-text-muted">--</span>
          )}
        </div>
      ),
    },
    {
      key: 'portal',
      header: t('colPortalStatus', 'Portal Access'),
      sortable: true,
      sortValue: (g) => (g.portal_enabled && g.is_user_active !== false ? 1 : 0),
      render: (g) => {
        const active = Boolean(g.portal_enabled && g.is_user_active !== false);
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
              active ? 'theme-bg-success-soft theme-success' : 'theme-bg-danger-soft theme-danger'
            }`}
          >
            {active ? (
              <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <BanIcon className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{active ? t('portalActive', 'Portal Active') : t('portalDisabled', 'Portal Disabled')}</span>
          </span>
        );
      },
    },
    {
      key: 'communications',
      header: t('colCommunications', 'Logs'),
      align: 'center',
      sortable: true,
      sortValue: (g) => g.communications_count || 0,
      render: (g) => (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg theme-bg-app text-xs font-mono font-bold theme-text-secondary">
          <MessageSquareIcon className="w-3 h-3 theme-accent" />
          {formatNumber(g.communications_count || 0)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      sticky: 'right',
      align: 'right',
      render: (g) => {
        const active = Boolean(g.portal_enabled && g.is_user_active !== false);
        return (
          <div onClick={(e) => e.stopPropagation()} className="flex justify-end">
            <ActionMenu
              items={[
                {
                  id: 'view',
                  label: t('viewProfile', 'View Full Profile'),
                  icon: EyeIcon,
                  onClick: () => navigate(`/guardians/${g.id}`),
                },
                {
                  id: 'edit',
                  label: t('editGuardian', 'Edit Profile'),
                  icon: EditIcon,
                  onClick: () => openGuardianDrawer(g),
                },
                {
                  id: 'entry-exit',
                  label: t('entryExit', 'Entry & Exit'),
                  icon: ClockIcon,
                  onClick: () => {
                    const gName =
                      getLocalizedValue(g.name_i18n, language) ||
                      g.name_en ||
                      g.name_bn ||
                      'Guardian';
                    openRightSidebar({
                      title: t('entryExit', 'Entry & Exit'),
                      subtitle: gName,
                      category: t('guardiansHeader', 'Guardian Directory'),
                      icon: ClockIcon,
                      width: 680,
                      content: (
                        <DrawerContainer padding="none">
                          <EntryExitLogPanel
                            key={`guardian-dir-gate-${g.id}`}
                            entityScope="VISITOR"
                            personName={gName}
                            lockedBarcode={g.guardian_code}
                            defaultSearchQuery={g.guardian_code || gName}
                            defaultRemarks="Guardian Campus Visit / Pickup"
                            compact={true}
                          />
                        </DrawerContainer>
                      ),
                    });
                  },
                },
                {
                  id: 'reset-password',
                  label: t('resetPassword', 'Reset Password'),
                  icon: KeyIcon,
                  onClick: () =>
                    openPasswordResetDrawer(
                      {
                        id: g.id,
                        name: getLocalizedValue(g.name_i18n, language) || g.name_en || g.name_bn || 'Guardian',
                        code: g.guardian_code || String(g.id),
                        loginId: g.phone_number || g.email || g.guardian_code || String(g.id),
                        email: g.email || null,
                        phone: g.phone_number || null,
                        roleLabel: 'Guardian',
                        endpoint: `/api/v1/guardians/${g.id}/reset-credentials/`,
                      },
                      { onResetSuccess: () => reload(true) }
                    ),
                },
                {
                  id: 'toggle-portal',
                  label: active
                    ? t('disablePortal', 'Disable Portal')
                    : t('enablePortal', 'Enable Portal'),
                  icon: active ? BanIcon : CheckCircleIcon,
                  onClick: () => handleTogglePortal(g),
                },
                {
                  id: 'delete',
                  label: t('deleteGuardian', 'Delete Guardian'),
                  icon: TrashIcon,
                  variant: 'danger',
                  onClick: () => setDeleteTarget(g),
                },
              ]}
            />
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer className="@container space-y-5">
      <PageHeader
        icon={UsersIcon}
        title={t('title', 'Guardian Directory')}
        subtitle={t('subtitle', 'Manage institutional parent & legal guardian profiles, family ward linkages, and portal access.')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CustomButton
              type="button"
              variant="secondary"
              size="sm"
              icon={RefreshIcon}
              isLoading={isSyncingAccounts}
              onClick={handleSyncAdmissionAccounts}
            >
              {isSyncingAccounts
                ? t('syncingAccounts', 'Syncing Accounts...')
                : t('syncAccounts', 'Sync Prior Accounts')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="secondary"
              size="sm"
              icon={ArrowsRightLeftIcon}
              onClick={() => setMergeModalOpen(true)}
              disabled={guardians.length < 2}
            >
              {t('mergeFamilies', 'Merge Families')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={() => openGuardianDrawer(null)}
            >
              {t('newGuardian', '+ New Guardian')}
            </CustomButton>
          </div>
        }
      />

      <MetricsGrid
        variant="kpi"
        cols={4}
        items={[
          {
            label: t('kpiTotalGuardians', 'Total Guardians'),
            value: formatNumber(kpis.total_guardians),
            icon: UsersIcon,
            color: 'default',
          },
          {
            label: t('kpiActivePortal', 'Portal Active'),
            value: formatNumber(kpis.active_portal),
            icon: ShieldCheckIcon,
            color: 'emerald',
          },
          {
            label: t('kpiMultiWard', 'Multi-Ward Families'),
            value: formatNumber(kpis.multi_ward_guardians),
            icon: UsersIcon,
            color: 'accent',
          },
          {
            label: t('kpiLinkedStudents', 'Linked Students'),
            value: formatNumber(kpis.total_linked_students),
            icon: StudentIcon,
            color: 'sky',
          },
        ]}
      />

      <FilterBox
        collapsible={false}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onReset={resetFilters}
        footerActions={
          <CustomButton
            type="button"
            variant="ghost"
            size="xs"
            icon={RefreshIcon}
            isLoading={isRefreshing}
            onClick={() => reload(true)}
          >
            Refresh
          </CustomButton>
        }
        primaryRow={
          <div
            className={`grid grid-cols-1 @[520px]:grid-cols-2 ${
              classOptions.length > 1 ? '@[920px]:grid-cols-6' : '@[920px]:grid-cols-5'
            } gap-3 w-full items-end`}
          >
            <div className="@[520px]:col-span-2">
              <CustomInput
                type="search"
                icon={SearchIcon}
                placeholder={t('searchPlaceholder', 'Search guardian name, phone, email, NID, or ward ID...')}
                value={filters.search}
                onChange={(val: string) => setFilter('search', val)}
                clearable={true}
              />
            </div>
            <CustomSelect
              value={filters.portal_status}
              onChange={(val: string) => setFilter('portal_status', val)}
              options={[
                { value: 'ALL', label: t('allPortalStatuses', 'All Portal Statuses') },
                { value: 'active', label: t('portalActive', 'Portal Active') },
                { value: 'disabled', label: t('portalDisabled', 'Portal Disabled') },
              ]}
            />
            <CustomSelect
              value={filters.ward_filter}
              onChange={(val: string) => setFilter('ward_filter', val)}
              options={[
                { value: 'ALL', label: t('allFamilies', 'All Families') },
                { value: 'multi', label: t('multiWardOnly', 'Multi-Ward (2+)') },
                { value: 'single', label: t('singleWardOnly', 'Single Ward') },
                { value: 'unlinked', label: t('unlinkedOnly', 'No Linked Wards') },
              ]}
            />
            <DepartmentSelect
              label=""
              value={filters.department_id}
              onChange={(val: string) => {
                setFilter('department_id', val || 'ALL');
                setFilter('class_id', 'ALL');
              }}
              allowAll
              allValue="ALL"
              allLabel={t('allDepartments', 'All Departments')}
              searchable
            />
            {classOptions.length > 1 && (
              <CustomSelect
                value={filters.class_id}
                onChange={(val: string) => setFilter('class_id', val)}
                options={classOptions}
              />
            )}
          </div>
        }
      />

      <div className="space-y-4">
        <DataTable
          columns={columns}
          data={paginatedGuardians}
          isLoading={loading}
          emptyIcon={UsersIcon}
          emptyTitle={t('emptyTitle', 'No Guardians Found')}
          emptySubMessage={t('emptySubtitle', 'No guardian profiles match your filters or search criteria.')}
          onRowClick={(g: GuardianRecord) => navigate(`/guardians/${g.id}`)}
        />

        {filteredGuardians.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalItems={filteredGuardians.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size: number) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        )}
      </div>

      <FamilyMergeModal
        isOpen={mergeModalOpen}
        guardians={guardians}
        onClose={() => setMergeModalOpen(false)}
        onMerged={() => reload(true)}
      />

      <CredentialSlipModal
        isOpen={Boolean(credentialPayload)}
        credentials={credentialPayload}
        onClose={() => setCredentialPayload(null)}
      />

      <Modal
        isOpen={Boolean(deleteTarget)}
        title={t('deleteGuardian', 'Delete Guardian')}
        size="sm"
        onClose={() => setDeleteTarget(null)}
        footer={
          <div className="flex items-center justify-end gap-2">
            <CustomButton type="button" variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
              {t('cancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="danger"
              size="sm"
              onClick={async () => {
                if (deleteTarget) {
                  await handleDeleteGuardian(deleteTarget);
                  setDeleteTarget(null);
                }
              }}
            >
              {t('deleteGuardian', 'Delete Guardian')}
            </CustomButton>
          </div>
        }
      >
        <p className="text-xs theme-text-secondary leading-relaxed">
          {`Are you sure you want to archive ${deleteTarget?.name_en || 'this guardian'}? Portal access will be deactivated while linked student histories remain intact.`}
        </p>
      </Modal>
    </PageContainer>
  );
};

export default GuardianDirectoryView;
