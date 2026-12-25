import type React from 'react';
import type { LanguageCode } from '@/i18n';

export type GuideText = Record<LanguageCode, string>;

export interface GuideStep {
  title: GuideText;
  description: GuideText;
  tip?: GuideText;
  actionLabel?: GuideText;
  actionPath?: string;
}

export interface GuideFaqItem {
  id: string;
  question: GuideText;
  answer: GuideText;
}

export interface GuideArticle {
  id: string;
  categoryId: string;
  title: GuideText;
  summary: GuideText;
  path?: string;
  routeMatchPrefixes?: string[];
  roles?: string[];
  featureKey?: string;
  estimatedMinutes?: number;
  tags?: string[];
  steps: GuideStep[];
  faqs?: GuideFaqItem[];
}

export interface GuideCategory {
  id: string;
  title: GuideText;
  description: GuideText;
  icon: React.ComponentType<{ className?: string }>;
  featureKey?: string;
  roles?: string[];
  order: number;
}

export interface OnboardingChecklistItem {
  id: string;
  title: GuideText;
  description: GuideText;
  path: string;
  roles?: string[];
  featureKey?: string;
}
