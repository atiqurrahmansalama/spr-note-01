import React from 'react';
import { BellIcon } from '@/components/ui/Icons';
import IconButton from '@/components/ui/IconButton';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useUnreadNotifications } from '../hooks/useUnreadNotifications';
import { useNotificationsTranslation } from '../locales';

/**
 * NotificationBellDropdown
 *
 * Header Notification Trigger Button.
 * Toggles the Right Sidebar Notification Center drawer (click to open, click again to close).
 */
export default function NotificationBellDropdown() {
  const { openDrawer, closeDrawer, isRightSidebarOpen, rightSidebarConfig } = useRightSidebar();
  const { unreadCount } = useUnreadNotifications();
  const { t, formatNumber } = useNotificationsTranslation();

  const isNotificationsOpen =
    isRightSidebarOpen && rightSidebarConfig?.drawerKey === 'notifications';

  const handleToggle = () => {
    if (isNotificationsOpen) {
      closeDrawer();
    } else {
      openDrawer('notifications');
    }
  };

  return (
    <div className="relative select-none inline-flex items-center">
      <IconButton
        icon={BellIcon}
        size="sm"
        variant="ghost"
        active={isNotificationsOpen}
        onClick={handleToggle}
        title={t('notifications', 'Notifications')}
        ariaLabel={t('notifications', 'Notifications')}
        aria-expanded={isNotificationsOpen}
      />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full theme-bg-accent theme-accent-text text-[10px] font-extrabold shadow-sm ring-2 ring-[var(--bg-surface)] pointer-events-none">
          {unreadCount > 9 ? `${formatNumber(9)}+` : formatNumber(unreadCount)}
        </span>
      )}
    </div>
  );
}
