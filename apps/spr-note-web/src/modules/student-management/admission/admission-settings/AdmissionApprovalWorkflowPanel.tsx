import React from 'react';
import { ShieldCheckIcon } from '@/components/ui/Icons';
import { ApprovalWorkflowConfigurator } from '@/components/common/approval-workflow';
import { useStudentAdmissionTranslation } from '../locales';
import type { AdmissionSettingsPanelProps } from './types';

export const admissionApprovalWorkflowSectionConfig = {
  id: 'admission-approval-workflow',
  group: 'Admissions & Recruitment',
  title: 'Admission Approval Workflow',
  description:
    'Configure multi-stage sequential staff approvals before new student admissions are officially enrolled',
  icon: ShieldCheckIcon,
};

/**
 * Dedicated Institution Settings panel for configuring Student Admission Approval Workflow.
 */
export const AdmissionApprovalWorkflowPanel: React.FC<AdmissionSettingsPanelProps> = ({
  activeTenantId,
}) => {
  const { t } = useStudentAdmissionTranslation();

  return (
    <ApprovalWorkflowConfigurator
      activeTenantId={activeTenantId}
      taxonomyKey="admission_settings"
      icon={ShieldCheckIcon}
      title={t('policies.approvalTitle', 'Admission Approval Workflow')}
      description={t(
        'policies.approvalDesc',
        'Require sequential review by designated staff members before a new student is officially enrolled.'
      )}
      enabledBadgeLabel={t('policies.approvalEnabledBadge', 'Approval Active')}
      disabledBadgeLabel={t('policies.approvalDisabledBadge', 'Direct Enrollment')}
      disabledHintText={t(
        'policies.approvalDisabledHint',
        'Direct enrollment is active. Submitted admissions immediately create active student records without review queues.'
      )}
      quickApprovalTitle={t('policies.quickAdmissionApprovalTitle', 'Require Approval for Quick Admission')}
      quickApprovalDescription={t(
        'policies.quickAdmissionApprovalDesc',
        'When enabled, Quick Admission submissions also enter the sequential approval queue instead of immediately enrolling the student.'
      )}
      finalStepLabel={t('policies.finalEnrollmentStep', 'Student Enrolled')}
    />
  );
};

export default AdmissionApprovalWorkflowPanel;
