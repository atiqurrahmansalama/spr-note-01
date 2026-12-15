import type { ComponentType } from 'react';
import type { AttendanceTimingPolicy } from '@/stores/calendar';

export interface AttendanceSettingsViewProps {
  isEmbedded?: boolean;
  activeSectionOverride?: string | null;
  defaultTab?: string;
}

export interface AttendanceSettingsSectionItem {
  id: string;
  group: string;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

export interface AttendanceDefaultViewPanelProps {
  activeTenantId?: string | null;
}

export interface AttendanceTimingPoliciesPanelProps {
  activeTenantId?: string | null;
}

export interface QrScannerSettingsPanelProps {
  activeTenantId?: string | null;
}

export interface TimingWindowSegment {
  key: string;
  label: string;
  timeSpanLabel: string;
  tone: 'accent' | 'warning' | 'muted' | 'neutral';
  flexWeight: number;
}

export interface TimingWindowTimelineBarProps {
  segments: TimingWindowSegment[];
  summaryText?: string;
}

export type AttendancePolicyDraft = AttendanceTimingPolicy;
