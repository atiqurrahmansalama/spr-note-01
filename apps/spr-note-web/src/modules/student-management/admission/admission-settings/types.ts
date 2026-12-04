import type React from 'react';

export type PolicyBadgeVariant = 'accent' | 'sub' | 'success' | 'warning' | 'danger';

export interface PolicySectionCardProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  badgeLabel?: string;
  badgeValue?: string;
  badgeVariant?: PolicyBadgeVariant;
  children: React.ReactNode;
}

export interface BranchSummaryCardContent {
  subtitle?: string;
  badgeText?: string;
  badgeVariant?: PolicyBadgeVariant;
  onClickOverride?: () => void;
}

export interface BranchSummaryGridProps {
  title?: string;
  branches: any[];
  activeBranchId?: any;
  onSelectBranch?: (branchId: any) => void;
  renderCardContent: (branch: any, isSelected: boolean) => BranchSummaryCardContent;
}

export interface AdmissionSettingsPanelProps {
  activeTenantId?: string | null;
}
