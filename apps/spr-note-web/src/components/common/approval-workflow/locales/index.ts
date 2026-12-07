import { registerModuleLocales } from '@/i18n';
import { useTranslation } from '@/i18n/useTranslation';
import { approvalWorkflowEn } from './en';
import { approvalWorkflowBn } from './bn';
import { approvalWorkflowAr } from './ar';
import { approvalWorkflowUr } from './ur';

const APPROVAL_WORKFLOW_NAMESPACE = 'approvalWorkflow';

registerModuleLocales(APPROVAL_WORKFLOW_NAMESPACE, {
  en: approvalWorkflowEn,
  bn: approvalWorkflowBn,
  ar: approvalWorkflowAr,
  ur: approvalWorkflowUr,
});

export function useApprovalWorkflowTranslation() {
  return useTranslation(APPROVAL_WORKFLOW_NAMESPACE);
}
