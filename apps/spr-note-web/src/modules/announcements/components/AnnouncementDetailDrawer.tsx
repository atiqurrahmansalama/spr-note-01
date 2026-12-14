import React from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import {
  ClockIcon,
  EditIcon,
  HistoryIcon,
  PinIcon,
  PinSolidIcon,
  SendIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useTranslation } from '@/i18n';
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  type AcademyAnnouncement,
} from '../types';

export interface AnnouncementDetailDrawerProps {
  item: AcademyAnnouncement;
  canManage: boolean;
  onEdit: (item: AcademyAnnouncement) => void;
  onTogglePin: (item: AcademyAnnouncement) => void;
  onToggleArchive: (item: AcademyAnnouncement) => void;
  onTogglePublish: (item: AcademyAnnouncement) => void;
  onDelete: (item: AcademyAnnouncement) => void;
  onClose: () => void;
}

export const AnnouncementDetailDrawer: React.FC<AnnouncementDetailDrawerProps> = ({
  item,
  canManage,
  onEdit,
  onTogglePin,
  onToggleArchive,
  onTogglePublish,
  onDelete,
  onClose,
}) => {
  const { t, formatDate } = useTranslation('announcements');

  const categoryMeta =
    ANNOUNCEMENT_CATEGORIES[item.category] || ANNOUNCEMENT_CATEGORIES.GENERAL;
  const priorityMeta =
    ANNOUNCEMENT_PRIORITIES[item.priority] || ANNOUNCEMENT_PRIORITIES.NORMAL;
  const resolvedTargetLabel =
    item.target_role_name ||
    item.target_department_name ||
    item.target_section_name ||
    item.target_class_name ||
    item.audience_label ||
    t('audienceAll', 'All Members');

  return (
    <DrawerContainer
      padding="none"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <CustomButton
                variant="sub"
                size="xs"
                icon={item.is_pinned ? PinSolidIcon : PinIcon}
                onClick={() => onTogglePin(item)}
              >
                {item.is_pinned ? t('unpinAction', 'Unpin') : t('pinAction', 'Pin Notice')}
              </CustomButton>
              <CustomButton
                variant="sub"
                size="xs"
                icon={EditIcon}
                onClick={() => onEdit(item)}
              >
                {t('editAction', 'Edit')}
              </CustomButton>
              {!item.is_published && (
                <CustomButton
                  variant="primary"
                  size="xs"
                  icon={SendIcon}
                  onClick={() => onTogglePublish(item)}
                >
                  {t('publishAction', 'Publish Now')}
                </CustomButton>
              )}
              <CustomButton
                variant="sub"
                size="xs"
                icon={HistoryIcon}
                onClick={() => onToggleArchive(item)}
              >
                {item.is_archived ? t('restoreAction', 'Restore') : t('archiveAction', 'Archive')}
              </CustomButton>
              <CustomButton
                variant="danger"
                size="xs"
                icon={TrashIcon}
                onClick={() => onDelete(item)}
              >
                {t('deleteAction', 'Delete')}
              </CustomButton>
            </div>
          ) : (
            <div />
          )}

          <CustomButton variant="secondary" size="xs" onClick={onClose}>
            {t('close', 'Close')}
          </CustomButton>
        </div>
      }
    >
      <div className="@container space-y-5 pt-2">
        {/* Badges */}
        <div className="flex flex-wrap items-center gap-2">
          {item.is_pinned && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--accent-main)]/15 text-[var(--accent-main)]">
              <PinSolidIcon className="w-3 h-3" />
              <span>{t('pinnedBadge', 'Pinned')}</span>
            </span>
          )}
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold ${categoryMeta.badgeClass}`}
          >
            {t(categoryMeta.i18nKey, categoryMeta.defaultLabel)}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold ${priorityMeta.badgeClass}`}
          >
            {t(priorityMeta.i18nKey, priorityMeta.defaultLabel)}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold theme-bg-app theme-text-primary">
            <UsersIcon className="w-3 h-3" />
            <span>{resolvedTargetLabel}</span>
          </span>
          {item.is_scheduled && item.scheduled_publish_at && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <ClockIcon className="w-3 h-3" />
              <span>
                {t('scheduledLabel', 'Scheduled for')}{' '}
                {formatDate(item.scheduled_publish_at, {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-lg font-black theme-text-primary leading-snug">
          {item.title}
        </h3>

        {/* Metadata Bar */}
        <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex flex-wrap items-center justify-between gap-2 text-xs theme-text-secondary">
          <span>
            {t('postedBy', 'Posted by')}{' '}
            <strong className="theme-text-primary font-semibold">
              {item.sender_name || 'Administration'}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ClockIcon className="w-3.5 h-3.5" />
            <span>
              {formatDate(item.created_at, {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </span>
        </div>

        {/* Full Body */}
        <div className="p-4 rounded-2xl theme-bg-app border-0 text-sm theme-text-primary leading-relaxed whitespace-pre-line">
          {item.body}
        </div>

        {item.expires_at && (
          <div className="text-xs theme-text-secondary">
            {t('expiresLabel', 'Expires')}:{' '}
            <span className="font-semibold theme-text-primary">
              {formatDate(item.expires_at, { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>
        )}
      </div>
    </DrawerContainer>
  );
};

export default AnnouncementDetailDrawer;
