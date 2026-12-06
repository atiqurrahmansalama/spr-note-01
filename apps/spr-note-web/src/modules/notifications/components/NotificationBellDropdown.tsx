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
 * Directly opens the Right Sidebar Notification Center drawer while subscribing
 * to the shared unread summary & sound chime hook.
 */
export default function NotificationBellDropdown() {
  const { openDrawer } = useRightSidebar();
  const { unreadCount } = useUnreadNotifications();
  const { t, formatNumber } = useNotificationsTranslation();

  return (
    <div className="relative select-none inline-flex items-center">
      <IconButton
        icon={BellIcon}
        size="sm"
        variant="ghost"
        onClick={() => openDrawer('notifications')}
        title={t('notifications', 'Notifications')}
        ariaLabel={t('notifications', 'Notifications')}
      />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full theme-bg-accent theme-accent-text text-[10px] font-extrabold shadow-sm ring-2 ring-[var(--bg-surface)] animate-pulse pointer-events-none">
          {unreadCount > 9 ? `${formatNumber(9)}+` : formatNumber(unreadCount)}
        </span>
      )}
    </div>
  );
}
