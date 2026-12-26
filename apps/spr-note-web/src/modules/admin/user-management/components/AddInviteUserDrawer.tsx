import React, { useState } from 'react';
import SegmentedSwitch from '../../../../components/ui/SegmentedSwitch';
import { UserIcon, QrCodeIcon } from '../../../../components/ui/Icons';
import { useUserTranslation } from '../hooks/useUserTranslation';
import { UserDrawerForm } from './UserDrawerForm';
import { RoleInviteDrawerForm } from './invites/RoleInviteDrawerForm';
import { UserRole } from '../types';

export type AddInviteMode = 'direct' | 'invite';

export interface AddInviteUserDrawerProps {
  roles: UserRole[];
  initialMode?: AddInviteMode;
  onUserSaved?: () => void;
  onInviteSaved?: () => void;
  onCancel?: () => void;
}

/**
 * Merged enterprise drawer uniting Direct Account creation and
 * Time-Bound Invite Link / QR generation behind a single SegmentedSwitch.
 */
export const AddInviteUserDrawer: React.FC<AddInviteUserDrawerProps> = ({
  roles,
  initialMode = 'direct',
  onUserSaved,
  onInviteSaved,
  onCancel,
}) => {
  const { t } = useUserTranslation();
  const [activeMode, setActiveMode] = useState<AddInviteMode>(initialMode);

  return (
    <div className="@container space-y-4 pt-1">
      <SegmentedSwitch<AddInviteMode>
        fullWidth={true}
        size="sm"
        value={activeMode}
        onChange={setActiveMode}
        ariaLabel={t('drawers.addInviteTitle', 'Add or Invite User')}
        options={[
          {
            value: 'direct',
            label: t('drawers.directAccountTab', 'Direct Account'),
            icon: UserIcon,
          },
          {
            value: 'invite',
            label: t('drawers.inviteLinkTab', 'Invite Link / QR'),
            icon: QrCodeIcon,
          },
        ]}
      />

      {activeMode === 'direct' ? (
        <UserDrawerForm
          key="merged-direct-user-form"
          mode="add"
          onSaved={onUserSaved}
          onCancel={onCancel}
        />
      ) : (
        <RoleInviteDrawerForm
          key="merged-invite-token-form"
          roles={roles}
          onSaved={onInviteSaved}
          onCancel={onCancel}
        />
      )}
    </div>
  );
};

export default AddInviteUserDrawer;
