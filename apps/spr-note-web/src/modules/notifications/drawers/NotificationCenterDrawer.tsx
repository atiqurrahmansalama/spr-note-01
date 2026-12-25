import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellIcon,
  CheckDoubleIcon,
  CheckIcon,
  ChevronRightIcon,
  SettingsIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import EmptyState from '@/components/ui/EmptyState';
import { DrawerContainer } from '@/components/layout';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { useAuth } from '@/context/AuthContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { isUserSuperAdmin } from '@/utils/roleUtils';
import { useNotificationsTranslation } from '../locales';
import {
  deleteInAppNotification,
  getInAppNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  toggleNotificationReadStatus,
} from '../services/notificationApi';
import {
  formatRelativeNotificationTime,
  getNotificationBadgeMeta,
  resolveNotificationCacheKey,
} from '../utils/notificationUiUtils';
import type { InAppNotification } from '../types';

export interface NotificationCenterDrawerProps {
  onClose?: () => void;
  onNotificationDeleted?: (id: string | number) => void;
  onNotificationUpdated?: (updated: InAppNotification) => void;
}

/**
 * NotificationCenterDrawer
 *
 * Minimalist Right Sidebar Notification Center inbox.
 * Hydrates from tenant-scoped cache, supports All / Unread filtering,
 * clean notification scanning, quick mark-read/delete, and links to
 * Preferences > Notifications for sound/device alert configuration.
 */
export default function NotificationCenterDrawer({
  onClose,
  onNotificationDeleted,
  onNotificationUpdated,
}: NotificationCenterDrawerProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { openDrawer } = useRightSidebar() as any;
  const { isSectionEnabled } = useFeatureControl();
  const { user } = useAuth();
  const { isMultiTenantAdmin } = useTenant();
  const { t, formatDate, formatNumber, isRTL } = useNotificationsTranslation();

  const initialCache = useMemo(() => {
    try {
      const raw = localStorage.getItem(resolveNotificationCacheKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.list)) {
          return {
            list: parsed.list as InAppNotification[],
            unreadCount: Number(parsed.unreadCount || 0),
          };
        }
      }
    } catch {
      // ignore cache errors
    }
    return { list: [] as InAppNotification[], unreadCount: 0 };
  }, []);

  const [notifications, setNotifications] = useState<InAppNotification[]>(initialCache.list);
  const [unreadCount, setUnreadCount] = useState<number>(initialCache.unreadCount);
  const [activeTab, setActiveTab] = useState<'ALL' | 'UNREAD'>('ALL');
  const [loadingList, setLoadingList] = useState<boolean>(initialCache.list.length === 0);
  const [markingAllRead, setMarkingAllRead] = useState<boolean>(false);

  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [itemToDelete, setItemToDelete] = useState<InAppNotification | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const persistCache = useCallback((list: InAppNotification[], count: number) => {
    try {
      localStorage.setItem(
        resolveNotificationCacheKey(),
        JSON.stringify({ list: list.slice(0, 50), unreadCount: count })
      );
    } catch {
      // ignore quota errors
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const [list, count] = await Promise.all([
        getInAppNotifications(),
        getUnreadNotificationCount(),
      ]);
      setNotifications(list);
      setUnreadCount(count);
      persistCache(list, count);
    } catch (err) {
      console.warn('[NotificationCenterDrawer] Fetch error:', err);
    } finally {
      setLoadingList(false);
    }
  }, [persistCache]);

  useEffect(() => {
    loadNotifications();

    const interval = setInterval(() => loadNotifications(), 60000);
    const handleCustomRefresh = () => loadNotifications();
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadNotifications();
      }
    };

    window.addEventListener('spr_notification_refresh', handleCustomRefresh);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener('spr_notification_refresh', handleCustomRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    try {
      setMarkingAllRead(true);
      await markAllNotificationsAsRead();
      const updatedList = notifications.map((n) => ({ ...n, is_read: true }));
      setNotifications(updatedList);
      setUnreadCount(0);
      persistCache(updatedList, 0);
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
      showToast(t('markAllReadSuccess', 'All notifications marked as read'), 'success');
    } catch {
      showToast(t('markAllReadError', 'Failed to mark all as read'), 'error');
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleToggleRead = async (notif: InAppNotification, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetStatus = !notif.is_read;
    try {
      const updated = await toggleNotificationReadStatus(notif.id, targetStatus);
      const updatedItem: InAppNotification = {
        ...notif,
        is_read: targetStatus,
        read_at: targetStatus ? new Date().toISOString() : null,
        ...updated,
      };
      const nextList = notifications.map((n) => (n.id === notif.id ? updatedItem : n));
      const nextCount = targetStatus ? Math.max(0, unreadCount - 1) : unreadCount + 1;
      setNotifications(nextList);
      setUnreadCount(nextCount);
      persistCache(nextList, nextCount);
      onNotificationUpdated?.(updatedItem);
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
    } catch (err: any) {
      showToast(err?.message || t('readStatusError', 'Failed to update read status'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      setIsDeleting(true);
      await deleteInAppNotification(itemToDelete.id);
      const nextList = notifications.filter((n) => n.id !== itemToDelete.id);
      const nextCount = !itemToDelete.is_read ? Math.max(0, unreadCount - 1) : unreadCount;
      setNotifications(nextList);
      setUnreadCount(nextCount);
      persistCache(nextList, nextCount);
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
      showToast(t('deleteSuccess', 'Notification deleted successfully'), 'success');
      onNotificationDeleted?.(itemToDelete.id);
      setShowDeleteModal(false);
      setItemToDelete(null);
    } catch (err: any) {
      showToast(err?.message || t('deleteError', 'Failed to delete notification'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenDetail = (notif: InAppNotification) => {
    openDrawer('notification_detail', {
      id: notif.id,
      initialNotification: notif,
      fromCenter: true,
    });
  };

  const filteredList = useMemo(
    () => (activeTab === 'UNREAD' ? notifications.filter((n) => !n.is_read) : notifications),
    [notifications, activeTab]
  );

  // Group notifications cleanly into Today vs Earlier for effortless scanning
  const groupedNotifications = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayItems: InAppNotification[] = [];
    const earlierItems: InAppNotification[] = [];

    filteredList.forEach((item) => {
      const createdDate = String(item.created_at || '').slice(0, 10);
      if (createdDate === todayKey) {
        todayItems.push(item);
      } else {
        earlierItems.push(item);
      }
    });

    const groups: Array<{ key: string; label: string; items: InAppNotification[] }> = [];
    if (todayItems.length > 0) {
      groups.push({ key: 'today', label: t('todayGroup', 'Today'), items: todayItems });
    }
    if (earlierItems.length > 0) {
      groups.push({ key: 'earlier', label: t('earlierGroup', 'Earlier'), items: earlierItems });
    }
    return groups;
  }, [filteredList, t]);

  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);
  const canAccessHub = isSuperAdmin && isSectionEnabled('notification_management');
  const canOpenPreferences = isSectionEnabled('personalize_tab_notifications') !== false;

  const renderNotificationCard = (item: InAppNotification) => {
    const badge = getNotificationBadgeMeta(item.notification_type, t);
    const TypeIcon = badge.icon;

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={() => handleOpenDetail(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenDetail(item);
          }
        }}
        className={`relative p-3.5 rounded-2xl border-0 ring-0 transition-all duration-150 cursor-pointer select-none flex items-start gap-3 group ${
          item.is_read
            ? 'theme-bg-surface/80 hover:theme-bg-surface shadow-2xs'
            : 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/18 hover:bg-[var(--accent-main)]/15 dark:hover:bg-[var(--accent-main)]/24 shadow-xs'
        }`}
      >
        {/* Leading Category Icon */}
        <div
          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border-0 ${badge.className}`}
        >
          <TypeIcon className="w-4 h-4" />
        </div>

        {/* Title + Message Snippet + Quiet Actions */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {!item.is_read && (
                <span className="w-2 h-2 rounded-full theme-bg-accent shrink-0" />
              )}
              <h4
                className={`text-[13px] leading-snug truncate ${
                  item.is_read
                    ? 'font-semibold theme-text-primary/90'
                    : 'font-bold theme-text-primary'
                }`}
              >
                {item.title}
              </h4>
            </div>

            <span className="text-[11px] font-medium theme-text-secondary shrink-0 whitespace-nowrap pt-0.5 tabular-nums">
              {formatRelativeNotificationTime(
                item.created_at,
                t,
                formatNumber,
                formatDate
              )}
            </span>
          </div>

          <p className="text-xs theme-text-secondary line-clamp-2 leading-relaxed">
            {item.message}
          </p>

          <div className="pt-1 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide theme-text-secondary/80">
              {badge.label}
            </span>

            <div
              className="flex items-center gap-1 shrink-0 opacity-100 @[420px]:opacity-0 @[420px]:group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => handleToggleRead(item, e)}
                className="p-1.5 rounded-xl theme-text-secondary hover:theme-accent hover:theme-bg-app transition cursor-pointer bg-transparent border-0"
                title={
                  item.is_read
                    ? t('markAsUnread', 'Mark as Unread')
                    : t('markAsRead', 'Mark as Read')
                }
                aria-label={
                  item.is_read
                    ? t('markAsUnread', 'Mark as Unread')
                    : t('markAsRead', 'Mark as Read')
                }
              >
                <CheckIcon className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setItemToDelete(item);
                  setShowDeleteModal(true);
                }}
                className="p-1.5 rounded-xl theme-text-secondary hover:theme-danger hover:bg-rose-500/10 transition cursor-pointer bg-transparent border-0"
                title={t('deleteNotification', 'Delete Notification')}
                aria-label={t('deleteNotification', 'Delete Notification')}
              >
                <TrashIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-4 pt-1 pb-8 text-left rtl:text-right @container">
        {/* 1. Compact Borderless Segmented Filter Strip & Actions */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1 p-1 theme-radius-md theme-bg-surface shadow-2xs border-0 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`py-1.5 px-3 theme-radius-sm font-semibold transition-all cursor-pointer border-0 flex items-center gap-1.5 ${
                activeTab === 'ALL'
                  ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                  : 'theme-text-secondary hover:theme-text-primary hover:theme-bg-app/70'
              }`}
            >
              <span>{t('allTab', 'All')}</span>
              <span className="text-[10px] font-mono opacity-80">{formatNumber(notifications.length)}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('UNREAD')}
              className={`py-1.5 px-3 theme-radius-sm font-semibold transition-all cursor-pointer border-0 flex items-center gap-1.5 ${
                activeTab === 'UNREAD'
                  ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                  : 'theme-text-secondary hover:theme-text-primary hover:theme-bg-app/70'
              }`}
            >
              <span>{t('unreadTab', 'Unread')}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full leading-none ${
                  unreadCount > 0 ? 'theme-bg-accent theme-accent-text font-bold' : 'opacity-80'
                }`}
              >
                {formatNumber(unreadCount)}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ms-auto">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAllRead}
                className="px-2.5 py-1.5 theme-radius-sm text-xs font-semibold theme-accent bg-[var(--accent-main)]/10 hover:bg-[var(--accent-main)]/18 cursor-pointer flex items-center gap-1.5 border-0 transition disabled:opacity-50"
              >
                <CheckDoubleIcon className="w-3.5 h-3.5" />
                <span>{t('markAllRead', 'Mark all read')}</span>
              </button>
            )}

            {canOpenPreferences && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  navigate('/preferences?section=notifications');
                }}
                title={t('notificationPreferences', 'Notification Preferences')}
                aria-label={t('notificationPreferences', 'Notification Preferences')}
                className="w-8 h-8 theme-radius-sm theme-bg-surface hover:theme-bg-elevated/50 theme-text-secondary hover:theme-text-primary flex items-center justify-center transition cursor-pointer border-0 shadow-2xs"
              >
                <SettingsIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 2. Grouped Notification List */}
        <div className="space-y-4">
          {loadingList ? (
            <div className="space-y-2.5 animate-pulse">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl theme-bg-surface flex items-start gap-3 border-0 shadow-2xs"
                >
                  <div className="w-10 h-10 rounded-2xl theme-bg-app shrink-0" />
                  <div className="flex-1 space-y-2 pt-0.5">
                    <div className="h-3.5 w-2/3 rounded-md theme-bg-app" />
                    <div className="h-3 w-full rounded-md theme-bg-app" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredList.length === 0 ? (
            <EmptyState
              variant="card"
              iconVariant="accent"
              icon={BellIcon}
              title={
                activeTab === 'UNREAD'
                  ? t('noUnread', 'No unread notifications')
                  : t('allCaughtUp', 'All caught up!')
              }
              description={
                activeTab === 'UNREAD'
                  ? t('allReadSummary', 'You have read all received alerts.')
                  : t(
                      'emptyNotificationsSubtitle',
                      'New alerts, events, and broadcast notices will appear here.'
                    )
              }
            />
          ) : (
            groupedNotifications.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                    {group.label}
                  </span>
                  <span className="text-[10px] font-mono font-semibold theme-text-secondary/80">
                    {formatNumber(group.items.length)}
                  </span>
                </div>
                <div className="space-y-2">
                  {group.items.map(renderNotificationCard)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* 3. Admin Management Shortcut */}
        {canAccessHub && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                onClose?.();
                navigate('/app-management/notifications');
              }}
              className="w-full py-2.5 px-4 rounded-2xl theme-bg-surface hover:theme-bg-elevated/50 text-xs font-semibold theme-text-secondary hover:theme-accent flex items-center justify-between gap-2 cursor-pointer border-0 shadow-2xs transition"
            >
              <span className="flex items-center gap-2">
                <SettingsIcon className="w-3.5 h-3.5" />
                <span>{t('openNotificationHub', 'Open Notification Management Hub')}</span>
              </span>
              <ChevronRightIcon className={`w-3.5 h-3.5 ${isRTL ? 'rotate-180' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {showDeleteModal && itemToDelete && (
        <DeleteImpactModal
          isOpen={showDeleteModal}
          onClose={() => {
            setShowDeleteModal(false);
            setItemToDelete(null);
          }}
          onConfirm={handleConfirmDelete}
          title={t('deleteNotification', 'Delete Notification')}
          subtitle={t(
            'deleteConfirm',
            'Are you sure you want to delete this notification? This action cannot be undone.'
          )}
          entityType="Notification"
          entityName={itemToDelete.title}
          confirmButtonText={t('delete', 'Delete')}
          requireAck={false}
          isDeleting={isDeleting}
        />
      )}
    </DrawerContainer>
  );
}
