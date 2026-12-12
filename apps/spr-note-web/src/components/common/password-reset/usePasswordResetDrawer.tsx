import React, { useCallback } from 'react';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { DrawerContainer } from '@/components/layout';
import { useTranslation } from '@/i18n';
import PasswordResetPanel from './PasswordResetPanel';
import './locales';
import type { PasswordResetResult, PasswordResetTarget } from './types';

export interface OpenPasswordResetDrawerOptions {
  defaultMode?: 'auto' | 'manual';
  onResetSuccess?: (result: PasswordResetResult) => void;
}

/**
 * Shared hook opening the unified Password Reset & Credential Slip flow
 * inside the enterprise Right Sidebar Drawer (`size: 'sm'`, zero double padding).
 */
export function usePasswordResetDrawer() {
  const { openRightSidebar, closeRightSidebar } = useRightSidebar() as {
    openRightSidebar: (config: Record<string, any>) => void;
    closeRightSidebar: () => void;
  };
  const { t } = useTranslation('passwordReset');

  return useCallback(
    (target: PasswordResetTarget, options: OpenPasswordResetDrawerOptions = {}) => {
      if (!target) return;

      openRightSidebar({
        title: t('modalTitle', 'Reset Account Password'),
        subtitle: target.name,
        category: t('securitySection', 'Security Credentials'),
        size: 'sm',
        drawerKey: `password-reset-${target.id}`,
        syncUrl: false,
        content: (
          <DrawerContainer padding="none" spacing="normal">
            <PasswordResetPanel
              key={`pwd-reset-${target.id}-${target.endpoint}`}
              target={target}
              variant="drawer"
              defaultMode={options.defaultMode || 'auto'}
              onResetSuccess={options.onResetSuccess}
              onDone={closeRightSidebar}
              onCancel={closeRightSidebar}
            />
          </DrawerContainer>
        ),
      });
    },
    [openRightSidebar, closeRightSidebar, t]
  );
}

export default usePasswordResetDrawer;
