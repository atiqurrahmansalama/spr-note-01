import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellIcon,
  AlertCircleIcon,
  ClockIcon,
  TrashIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  LinkIcon,
  CheckIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { DrawerContainer } from '@/components/layout';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { useToast } from '@/context/ToastContext';
import { useNotificationsTranslation } from '../locales';
import {
  getInAppNotificationById,
  deleteInAppNotification,
  toggleNotificationReadStatus,
} from '../services/notificationApi';
import {
  formatRelativeNotificationTime,
  getNotificationBadgeMeta,
} from '../utils/notificationUiUtils';
import type { InAppNotification } from '../types';

export interface NotificationDetailDrawerProps {
  notificationId?: string | number | null;
  initialNotification?: InAppNotification | null;
  onBackToList?: () => void;
  onClose?: () => void;
  onNotificationDeleted?: (id: string | number) => void;
  onNotificationUpdated?: (updated: InAppNotification) => void;
}

/**
 * NotificationDetailDrawer
 *
 * Dedicated Right Sidebar drawer for inspecting a single notification payload,
 * timestamps, metadata, associated navigation links, and read/delete actions.
 */
export default function NotificationDetailDrawer({
  notificationId,
  initialNotification,
  onBackToList,
  onClose,
  onNotificationDeleted,
  onNotificationUpdated,
}: NotificationDetailDrawerProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { t, formatDate, formatNumber, isRTL } = useNotificationsTranslation();

  const [notification, setNotification] = useState<InAppNotification | null>(() => {
    if (
      initialNotification &&
      (!notificationId || String(initialNotification.id) === String(notificationId))
    ) {
      return initialNotification;
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(
    Boolean(notificationId) && !notification
  );
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const autoMarkedReadRef = useRef<string | number | null>(null);

  const loadNotificationDetail = useCallback(
    async (id: string | number) => {
      try {
        setLoading(true);
        const data = await getInAppNotificationById(id);
        setNotification(data);
      } catch (err: any) {
        console.warn('[NotificationDetailDrawer] Failed to fetch notification:', err);
        showToast(
          err?.message || t('notFound', 'Notification not found or has been removed.'),
          'error'
        );
      } finally {
        setLoading(false);
      }
    },
    [showToast, t]
  );

  useEffect(() => {
    if (!notificationId) return;
    if (
      initialNotification &&
      String(initialNotification.id) === String(notificationId)
    ) {
      setNotification(initialNotification);
      setLoading(false);
      return;
    }
    if (!notification || String(notification.id) !== String(notificationId)) {
      loadNotificationDetail(notificationId);
    }
  }, [notificationId, initialNotification, loadNotificationDetail]);

  // Automatically mark unread notifications as read upon viewing in detail drawer
  useEffect(() => {
    if (!notification || notification.is_read) return;
    if (String(autoMarkedReadRef.current) === String(notification.id)) return;
    autoMarkedReadRef.current = notification.id;

    toggleNotificationReadStatus(notification.id, true)
      .then((updated) => {
        const nextNotification: InAppNotification = {
          ...notification,
          is_read: true,
          read_at: new Date().toISOString(),
          ...updated,
        };
        setNotification(nextNotification);
        onNotificationUpdated?.(nextNotification);
        window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
      })
      .catch(() => {
        // non-blocking
      });
  }, [notification, onNotificationUpdated]);

  const handleToggleRead = async () => {
    if (!notification) return;
    const targetStatus = !notification.is_read;
    try {
      setUpdatingStatus(true);
      const updated = await toggleNotificationReadStatus(notification.id, targetStatus);
      const nextNotification: InAppNotification = {
        ...notification,
        is_read: targetStatus,
        read_at: targetStatus ? new Date().toISOString() : null,
        ...updated,
      };
      setNotification(nextNotification);
      onNotificationUpdated?.(nextNotification);
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
      showToast(
        targetStatus
          ? t('readSuccess', 'Marked as read')
          : t('unreadSuccess', 'Marked as unread'),
        'success'
      );
    } catch (err: any) {
      showToast(
        err?.message || t('readStatusError', 'Failed to update read status'),
        'error'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!notification) return;
    try {
      setIsDeleting(true);
      await deleteInAppNotification(notification.id);
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
      showToast(t('deleteSuccess', 'Notification deleted successfully'), 'success');
      onNotificationDeleted?.(notification.id);
      setShowDeleteModal(false);
      if (onBackToList) {
        onBackToList();
      } else {
        onClose?.();
      }
    } catch (err: any) {
      showToast(err?.message || t('deleteError', 'Failed to delete notification'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenAction = () => {
    if (!notification?.action_url) return;
    onClose?.();
    navigate(notification.action_url);
  };

  if (loading) {
    return (
      <DrawerContainer padding="none" spacing="normal">
        <div className="space-y-4 pt-2 animate-pulse">
          <div className="h-24 w-full theme-bg-app rounded-2xl border-0" />
          <div className="h-28 w-full theme-bg-app rounded-2xl border-0" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="h-12 theme-bg-app rounded-2xl border-0" />
            <div className="h-12 theme-bg-app rounded-2xl border-0" />
          </div>
        </div>
      </DrawerContainer>
    );
  }

  if (!notification) {
    return (
      <DrawerContainer padding="none" spacing="normal">
        <div className="p-6 rounded-3xl theme-bg-app border-0 text-center space-y-4">
          <EmptyState
            icon={AlertCircleIcon}
            title={t('notFound', 'Notification not found or has been removed.')}
            description={t('noData', 'No records found')}
          />
          <div className="flex items-center justify-center gap-2">
            {onBackToList && (
              <CustomButton
                type="button"
                variant="sub"
                size="sm"
                icon={ArrowLeftIcon}
                onClick={onBackToList}
              >
                {t('backToNotifications', 'Back to Notifications')}
              </CustomButton>
            )}
            <CustomButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              {t('close', 'Close')}
            </CustomButton>
          </div>
        </div>
      </DrawerContainer>
    );
  }

  const badge = getNotificationBadgeMeta(notification.notification_type, t);
  const TypeIcon = badge.icon;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-6 pt-1 pb-8 text-left rtl:text-right @container">
        {/* Top Back Navigation Strip */}
        <div className="flex items-center justify-between gap-2">
          {onBackToList ? (
            <button
              type="button"
              onClick={onBackToList}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-app hover:theme-bg-elevated/40 text-xs font-semibold theme-accent cursor-pointer border-0 transition"
            >
              <ArrowLeftIcon className={`w-3.5 h-3.5 ${isRTL ? 'rotate-180' : ''}`} />
              <span>{t('backToNotifications', 'Back to Notifications')}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs font-semibold theme-text-secondary">
              <BellIcon className="w-3.5 h-3.5 theme-accent" />
              <span>{t('notificationDetail', 'Notification Detail')}</span>
            </div>
          )}

          <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg theme-bg-app theme-text-secondary">
            #{formatNumber(Number(notification.id)) || notification.id}
          </span>
        </div>

        {/* 1. Hero Header Summary Card */}
        <div className="p-4 sm:p-5 rounded-3xl theme-bg-app border-0 space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10.5px] font-bold uppercase tracking-wider ${badge.className}`}
              >
                <TypeIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{badge.label}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10.5px] font-bold border-0 ${
                  notification.is_read
                    ? 'theme-bg-surface theme-text-secondary'
                    : 'bg-[var(--accent-main)]/15 theme-accent'
                }`}
              >
                {notification.is_read ? (
                  <>
                    <CheckIcon className="w-3 h-3 text-emerald-500" />
                    <span>{t('read', 'Read')}</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full theme-bg-accent" />
                    <span>{t('unread', 'Unread')}</span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-medium theme-text-secondary">
              <ClockIcon className="w-3.5 h-3.5 opacity-70" />
              <span>
                {formatRelativeNotificationTime(
                  notification.created_at,
                  t,
                  formatNumber,
                  formatDate
                )}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="text-base font-bold theme-text-primary leading-snug">
              {notification.title}
            </h2>
            <div className="text-[11px] theme-text-secondary flex items-center gap-2 flex-wrap">
              <span>
                {formatDate(notification.created_at, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
              {notification.read_at && (
                <>
                  <span>•</span>
                  <span>
                    {t('readAt', 'Read at')}:{' '}
                    {formatDate(notification.read_at, { timeStyle: 'short' })}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 2. Message Body */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
              {t('messagePayload', 'Notification Message')}
            </span>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl theme-bg-app border-0 text-xs sm:text-[13px] theme-text-primary leading-relaxed whitespace-pre-wrap">
            {notification.message}
          </div>
        </div>

        {/* 3. Associated Action Card */}
        {notification.action_url && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                {t('openAction', 'Open Associated Page')}
              </span>
            </div>

            <div className="p-4 rounded-2xl border-0 bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-bold theme-text-primary mb-0.5">
                  <LinkIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                  <span className="truncate">
                    {t('openAction', 'Open Associated Page')}
                  </span>
                </div>
                <div className="text-[11px] theme-text-secondary font-mono truncate">
                  {notification.action_url}
                </div>
              </div>

              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={ArrowRightIcon}
                onClick={handleOpenAction}
                className="shrink-0 self-start @[460px]:self-center"
              >
                {t('viewPage', 'Go to Page')}
              </CustomButton>
            </div>
          </div>
        )}

        {/* 4. Notification Metadata */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
              {t('metadata', 'Notification Metadata')}
            </span>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2">
              <span className="text-[11px] theme-text-secondary">
                {t('recipient', 'Recipient')}
              </span>
              <span className="text-xs font-bold font-mono theme-text-primary truncate">
                {notification.recipient_username
                  ? `@${notification.recipient_username}`
                  : `#${notification.recipient}`}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2">
              <span className="text-[11px] theme-text-secondary">
                {t('notificationId', 'Notification ID')}
              </span>
              <span className="text-xs font-bold font-mono theme-text-secondary truncate">
                #{notification.id}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2">
              <span className="text-[11px] theme-text-secondary">
                {t('type', 'Type')}
              </span>
              <span className="text-xs font-bold font-mono theme-text-primary uppercase truncate">
                {notification.notification_type || 'INFO'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-2">
              <span className="text-[11px] theme-text-secondary">
                {t('channel', 'Channel')}
              </span>
              <span className="text-xs font-bold font-mono theme-accent truncate">
                {t('channelInApp', 'IN-APP ALERT')}
              </span>
            </div>
          </div>
        </div>

        {/* 5. Footer Action Controls */}
        <div className="pt-2 flex items-center justify-between gap-2 flex-wrap">
          <CustomButton
            type="button"
            variant="danger-subtle"
            size="sm"
            icon={TrashIcon}
            onClick={() => setShowDeleteModal(true)}
            disabled={updatingStatus || isDeleting}
          >
            {t('deleteNotification', 'Delete Notification')}
          </CustomButton>

          <div className="flex items-center gap-2">
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              onClick={handleToggleRead}
              disabled={updatingStatus || isDeleting}
              loading={updatingStatus}
            >
              {notification.is_read
                ? t('markAsUnread', 'Mark as Unread')
                : t('markAsRead', 'Mark as Read')}
            </CustomButton>

            {onBackToList && (
              <CustomButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onBackToList}
              >
                {t('back', 'Back')}
              </CustomButton>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <DeleteImpactModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleConfirmDelete}
          title={t('deleteNotification', 'Delete Notification')}
          subtitle={t(
            'deleteConfirm',
            'Are you sure you want to delete this notification? This action cannot be undone.'
          )}
          entityType="Notification"
          entityName={notification.title}
          confirmButtonText={t('delete', 'Delete')}
          requireAck={false}
          isDeleting={isDeleting}
        />
      )}
    </DrawerContainer>
  );
}
