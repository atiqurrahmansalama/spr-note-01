import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import MetricsGrid from '@/components/ui/MetricsGrid';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import Pagination from '@/components/ui/Pagination';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  BanIcon,
  CheckCircleIcon,
  KeyIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useGuardianTranslation } from '../locales';
import { useGuardianDirectory } from '../hooks/useGuardianDirectory';
import { usePasswordResetDrawer } from '@/components/common/password-reset';
import type { GuardianRecord } from '../types';

/**
 * Centralized Guardian Portal Credentials & Access Readiness Center.
 */
export const GuardianCredentialsView: React.FC = () => {
  const navigate = useNavigate();
  const { t, language, formatNumber } = useGuardianTranslation();
  const {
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
    handleSyncAdmissionAccounts,
  } = useGuardianDirectory();

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const openPasswordResetDrawer = usePasswordResetDrawer();

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredGuardians.slice(start, start + pageSize);
  }, [filteredGuardians, currentPage, pageSize]);

  const columns: Column<GuardianRecord>[] = [
    {
      key: 'guardian',
      header: t('colGuardian', 'Guardian'),
      render: (g) => (
        <div>
          <p className="text-xs sm:text-sm font-bold theme-text-primary">
            {getLocalizedValue(g.name_i18n, language) || g.name_en || g.name_bn}
          </p>
          <p className="text-[11px] font-mono theme-text-secondary">{g.guardian_code}</p>
        </div>
      ),
    },
    {
      key: 'loginHandle',
      header: t('loginHandleLabel', 'Login ID / Email or Phone'),
      render: (g) => (
        <div className="space-y-0.5 font-mono text-xs">
          <p className="theme-text-primary font-semibold">{g.phone_number || '--'}</p>
          {g.email && <p className="text-[11px] theme-text-secondary">{g.email}</p>}
        </div>
      ),
    },
    {
      key: 'portalStatus',
      header: t('colPortalStatus', 'Portal Access'),
      render: (g) => {
        const active = Boolean(g.portal_enabled && g.is_user_active !== false);
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
              active ? 'theme-bg-success-soft theme-success' : 'theme-bg-danger-soft theme-danger'
            }`}
          >
            {active ? <CheckCircleIcon className="w-3.5 h-3.5" /> : <BanIcon className="w-3.5 h-3.5" />}
            <span>{active ? t('portalActive', 'Portal Active') : t('portalDisabled', 'Portal Disabled')}</span>
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      sticky: 'right',
      align: 'right',
      render: (g) => {
        const active = Boolean(g.portal_enabled && g.is_user_active !== false);
        return (
          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
            <CustomButton
              type="button"
              variant="secondary"
              size="xs"
              icon={KeyIcon}
              onClick={() =>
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
                )
              }
            >
              {t('resetPassword', 'Reset Password')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => handleTogglePortal(g)}
            >
              {active ? t('disablePortal', 'Disable Portal') : t('enablePortal', 'Enable Portal')}
            </CustomButton>
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer className="@container space-y-5">
      <PageHeader
        icon={KeyIcon}
        title={t('credentialsTitle', 'Portal Credentials & Access Center')}
        subtitle={t('credentialsSubtitle', 'Monitor parent login readiness, issue fresh credentials, and synchronize prior student & guardian accounts.')}
        actions={
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={RefreshIcon}
            isLoading={isSyncingAccounts}
            onClick={handleSyncAdmissionAccounts}
          >
            {isSyncingAccounts
              ? t('syncingAccounts', 'Syncing Accounts...')
              : t('syncAccounts', 'Sync Prior Accounts')}
          </CustomButton>
        }
      />

      <MetricsGrid
        variant="kpi"
        cols={3}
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
            label: t('portalDisabled', 'Portal Disabled'),
            value: formatNumber(kpis.disabled_portal),
            icon: BanIcon,
            color: kpis.disabled_portal > 0 ? 'amber' : 'default',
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
          <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-3 w-full">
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
          </div>
        }
      />

      <DataTable
        columns={columns}
        data={paginated}
        isLoading={loading}
        emptyIcon={KeyIcon}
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
    </PageContainer>
  );
};

export default GuardianCredentialsView;
