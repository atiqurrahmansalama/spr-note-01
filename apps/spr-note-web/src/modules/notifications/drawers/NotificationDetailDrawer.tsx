import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  ClockIcon,
  LinkIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { DrawerContainer } from '@/components/layout';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { useToast } from '@/context/ToastContext';
import { useNotificationsTranslation } from '../locales';
import {
  deleteInAppNotification,
  getInAppNotificationById,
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
 * Minimalist Right Sidebar drawer for reading a notification's full content,
 * status, and contextual navigation action without technical metadata clutter.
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
  const { t, formatDate, formatNumber } = useNotificationsTranslation();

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
          <div className="h-36 w-full theme-bg-app rounded-3xl border-0" />
          <div className="h-14 w-full theme-bg-app rounded-2xl border-0" />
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
      <div className="space-y-4 pt-1 pb-8 text-left rtl:text-right @container">
        {/* 1. Primary Hero & Message Card (Borderless Soft-Surface) */}
        <div className="p-5 @[460px]:p-6 rounded-3xl theme-bg-surface shadow-xs border-0 ring-0 space-y-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border-0 ${badge.className}`}
              >
                <TypeIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/12 theme-accent border-0">
                  {badge.label}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary">
                  <ClockIcon className="w-3 h-3 opacity-70" />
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
            </div>

            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border-0 shrink-0 ${
                notification.is_read
                  ? 'theme-bg-app theme-text-secondary'
                  : 'bg-[var(--accent-main)]/15 theme-accent'
              }`}
            >
              {notification.is_read ? t('statusRead', 'Read') : t('statusUnread', 'Unread')}
            </span>
          </div>

          <div className="space-y-3">
            <h2 className="text-base @[460px]:text-lg font-bold theme-text-primary leading-snug tracking-tight">
              {notification.title}
            </h2>

            <div className="p-4 rounded-2xl theme-bg-app border-0">
              <p className="text-[13px] theme-text-primary/90 leading-relaxed whitespace-pre-wrap">
                {notification.message}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-[11px] theme-text-secondary">
            <span className="px-2.5 py-1 rounded-xl theme-bg-app border-0 font-medium">
              {formatDate(notification.created_at, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
            {notification.read_at && (
              <span className="px-2.5 py-1 rounded-xl theme-bg-app border-0 font-medium">
                {t('readAt', 'Read at')}:{' '}
                {formatDate(notification.read_at, { timeStyle: 'short' })}
              </span>
            )}
          </div>
        </div>

        {/* 2. Clean Action CTA Card (Only when action_url exists) */}
        {notification.action_url && (
          <div className="p-4 rounded-3xl border-0 bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-2xl bg-[var(--accent-main)]/18 theme-accent flex items-center justify-center shrink-0 border-0">
                <LinkIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold theme-text-primary truncate">
                  {t('openAction', 'Open Associated Page')}
                </div>
                <div className="text-[11px] theme-text-secondary truncate">
                  {t('relatedPageSubtitle', 'Continue directly to the linked module')}
                </div>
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
        )}

        {/* 3. Minimal Footer Controls */}
        <div className="pt-1 px-0.5 flex items-center justify-between gap-2 flex-wrap">
          <CustomButton
            type="button"
            variant="danger-subtle"
            size="sm"
            icon={TrashIcon}
            onClick={() => setShowDeleteModal(true)}
            disabled={updatingStatus || isDeleting}
          >
            {t('delete', 'Delete')}
          </CustomButton>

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
        </div>
      </div>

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
