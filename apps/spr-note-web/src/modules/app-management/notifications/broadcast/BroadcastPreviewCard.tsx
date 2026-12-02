import React, { useMemo } from 'react';
import { RadioTowerIcon, BellIcon } from '@/components/ui/Icons';
import { SAMPLE_PREVIEW_CONTEXT } from '../utils/notificationScopeRegistry';
import {
  computeSmsMetrics,
  mergeNotificationTemplate,
} from '../utils/templateMergeAdapter';
import { useNotificationsAdminTranslation } from '../locales';
import type { ManualBroadcastPayload } from '@/types/notifications';

export interface BroadcastPreviewCardProps {
  payload: ManualBroadcastPayload;
}

export default function BroadcastPreviewCard({ payload }: BroadcastPreviewCardProps) {
  const { t, formatNumber } = useNotificationsAdminTranslation();

  const mergedTitle = useMemo(
    () =>
      mergeNotificationTemplate(
        payload.title || 'Institutional Announcement',
        SAMPLE_PREVIEW_CONTEXT
      ),
    [payload.title]
  );

  const mergedBody = useMemo(
    () =>
      mergeNotificationTemplate(
        payload.message || '',
        SAMPLE_PREVIEW_CONTEXT
      ),
    [payload.message]
  );

  const metrics = useMemo(() => computeSmsMetrics(mergedBody), [mergedBody]);

  return (
    <div className="p-5 rounded-3xl border-0 theme-bg-surface shadow-xs space-y-3.5">
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <RadioTowerIcon className="w-4 h-4 theme-accent shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider theme-text-primary truncate">
            {t('broadcast.previewTitle', 'Live Recipient Merge Preview')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[10px] theme-text-secondary shrink-0">
          <span>{formatNumber(metrics.charCount)}</span>
          <span>·</span>
          <span>
            {formatNumber(metrics.smsSegments)} SMS ({metrics.isUnicode ? 'Unicode' : 'GSM-7'})
          </span>
        </div>
      </div>

      {/* Simulated Device Frame */}
      <div className="p-4 rounded-2xl theme-bg-app border-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
              <BellIcon className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold theme-text-primary truncate">
              {mergedTitle}
            </span>
          </div>
          <span className="text-[10px] font-mono theme-text-secondary shrink-0">
            {payload.scheduled_for ? 'Scheduled' : 'Live'}
          </span>
        </div>

        <p className="text-xs theme-text-primary whitespace-pre-wrap leading-relaxed rounded-xl theme-bg-surface p-3.5">
          {mergedBody || 'Type your announcement or select a smart template to inspect merged output...'}
        </p>

        {payload.action_url && (
          <div className="pt-0.5 text-[11px] font-semibold theme-accent truncate">
            {payload.action_url}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1 text-[11px] theme-text-secondary">
        <span>
          {t(
            'broadcast.previewSampleNote',
            'Rendered live with sample recipient profile via DocLab Engine'
          )}
        </span>
        <div className="flex items-center justify-between gap-2">
          <span>
            Audience: <strong className="theme-text-primary">{payload.target_audience}</strong>
          </span>
          <span>
            Channels:{' '}
            <strong className="theme-text-primary">
              {payload.channels.join(', ') || 'None'}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}
