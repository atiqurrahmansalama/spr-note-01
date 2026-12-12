import React, { useMemo } from 'react';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';
import PageContainer from '../../../components/layout/PageContainer';
import PageHeader from '../../../components/ui/PageHeader';
import DataViewToolbar from '../../../components/ui/DataViewToolbar';
import DataViewFooter from '../../../components/ui/DataViewFooter';
import CustomSelect from '../../../components/ui/CustomSelect';
import IconButton from '../../../components/ui/IconButton';
import {
  DashboardIcon,
  RefreshIcon,
  DownloadIcon,
} from '../../../components/ui/Icons';
import { DateRangePicker } from '../../../components/selectors';
import { useActivityAnalytics, useActivityTranslation } from './hooks';
import {
  ActivityMetricsGrid,
  ActivityAnalyticsTable,
  ActivityAnalyticsCardGrid,
  ActivityUserDetailDrawer,
} from './components';
import { DeviceTypeFilter } from './types';

export interface ActivityAnalyticsViewProps {
  embedded?: boolean;
}

export const ActivityAnalyticsView: React.FC<ActivityAnalyticsViewProps> = ({ embedded = false }) => {
  const { t, formatNumber } = useActivityTranslation();
  const { openDrawer, closeDrawer } = useRightSidebar();

  const {
    analyticsData,
    filteredData,
    loading,
    metrics,
    viewMode,
    filters,
    hasActiveFilters,
    updateFilters,
    resetFilters,
    handleToggleViewMode,
    loadAnalytics,
    exportCsv,
  } = useActivityAnalytics();

  // Device Type Options
  const deviceOptions = useMemo(
    () => [
      { value: 'ALL', label: t('filters.allDevices', 'All Devices') },
      { value: 'web', label: t('filters.deviceWeb', 'Web Browser') },
      { value: 'android', label: t('filters.deviceAndroid', 'Android App') },
      { value: 'ios', label: t('filters.deviceIos', 'iOS App') },
    ],
    [t]
  );

  // Role Type Options dynamically gathered from data
  const roleOptions = useMemo(() => {
    const rolesSet = new Set<string>();
    analyticsData.forEach((d) => {
      if (d.user_type) rolesSet.add(d.user_type);
    });

    const list = Array.from(rolesSet).map((role) => ({
      value: role,
      label: role,
    }));

    return [{ value: 'ALL', label: t('filters.allRoles', 'All Roles') }, ...list];
  }, [analyticsData, t]);

  // Compute maximum duration for progress bars
  const maxMinutes = useMemo(() => {
    const values = analyticsData.map((d) => d.total_active_duration_minutes || 0);
    return Math.max(...values, 1);
  }, [analyticsData]);

  // Universal Drawer Registration for Detailed User Inspection
  useDrawerRegistration(
    'activity-detail',
    (params) => {
      const userId = params.get('id');
      const foundUser = userId
        ? analyticsData.find((u) => String(u.user_id) === String(userId)) || null
        : null;
      const userName = foundUser?.name || 'User';

      return {
        title: t('drawer.title', `Activity & Audit: ${userName}`, { name: userName }),
        category: t('drawer.category', 'Activity Analytics'),
        size: 'md',
        content: (
          <ActivityUserDetailDrawer
            key={`activity-drawer-${userId}`}
            user={foundUser}
            onClose={closeDrawer}
          />
        ),
      };
    },
    [analyticsData, closeDrawer, t]
  );

  const innerContent = (
    <>
      {/* 1. Page Header */}
      {!embedded && (
        <PageHeader
          icon={DashboardIcon}
          title={t('title', 'Activity & Session Analytics')}
          subtitle={t(
            'subtitle',
            'Monitor user engagement, device sessions, active time windows, and security audit logs'
          )}
          badge={
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-sub border theme-border theme-text-secondary tracking-wide">
              {t('totalTrackedBadge', `${formatNumber(metrics.totalUsersTracked)} Tracked Accounts`, {
                count: formatNumber(metrics.totalUsersTracked),
              })}
            </span>
          }
          actions={
            <div className="flex items-center gap-2">
              <IconButton
                icon={RefreshIcon}
                size="md"
                variant="sub"
                loading={loading}
                disabled={loading}
                onClick={loadAnalytics}
                title={t('refresh', 'Refresh Metrics')}
                ariaLabel={t('refresh', 'Refresh Metrics')}
              />
            </div>
          }
        />
      )}

      {/* 2. Top Statistics Metrics Grid */}
      <ActivityMetricsGrid metrics={metrics} />

      {/* 3. Reusable Search & Multi-Filters Toolbar */}
      <DataViewToolbar
        searchLabel={t('filters.searchLabel', 'Search Activity')}
        searchQuery={filters.search}
        onSearchChange={(val) => updateFilters({ search: val })}
        searchPlaceholder={t('filters.searchPlaceholder', 'Search by user name, phone, or role...')}
        stackedSwitcher={true}
        filterGridClassName="grid-cols-12"
        searchSpanClassName="col-span-12 sm:col-span-6 lg:col-span-4"
        filterElement={
          <>
            {/* 1. Large Universal Date Range Picker */}
            <div className="col-span-12 sm:col-span-6 lg:col-span-4">
              <DateRangePicker
                startDate={filters.from_date}
                endDate={filters.to_date}
                onRangeSelect={(start: string, end: string) => {
                  updateFilters({ from_date: start, to_date: end, datePreset: 'custom' });
                }}
                onReset={resetFilters}
                label={t('filters.dateRange', 'Date Range')}
                placeholder={t('filters.selectDateRange', 'Select Date Range...')}
                isHijriEnabled={false}
                size="md"
              />
            </div>

            {/* 2. Target Role Filter */}
            <div className="col-span-12 sm:col-span-6 lg:col-span-2">
              <CustomSelect
                label={t('filters.role', 'Role')}
                value={filters.user_type}
                onChange={(val: any) => updateFilters({ user_type: String(val) })}
                options={roleOptions}
                placeholder={t('filters.allRoles', 'All Roles')}
                size="md"
              />
            </div>

            {/* 3. Device Type Filter */}
            <div className="col-span-12 sm:col-span-6 lg:col-span-2">
              <CustomSelect
                label={t('filters.device', 'Device')}
                value={filters.device_type}
                onChange={(val: any) => updateFilters({ device_type: val as DeviceTypeFilter })}
                options={deviceOptions}
                placeholder={t('filters.allDevices', 'All Devices')}
                size="md"
              />
            </div>
          </>
        }
        viewMode={viewMode}
        onToggleViewMode={handleToggleViewMode}
        onRefresh={loadAnalytics}
        loading={loading}
        filteredCount={filteredData.length}
        totalCount={analyticsData.length}
        itemLabel="accounts"
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        actions={
          <button
            type="button"
            onClick={exportCsv}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold theme-bg-sub border theme-border hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary transition flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 select-none"
            title={t('export.exportCsv', 'Export CSV')}
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            <span>{t('export.exportCsv', 'Export CSV')}</span>
          </button>
        }
      />

      {/* 5. Main Content: Table or Card Grid */}
      <div className="space-y-4">
        {viewMode === 'grid' ? (
          <ActivityAnalyticsCardGrid
            records={filteredData}
            loading={loading}
            onInspectUser={(record) =>
              openDrawer('activity-detail', { id: String(record.user_id) })
            }
            maxMinutes={maxMinutes}
          />
        ) : (
          <ActivityAnalyticsTable
            records={filteredData}
            loading={loading}
            onInspectUser={(record) =>
              openDrawer('activity-detail', { id: String(record.user_id) })
            }
            maxMinutes={maxMinutes}
          />
        )}

        {/* DataViewFooter Counter */}
        {!loading && analyticsData.length > 0 && (
          <DataViewFooter
            filteredCount={filteredData.length}
            totalCount={analyticsData.length}
            itemLabel="activity records"
          />
        )}
      </div>
    </>
  );

  if (embedded) {
    return <div className="space-y-4">{innerContent}</div>;
  }

  return <PageContainer maxWidth="7xl">{innerContent}</PageContainer>;
};

export default ActivityAnalyticsView;
