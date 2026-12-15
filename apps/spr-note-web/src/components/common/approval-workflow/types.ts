import type React from 'react';

export type WorkflowTaxonomyKey = 'admission_settings' | 'staff_onboarding_settings';

export interface StaffApprovalStageRule {
  id: string;
  stage_order: number;
  title: string;
  approver_type: 'USER';
  approver_user_id: string | number;
  approver_user_name: string;
}

export interface ApproverStaffOption {
  value: string;
  label: string;
  userId: string | number;
  userName: string;
  designation?: string;
}

export interface ApprovalWorkflowConfiguratorProps {
  activeTenantId?: string | null;
  taxonomyKey: WorkflowTaxonomyKey;
  title: string;
  description: string;
  enabledBadgeLabel?: string;
  disabledBadgeLabel?: string;
  disabledHintText: string;
  submissionStepLabel?: string;
  finalStepLabel: string;
  defaultStagePrefix?: string;
  quickApprovalTitle?: string;
  quickApprovalDescription?: string;
  icon?: React.ComponentType<{ className?: string }>;
}
