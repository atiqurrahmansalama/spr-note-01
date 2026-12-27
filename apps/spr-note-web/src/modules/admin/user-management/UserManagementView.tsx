import React, { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';

// Project UI Tokens & Components
import PageContainer from '../../../components/layout/PageContainer';
import PageHeader from '../../../components/ui/PageHeader';
import DataViewToolbar from '../../../components/ui/DataViewToolbar';
import Pagination from '../../../components/ui/Pagination';
import CustomSelect from '../../../components/ui/CustomSelect';
import SelectionActionBar from '../../../components/ui/SelectionActionBar';
import ActionMenu from '../../../components/ui/ActionMenu';
import Modal from '../../../components/ui/Modal';
import TabSwitcher from '../../../components/ui/TabSwitcher';
import { RoleSelect } from '../../../components/selectors';
import {
  UsersIcon,
  PlusIcon,
  AlertTriangleIcon,
  QrCodeIcon,
  CheckCircleIcon,
  BanIcon,
  DownloadIcon,
  TrashIcon,
  ShieldCheckIcon,
} from '../../../components/ui/Icons';

// Submodule Hooks & Components
import { useUserManagement, useUserActions, useUserTranslation, useRoleInvites } from './hooks';
import {
  UserMetricsGrid,
  UserTable,
  UserCardGrid,
  UserDrawerForm,
  UserResetPasswordDrawerForm,
  UserDetailDrawer,
  UserSessionsModal,
  RoleInviteMetricsGrid,
  RoleInviteTable,
  RoleInviteCardGrid,
  RoleInviteQRModal,
  RoleInviteDeleteModal,
  AddInviteUserDrawer,
} from './components';
import { RoleDrawerForm } from '../role-management/components';
import { SectionControlView } from '../section-control';
import {
  UserRecord,
  UserStatusFilter,
  UserAuthProviderFilter,
  UserScopeFilter,
  RoleInviteRecord,
  RoleInviteStatusFilter,
} from './types';

export interface UserManagementViewProps {
  embedded?: boolean;
  forcedTab?: 'users' | 'invites';
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  embedded = false,
  forcedTab,
}) => {
  const { t, formatNumber } = useUserTranslation();
  const { openDrawer, closeDrawer } = useRightSidebar();

  // Tab State Synchronized with URL Search Params
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = forcedTab || searchParams.get('tab') || 'users';

  const handleTabChange = (tabId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tabId === 'users') {
        next.delete('tab');
      } else {
        next.set('tab', tabId);
      }
      return next;
    });
  };

  // 1. Users Workspace Hook
  const {
    users,
    roles,
    loading: usersLoading,
    isSuperAdmin,
    viewMode: userViewMode,
    filters: userFilters,
    selectedIds,
    filteredUsers,
    paginatedUsers,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
    metrics: userMetrics,
    hasActiveFilters: userHasActiveFilters,
    updateFilters: updateUserFilters,
    resetFilters: resetUserFilters,
    handleToggleViewMode: handleToggleUserViewMode,
    handleSelectRow,
    handleSelectAll,
    handleClearSelection,
    loadUsersAndRoles,
  } = useUserManagement();

  const {
    submitting: userSubmitting,
    toggleUserStatus,
    deactivateUser,
    revokeAllSessions,
    fetchUserSessions,
    performBulkAction,
    exportUsersCsv,
  } = useUserActions(loadUsersAndRoles);

  // 2. User Invites Workspace Hook
  const {
    invites,
    loading: invitesLoading,
    submitting: inviteSubmitting,
    viewMode: inviteViewMode,
    filters: inviteFilters,
    selectedIds: selectedInviteIds,
    filteredInvites,
    metrics: inviteMetrics,
    hasActiveFilters: inviteHasActiveFilters,
    updateFilters: updateInviteFilters,
    resetFilters: resetInviteFilters,
    handleToggleViewMode: handleToggleInviteViewMode,
    handleSelectRow: handleSelectInviteRow,
    handleSelectAll: handleSelectAllInvites,
    handleClearSelection: handleClearInviteSelection,
    loadInvites,
    copyInviteLink,
    revokeInvite,
    bulkRevokeInvites,
    deleteInvite,
    bulkDeleteInvites,
    exportInvitesCsv,
  } = useRoleInvites();

  // Modal States
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserRecord | null>(null);
  const [sessionModalUser, setSessionModalUser] = useState<UserRecord | null>(null);
  const [qrModalInvite, setQrModalInvite] = useState<RoleInviteRecord | null>(null);
  const [deleteConfirmInvite, setDeleteConfirmInvite] = useState<RoleInviteRecord | null>(null);
  const [invitePage, setInvitePage] = useState<number>(1);
  const [invitePageSize, setInvitePageSize] = useState<number>(10);

  const paginatedInvites = useMemo(() => {
    const start = (invitePage - 1) * invitePageSize;
    return filteredInvites.slice(start, start + invitePageSize);
  }, [filteredInvites, invitePage, invitePageSize]);

  // Filter Dropdown Options
  const userStatusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      { value: 'ACTIVE', label: t('statusActive', 'Active Only') },
      { value: 'INACTIVE', label: t('statusInactive', 'Inactive Only') },
    ],
    [t]
  );

  const providerOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allProviders', 'All Auth Providers') },
      { value: 'GOOGLE', label: t('providerGoogle', 'Google') },
      { value: 'ID', label: t('providerId', 'ID & Password') },
      { value: 'PHONE', label: t('providerPhone', 'Phone & Password') },
      { value: 'EMAIL', label: t('providerEmail', 'Email & Password') },
    ],
    [t]
  );

  const scopeOptions = useMemo(
    () => [
      { value: 'ALL', label: t('scopeAll', 'All Platform Users') },
      { value: 'CURRENT', label: t('scopeCurrentAcademy', 'Current Academy') },
      { value: 'UNASSIGNED', label: t('scopeUnassigned', 'General Google / Unassigned') },
    ],
    [t]
  );

  const inviteStatusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('invites.allStatuses', 'All Statuses') },
      { value: 'ACTIVE', label: t('invites.statusActive', 'Active & Valid') },
      { value: 'REVOKED', label: t('invites.statusRevoked', 'Revoked') },
      { value: 'EXPIRED', label: t('invites.statusExpired', 'Expired') },
    ],
    [t]
  );

  // Tabs Configuration
  const tabs = useMemo(
    () => [
      {
        id: 'users',
        label: t('tabs.users', 'Users & Permissions'),
        icon: UsersIcon,
        badge: formatNumber(users.length),
      },
      {
        id: 'invites',
        label: t('tabs.invites', 'User Invites & QR Tokens'),
        icon: QrCodeIcon,
        badge: formatNumber(inviteMetrics.totalInvites),
      },
    ],
    [t, formatNumber, users.length, inviteMetrics.totalInvites]
  );

  // Universal Drawer Registrations
  useDrawerRegistration(
    'user',
    (params) => {
      const mode = (params.get('mode') as 'add' | 'edit') || 'add';
      const userId = params.get('id');
      const foundUser = userId ? users.find((u) => String(u.id) === String(userId)) : null;
      const userName = foundUser?.first_name || 'Account';

      return {
        title:
          mode === 'edit'
            ? t('drawers.editUserTitle', `Edit User: ${userName}`, { name: userName })
            : t('drawers.addInviteTitle', 'Add / Invite User'),
        category: t('title', 'User Management'),
        size: 'md',
        content:
          mode === 'edit' ? (
            <UserDrawerForm
              key={`user-form-${userId || 'new'}-edit`}
              user={foundUser}
              mode="edit"
              onSaved={() => {
                loadUsersAndRoles();
                closeDrawer();
              }}
              onCancel={closeDrawer}
            />
          ) : (
            <AddInviteUserDrawer
              key="add-invite-direct"
              roles={roles}
              initialMode="direct"
              onUserSaved={() => {
                loadUsersAndRoles();
                closeDrawer();
              }}
              onInviteSaved={() => {
                loadInvites();
                closeDrawer();
              }}
              onCancel={closeDrawer}
            />
          ),
      };
    },
    [users, roles, loadUsersAndRoles, loadInvites, closeDrawer, t]
  );

  useDrawerRegistration(
    'user-password',
    (params) => {
      const userId = params.get('id');
      const foundUser = userId ? users.find((u) => String(u.id) === String(userId)) : null;
      const userName = foundUser?.first_name || 'User';

      return {
        title: t('drawers.resetPasswordTitle', `Reset Password: ${userName}`, { name: userName }),
        category: 'Security & Authentication',
        size: 'sm',
        content: (
          <UserResetPasswordDrawerForm
            key={`user-pwd-${userId}`}
            user={foundUser}
            onResetSuccess={() => loadUsersAndRoles()}
            onSaved={closeDrawer}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [users, loadUsersAndRoles, closeDrawer, t]
  );

  useDrawerRegistration(
    'user-details',
    (params) => {
      const userId = params.get('id');
      const foundUser = userId ? users.find((u) => String(u.id) === String(userId)) : null;
      const userName = foundUser?.first_name || 'User';

      return {
        title: t('drawers.userDetailsTitle', `User Profile: ${userName}`, { name: userName }),
        category: t('title', 'User Management'),
        size: 'md',
        content: (
          <UserDetailDrawer
            key={`user-details-${userId}`}
            user={foundUser}
            roles={roles}
            onEdit={(u) => openDrawer('user', { mode: 'edit', id: String(u.id) })}
            onManagePermissions={(u) => openDrawer('user-permissions', { id: String(u.id) })}
            onResetPassword={(u) => openDrawer('user-password', { id: String(u.id) })}
            onViewSessions={(u) => setSessionModalUser(u)}
            onRevokeSessions={(u) => revokeAllSessions(u.id)}
            onClose={closeDrawer}
          />
        ),
      };
    },
    [users, roles, revokeAllSessions, openDrawer, closeDrawer, t]
  );

  useDrawerRegistration(
    'role',
    (params) => {
      const mode = (params.get('mode') as 'add' | 'edit') || 'add';
      const roleId = params.get('id');
      const foundRole = roleId ? (roles as any[]).find((r) => String(r.id) === String(roleId)) : null;
      const roleName = foundRole?.name || '';

      return {
        title:
          mode === 'edit'
            ? t('drawers.editRoleTitle', `Edit Role: ${roleName}`, { name: roleName })
            : t('drawers.createRoleTitle', 'Create Custom Role'),
        category: t('title', 'User Management'),
        size: 'sm',
        content: (
          <RoleDrawerForm
            key={roleId ? `role-${roleId}` : 'new-role'}
            role={foundRole}
            mode={mode}
            existingRoles={roles as any[]}
            onSaved={() => {
              loadUsersAndRoles();
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [roles, loadUsersAndRoles, closeDrawer, t]
  );

  useDrawerRegistration(
    'user-permissions',
    (params) => {
      const userId = params.get('id');
      const foundUser = userId ? users.find((u) => String(u.id) === String(userId)) : null;
      const isSingleUser = Boolean(userId && foundUser);
      const userName =
        `${foundUser?.first_name || ''} ${foundUser?.last_name || ''}`.trim() ||
        foundUser?.name ||
        foundUser?.email ||
        '';

      return {
        title: isSingleUser
          ? `${t('permissionAndControl', 'Permission & Control')}: ${userName}`
          : t('permissionAndControl', 'Permission & Control'),
        category: t('title', 'User Management'),
        size: 'xl',
        content: (
          <SectionControlView
            key={`user-permissions-${isSingleUser ? userId : 'all'}`}
            embedded={true}
            isolatedMode={true}
            hideTabs={true}
            hideTargetSelector={isSingleUser}
            forcedScope="user"
            forcedUser={isSingleUser ? userId || '' : undefined}
          />
        ),
      };
    },
    [users, t]
  );

  useDrawerRegistration(
    'invite',
    () => ({
      title: t('drawers.addInviteTitle', 'Add / Invite User'),
      category: t('invites.drawerCategory', 'Access & Users'),
      size: 'md',
      content: (
        <AddInviteUserDrawer
          key="add-invite-token"
          roles={roles}
          initialMode="invite"
          onUserSaved={() => {
            loadUsersAndRoles();
            closeDrawer();
          }}
          onInviteSaved={() => {
            loadInvites();
            closeDrawer();
          }}
          onCancel={closeDrawer}
        />
      ),
    }),
    [roles, loadUsersAndRoles, loadInvites, closeDrawer, t]
  );

  const innerContent = (
    <>
      {!embedded && (
        <>
          {/* 1. Page Header Overview & Actions */}
          <PageHeader
            icon={UsersIcon}
            title={t('title', 'User Management')}
            subtitle={t(
              'subtitle',
              'Manage user accounts, authority roles, authentication credentials, and institutions'
            )}
          />

          {/* 2. Unified TabSwitcher Navigation with Right-Aligned Action */}
          <TabSwitcher
            tabs={tabs}
            activeTab={activeTab}
            onChange={handleTabChange}
            rightContent={
              <button
                type="button"
                onClick={() => openDrawer(activeTab === 'invites' ? 'invite' : 'user', { mode: 'add' })}
                className="px-3.5 py-1.5 rounded-xl font-bold text-xs theme-bg-accent theme-accent-text hover:opacity-95 transition flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0 border-0"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>{t('addInviteUser', 'Add / Invite User')}</span>
              </button>
            }
          />
        </>
      )}

      {/* 3. Conditional Tab Views */}
      {activeTab === 'users' ? (
        <>
          {/* Top Statistics Metrics Grid */}
          <UserMetricsGrid metrics={userMetrics} />

          {/* Reusable Multi-Filters Toolbar (Search connected to top global search bar) */}
          <DataViewToolbar
            stackedSwitcher={true}
            filterGridClassName={
              isSuperAdmin
                ? 'grid-cols-1 @[520px]:grid-cols-2 @[920px]:grid-cols-4'
                : 'grid-cols-1 @[520px]:grid-cols-3'
            }
            filterElement={
              <>
                {/* Scope Filter (Super Admin Global & General Google Visibility) */}
                {isSuperAdmin && (
                  <CustomSelect
                    label={t('accountScope', 'Account Scope')}
                    value={userFilters.scope}
                    onChange={(val: any) => updateUserFilters({ scope: val as UserScopeFilter })}
                    options={scopeOptions}
                    placeholder={t('scopeAll', 'All Platform Users')}
                    size="md"
                  />
                )}

                {/* Role Filter */}
                <RoleSelect
                  value={userFilters.role === 'ALL' ? '' : userFilters.role}
                  onChange={(val: any) => updateUserFilters({ role: val || 'ALL' })}
                  roles={roles}
                  valueKey="code"
                  allowAll={true}
                  allLabel={t('allRoles', 'All Roles')}
                  placeholder={t('allRoles', 'All Roles')}
                  label={t('role', 'Role')}
                  size="md"
                  searchable={false}
                  compactMode={false}
                />

                {/* Status Filter */}
                <CustomSelect
                  label={t('status', 'Status')}
                  value={userFilters.status}
                  onChange={(val: any) => updateUserFilters({ status: val as UserStatusFilter })}
                  options={userStatusOptions}
                  placeholder={t('allStatuses', 'All Statuses')}
                  size="md"
                />

                {/* Auth Provider Filter */}
                <CustomSelect
                  label={t('authProvider', 'Auth Provider')}
                  value={userFilters.provider}
                  onChange={(val: any) => updateUserFilters({ provider: val as UserAuthProviderFilter })}
                  options={providerOptions}
                  placeholder={t('allProviders', 'All Providers')}
                  size="md"
                />
              </>
            }
            viewMode={userViewMode}
            onToggleViewMode={handleToggleUserViewMode}
            onRefresh={loadUsersAndRoles}
            loading={usersLoading}
            filteredCount={filteredUsers.length}
            totalCount={users.length}
            itemLabel={t('usersItemLabel', 'users')}
            hasActiveFilters={userHasActiveFilters}
            onResetFilters={resetUserFilters}
            actions={
              <ActionMenu
                align="right"
                items={[
                  {
                    label: t('permissionAndControl', 'Permission & Control'),
                    icon: ShieldCheckIcon,
                    onClick: () => openDrawer('user-permissions'),
                  },
                  {
                    label: t('exportCsv', 'Export CSV'),
                    icon: DownloadIcon,
                    onClick: () => exportUsersCsv(filteredUsers),
                  },
                ]}
              />
            }
          />

          {/* Enterprise Selection Action Bar */}
          {selectedIds.length > 0 && (
            <SelectionActionBar
              fullWidth={true}
              bordered={false}
              selectedCount={selectedIds.length}
              totalCount={paginatedUsers.length}
              selectedLabel={
                selectedIds.length === 1
                  ? t('userSingular', 'user')
                  : t('usersItemLabel', 'users')
              }
              onToggleSelectAll={() =>
                handleSelectAll(
                  selectedIds.length >= paginatedUsers.length
                    ? []
                    : paginatedUsers.map((u) => u.id)
                )
              }
              onClearSelection={handleClearSelection}
              actions={[
                {
                  id: 'activate',
                  label: t('bulkActions.bulkActivate', 'Activate Selected'),
                  icon: CheckCircleIcon,
                  loading: userSubmitting,
                  onClick: () => performBulkAction('activate', selectedIds),
                },
                {
                  id: 'deactivate',
                  label: t('bulkActions.bulkDeactivate', 'Deactivate Selected'),
                  icon: BanIcon,
                  variant: 'danger',
                  loading: userSubmitting,
                  onClick: () => performBulkAction('deactivate', selectedIds),
                },
                {
                  id: 'export',
                  label: t('bulkActions.exportSelected', 'Export Selected'),
                  icon: DownloadIcon,
                  onClick: () => {
                    const selectedUsers = users.filter((u) => selectedIds.includes(u.id));
                    exportUsersCsv(selectedUsers);
                  },
                },
              ]}
            />
          )}

          {/* Users Display: DataTable or DataCardGrid */}
          <div className="space-y-4">
            {userViewMode === 'grid' ? (
              <UserCardGrid
                users={paginatedUsers}
                roles={roles}
                loading={usersLoading}
                selectedIds={selectedIds}
                onSelectRow={handleSelectRow}
                onViewDetails={(u) => openDrawer('user-details', { id: String(u.id) })}
                onManagePermissions={(u) => openDrawer('user-permissions', { id: String(u.id) })}
                onEditUser={(u) => openDrawer('user', { mode: 'edit', id: String(u.id) })}
                onResetPassword={(u) => openDrawer('user-password', { id: String(u.id) })}
                onViewSessions={(u) => setSessionModalUser(u)}
                onRevokeSessions={(u) => revokeAllSessions(u.id)}
                onConfirmDeactivate={(u) => setDeleteConfirmUser(u)}
                onToggleStatus={(u) => toggleUserStatus(u)}
                searchQuery={userFilters.search}
                hasActiveFilters={userHasActiveFilters}
              />
            ) : (
              <UserTable
                users={paginatedUsers}
                roles={roles}
                loading={usersLoading}
                selectedIds={selectedIds}
                onSelectRow={handleSelectRow}
                onSelectAll={handleSelectAll}
                onViewDetails={(u) => openDrawer('user-details', { id: String(u.id) })}
                onManagePermissions={(u) => openDrawer('user-permissions', { id: String(u.id) })}
                onEditUser={(u) => openDrawer('user', { mode: 'edit', id: String(u.id) })}
                onResetPassword={(u) => openDrawer('user-password', { id: String(u.id) })}
                onViewSessions={(u) => setSessionModalUser(u)}
                onRevokeSessions={(u) => revokeAllSessions(u.id)}
                onConfirmDeactivate={(u) => setDeleteConfirmUser(u)}
                onToggleStatus={(u) => toggleUserStatus(u)}
                searchQuery={userFilters.search}
                hasActiveFilters={userHasActiveFilters}
                showInstitutionScope={isSuperAdmin && userFilters.scope !== 'CURRENT'}
              />
            )}

            {/* Reusable Enterprise Pagination */}
            {!usersLoading && filteredUsers.length > 0 && (
              <Pagination
                currentPage={currentPage}
                totalItems={filteredUsers.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                  setCurrentPage(1);
                }}
                pageSizeOptions={[10, 25, 50, 100]}
                itemLabel={t('usersItemLabel', 'users')}
                className="mt-4"
              />
            )}
          </div>
        </>
      ) : (
        <>
          {/* Invites Metrics Grid */}
          <RoleInviteMetricsGrid metrics={inviteMetrics} />

          {/* Invites Multi-Filters Toolbar (Search connected to top global search bar) */}
          <DataViewToolbar
            stackedSwitcher={true}
            filterGridClassName="grid-cols-1 @[480px]:grid-cols-2"
            filterElement={
              <>
                {/* Role Filter */}
                <div className="col-span-1 min-w-0">
                  <RoleSelect
                    value={inviteFilters.role === 'ALL' ? '' : inviteFilters.role}
                    onChange={(val: any) => updateInviteFilters({ role: val || 'ALL' })}
                    roles={roles}
                    valueKey="code"
                    allowAll={true}
                    allLabel={t('allRoles', 'All Roles')}
                    placeholder={t('allRoles', 'All Roles')}
                    label={t('role', 'Role')}
                    size="md"
                    searchable={false}
                    compactMode={false}
                  />
                </div>

                {/* Status Filter */}
                <div className="col-span-1 min-w-0">
                  <CustomSelect
                    label={t('status', 'Status')}
                    value={inviteFilters.status}
                    onChange={(val: any) =>
                      updateInviteFilters({ status: val as RoleInviteStatusFilter })
                    }
                    options={inviteStatusOptions}
                    placeholder={t('allStatuses', 'All Statuses')}
                    size="md"
                  />
                </div>
              </>
            }
            viewMode={inviteViewMode}
            onToggleViewMode={handleToggleInviteViewMode}
            onRefresh={loadInvites}
            loading={invitesLoading}
            filteredCount={filteredInvites.length}
            totalCount={invites.length}
            itemLabel={t('invitesItemLabel', 'invites')}
            hasActiveFilters={inviteHasActiveFilters}
            onResetFilters={resetInviteFilters}
            actions={
              <ActionMenu
                align="right"
                items={[
                  {
                    label: t('exportCsv', 'Export CSV'),
                    icon: DownloadIcon,
                    onClick: () => exportInvitesCsv(filteredInvites),
                  },
                ]}
              />
            }
          />

          {/* Selection Action Bar for User Invites */}
          {selectedInviteIds.length > 0 && (
            <SelectionActionBar
              fullWidth={true}
              bordered={false}
              selectedCount={selectedInviteIds.length}
              totalCount={paginatedInvites.length}
              selectedLabel={
                selectedInviteIds.length === 1
                  ? t('inviteSingular', 'invite')
                  : t('invitesItemLabel', 'invites')
              }
              onToggleSelectAll={() =>
                handleSelectAllInvites(
                  selectedInviteIds.length >= paginatedInvites.length
                    ? []
                    : paginatedInvites.map((inv) => inv.id)
                )
              }
              onClearSelection={handleClearInviteSelection}
              actions={[
                {
                  id: 'export',
                  label: t('bulkActions.exportSelected', 'Export Selected'),
                  icon: DownloadIcon,
                  onClick: () => {
                    const selected = invites.filter((inv) => selectedInviteIds.includes(inv.id));
                    exportInvitesCsv(selected);
                  },
                },
                {
                  id: 'revoke',
                  label: t('invites.revokeSelected', 'Revoke Selected'),
                  icon: BanIcon,
                  variant: 'sub',
                  loading: inviteSubmitting,
                  onClick: async () => {
                    const ok = await bulkRevokeInvites(selectedInviteIds);
                    if (ok) handleClearInviteSelection();
                  },
                },
                {
                  id: 'delete',
                  label: t('invites.deleteSelected', 'Delete Selected'),
                  icon: TrashIcon,
                  variant: 'danger',
                  loading: inviteSubmitting,
                  onClick: async () => {
                    const ok = await bulkDeleteInvites(selectedInviteIds);
                    if (ok) handleClearInviteSelection();
                  },
                },
              ]}
            />
          )}

          {/* Invites Display: DataTable or DataCardGrid */}
          <div className="space-y-4">
            {inviteViewMode === 'grid' ? (
              <RoleInviteCardGrid
                invites={paginatedInvites}
                loading={invitesLoading}
                selectedIds={selectedInviteIds}
                onSelectRow={handleSelectInviteRow}
                onViewQR={(inv) => setQrModalInvite(inv)}
                onCopyLink={copyInviteLink}
                onRevoke={revokeInvite}
                onDelete={(inv) => setDeleteConfirmInvite(inv)}
                onResetFilters={resetInviteFilters}
                onOpenCreateDrawer={() => openDrawer('invite')}
              />
            ) : (
              <RoleInviteTable
                invites={paginatedInvites}
                loading={invitesLoading}
                selectedIds={selectedInviteIds}
                onSelectRow={handleSelectInviteRow}
                onSelectAll={handleSelectAllInvites}
                onViewQR={(inv) => setQrModalInvite(inv)}
                onCopyLink={copyInviteLink}
                onRevoke={revokeInvite}
                onDelete={(inv) => setDeleteConfirmInvite(inv)}
                onResetFilters={resetInviteFilters}
                onOpenCreateDrawer={() => openDrawer('invite')}
              />
            )}

            {/* Invites Pagination Footer */}
            {!invitesLoading && filteredInvites.length > 0 && (
              <Pagination
                currentPage={invitePage}
                totalItems={filteredInvites.length}
                pageSize={invitePageSize}
                onPageChange={setInvitePage}
                onPageSizeChange={(newSize) => {
                  setInvitePageSize(newSize);
                  setInvitePage(1);
                }}
                pageSizeOptions={[10, 25, 50]}
                itemLabel={t('invitesItemLabel', 'invites')}
                className="mt-4"
              />
            )}
          </div>
        </>
      )}

      {/* Security Sessions Modal */}
      <UserSessionsModal
        user={sessionModalUser}
        isOpen={Boolean(sessionModalUser)}
        onClose={() => setSessionModalUser(null)}
        onRevokeSessions={revokeAllSessions}
        fetchSessions={fetchUserSessions}
      />

      {/* Account Deactivation Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteConfirmUser)}
        onClose={() => setDeleteConfirmUser(null)}
        title={t('deactivateModal.title', 'Deactivate Account')}
        icon={AlertTriangleIcon}
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteConfirmUser(null)}
              disabled={userSubmitting}
              className="px-4 py-2 rounded-xl theme-bg-sub border-0 hover:theme-bg-elevated text-xs font-bold theme-text-secondary hover:theme-text-primary transition cursor-pointer"
            >
              {t('deactivateModal.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={userSubmitting}
              onClick={async () => {
                if (deleteConfirmUser) {
                  const ok = await deactivateUser(deleteConfirmUser);
                  if (ok) setDeleteConfirmUser(null);
                }
              }}
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {userSubmitting
                ? t('deactivateModal.deactivating', 'Deactivating...')
                : t('deactivateModal.confirmButton', 'Confirm Deactivation')}
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-left">
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border-0 text-xs text-rose-500 dark:text-rose-300 space-y-1 leading-relaxed">
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangleIcon className="w-4 h-4 shrink-0 theme-text-rose" />
              <span>{t('deactivateModal.warningTitle', 'Warning: Deactivating Account Access')}</span>
            </p>
            <p className="text-[11px] opacity-90">
              {t(
                'deactivateModal.warningMessage',
                'Are you sure you want to deactivate the user account? They will lose access to system login and active sessions immediately.',
                { name: deleteConfirmUser?.first_name || deleteConfirmUser?.email || 'User' }
              )}
            </p>
          </div>
        </div>
      </Modal>

      {/* Role Invite QR Code Preview Modal */}
      <RoleInviteQRModal
        invite={qrModalInvite}
        isOpen={Boolean(qrModalInvite)}
        onClose={() => setQrModalInvite(null)}
      />

      {/* Role Invite Deletion Confirmation Modal */}
      <RoleInviteDeleteModal
        invite={deleteConfirmInvite}
        isOpen={Boolean(deleteConfirmInvite)}
        submitting={inviteSubmitting}
        onConfirm={async (inv) => {
          const ok = await deleteInvite(inv);
          if (ok) setDeleteConfirmInvite(null);
        }}
        onClose={() => setDeleteConfirmInvite(null)}
      />
    </>
  );

  if (embedded) {
    return <div className="@container space-y-4">{innerContent}</div>;
  }

  return (
    <PageContainer maxWidth="7xl" className="@container">
      {innerContent}
    </PageContainer>
  );
};

export default UserManagementView;
