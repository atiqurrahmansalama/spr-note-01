import React from 'react';
import CustomInput from '../../../../components/ui/custom-input';
import {
  AcademicCapIcon,
  BuildingOfficeIcon,
  DepartmentIcon,
  ClassIcon,
  SectionIcon,
  GroupIcon,
  MinusIcon,
  PlusIcon,
} from '../../../../components/ui/Icons';
import { useSectionTranslation } from '../hooks/useSectionTranslation';
import { StructureQuotas } from '../types';

export interface SectionInlineQuotaRowProps {
  quotaKey: keyof StructureQuotas;
  value: number;
  hasLocalMod: boolean;
  parentActive: boolean;
  multiModeEnabled: boolean;
  readOnly?: boolean;
  hideDescription?: boolean;
  onChange: (key: keyof StructureQuotas, nextValue: number) => void;
}

const QUOTA_META: Record<
  keyof StructureQuotas,
  {
    icon: React.ComponentType<{ className?: string }>;
    maxLimit: number;
    titleKey: string;
    titleDefault: string;
    descKey: string;
    descDefault: string;
    singleHintKey: string;
    singleHintDefault: string;
  }
> = {
  max_institutions: {
    icon: AcademicCapIcon,
    maxLimit: 99,
    titleKey: 'quota.maxAcademiesLabel',
    titleDefault: 'Maximum Academies Allowed',
    descKey: 'quota.maxAcademiesDesc',
    descDefault: 'Set how many academies can be created under this configuration',
    singleHintKey: 'quota.singleAcademyHint',
    singleHintDefault: 'Multi-Academy mode is disabled; limit capped at 1',
  },
  max_branches: {
    icon: BuildingOfficeIcon,
    maxLimit: 99,
    titleKey: 'quota.maxBranchesLabel',
    titleDefault: 'Maximum Branches Allowed',
    descKey: 'quota.maxBranchesDesc',
    descDefault: 'Set how many branches can be created for an academy',
    singleHintKey: 'quota.singleBranchHint',
    singleHintDefault: 'Multi-Branch mode is disabled; limit capped at 1',
  },
  max_departments: {
    icon: DepartmentIcon,
    maxLimit: 99,
    titleKey: 'quota.maxDepartmentsLabel',
    titleDefault: 'Maximum Departments Allowed',
    descKey: 'quota.maxDepartmentsDesc',
    descDefault: 'Set how many departments can be created for an academy',
    singleHintKey: 'quota.singleDepartmentHint',
    singleHintDefault: 'Multi-Department mode is disabled; limit capped at 1',
  },
  max_classes: {
    icon: ClassIcon,
    maxLimit: 999,
    titleKey: 'quota.maxClassesLabel',
    titleDefault: 'Maximum Classes Allowed',
    descKey: 'quota.maxClassesDesc',
    descDefault: 'Set how many academic classes can be created for an academy',
    singleHintKey: 'quota.singleClassHint',
    singleHintDefault: 'Classes module is disabled by parent',
  },
  max_sections: {
    icon: SectionIcon,
    maxLimit: 999,
    titleKey: 'quota.maxSectionsLabel',
    titleDefault: 'Maximum Sections Allowed',
    descKey: 'quota.maxSectionsDesc',
    descDefault: 'Set how many class sections can be created for an academy',
    singleHintKey: 'quota.singleSectionHint',
    singleHintDefault: 'Sections module is disabled by parent',
  },
  max_groups: {
    icon: GroupIcon,
    maxLimit: 999,
    titleKey: 'quota.maxGroupsLabel',
    titleDefault: 'Maximum Groups Allowed',
    descKey: 'quota.maxGroupsDesc',
    descDefault: 'Set how many student groups can be created for an academy',
    singleHintKey: 'quota.singleGroupHint',
    singleHintDefault: 'Groups module is disabled by parent',
  },
};

/**
 * SectionInlineQuotaRow
 * Borderless container-responsive inline numeric limit control embedded inside
 * Academies, Branches, Departments, Classes, Sections, and Groups parent nodes for Global Defaults and Academy Overrides.
 */
export const SectionInlineQuotaRow: React.FC<SectionInlineQuotaRowProps> = ({
  quotaKey,
  value,
  hasLocalMod,
  parentActive,
  multiModeEnabled,
  readOnly = false,
  hideDescription = false,
  onChange,
}) => {
  const { t, formatNumber } = useSectionTranslation();
  const meta = QUOTA_META[quotaKey];
  const Icon = meta.icon;

  const isDisabled = readOnly || !parentActive || !multiModeEnabled;
  const effectiveValue = multiModeEnabled ? value : 1;

  const handleAdjust = (nextVal: number) => {
    if (isDisabled) return;
    const clamped = Math.max(1, Math.min(meta.maxLimit, Number.isNaN(nextVal) ? 1 : nextVal));
    onChange(quotaKey, clamped);
  };

  return (
    <div
      className={`@container rounded-xl px-3.5 py-2.5 @[480px]:px-4 @[480px]:py-3 theme-bg-surface shadow-2xs border-0 transition-all duration-150 ${
        isDisabled ? 'opacity-65' : ''
      }`}
    >
      <div className="flex flex-col @[480px]:flex-row @[480px]:items-center justify-between gap-3">
        <div className="flex items-start @[480px]:items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl theme-bg-app flex items-center justify-center theme-accent shrink-0 shadow-2xs">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-xs @[480px]:text-[13px] theme-text-primary whitespace-normal break-words leading-snug">
                {t(meta.titleKey, meta.titleDefault)}
              </span>
              {hasLocalMod && (
                <span
                  className="w-2 h-2 rounded-full bg-[var(--accent-main)] shrink-0 animate-pulse"
                  title={t('badges.unsaved', 'Unsaved change')}
                />
              )}
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full theme-bg-accent-soft theme-accent shrink-0">
                {t('quota.maxBadge', 'Max: {{count}}', {
                  count: formatNumber(effectiveValue),
                })}
              </span>
            </div>
            {!hideDescription && (
              <p className="hidden @[560px]:block text-[11px] theme-text-secondary leading-tight truncate">
                {!parentActive
                  ? t('badges.disabledByParent', 'Disabled by Parent')
                  : !multiModeEnabled
                  ? t(meta.singleHintKey, meta.singleHintDefault)
                  : t(meta.descKey, meta.descDefault)}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-end @[480px]:self-auto">
          <button
            type="button"
            disabled={isDisabled || effectiveValue <= 1}
            onClick={() => handleAdjust(effectiveValue - 1)}
            aria-label={t('quota.decreaseLimit', 'Decrease limit')}
            className="w-8 h-8 rounded-xl theme-bg-app hover:theme-bg-sub flex items-center justify-center theme-text-secondary hover:theme-text-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-0 transition-colors"
          >
            <MinusIcon className="w-3.5 h-3.5" />
          </button>

          <div className="w-16">
            <CustomInput
              type="number"
              min={1}
              max={meta.maxLimit}
              stepper={false}
              size="xs"
              disabled={isDisabled}
              value={effectiveValue}
              onChange={(val: any) => handleAdjust(parseInt(String(val || '1'), 10))}
              className="text-center font-mono font-bold text-xs"
            />
          </div>

          <button
            type="button"
            disabled={isDisabled || effectiveValue >= meta.maxLimit}
            onClick={() => handleAdjust(effectiveValue + 1)}
            aria-label={t('quota.increaseLimit', 'Increase limit')}
            className="w-8 h-8 rounded-xl theme-bg-app hover:theme-bg-sub flex items-center justify-center theme-text-secondary hover:theme-text-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-0 transition-colors"
          >
            <PlusIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SectionInlineQuotaRow;
