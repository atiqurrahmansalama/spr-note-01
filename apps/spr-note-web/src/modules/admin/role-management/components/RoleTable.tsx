import React from 'react';
import DataTable, { Column } from '../../../../components/ui/DataTable';
import ActionMenu, { ActionMenuItem } from '../../../../components/ui/ActionMenu';
import {
  KeyIcon,
  EditIcon,
  TrashIcon,
  CopyIcon,
  EyeIcon,
  ShieldCheckIcon,
} from '../../../../components/ui/Icons';
import { useRoleTranslation } from '../hooks/useRoleTranslation';
import { RoleRecord } from '../types';

export interface RoleTableProps {
  roles: RoleRecord[];
  loading?: boolean;
  selectedIds?: (number | string)[];
  onSelectRow?: (id: number | string) => void;
  onSelectAll?: (selectedList: (number | string)[] | boolean) => void;
  searchQuery?: string;
  hasActiveFilters?: boolean;
  onViewDetails: (role: RoleRecord) => void;
  onManagePermissions?: (role: RoleRecord) => void;
  onEditRole: (role: RoleRecord) => void;
  onCloneRole: (role: RoleRecord) => void;
  onDeleteRole: (role: RoleRecord) => void;
  onSetGoogleDefault: (role: RoleRecord) => void;
  onResetFilters?: () => void;
  onOpenCreateDrawer?: () => void;
}

export const RoleTable: React.FC<RoleTableProps> = ({
  roles,
  loading = false,
  selectedIds = [],
  onSelectRow,
  onSelectAll,
  searchQuery = '',
  hasActiveFilters = false,
  onViewDetails,
  onManagePermissions,
  onEditRole,
  onCloneRole,
  onDeleteRole,
  onSetGoogleDefault,
  onResetFilters,
  onOpenCreateDrawer,
}) => {
  const { t, formatNumber } = useRoleTranslation();

  const getActionMenuItems = (role: RoleRecord): ActionMenuItem[] => {
    const isProtected = role.code === 'SUPER_ADMIN';

    const items: ActionMenuItem[] = [
      {
        label: t('viewDetails', 'View Permissions'),
        icon: EyeIcon,
        onClick: () => onViewDetails(role),
      },
      ...(onManagePermissions && !isProtected
        ? [
            {
              label: t('permissionAndControl', 'Permission & Control'),
              icon: ShieldCheckIcon,
              onClick: () => onManagePermissions(role),
            },
          ]
        : []),
      {
        label: t('editRole', 'Edit Role'),
        icon: EditIcon,
        onClick: () => onEditRole(role),
      },
      {
        label: t('cloneRole', 'Clone Role'),
        icon: CopyIcon,
        onClick: () => onCloneRole(role),
      },
    ];

    if (!isProtected) {
      items.push({ divider: true });
      items.push({
        label: t('deleteRole', 'Delete Role'),
        icon: TrashIcon,
        danger: true,
        onClick: () => onDeleteRole(role),
      });
    }

    return items;
  };

  const columns: Column<RoleRecord>[] = [
    {
      key: 'name',
      header: t('roleName', 'Role Name'),
      headerClassName: 'min-w-[240px]',
      render: (role) => {
        return (
          <div className="space-y-0.5 text-left">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onViewDetails(role)}
                className="font-bold theme-text-primary text-sm hover:theme-accent transition-colors block text-left cursor-pointer"
              >
                {role.name}
              </button>
            </div>
            {role.description ? (
              <p className="text-xs theme-text-secondary truncate max-w-md font-sans">
                {role.description}
              </p>
            ) : (
              <p className="text-xs theme-text-secondary/60 italic font-sans">—</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'user_count',
      header: t('assignedUsers', 'Users'),
      headerClassName: 'min-w-[100px] text-center',
      render: (role) => (
        <div className="text-center font-mono text-xs font-semibold theme-text-primary">
          {formatNumber(role.user_count || 0)}
        </div>
      ),
    },
    {
      key: 'actions',
      header: t('actions', 'Actions'),
      headerClassName: 'w-[80px] text-right',
      render: (role) => (
        <div className="flex items-center justify-end">
          <ActionMenu items={getActionMenuItems(role)} align="right" />
        </div>
      ),
    },
  ];

  return (
    <DataTable
      data={roles}
      columns={columns}
      isLoading={loading}
      selectable={Boolean(onSelectRow)}
      selectedIds={selectedIds}
      onSelectRow={onSelectRow}
      onSelectAll={onSelectAll}
      idField="id"
      loadingMessage="Loading roles list..."
      emptyIcon={KeyIcon}
      emptyTitle={t('empty.title', 'No Roles Found')}
      emptySubMessage={
        hasActiveFilters || searchQuery
          ? t('empty.filteredMessage', 'No roles match your search or filter criteria. Try adjusting your filters.')
          : t('empty.defaultMessage', 'No custom roles defined. Create custom authority roles to manage permissions across your academy.')
      }
    />
  );
};

export default RoleTable;
