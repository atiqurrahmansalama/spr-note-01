import React from 'react';
import { DrawerContainer } from '../../../../components/layout';
import { PasswordResetPanel } from '../../../../components/common/password-reset';
import { UserRecord } from '../types';

export interface UserResetPasswordDrawerFormProps {
  user: UserRecord | null;
  onSaved?: () => void;
  onResetSuccess?: () => void;
  onCancel?: () => void;
}

export const UserResetPasswordDrawerForm: React.FC<UserResetPasswordDrawerFormProps> = ({
  user,
  onSaved,
  onResetSuccess,
  onCancel,
}) => {
  const displayName =
    `${user?.first_name || ''} ${user?.last_name || ''}`.trim() ||
    user?.name ||
    user?.email ||
    user?.phone_number ||
    'User';

  return (
    <DrawerContainer padding="none" spacing="normal">
      <PasswordResetPanel
        target={
          user?.id
            ? {
                id: user.id,
                name: displayName,
                code: user.phone_number || user.email || String(user.id),
                loginId: user.phone_number || user.email || String(user.id),
                email: user.email,
                phone: user.phone_number,
                roleLabel:
                  (typeof user.role === 'object' ? user.role?.name : user.role_info?.name) ||
                  user.user_type ||
                  '',
                endpoint: `/api/v1/users/${user.id}/reset-password/`,
              }
            : null
        }
        variant="drawer"
        defaultMode="manual"
        onResetSuccess={() => onResetSuccess?.()}
        onDone={() => {
          onSaved?.();
          onCancel?.();
        }}
        onCancel={onCancel}
      />
    </DrawerContainer>
  );
};

export default UserResetPasswordDrawerForm;
