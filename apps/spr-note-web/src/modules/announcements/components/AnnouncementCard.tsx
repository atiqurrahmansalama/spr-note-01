import React from 'react';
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

export interface AnnouncementCardProps {
  item: AcademyAnnouncement;
  canManage: boolean;
  onSelect: (item: AcademyAnnouncement) => void;
  onEdit: (item: AcademyAnnouncement) => void;
  onTogglePin: (item: AcademyAnnouncement) => void;
  onToggleArchive: (item: AcademyAnnouncement) => void;
  onTogglePublish: (item: AcademyAnnouncement) => void;
  onDelete: (item: AcademyAnnouncement) => void;
}

export const AnnouncementCard: React.FC<AnnouncementCardProps> = ({
  item,
  canManage,
  onSelect,
  onEdit,
  onTogglePin,
  onToggleArchive,
  onTogglePublish,
  onDelete,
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

  const stop = (e: React.MouseEvent, fn: () => void) => {
    e.stopPropagation();
    fn();
  };

  return (
    <article
      onClick={() => onSelect(item)}
      className={`@container group rounded-3xl p-5 shadow-xs border-0 transition-all cursor-pointer flex flex-col justify-between gap-4 ${
        item.is_pinned
          ? 'bg-[var(--accent-main)]/8 dark:bg-[var(--accent-main)]/15 hover:bg-[var(--accent-main)]/12'
          : 'theme-bg-surface hover:shadow-md'
      }`}
    >
      <div className="space-y-3">
        {/* Top Metadata Pills Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.is_pinned && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/15 text-[var(--accent-main)]">
                <PinSolidIcon className="w-3 h-3" />
                <span>{t('pinnedBadge', 'Pinned')}</span>
              </span>
            )}

            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${categoryMeta.badgeClass}`}
            >
              {t(categoryMeta.i18nKey, categoryMeta.defaultLabel)}
            </span>

            {item.priority !== 'NORMAL' && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${priorityMeta.badgeClass}`}
              >
                {t(priorityMeta.i18nKey, priorityMeta.defaultLabel)}
              </span>
            )}

            {!item.is_published && item.is_scheduled && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 text-amber-600 dark:text-amber-400">
                {t('scheduledBadge', 'Scheduled')}
              </span>
            )}

            {!item.is_published && !item.is_scheduled && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-app theme-text-secondary">
                {t('draftBadge', 'Draft')}
              </span>
            )}

            {item.is_archived && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-app theme-text-secondary">
                {t('archivedBadge', 'Archived')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-medium theme-text-secondary shrink-0">
            <ClockIcon className="w-3 h-3 opacity-75" />
            <span>
              {formatDate(item.created_at, { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>
        </div>

        {/* Headline & Body Preview */}
        <div className="space-y-1.5">
          <h3 className="text-base font-bold theme-text-primary leading-snug line-clamp-2 group-hover:theme-accent transition-colors">
            {item.title}
          </h3>
          <p className="text-xs @[480px]:text-sm theme-text-secondary leading-relaxed line-clamp-3 whitespace-pre-line">
            {item.body}
          </p>
        </div>
      </div>

      {/* Bottom Audience, Author & Quick Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold theme-bg-app theme-text-primary">
            <UsersIcon className="w-3 h-3" />
            <span>{resolvedTargetLabel}</span>
          </span>

          {item.is_scheduled && item.scheduled_publish_at && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <ClockIcon className="w-3 h-3" />
              <span>
                {formatDate(item.scheduled_publish_at, {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </span>
          )}

          <span className="text-[11px] theme-text-secondary truncate">
            {item.sender_name || t('postedBy', 'Posted by')} •{' '}
            {formatDate(item.created_at, { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>

        {canManage && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => stop(e, () => onTogglePin(item))}
              title={item.is_pinned ? t('unpinAction', 'Unpin') : t('pinAction', 'Pin Notice')}
              className={`p-1.5 rounded-xl border-0 transition cursor-pointer ${
                item.is_pinned
                  ? 'bg-[var(--accent-main)]/15 text-[var(--accent-main)]'
                  : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
              }`}
            >
              {item.is_pinned ? (
                <PinSolidIcon className="w-3.5 h-3.5" />
              ) : (
                <PinIcon className="w-3.5 h-3.5" />
              )}
            </button>

            {!item.is_published && (
              <button
                type="button"
                onClick={(e) => stop(e, () => onTogglePublish(item))}
                title={t('publishAction', 'Publish Now')}
                className="p-1.5 rounded-xl border-0 theme-bg-app theme-accent hover:bg-[var(--accent-main)]/15 transition cursor-pointer"
              >
                <SendIcon className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => stop(e, () => onEdit(item))}
              title={t('editAction', 'Edit')}
              className="p-1.5 rounded-xl border-0 theme-bg-app theme-text-secondary hover:theme-text-primary transition cursor-pointer"
            >
              <EditIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => stop(e, () => onToggleArchive(item))}
              title={
                item.is_archived ? t('restoreAction', 'Restore') : t('archiveAction', 'Archive')
              }
              className="p-1.5 rounded-xl border-0 theme-bg-app theme-text-secondary hover:theme-text-primary transition cursor-pointer"
            >
              <HistoryIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => stop(e, () => onDelete(item))}
              title={t('deleteAction', 'Delete')}
              className="p-1.5 rounded-xl border-0 theme-bg-app text-rose-500 hover:bg-rose-500/12 transition cursor-pointer"
            >
              <TrashIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
};

export default AnnouncementCard;
