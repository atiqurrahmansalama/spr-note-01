import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellIcon,
  TrashIcon,
  LinkIcon,
  Volume2Icon,
  VolumeXIcon,
  LaptopIcon,
  SearchIcon,
  ChevronRightIcon,
  SettingsIcon,
  CheckDoubleIcon,
  CheckIcon,
} from '@/components/ui/Icons';
import CustomInput from '@/components/ui/CustomInput';
import EmptyState from '@/components/ui/EmptyState';
import { DrawerContainer } from '@/components/layout';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useNotificationsTranslation } from '../locales';
import {
  getInAppNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  deleteInAppNotification,
  toggleNotificationReadStatus,
} from '../services/notificationApi';
import {
  getNotificationSoundMode,
  setNotificationSoundMode,
  playTestChime,
  getDeviceNotificationPermission,
  requestDeviceNotificationPermission,
  isDeviceNotificationSupported,
  type NotificationSoundMode,
} from '../services/notificationSoundService';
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
 * Enterprise Right Sidebar Notification Center list view.
 * Hydrates instantaneously from tenant-scoped cache, syncs live unread metrics,
 * manages alert sound/device preferences, and delegates item inspection to the
 * dedicated NotificationDetailDrawer.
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
  const { t, formatDate, formatNumber, isRTL } = useNotificationsTranslation();

  // Instant tenant-scoped cache hydration so drawer renders cleanly at 0ms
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
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingList, setLoadingList] = useState<boolean>(initialCache.list.length === 0);
  const [markingAllRead, setMarkingAllRead] = useState<boolean>(false);

  // Sound & OS Alert State
  const [soundMode, setSoundMode] = useState<NotificationSoundMode>(getNotificationSoundMode());
  const [devicePermission, setDevicePermission] = useState<NotificationPermission>(
    getDeviceNotificationPermission()
  );

  // Quick-delete confirmation state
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

  const handleSoundModeChange = async (mode: NotificationSoundMode) => {
    setSoundMode(mode);
    setNotificationSoundMode(mode);
    if (mode === 'APP_CHIME') {
      playTestChime('APP_CHIME');
    } else if (mode === 'DEVICE_SOUND') {
      if (isDeviceNotificationSupported() && Notification.permission === 'default') {
        const perm = await requestDeviceNotificationPermission();
        setDevicePermission(perm);
      }
      playTestChime('DEVICE_SOUND');
    }
  };

  const handleRequestDeviceAlerts = async () => {
    const perm = await requestDeviceNotificationPermission();
    setDevicePermission(perm);
  };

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
    } catch (err) {
      console.error('[NotificationCenterDrawer] Mark all read error:', err);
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

  // Delegate detail inspection to dedicated NotificationDetailDrawer
  const handleOpenDetail = (notif: InAppNotification) => {
    openDrawer('notification_detail', {
      id: notif.id,
      initialNotification: notif,
      fromCenter: true,
    });
  };

  const filteredList = useMemo(() => {
    let list = activeTab === 'UNREAD' ? notifications.filter((n) => !n.is_read) : notifications;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (n) =>
          (n.title && n.title.toLowerCase().includes(q)) ||
          (n.message && n.message.toLowerCase().includes(q)) ||
          (n.notification_type && n.notification_type.toLowerCase().includes(q))
      );
    }
    return list;
  }, [notifications, activeTab, searchQuery]);

  const canAccessHub = isSectionEnabled('notification_management');

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-5 pt-1 pb-8 text-left rtl:text-right @container">
        {/* 1. Sound & Device Alert Preferences */}
        <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2Icon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span className="text-xs font-bold theme-text-primary">
                {t('alertToneDevices', 'Alert Tone & Devices')}
              </span>
            </div>

            <button
              type="button"
              onClick={async () => {
                if (
                  soundMode === 'DEVICE_SOUND' &&
                  isDeviceNotificationSupported() &&
                  Notification.permission === 'default'
                ) {
                  const perm = await requestDeviceNotificationPermission();
                  setDevicePermission(perm);
                }
                playTestChime(soundMode);
              }}
              disabled={soundMode === 'MUTE'}
              className="text-[11px] font-semibold theme-accent hover:underline disabled:opacity-40 disabled:hover:no-underline cursor-pointer bg-transparent border-0"
            >
              {t('testAlert', 'Test Alert')}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl theme-bg-surface border-0">
            <button
              type="button"
              onClick={() => handleSoundModeChange('APP_CHIME')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 border-0 ${
                soundMode === 'APP_CHIME'
                  ? 'theme-bg-accent theme-accent-text shadow-xs font-bold'
                  : 'theme-text-secondary hover:theme-text-primary'
              }`}
            >
              <Volume2Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('appChime', 'App Chime')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSoundModeChange('DEVICE_SOUND')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 border-0 ${
                soundMode === 'DEVICE_SOUND'
                  ? 'theme-bg-accent theme-accent-text shadow-xs font-bold'
                  : 'theme-text-secondary hover:theme-text-primary'
              }`}
            >
              <LaptopIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('systemOs', 'System OS')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSoundModeChange('MUTE')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 border-0 ${
                soundMode === 'MUTE'
                  ? 'theme-bg-accent theme-accent-text shadow-xs font-bold'
                  : 'theme-text-secondary hover:theme-text-primary'
              }`}
            >
              <VolumeXIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('mute', 'Mute')}</span>
            </button>
          </div>

          {isDeviceNotificationSupported() && devicePermission === 'default' && (
            <div className="p-2.5 rounded-xl border-0 bg-emerald-500/15 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BellIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 truncate">
                  {t('enableDesktopAlerts', 'Enable system desktop alerts?')}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRequestDeviceAlerts}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer border-0 transition shrink-0"
              >
                {t('enable', 'Enable')}
              </button>
            </div>
          )}
        </div>

        {/* 2. Filter Tabs, Mark All Read & Search Bar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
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

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAllRead}
                className="text-xs font-semibold theme-accent hover:underline cursor-pointer flex items-center gap-1.5 bg-transparent border-0 disabled:opacity-50"
              >
                <CheckDoubleIcon className="w-3.5 h-3.5" />
                <span>{t('markAllRead', 'Mark all read')}</span>
              </button>
            )}
          </div>

          <CustomInput
            placeholder={t('searchPlaceholder', 'Search notifications...')}
            value={searchQuery}
            onChange={(val: any) =>
              setSearchQuery(typeof val === 'string' ? val : val?.target?.value ?? '')
            }
            icon={SearchIcon}
            size="sm"
            className="w-full"
          />
        </div>

        {/* 3. Notifications List */}
        <div className="space-y-2.5">
          {loadingList ? (
            <div className="space-y-2.5 animate-pulse">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="p-4 rounded-2xl theme-bg-app space-y-2 border-0">
                  <div className="flex justify-between">
                    <div className="h-4 w-20 rounded-md theme-bg-surface" />
                    <div className="h-3 w-12 rounded-md theme-bg-surface" />
                  </div>
                  <div className="h-4 w-3/4 rounded-md theme-bg-surface" />
                  <div className="h-3 w-full rounded-md theme-bg-surface" />
                </div>
              ))}
            </div>
          ) : filteredList.length === 0 ? (
            <div className="p-6 rounded-2xl theme-bg-app border-0">
              <EmptyState
                icon={BellIcon}
                title={
                  activeTab === 'UNREAD'
                    ? t('noUnread', 'No unread notifications')
                    : t('allCaughtUp', 'All caught up!')
                }
                description={
                  searchQuery
                    ? t('noMatchingNotifications', 'No notifications match your search query.')
                    : activeTab === 'UNREAD'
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
                  className={`p-3.5 rounded-2xl border-0 transition-all cursor-pointer select-none flex flex-col gap-2 group ${
                    item.is_read
                      ? 'theme-bg-app hover:theme-bg-elevated/40'
                      : 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15 hover:bg-[var(--accent-main)]/15 dark:hover:bg-[var(--accent-main)]/20'
                  }`}
                >
                  {/* Top Row: Type Pill, Unread Dot, Timestamp & Quick Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider ${badge.className}`}
                      >
                        <TypeIcon className="w-3 h-3 shrink-0" />
                        <span>{badge.label}</span>
                      </span>

                      {!item.is_read && (
                        <span className="w-2 h-2 rounded-full theme-bg-accent shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10.5px] theme-text-secondary font-medium">
                        {formatRelativeNotificationTime(
                          item.created_at,
                          t,
                          formatNumber,
                          formatDate
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleToggleRead(item, e)}
                        className="p-1 rounded-lg theme-text-secondary hover:theme-accent hover:theme-bg-surface transition cursor-pointer bg-transparent border-0 opacity-0 group-hover:opacity-100 focus:opacity-100"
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
                        className="p-1 rounded-lg theme-text-secondary hover:theme-danger hover:bg-rose-500/10 transition cursor-pointer bg-transparent border-0 opacity-0 group-hover:opacity-100 focus:opacity-100"
                        title={t('deleteNotification', 'Delete Notification')}
                        aria-label={t('deleteNotification', 'Delete Notification')}
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title & Snippet */}
                  <div className="space-y-0.5">
                    <h4
                      className={`text-xs leading-snug ${
                        item.is_read
                          ? 'font-semibold theme-text-primary'
                          : 'font-bold theme-text-primary'
                      }`}
                    >
                      {item.title}
                    </h4>
                    <p className="text-[11px] theme-text-secondary line-clamp-2 leading-relaxed">
                      {item.message}
                    </p>
                  </div>

                  {/* Associated Action Footer Indicator */}
                  {item.action_url && (
                    <div className="pt-1 flex items-center justify-between text-[11px]">
                      <span className="theme-accent font-semibold flex items-center gap-1">
                        <LinkIcon className="w-3 h-3" />
                        <span>{t('actionAvailable', 'Action available')}</span>
                      </span>
                      <ChevronRightIcon
                        className={`w-3.5 h-3.5 theme-text-secondary transition-transform ${
                          isRTL
                            ? 'rotate-180 group-hover:-translate-x-0.5'
                            : 'group-hover:translate-x-0.5'
                        }`}
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* 4. Optional Shortcut to Notification Management Hub */}
        {canAccessHub && (
          <div className="pt-1 flex items-center justify-between">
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
              <ChevronRightIcon
                className={`w-3.5 h-3.5 ${isRTL ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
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
