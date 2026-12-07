import React from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import { PolicySectionCard } from './PolicySectionCard';
import { BranchSummaryGrid } from './BranchSummaryGrid';
import type { BranchSummaryCardContent } from '../types';

export interface SelectOptionItem {
  label: string;
  value: string;
  [key: string]: any;
}

export interface BranchRulePolicySectionProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  badgeValue: string;
  modeLabel: string;
  modeOptions: SelectOptionItem[];
  modeValue: string;
  onModeChange: (value: string) => void;
  isBranchSpecific: boolean;
  branchSelectLabel: string;
  branchOptions: SelectOptionItem[];
  activeBranchId: any;
  onBranchChange: (branchId: any) => void;
  ruleLabel: string;
  ruleOptions: SelectOptionItem[];
  ruleValue: any;
  onRuleChange: (value: any) => void;
  ruleMultiple?: boolean;
  rulePlaceholder?: string;
  ruleSearchable?: boolean;
  branches: any[];
  renderBranchCardContent: (branch: any, isSelected: boolean) => BranchSummaryCardContent;
}

/**
 * BranchRulePolicySection
 * Reusable borderless, container-responsive policy section supporting a global mode switch
 * plus branch-specific rule configuration and interactive branch summary cards.
 */
export const BranchRulePolicySection: React.FC<BranchRulePolicySectionProps> = ({
  icon,
  title,
  description,
  badgeValue,
  modeLabel,
  modeOptions,
  modeValue,
  onModeChange,
  isBranchSpecific,
  branchSelectLabel,
  branchOptions,
  activeBranchId,
  onBranchChange,
  ruleLabel,
  ruleOptions,
  ruleValue,
  onRuleChange,
  ruleMultiple = false,
  rulePlaceholder,
  ruleSearchable = false,
  branches,
  renderBranchCardContent,
}) => {
  return (
    <PolicySectionCard
      icon={icon}
      title={title}
      description={description}
      badgeValue={badgeValue}
    >
      <div
        className={`grid gap-4 ${
          isBranchSpecific
            ? 'grid-cols-1 @[580px]:grid-cols-3'
            : 'grid-cols-1 max-w-md'
        }`}
      >
        <CustomSelect
          label={modeLabel}
          options={modeOptions}
          value={modeValue}
          onChange={(val: any) => onModeChange(String(val))}
        />

        {isBranchSpecific && (
          <>
            <CustomSelect
              label={branchSelectLabel}
              options={branchOptions}
              value={activeBranchId}
              onChange={(val: any) => onBranchChange(val)}
              disabled={branchOptions.length === 0}
            />
            <CustomSelect
              label={ruleLabel}
              multiple={ruleMultiple}
              options={ruleOptions}
              value={ruleValue}
              onChange={onRuleChange}
              placeholder={rulePlaceholder}
              searchable={ruleSearchable}
              disabled={!activeBranchId || branchOptions.length === 0}
            />
          </>
        )}
      </div>

      {isBranchSpecific && branches.length > 0 && (
        <BranchSummaryGrid
          branches={branches}
          activeBranchId={activeBranchId}
          onSelectBranch={onBranchChange}
          renderCardContent={renderBranchCardContent}
        />
      )}
    </PolicySectionCard>
  );
};

export default BranchRulePolicySection;
