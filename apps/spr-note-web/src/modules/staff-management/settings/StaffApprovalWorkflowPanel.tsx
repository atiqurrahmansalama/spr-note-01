import React from 'react';
import { ShieldCheckIcon } from '@/components/ui/Icons';
import { ApprovalWorkflowConfigurator } from '@/components/common/approval-workflow';
import { useStaffTranslation } from '../locales';

export const staffApprovalWorkflowSectionConfig = {
  id: 'staff-onboarding-approval',
  group: 'Staff Management',
  title: 'Staff Onboarding Approval',
  description:
    'Configure multi-stage sequential staff approvals before new staff or faculty onboarding requests are provisioned',
  icon: ShieldCheckIcon,
};

export interface StaffApprovalWorkflowPanelProps {
  activeTenantId?: string | null;
}

/**
 * Dedicated Institution Settings panel for configuring Staff Onboarding Approval Workflow.
 */
export const StaffApprovalWorkflowPanel: React.FC<StaffApprovalWorkflowPanelProps> = ({
  activeTenantId,
}) => {
  const { t } = useStaffTranslation();

  return (
    <ApprovalWorkflowConfigurator
      activeTenantId={activeTenantId}
      taxonomyKey="staff_onboarding_settings"
      icon={ShieldCheckIcon}
      title={t('approvalWorkflow.title', 'Staff Onboarding Approval Workflow')}
      description={t(
        'approvalWorkflow.desc',
        'Require sequential review by designated staff members before a new staff onboarding application is officially provisioned.'
      )}
      enabledBadgeLabel={t('approvalWorkflow.enabledBadge', 'Approval Active')}
      disabledBadgeLabel={t('approvalWorkflow.disabledBadge', 'Direct Onboarding')}
      disabledHintText={t(
        'approvalWorkflow.disabledHint',
        'Direct onboarding is active for admin entries (unless an invite link disables auto-approve). Turn this on to enforce sequential staff approval across all onboarding requests.'
      )}
      quickApprovalTitle={t('approvalWorkflow.quickOnboardingTitle', 'Require Approval for Quick Onboarding')}
      quickApprovalDescription={t(
        'approvalWorkflow.quickOnboardingDesc',
        'When enabled, Quick Staff Onboarding submissions also pass through the sequential review chain instead of immediate provisioning.'
      )}
      finalStepLabel={t('approvalWorkflow.finalStep', 'Staff Provisioned')}
    />
  );
};

export default StaffApprovalWorkflowPanel;
