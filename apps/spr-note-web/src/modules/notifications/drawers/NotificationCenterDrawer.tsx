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

  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);
  const canAccessHub = isSuperAdmin && isSectionEnabled('notification_management');
  const canOpenPreferences = isSectionEnabled('personalize_tab_notifications') !== false;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-4 pt-1 pb-8 text-left rtl:text-right @container">
        {/* 1. Compact Filter Strip & Preferences Shortcut */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl theme-bg-app border-0 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`py-1.5 px-3 rounded-lg font-semibold transition-all cursor-pointer border-0 ${
                activeTab === 'ALL'
                  ? 'theme-bg-surface theme-text-primary shadow-xs font-bold'
                  : 'theme-text-secondary hover:theme-text-primary'
              }`}
            >
              {t('allTab', 'All')} ({formatNumber(notifications.length)})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('UNREAD')}
              className={`py-1.5 px-3 rounded-lg font-semibold transition-all cursor-pointer border-0 ${
                activeTab === 'UNREAD'
                  ? 'theme-bg-surface theme-text-primary shadow-xs font-bold'
                  : 'theme-text-secondary hover:theme-text-primary'
              }`}
            >
              {t('unreadTab', 'Unread')} ({formatNumber(unreadCount)})
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAllRead}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold theme-accent hover:bg-[var(--accent-main)]/10 cursor-pointer flex items-center gap-1.5 bg-transparent border-0 transition disabled:opacity-50"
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
                className="w-8 h-8 rounded-xl theme-bg-app hover:theme-bg-elevated/40 theme-text-secondary hover:theme-text-primary flex items-center justify-center transition cursor-pointer border-0"
              >
                <SettingsIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 2. Minimal Notification List */}
        <div className="space-y-2">
          {loadingList ? (
            <div className="space-y-2 animate-pulse">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl theme-bg-app flex items-start gap-3 border-0"
                >
                  <div className="w-9 h-9 rounded-xl theme-bg-surface shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/3 rounded-md theme-bg-surface" />
                    <div className="h-3 w-full rounded-md theme-bg-surface" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredList.length === 0 ? (
            <div className="p-6 rounded-3xl theme-bg-app border-0">
              <EmptyState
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
            </div>
          ) : (
            filteredList.map((item) => {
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
                  className={`p-3.5 rounded-2xl border-0 ring-0 transition-all cursor-pointer select-none flex items-start gap-3 group ${
                    item.is_read
                      ? 'theme-bg-app hover:theme-bg-elevated/40'
                      : 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15 hover:bg-[var(--accent-main)]/15 dark:hover:bg-[var(--accent-main)]/20'
                  }`}
                >
                  {/* Leading Category Icon */}
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border-0 ${badge.className}`}
                  >
                    <TypeIcon className="w-4 h-4" />
                  </div>

                  {/* Minimal Title + Message Snippet */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h4
                          className={`text-[13px] leading-snug truncate ${
                            item.is_read
                              ? 'font-medium theme-text-primary'
                              : 'font-bold theme-text-primary'
                          }`}
                        >
                          {item.title}
                        </h4>
                        {!item.is_read && (
                          <span className="w-2 h-2 rounded-full theme-bg-accent shrink-0" />
                        )}
                      </div>

                      <span className="text-[11px] theme-text-secondary shrink-0 whitespace-nowrap pt-0.5">
                        {formatRelativeNotificationTime(
                          item.created_at,
                          t,
                          formatNumber,
                          formatDate
                        )}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <p className="text-xs theme-text-secondary line-clamp-2 leading-relaxed flex-1">
                        {item.message}
                      </p>

                      {/* Quiet Quick Actions on Hover/Focus */}
                      <div
                        className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleToggleRead(item, e)}
                          className="p-1.5 rounded-lg theme-text-secondary hover:theme-accent hover:theme-bg-surface transition cursor-pointer bg-transparent border-0"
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
                          className="p-1.5 rounded-lg theme-text-secondary hover:theme-danger hover:bg-rose-500/10 transition cursor-pointer bg-transparent border-0"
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
            })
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
              className="w-full py-2.5 px-3.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/40 text-xs font-semibold theme-text-secondary hover:theme-accent flex items-center justify-between gap-2 cursor-pointer border-0 transition"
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
