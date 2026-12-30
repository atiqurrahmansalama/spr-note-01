import React from 'react';
import {
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  ShieldCheckIcon,
} from '../../../../../components/ui/Icons';
import { formatLocalIsoDate } from '../../utils/examScheduleUtils';
import { Exam, ExamLifecycleDates, ExamLifecycleStageKey } from '../types';

export interface LifecycleStageDefinition {
  key: ExamLifecycleStageKey;
  stageNumber: number;
  labelKey: string;
  defaultLabel: string;
  titleKey: string;
  defaultTitle: string;
  descKey: string;
  defaultDesc: string;
  helperKey: string;
  defaultHelper: string;
  dateLabelKey: string;
  defaultDateLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

/**
 * Canonical 5-stage Examination Lifecycle definition (Single Source of Truth).
 * Ordered strictly: Draft Setup -> Mark Entry -> Academic Review -> Certified -> Published.
 */
export const EXAM_LIFECYCLE_STAGES: LifecycleStageDefinition[] = [
  {
    key: 'DRAFT',
    stageNumber: 1,
    labelKey: 'stageDraft',
    defaultLabel: 'Draft',
    titleKey: 'stageDraftTitle',
    defaultTitle: 'Draft Setup',
    descKey: 'stageDraftDesc',
    defaultDesc: 'Configure routine, departments, and subjects. Mark entry is closed.',
    helperKey: 'stageDraftHelper',
    defaultHelper: 'Allows routine edits while keeping teacher mark sheets closed.',
    dateLabelKey: 'stageDateDraft',
    defaultDateLabel: 'Draft Setup Effective Date',
    icon: EditIcon,
  },
  {
    key: 'MARK_ENTRY',
    stageNumber: 2,
    labelKey: 'stageMarkEntry',
    defaultLabel: 'Mark Entry',
    titleKey: 'stageMarkEntryTitle',
    defaultTitle: 'Mark Entry',
    descKey: 'stageMarkEntryDesc',
    defaultDesc: 'Routine is active. Teachers can enter and submit student marks.',
    helperKey: 'stageMarkEntryHelper',
    defaultHelper: 'Opens grading sheets for assigned teachers.',
    dateLabelKey: 'stageDateMarkEntry',
    defaultDateLabel: 'Mark Entry Start Date',
    icon: ChartBarIcon,
  },
  {
    key: 'UNDER_REVIEW',
    stageNumber: 3,
    labelKey: 'stageReview',
    defaultLabel: 'Review',
    titleKey: 'stageReviewTitle',
    defaultTitle: 'Academic Review',
    descKey: 'stageReviewDesc',
    defaultDesc: 'Preliminary tabulation open for academic committee verification.',
    helperKey: 'stageReviewHelper',
    defaultHelper: 'Flags submitted marks for review and suspends routine changes.',
    dateLabelKey: 'stageDateReview',
    defaultDateLabel: 'Academic Review Start Date',
    icon: ClockIcon,
  },
  {
    key: 'CERTIFIED',
    stageNumber: 4,
    labelKey: 'stageCertified',
    defaultLabel: 'Certified',
    titleKey: 'stageCertifiedTitle',
    defaultTitle: 'Certified',
    descKey: 'stageCertifiedDesc',
    defaultDesc: 'Final marks verified and certified. Locked against routine edits.',
    helperKey: 'stageCertifiedHelper',
    defaultHelper: 'Locks marks after committee sign-off before public release.',
    dateLabelKey: 'stageDateCertified',
    defaultDateLabel: 'Certification Effective Date',
    icon: ShieldCheckIcon,
  },
  {
    key: 'FINAL_PUBLISHED',
    stageNumber: 5,
    labelKey: 'stagePublished',
    defaultLabel: 'Published',
    titleKey: 'stagePublishedTitle',
    defaultTitle: 'Published',
    descKey: 'stagePublishedDesc',
    defaultDesc: 'Official results and report cards published to students and guardians.',
    helperKey: 'stagePublishedHelper',
    defaultHelper: 'Publishes final results and locks all records permanently.',
    dateLabelKey: 'stageDatePublished',
    defaultDateLabel: 'Result Publish Date',
    icon: CheckCircleIcon,
  },
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Extracts a clean YYYY-MM-DD date string or empty string.
 */
export function normalizeIsoDate(value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

/**
 * Normalizes legacy and current status strings into one of the 5 canonical stage keys.
 */
export function normalizeLifecycleStatus(status?: string): ExamLifecycleStageKey {
  switch (status) {
    case 'MARK_ENTRY':
      return 'MARK_ENTRY';
    case 'FIRST_PUBLISHED':
    case 'UNDER_REVIEW':
      return 'UNDER_REVIEW';
    case 'CERTIFIED':
      return 'CERTIFIED';
    case 'FINAL_PUBLISHED':
    case 'LOCKED':
      return 'FINAL_PUBLISHED';
    case 'DRAFT':
    default:
      return 'DRAFT';
  }
}

/**
 * Returns the 0-based index of a lifecycle stage key.
 */
export function getLifecycleStageIndexFromKey(status?: string): number {
  const normalized = normalizeLifecycleStatus(status);
  const idx = EXAM_LIFECYCLE_STAGES.findIndex((s) => s.key === normalized);
  return idx >= 0 ? idx : 0;
}

/**
 * Returns the normalized lifecycle date map for an exam, including legacy publishDate fallback.
 */
export function getNormalizedLifecycleDates(exam?: Exam | null): ExamLifecycleDates {
  const raw = exam?.lifecycleDates || {};
  const result: ExamLifecycleDates = {};

  EXAM_LIFECYCLE_STAGES.forEach((stage) => {
    const val = normalizeIsoDate(raw[stage.key]);
    if (val) {
      result[stage.key] = val;
    }
  });

  if (!result.FINAL_PUBLISHED && exam?.publishDate) {
    const fallbackPub = normalizeIsoDate(exam.publishDate);
    if (fallbackPub) {
      result.FINAL_PUBLISHED = fallbackPub;
    }
  }

  return result;
}

/**
 * Single Source of Truth resolver for the Result Publish Date (YYYY-MM-DD).
 */
export function getExamResultPublishDate(exam?: Exam | null): string {
  const dates = getNormalizedLifecycleDates(exam);
  return dates.FINAL_PUBLISHED || '';
}

/**
 * Pure deterministic resolver computing the active effective lifecycle stage.
 * When automatic scheduling is enabled (default when dates exist), the latest stage
 * whose effective date is <= today takes effect automatically.
 */
export function resolveEffectiveExamStatus(
  exam?: Partial<Exam> | null,
  todayIso: string = formatLocalIsoDate(new Date())
): ExamLifecycleStageKey {
  const manualStatus = normalizeLifecycleStatus(exam?.status);
  const autoEnabled = exam?.autoLifecycleEnabled !== false;

  if (!autoEnabled) {
    return manualStatus;
  }

  const dates = getNormalizedLifecycleDates(exam as Exam);
  let latestReached: ExamLifecycleStageKey | null = null;

  for (const stage of EXAM_LIFECYCLE_STAGES) {
    const dt = dates[stage.key];
    if (dt && ISO_DATE_RE.test(dt) && dt <= todayIso) {
      latestReached = stage.key;
    }
  }

  return latestReached || manualStatus;
}

/**
 * Returns whether any configured stage date is chronologically earlier than an earlier stage.
 */
export function hasChronologicalLifecycleDateWarning(dates?: ExamLifecycleDates): boolean {
  if (!dates) return false;
  let lastDate = '';
  for (const stage of EXAM_LIFECYCLE_STAGES) {
    const dt = normalizeIsoDate(dates[stage.key]);
    if (!dt) continue;
    if (lastDate && dt < lastDate) {
      return true;
    }
    lastDate = dt;
  }
  return false;
}

/**
 * Computes the date status tag for a single stage relative to today.
 */
export function getLifecycleDateState(
  stageKey: ExamLifecycleStageKey,
  effectiveStatus: ExamLifecycleStageKey,
  dateValue?: string,
  todayIso: string = formatLocalIsoDate(new Date())
): 'active' | 'passed' | 'scheduled' | 'none' {
  const dt = normalizeIsoDate(dateValue);
  if (!dt) return 'none';
  if (stageKey === effectiveStatus && dt <= todayIso) return 'active';
  if (dt <= todayIso) return 'passed';
  return 'scheduled';
}
