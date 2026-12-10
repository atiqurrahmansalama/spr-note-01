import React from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import { BookOpenIcon, CloseIcon, PlusIcon, RefreshIcon } from '@/components/ui/Icons';
import { useStudentAdmissionTranslation } from '../../locales';
import { PolicySectionCard } from './PolicySectionCard';

export interface PreviousClassesSectionProps {
  classesList: string[];
  newClassInput: string;
  onNewClassInputChange: (val: string) => void;
  onAddClass: () => void;
  onRemoveClass: (clsName: string) => void;
  onResetDefaults: () => void;
}

export const PreviousClassesSection: React.FC<PreviousClassesSectionProps> = ({
  classesList,
  newClassInput,
  onNewClassInputChange,
  onAddClass,
  onRemoveClass,
  onResetDefaults,
}) => {
  const { t, formatNumber } = useStudentAdmissionTranslation();

  return (
    <PolicySectionCard
      icon={BookOpenIcon}
      title={t('policies.prevClassesTitle', 'Previous Classes / Prior Education Roster')}
      description={t(
        'policies.prevClassesDesc',
        'Manage the predetermined previous classes and stages available in admission forms.'
      )}
      badgeLabel={t('policies.configBadge', 'Configuration')}
      badgeValue={formatNumber(classesList.length)}
      badgeVariant="accent"
    >
      <div className="space-y-4">
        <div className="flex flex-col @[520px]:flex-row items-stretch @[520px]:items-center gap-3">
          <div className="flex-1">
            <CustomInput
              value={newClassInput}
              onChange={(val: string) => onNewClassInputChange(val)}
              onEnter={() => onAddClass()}
              placeholder={t(
                'policies.prevClassPlaceholder',
                'Type new previous class name (e.g. Class 11, Hifz 20 Para...)'
              )}
              size="sm"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CustomButton type="button" variant="primary" size="sm" icon={PlusIcon} onClick={onAddClass}>
              {t('policies.addClassBtn', 'Add Class')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="secondary"
              size="sm"
              icon={RefreshIcon}
              onClick={onResetDefaults}
            >
              {t('policies.resetDefaultsBtn', 'Reset Defaults')}
            </CustomButton>
          </div>
        </div>

        <div className="p-4 rounded-2xl theme-bg-app border-0 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider theme-text-secondary">
            <span>{t('policies.activePrevClasses', 'Active Previous Classes List')}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {classesList.map((clsName, idx) => (
              <div
                key={`${clsName}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-surface border-0 text-xs font-semibold theme-text-primary shadow-2xs transition-all"
              >
                <span>{clsName}</span>
                <button
                  type="button"
                  onClick={() => onRemoveClass(clsName)}
                  className="w-5 h-5 rounded-full flex items-center justify-center theme-text-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  title={clsName}
                >
                  <CloseIcon className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PolicySectionCard>
  );
};

export default PreviousClassesSection;
