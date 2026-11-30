import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../../i18n';
import { useTenant } from '../../../../context/TenantContext';
import { getAnnouncements } from '../../../../api/announcements';
import { ANNOUNCEMENT_PRIORITIES, type AcademyAnnouncement } from '../../../announcements/types';
import type { NoticeItem } from '../../types';
import { BellIcon, PinSolidIcon } from '../../../../components/ui/Icons';
import EmptyState from '../../../../components/ui/EmptyState';

export interface NoticeBoardWidgetProps {
  items?: NoticeItem[];
  title?: string;
  onViewAll?: () => void;
  className?: string;
}

export default function NoticeBoardWidget({
  items,
  title,
  onViewAll,
  className = '',
}: NoticeBoardWidgetProps) {
  const { t, formatDate } = useTranslation('dashboard');
  const navigate = useNavigate();
  const { activeTenantId } = useTenant();

  const [liveItems, setLiveItems] = useState<AcademyAnnouncement[]>([]);
  const [loading, setLoading] = useState<boolean>(!items);

  useEffect(() => {
    if (items) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    getAnnouncements({ status: 'ACTIVE' })
      .then((res) => {
        if (active) setLiveItems(res.slice(0, 5));
      })
      .catch(() => {
        if (active) setLiveItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [items, activeTenantId]);

  const handleOpenBoard = () => {
    if (onViewAll) {
      onViewAll();
    } else {
      navigate('/announcements');
    }
  };

  const notices: Array<{
    id: string;
    title: string;
    date: string;
    content: string;
    priorityClass: string;
    isPinned?: boolean;
  }> = items
    ? items.map((n) => ({
        id: String(n.id),
        title: n.title,
        date: n.date,
        content: n.content,
        priorityClass:
          n.priority === 'HIGH'
            ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
            : 'theme-bg-app theme-text-secondary',
      }))
    : liveItems.map((a) => ({
        id: a.id,
        title: a.title,
        date: formatDate(a.created_at, { day: '2-digit', month: 'short' }),
        content: a.body,
        priorityClass: (
          ANNOUNCEMENT_PRIORITIES[a.priority] || ANNOUNCEMENT_PRIORITIES.NORMAL
        ).badgeClass,
        isPinned: a.is_pinned,
      }));

  return (
    <div
      className={`@container p-5 rounded-3xl theme-bg-surface shadow-xs border-0 h-full flex flex-col justify-start space-y-3.5 select-none ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <BellIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-sm font-bold theme-text-primary truncate">
            {title || t('noticeBoard', 'Institutional Notice Board')}
          </h3>
        </div>

        <button
          type="button"
          onClick={handleOpenBoard}
          className="text-xs font-semibold theme-accent hover:underline cursor-pointer shrink-0 border-0 bg-transparent"
        >
          {t('viewReport', 'All Notices')}
        </button>
      </div>

      {/* Notices List */}
      {loading ? (
        <div className="space-y-2.5 animate-pulse">
          {[1, 2, 3].map((slot) => (
            <div key={slot} className="h-16 rounded-2xl theme-bg-app" />
          ))}
        </div>
      ) : notices.length === 0 ? (
        <EmptyState
          variant="flat"
          size="compact"
          icon={BellIcon}
          iconVariant="accent"
          title={t('noNoticesTitle', 'No Active Announcements')}
          description={t(
            'noNoticesDesc',
            'Published academy announcements will appear here automatically.'
          )}
          className="rounded-2xl theme-bg-app border-0"
        />
      ) : (
        <div className="space-y-2.5">
          {notices.map((notice) => (
            <div
              key={notice.id}
              onClick={handleOpenBoard}
              className="p-3.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/40 transition-all space-y-1.5 cursor-pointer border-0"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {notice.isPinned && (
                    <PinSolidIcon className="w-3 h-3 theme-accent shrink-0" />
                  )}
                  <h4 className="text-xs font-bold theme-text-primary leading-snug truncate">
                    {notice.title}
                  </h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${notice.priorityClass}`}
                >
                  {notice.date}
                </span>
              </div>
              <p className="text-[11px] theme-text-secondary line-clamp-2 leading-relaxed">
                {notice.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
