import React from 'react';
import { useAttendanceSettingsTranslation } from '../locales';
import type { TimingWindowTimelineBarProps, TimingWindowSegment } from '../types';

/**
 * Borderless Live Session Lifecycle Timeline Bar
 * Renders time/duration phases dynamically using theme tokens only.
 */
export const TimingWindowTimelineBar: React.FC<TimingWindowTimelineBarProps> = ({
  segments,
  summaryText,
}) => {
  const { t } = useAttendanceSettingsTranslation();

  const toneClasses: Record<TimingWindowSegment['tone'], string> = {
    accent: 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent',
    warning: 'theme-warning-badge',
    muted: 'theme-bg-app theme-text-primary',
    neutral: 'theme-bg-sub theme-text-secondary',
  };

  const totalWeight = segments.reduce((sum, s) => sum + Math.max(1, s.flexWeight), 0);

  return (
    <div className="p-3.5 rounded-2xl theme-bg-app/75 border-0 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
          {t('timelineRuleTitle', 'Live Session Lifecycle Preview')}
        </span>
      </div>

      {/* Responsive Segmented Pill Track */}
      <div className="grid grid-cols-1 @[580px]:flex gap-1.5 w-full">
        {segments.map((seg) => {
          const widthPct = Math.max(14, Math.round((Math.max(1, seg.flexWeight) / totalWeight) * 100));
          return (
            <div
              key={seg.key}
              style={{ flexGrow: Math.max(1, seg.flexWeight), minWidth: 0 }}
              data-weight={widthPct}
              className={`px-3 py-2 rounded-xl border-0 flex items-center @[580px]:flex-col @[580px]:items-start justify-between gap-1 ${toneClasses[seg.tone]}`}
            >
              <span className="text-[11px] font-bold truncate max-w-full">
                {seg.label}
              </span>
              <span className="text-[10px] font-mono opacity-85 shrink-0">
                {seg.timeSpanLabel}
              </span>
            </div>
          );
        })}
      </div>

      {summaryText && (
        <p className="text-xs theme-text-secondary leading-relaxed">
          {summaryText}
        </p>
      )}
    </div>
  );
};

export default TimingWindowTimelineBar;
