import React, { useState, useMemo, useCallback } from 'react';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';

// Project UI Tokens & Components
import PageContainer from '../../../components/layout/PageContainer';
import PageHeader from '../../../components/ui/PageHeader';
import DataViewToolbar from '../../../components/ui/DataViewToolbar';
import DataViewFooter from '../../../components/ui/DataViewFooter';
import CustomSelect from '../../../components/ui/CustomSelect';
import SelectionActionBar from '../../../components/ui/SelectionActionBar';
import ActionMenu from '../../../components/ui/ActionMenu';
import IconButton from '../../../components/ui/IconButton';
import {
  KeyIcon,
  PlusIcon,
  DownloadIcon,
  ArrowLeftIcon,
  TrashIcon,
  ShieldCheckIcon,
} from '../../../components/ui/Icons';

// Submodule Hooks & Components
import { useRoleManagement, useRoleActions, useRoleTranslation } from './hooks';
import {
  RoleMetricsGrid,
  RoleTable,
  RoleCardGrid,
  RoleDrawerForm,
  RoleDetailDrawer,
  RoleDeleteModal,
} from './components';
import { SectionControlView } from '../section-control';
import { RoleRecord, RoleTypeFilter, RoleAssignmentFilter } from './types';

export interface RoleManagementViewProps {
  showHeaderCard?: boolean;
  embedded?: boolean;
  onBack?: () => void;
  onRoleUpdated?: () => void;
}

export const RoleManagementView: React.FC<RoleManagementViewProps> = ({
  showHeaderCard = true,
  embedded = false,
  onBack,
  onRoleUpdated,
}) => {
  const { t, formatNumber } = useRoleTranslation();
  const { openDrawer, closeDrawer } = useRightSidebar();

  const {
    roles,
    loading,
    viewMode,
    filters,
    selectedIds,
    filteredRoles,
    metrics,
    hasActiveFilters,
    updateFilters,
    resetFilters,
    handleToggleViewMode,
    handleSelectRow,
    handleSelectAll,
    handleClearSelection,
    loadRoles,
  } = useRoleManagement();

  const handleRefreshAll = useCallback(() => {
    loadRoles();
    onRoleUpdated?.();
  }, [loadRoles, onRoleUpdated]);

  const {
    submitting,
    cloneRole,
    deleteRole,
    bulkDeleteRoles,
    setGoogleDefault,
    exportRolesCsv,
  } = useRoleActions(handleRefreshAll);

  const roleTypeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allTypes', 'All Role Types') },
      { value: 'SYSTEM', label: t('typeSystem', 'System Protected') },
      { value: 'CUSTOM', label: t('typeCustom', 'Custom Roles') },
    ],
    [t]
  );

  const assignmentOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allAssignments', 'All Roles') },
      { value: 'ASSIGNED', label: t('assignmentAssigned', 'With Assigned Users') },
      { value: 'EMPTY', label: t('assignmentEmpty', 'No Users Assigned') },
    ],
    [t]
  );

  // Local Modal States
  const [deleteConfirmRole, setDeleteConfirmRole] = useState<RoleRecord | null>(null);

  // Universal Drawer Registrations
  useDrawerRegistration(
    'role',
    (params) => {
      const mode = (params.get('mode') as 'add' | 'edit') || 'add';
      const roleId = params.get('id');
      const foundRole = roleId ? roles.find((r) => String(r.id) === String(roleId)) : null;
      const roleName = foundRole?.name || '';

      return {
        title:
          mode === 'edit'
            ? t('drawers.editTitle', `Edit Role: ${roleName}`, { name: roleName })
            : t('drawers.createTitle', 'Create Custom Role'),
        category: t('title', 'Role & Access Control'),
        size: 'sm',
        content: (
          <RoleDrawerForm
            key={roleId ? `role-${roleId}` : 'new-role'}
            role={foundRole}
            mode={mode}
            existingRoles={roles}
            onSaved={() => {
              handleRefreshAll();
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [roles, handleRefreshAll, closeDrawer, t]
  );

  useDrawerRegistration(
    'role-details',
    (params) => {
      const roleId = params.get('id');
      const foundRole = roleId ? roles.find((r) => String(r.id) === String(roleId)) : null;
      const roleName = foundRole?.name || 'Role';

      return {
        title: t('drawers.detailsTitle', `Role Permissions: ${roleName}`, { name: roleName }),
        category: t('title', 'Role & Access Control'),
        size: 'md',
        content: (
          <RoleDetailDrawer
            key={`role-details-${roleId}`}
            role={foundRole || ({} as RoleRecord)}
            onEdit={(r) => openDrawer('role', { mode: 'edit', id: String(r.id) })}
            onClone={(r) => cloneRole(r)}
            onClose={closeDrawer}
          />
        ),
      };
    },
    [roles, cloneRole, openDrawer, closeDrawer, t]
  );

  useDrawerRegistration(
    'role-permissions',
    (params) => {
      const roleId = params.get('id');
      const foundRole = roleId ? roles.find((r) => String(r.id) === String(roleId)) : null;
      const isSingleRole = Boolean(foundRole?.code);
      const roleName = foundRole?.name || foundRole?.code || '';

      return {
        title: isSingleRole
          ? `${t('permissionAndControl', 'Permission & Control')}: ${roleName}`
          : t('permissionAndControl', 'Permission & Control'),
        category: t('title', 'Role & Access Control'),
        size: 'xl',
        content: (
          <SectionControlView
            key={`role-permissions-${foundRole?.code || 'all'}`}
            embedded={true}
            isolatedMode={true}
            hideTabs={true}
            hideTargetSelector={isSingleRole}
            forcedScope="role"
            forcedRole={isSingleRole ? foundRole?.code || '' : undefined}
          />
        ),
      };
    },
    [roles, t]
  );

  const contentBody = (
    <>
      {/* 1. Page Header Overview & Actions */}
      {showHeaderCard && !embedded && (
        <PageHeader
          icon={KeyIcon}
          title={t('title', 'Role & Access Control')}
          badge={
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-sub border theme-border theme-text-secondary tracking-wide">
              {t('totalRolesBadge', `${formatNumber(roles.length)} Total Roles`, {
                count: formatNumber(roles.length),
              })}
            </span>
          }
          subtitle={t(
            'subtitle',
            'Create and organize institutional roles; configure permissions in Feature & Module Control'
          )}
          actions={
            <div className="flex items-center gap-2">
              {onBack && (
                <IconButton
                  icon={ArrowLeftIcon}
                  size="md"
                  variant="sub"
                  onClick={onBack}
                  title="Back"
                  ariaLabel="Back"
                />
              )}

              <button
                type="button"
                onClick={() => openDrawer('role', { mode: 'add' })}
                className="theme-bg-accent theme-accent-text px-4 py-2.5 rounded-xl font-bold text-xs shadow-sm hover:opacity-90 transition-all cursor-pointer flex items-center gap-2"
              >
                <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                <span>{t('createRole', 'Create Role')}</span>
              </button>
            </div>
          }
        />
      )}

      {/* 2. Aggregate Metrics Grid */}
      <RoleMetricsGrid metrics={metrics} />

      {/* 3. Filter & View Controls Toolbar (Search handled via top global search bar) */}
      <DataViewToolbar
        filterElement={
          <>
            <div className="w-full @[540px]:w-48">
              <CustomSelect
                label={t('roleType', 'Role Type')}
                value={filters.typeFilter}
                onChange={(val: any) =>
                  updateFilters({ typeFilter: val as RoleTypeFilter })
                }
                options={roleTypeOptions}
                placeholder={t('allTypes', 'All Role Types')}
                size="md"
              />
            </div>
            <div className="w-full @[540px]:w-48">
              <CustomSelect
                label={t('assignmentStatus', 'User Assignment')}
                value={filters.assignmentFilter}
                onChange={(val: any) =>
                  updateFilters({ assignmentFilter: val as RoleAssignmentFilter })
                }
                options={assignmentOptions}
                placeholder={t('allAssignments', 'All Roles')}
                size="md"
              />
            </div>
          </>
        }
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filteredCount={filteredRoles.length}
        totalCount={roles.length}
        itemLabel={t('rolesItemLabel', 'roles')}
        viewMode={viewMode}
        onViewModeChange={handleToggleViewMode}
        onRefresh={handleRefreshAll}
        loading={loading}
        actions={
          <ActionMenu
            align="right"
            items={[
              {
                label: t('permissionAndControl', 'Permission & Control'),
                icon: ShieldCheckIcon,
                onClick: () => openDrawer('role-permissions'),
              },
              {
                label: t('exportCsv', 'Export CSV'),
                icon: DownloadIcon,
                onClick: () => exportRolesCsv(filteredRoles),
              },
            ]}
          />
        }
      />

      {/* Selection Action Bar */}
      {selectedIds.length > 0 && (
        <SelectionActionBar
          fullWidth={true}
          bordered={false}
          selectedCount={selectedIds.length}
          totalCount={filteredRoles.length}
          selectedLabel={selectedIds.length === 1 ? t('roleSingular', 'role') : t('rolesItemLabel', 'roles')}
          onToggleSelectAll={() =>
            handleSelectAll(
              selectedIds.length >= filteredRoles.length
                ? []
                : filteredRoles.map((r) => r.id)
            )
          }
          onClearSelection={handleClearSelection}
          actions={[
            {
              id: 'export',
              label: t('exportSelected', 'Export Selected'),
              icon: DownloadIcon,
              onClick: () => {
                const selectedRoles = roles.filter((r) => selectedIds.includes(r.id));
                exportRolesCsv(selectedRoles);
              },
            },
            {
              id: 'delete',
              label: t('deleteSelected', 'Delete Selected'),
              icon: TrashIcon,
              variant: 'danger',
              loading: submitting,
              onClick: async () => {
                const selectedRoles = roles.filter((r) => selectedIds.includes(r.id));
                const ok = await bulkDeleteRoles(selectedRoles);
                if (ok) handleClearSelection();
              },
            },
          ]}
        />
      )}

      {/* 4. Main Data Container (Table / Grid) */}
      <div className="w-full">
        {viewMode === 'table' ? (
          <RoleTable
            roles={filteredRoles}
            loading={loading}
            selectedIds={selectedIds}
            onSelectRow={handleSelectRow}
            onSelectAll={handleSelectAll}
            searchQuery={filters.searchQuery}
            hasActiveFilters={hasActiveFilters}
            onViewDetails={(r) => openDrawer('role-details', { id: String(r.id) })}
            onManagePermissions={(r) => openDrawer('role-permissions', { id: String(r.id) })}
            onEditRole={(r) => openDrawer('role', { mode: 'edit', id: String(r.id) })}
            onCloneRole={(r) => cloneRole(r)}
            onDeleteRole={(r) => setDeleteConfirmRole(r)}
            onSetGoogleDefault={(r) => setGoogleDefault(r)}
            onResetFilters={resetFilters}
            onOpenCreateDrawer={() => openDrawer('role', { mode: 'add' })}
          />
        ) : (
          <RoleCardGrid
            roles={filteredRoles}
            loading={loading}
            selectedIds={selectedIds}
            onSelectRow={handleSelectRow}
            searchQuery={filters.searchQuery}
            hasActiveFilters={hasActiveFilters}
            onViewDetails={(r) => openDrawer('role-details', { id: String(r.id) })}
            onManagePermissions={(r) => openDrawer('role-permissions', { id: String(r.id) })}
            onEditRole={(r) => openDrawer('role', { mode: 'edit', id: String(r.id) })}
            onCloneRole={(r) => cloneRole(r)}
            onDeleteRole={(r) => setDeleteConfirmRole(r)}
            onSetGoogleDefault={(r) => setGoogleDefault(r)}
            onResetFilters={resetFilters}
            onOpenCreateDrawer={() => openDrawer('role', { mode: 'add' })}
          />
        )}
      </div>

      {/* 5. Data View Footer */}
      {!loading && roles.length > 0 && (
        <DataViewFooter
          filteredCount={filteredRoles.length}
          totalCount={roles.length}
          itemLabel="roles"
        />
      )}

      {/* 6. Delete Role Confirmation Modal */}
      {deleteConfirmRole && (
        <RoleDeleteModal
          isOpen={Boolean(deleteConfirmRole)}
          role={deleteConfirmRole}
          submitting={submitting}
          onClose={() => setDeleteConfirmRole(null)}
          onConfirm={async (r) => {
            const ok = await deleteRole(r);
            if (ok) {
              setDeleteConfirmRole(null);
            }
          }}
        />
      )}
    </>
  );

  if (embedded) {
    return <div className="@container space-y-4">{contentBody}</div>;
  }

  return (
    <PageContainer maxWidth="7xl" className="@container">
      {contentBody}
    </PageContainer>
  );
};

export default RoleManagementView;
