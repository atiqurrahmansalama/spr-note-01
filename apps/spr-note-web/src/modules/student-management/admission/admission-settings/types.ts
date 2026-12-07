import type React from 'react';

export type PolicyBadgeVariant = 'accent' | 'sub' | 'success' | 'warning' | 'danger';

export interface PolicySectionCardProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  badgeLabel?: string;
  badgeValue?: string;
  badgeVariant?: PolicyBadgeVariant;
  headerAction?: React.ReactNode;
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

export type ApproverType = 'ROLE' | 'USER';

export interface ApprovalStageRule {
  id: string;
  stage_order: number;
  title: string;
  approver_type: ApproverType;
  approver_role_id?: string | number | null;
  approver_role_name?: string;
  approver_user_id?: string | number | null;
  approver_user_name?: string;
}

export interface ApproverRoleOption {
  value: string;
  label: string;
  roleId?: string | number;
  roleName: string;
}

export interface ApproverStaffOption {
  value: string;
  label: string;
  userId: string | number;
  userName: string;
  designation?: string;
}

export interface AdmissionApprovalWorkflowSectionProps {
  approvalEnabled: boolean;
  approvalStages: ApprovalStageRule[];
  roleOptions: ApproverRoleOption[];
  staffOptions: ApproverStaffOption[];
  loadingApprovers?: boolean;
  onToggleApproval: (enabled: boolean) => void;
  onAddStage: () => void;
  onUpdateStage: (stageId: string, updates: Partial<ApprovalStageRule>) => void;
  onRemoveStage: (stageId: string) => void;
  onMoveStage: (stageId: string, direction: 'up' | 'down') => void;
}
