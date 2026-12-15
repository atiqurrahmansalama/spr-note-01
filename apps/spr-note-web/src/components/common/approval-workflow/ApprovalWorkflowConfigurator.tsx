import React from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import IconButton from '@/components/ui/IconButton';
import {
  ArrowRightIcon,
  BoltIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PlusIcon,
  ShieldCheckIcon,
  TrashIcon,
  UserIcon,
} from '@/components/ui/Icons';
import { useApprovalWorkflowTranslation } from './locales';
import { useApprovalWorkflowConfig } from './useApprovalWorkflowConfig';
import type { ApprovalWorkflowConfiguratorProps } from './types';

interface WorkflowSwitchControlProps {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}

function WorkflowSwitchControl({ checked, label, onChange }: WorkflowSwitchControlProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6.5 w-12 shrink-0 cursor-pointer items-center rounded-full border-0 ring-0 transition-colors focus:outline-none ${
        checked ? 'theme-bg-accent' : 'theme-bg-elevated'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4.5 w-4.5 rounded-full theme-bg-surface shadow-xs transition-transform ${
          checked ? 'translate-x-6.5 rtl:-translate-x-6.5' : 'translate-x-1 rtl:-translate-x-1'
        }`}
      />
    </button>
  );
}

/**
 * Reusable Staff-Only Multi-Stage Approval Workflow Configurator.
 * Used for both Admission Approval Workflow and Staff Onboarding Approval Workflow.
 * Strictly borderless soft-surface design with theme-token palette and @container layout.
 */
export const ApprovalWorkflowConfigurator: React.FC<ApprovalWorkflowConfiguratorProps> = ({
  activeTenantId,
  taxonomyKey,
  title,
  description,
  enabledBadgeLabel,
  disabledBadgeLabel,
  disabledHintText,
  submissionStepLabel,
  finalStepLabel,
  quickApprovalTitle,
  quickApprovalDescription,
  icon: HeaderIcon = ShieldCheckIcon,
}) => {
  const { t, formatNumber, isRTL } = useApprovalWorkflowTranslation();
  const {
    approvalEnabled,
    requireQuickApproval,
    approvalStages,
    staffOptions,
    loadingStaff,
    handleToggleApproval,
    handleToggleQuickApproval,
    handleAddStage,
    handleUpdateStage,
    handleRemoveStage,
    handleMoveStage,
  } = useApprovalWorkflowConfig(taxonomyKey, activeTenantId);

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="@container w-full space-y-5 animate-fade-in">
      {/* Header Banner */}
      <div className="p-5 @[560px]:p-6 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col @[560px]:flex-row items-start @[560px]:items-center justify-between gap-4">
        <div className="flex items-start @[560px]:items-center gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent shrink-0 flex items-center justify-center border-0">
            <HeaderIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base @[560px]:text-lg font-bold theme-text-primary tracking-tight">
                {title}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-lg border-0 ${
                  approvalEnabled
                    ? 'theme-bg-accent-soft theme-accent'
                    : 'theme-bg-app theme-text-secondary'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    approvalEnabled ? 'theme-bg-accent' : 'theme-bg-tile'
                  }`}
                />
                {approvalEnabled
                  ? enabledBadgeLabel || t('enabledBadge', 'Approval Active')
                  : disabledBadgeLabel || t('disabledBadge', 'Direct Provisioning')}
              </span>
            </div>
            <p className="text-xs theme-text-secondary mt-1 max-w-2xl leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        {/* Enable/Disable Switch Control */}
        <div className="flex items-center gap-3 shrink-0 self-end @[560px]:self-center">
          <span className="text-[11px] font-semibold theme-text-secondary">
            {t('toggleLabel', 'Require Sequential Approval')}
          </span>
          <WorkflowSwitchControl
            checked={approvalEnabled}
            label={t('toggleLabel', 'Require Sequential Approval')}
            onChange={handleToggleApproval}
          />
        </div>
      </div>

      {/* Main Config Card */}
      <section className="theme-bg-surface border-0 rounded-3xl p-5 @[560px]:p-6 shadow-xs space-y-5">
        {!approvalEnabled ? (
          <div className="p-4 rounded-2xl theme-bg-app border-0 ring-0 flex items-start gap-3">
            <CheckCircleIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
            <p className="text-[12.5px] theme-text-secondary leading-relaxed">
              {disabledHintText}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Quick Mode Approval Policy Toggle Row */}
            <div className="p-4 rounded-2xl theme-bg-app border-0 ring-0 flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl theme-bg-surface shadow-2xs theme-accent flex items-center justify-center shrink-0">
                  <BoltIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs @[520px]:text-[13px] font-bold theme-text-primary">
                      {quickApprovalTitle || t('quickApprovalTitle', 'Require Approval for Quick Mode')}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                        requireQuickApproval
                          ? 'theme-bg-accent-soft theme-accent'
                          : 'theme-bg-surface theme-text-secondary'
                      }`}
                    >
                      {requireQuickApproval
                        ? t('quickGatedBadge', 'Quick Gated')
                        : t('quickBypassBadge', 'Direct Quick Bypass')}
                    </span>
                  </div>
                  <p className="text-[11.5px] theme-text-secondary leading-relaxed">
                    {quickApprovalDescription ||
                      t(
                        'quickApprovalDesc',
                        'Route fast-track quick entries through the same approval chain instead of immediate provisioning.'
                      )}
                  </p>
                </div>
              </div>
              <div className="shrink-0 self-end @[520px]:self-center">
                <WorkflowSwitchControl
                  checked={requireQuickApproval}
                  label={
                    quickApprovalTitle || t('quickApprovalTitle', 'Require Approval for Quick Mode')
                  }
                  onChange={handleToggleQuickApproval}
                />
              </div>
            </div>
            {/* Approval Path Preview Strip */}
            <div className="p-4 rounded-2xl theme-bg-app border-0 ring-0 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider theme-accent">
                  {t('flowSummaryLabel', 'Approval Path')}
                </span>
                {loadingStaff && (
                  <span className="text-[11px] theme-text-secondary">
                    {t('loadingStaff', 'Loading staff directory...')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Origin Node */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-surface shadow-xs text-[11px] font-semibold theme-text-secondary border-0">
                  <span className="w-2 h-2 rounded-full theme-bg-accent shrink-0" />
                  <span>{submissionStepLabel || t('submissionOriginStep', 'Submitted')}</span>
                </div>

                {approvalStages.map((stage, idx) => {
                  const assignee =
                    stage.approver_user_name || t('unassignedStaff', 'Select Staff');
                  return (
                    <React.Fragment key={stage.id}>
                      <ArrowRightIcon className="w-3.5 h-3.5 theme-accent shrink-0 rtl:rotate-180" />
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl theme-bg-surface shadow-xs text-[11.5px] font-semibold theme-text-primary border-0">
                        <span className="w-4.5 h-4.5 rounded-full theme-bg-accent theme-accent-text text-[10px] font-bold flex items-center justify-center shrink-0">
                          {formatNumber(idx + 1)}
                        </span>
                        <span className="truncate max-w-[180px]">{assignee}</span>
                      </div>
                    </React.Fragment>
                  );
                })}

                <ArrowRightIcon className="w-3.5 h-3.5 theme-accent shrink-0 rtl:rotate-180" />

                {/* Final Outcome Node */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-success-soft theme-success text-[11.5px] font-bold border-0">
                  <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{finalStepLabel}</span>
                </div>
              </div>
            </div>

            {/* Stage Controls Header */}
            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <div>
                <h3 className="text-sm font-bold theme-text-primary">
                  {t('chainTitle', 'Sequential Approval Stages')}
                </h3>
                <p className="text-[11.5px] theme-text-secondary mt-0.5">
                  {t(
                    'chainHint',
                    'Requests move sequentially from Stage 1 to each next assigned staff reviewer upon approval.'
                  )}
                </p>
              </div>
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={handleAddStage}
              >
                {t('addStageBtn', 'Add Approval Stage')}
              </CustomButton>
            </div>

            {/* Sequential Stage Cards */}
            <div className="space-y-3">
              {approvalStages.map((stage, idx) => {
                const stageNum = idx + 1;
                const isFirst = idx === 0;
                const isLast = idx === approvalStages.length - 1;
                const selectedStaffValue = stage.approver_user_id
                  ? String(stage.approver_user_id)
                  : '';

                return (
                  <div
                    key={stage.id}
                    className="p-4 rounded-2xl theme-bg-app border-0 ring-0 space-y-3.5"
                  >
                    {/* Card Top Bar */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full theme-bg-accent theme-accent-text text-[11px] font-bold flex items-center justify-center shrink-0">
                          {formatNumber(stageNum)}
                        </span>
                        <span className="text-xs font-bold theme-text-primary truncate">
                          {t('stageLabel', 'Stage {{num}}', { num: formatNumber(stageNum) })}
                        </span>
                        {stage.title && (
                          <span className="text-[11px] font-medium theme-text-secondary truncate hidden @[480px]:inline">
                            • {stage.title}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <IconButton
                          icon={ChevronUpIcon}
                          size="sm"
                          variant="ghost"
                          disabled={isFirst}
                          title={t('moveUp', 'Move Up')}
                          onClick={() => handleMoveStage(stage.id, 'up')}
                        />
                        <IconButton
                          icon={ChevronDownIcon}
                          size="sm"
                          variant="ghost"
                          disabled={isLast}
                          title={t('moveDown', 'Move Down')}
                          onClick={() => handleMoveStage(stage.id, 'down')}
                        />
                        {approvalStages.length > 1 && (
                          <IconButton
                            icon={TrashIcon}
                            size="sm"
                            variant="danger"
                            title={t('removeStage', 'Remove Stage')}
                            onClick={() => handleRemoveStage(stage.id)}
                          />
                        )}
                      </div>
                    </div>

                    {/* Stage Fields (Staff-only, responsive 2-column @container grid) */}
                    <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3.5 items-start">
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-semibold theme-text-secondary">
                          {t('stageTitleLabel', 'Stage Name')}
                        </label>
                        <CustomInput
                          value={stage.title}
                          onChange={(val: string) => handleUpdateStage(stage.id, { title: val })}
                          placeholder={t('stageTitlePlaceholder', 'e.g. Principal Review')}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold theme-text-secondary">
                          <UserIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                          <span>{t('selectStaffLabel', 'Approving Staff Member')}</span>
                        </label>
                        <CustomSelect
                          value={selectedStaffValue}
                          options={staffOptions}
                          searchable
                          placeholder={t('selectStaffPlaceholder', 'Select approving staff...')}
                          emptyMessage={t('noStaffFound', 'No active staff members found')}
                          onChange={(val: any) => {
                            const match = staffOptions.find((s) => String(s.value) === String(val));
                            handleUpdateStage(stage.id, {
                              approver_user_id: match?.userId ?? val,
                              approver_user_name: match?.userName ?? '',
                            });
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
