import React from 'react';
import { ChevronIcon } from '../../../../components/ui/Icons';
import { useToast } from '../../../../context/ToastContext';
import { useSectionTranslation } from '../hooks/useSectionTranslation';
import { SectionItem, InheritanceOrigin } from '../types';

export interface SectionToggleCardProps {
  section: SectionItem;
  isEnabled: boolean;
  hasLocalMod: boolean;
  isParent?: boolean;
  isChild?: boolean;
  parentActive?: boolean;
  isGlobalScope?: boolean;
  sourceActive?: boolean;
  sourceLabel?: string;
  hideDescription?: boolean;
  onToggle: (sectionKey: string, currentVal: boolean) => void;
  hasChildren?: boolean;
  childrenCount?: number;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export const SectionToggleCard: React.FC<SectionToggleCardProps> = ({
  section,
  isEnabled,
  hasLocalMod,
  isParent = false,
  isChild = false,
  parentActive = true,
  isGlobalScope = true,
  sourceActive = true,
  sourceLabel,
  hideDescription = false,
  onToggle,
  hasChildren = false,
  childrenCount = 0,
  isExpanded = false,
  onToggleExpand,
}) => {
  const { t, formatNumber } = useSectionTranslation();
  const { showToast } = useToast();
  const localizedTitle = t(`features.${section.section_key}`, section.title);

  const isBlockedBySource = sourceActive === false;
  const isBlockedByGlobal = !isGlobalScope && section.is_globally_enabled === false;
  const isBlocked = isBlockedBySource || isBlockedByGlobal;
  const isEffectivelyEnabled = (isChild ? parentActive && isEnabled : isEnabled) && !isBlocked;

  const renderOriginBadge = (origin: InheritanceOrigin = 'GLOBAL') => {
    switch (origin) {
      case 'USER':
        return (
          <span className="text-purple-600 dark:text-purple-400 text-[9px] font-mono font-bold flex items-center gap-1 bg-transparent border-0 shadow-none p-0 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
            {t('badges.userOverride', 'User Override')}
          </span>
        );
      case 'GROUP':
        return (
          <span className="text-emerald-600 dark:text-emerald-400 text-[9px] font-mono font-bold flex items-center gap-1 bg-transparent border-0 shadow-none p-0 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
            {t('badges.groupOverride', 'Group Override')}
          </span>
        );
      case 'ROLE':
        return (
          <span className="text-sky-600 dark:text-sky-400 text-[9px] font-mono font-bold flex items-center gap-1 bg-transparent border-0 shadow-none p-0 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
            {t('badges.roleOverride', 'Role Override')}
          </span>
        );
      case 'ACADEMY':
        return (
          <span className="theme-accent text-[9px] font-mono font-bold flex items-center gap-1 bg-transparent border-0 shadow-none p-0 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
            {t('badges.academyOverride', 'Academy Override')}
          </span>
        );
      case 'ACADEMY_ROLE':
        return (
          <span className="text-amber-600 dark:text-amber-400 text-[9px] font-mono font-bold flex items-center gap-1 bg-transparent border-0 shadow-none p-0 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
            {t('badges.academyRoleOverride', 'Academy Role Override')}
          </span>
        );
      case 'GLOBAL':
      default:
        return null;
    }
  };

  const hasSwitch = section.has_switch !== false;
  const isExpandableParent = Boolean(hasChildren && onToggleExpand);

  const handleCardClick = () => {
    if (isBlockedBySource) return;
    if (isBlockedByGlobal) {
      if (isExpandableParent) {
        onToggleExpand?.();
      } else {
        showToast(
          t('toasts.blockedByGlobal', 'Disabled in Global Defaults. Enable it under Global Defaults first.'),
          'warning'
        );
      }
      return;
    }
    if (isExpandableParent) {
      onToggleExpand?.();
    } else if (hasSwitch) {
      onToggle(section.section_key, isEffectivelyEnabled);
    }
  };

  const handleSwitchToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (!hasSwitch || isBlockedBySource) return;
    if (isBlockedByGlobal) {
      showToast(
        t('toasts.blockedByGlobal', 'Disabled in Global Defaults. Enable it under Global Defaults first.'),
        'warning'
      );
      return;
    }
    onToggle(section.section_key, isEffectivelyEnabled);
  };

  return (
    <div
      onClick={handleCardClick}
      title={
        isBlockedBySource
          ? t('badges.blockedBySourceTooltip', `Source module "${sourceLabel}" is disabled. Enable it to activate this widget.`)
          : isBlockedByGlobal
          ? t('badges.disabledGloballyTooltip', 'This feature is disabled in Global Defaults. Enable it in the Global Defaults tab first.')
          : isExpandableParent
          ? localizedTitle
          : !hasSwitch
          ? localizedTitle
          : isChild && !parentActive
          ? t('badges.disabledByParentClickToEnable', 'Disabled by parent (Click to enable with parent)')
          : isEffectivelyEnabled
          ? t('actions.disable', 'Click to disable')
          : t('actions.enable', 'Click to enable')
      }
      className={`group rounded-xl transition-all duration-150 select-none flex items-center justify-between gap-3 @[480px]:gap-4 px-3.5 py-2.5 @[480px]:px-4 @[480px]:py-3 cursor-pointer theme-bg-surface hover:theme-bg-elevated shadow-2xs border-0 ring-0 ${
        isBlocked ? 'opacity-70' : ''
      }`}
    >
      {/* Left & Center: Streamlined Content (Click expands/collapses for parent rows) */}
      <div className="min-w-0 flex-1 space-y-1">
        {/* Line 1: Collapse Trigger (if has children) + Title + Override Badges */}
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand?.();
              }}
              className="p-1 -ml-1 rounded-lg theme-text-secondary group-hover:theme-text-primary hover:theme-bg-sub transition-colors cursor-pointer flex items-center justify-center shrink-0"
              aria-label={localizedTitle}
              aria-expanded={isExpanded}
            >
              <ChevronIcon isOpen={isExpanded} className="w-3.5 h-3.5" />
            </button>
          )}

          <span className="font-semibold text-xs @[480px]:text-[13px] theme-text-primary whitespace-normal break-words leading-snug">
            {localizedTitle}
          </span>

          {hasChildren && childrenCount > 0 && (
            <span
              className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full theme-bg-sub theme-text-secondary shrink-0 select-none border-0 shadow-2xs"
              title={t('badges.subModulesCount', '{{count}} sub-modules', { count: formatNumber(childrenCount) })}
            >
              {formatNumber(childrenCount)} {childrenCount === 1 ? t('badges.subModule', 'Sub-module') : t('badges.subModules', 'Sub-modules')}
            </span>
          )}

          {hasLocalMod && (
            <span
              className="w-2 h-2 rounded-full bg-[var(--accent-main)] shrink-0 animate-pulse"
              title={t('badges.unsaved', 'Unsaved change')}
            />
          )}

          {isBlockedBySource ? (
            <span className="text-amber-600 dark:text-amber-400 text-[9px] font-mono font-bold shrink-0 bg-transparent border-0 shadow-none p-0 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
              {t('badges.requiresSource', `Requires: ${sourceLabel || 'Source Module'} (Disabled)`)}
            </span>
          ) : isBlockedByGlobal ? (
            <span className="text-amber-600 dark:text-amber-400 text-[9px] font-mono font-bold shrink-0 bg-transparent border-0 shadow-none p-0 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
              {t('badges.disabledGlobally', 'Disabled Globally')}
            </span>
          ) : isChild && !parentActive ? (
            <span className="text-rose-600 dark:text-rose-400 text-[9px] font-mono font-bold shrink-0 bg-transparent border-0 shadow-none p-0">
              {t('badges.disabledByParent', 'Disabled by Parent')}
            </span>
          ) : (
            renderOriginBadge(section.inheritance_origin)
          )}
        </div>

        {/* Line 2: Subtitle / Description (hidden inside drawers and small screens) */}
        {!hideDescription && section.description ? (
          <div className="hidden @[560px]:block text-[11px] theme-text-secondary min-w-0 leading-tight">
            <span className="opacity-85 block whitespace-normal break-words">
              {t(`descriptions.${section.section_key}`, section.description)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Right: Dedicated Switch Toggle Zone (or Expand Button if switch-less parent) */}
      {hasSwitch ? (
        <div
          className="shrink-0 flex items-center pl-2 @[480px]:pl-3"
          onClick={handleSwitchToggle}
          title={
            isBlockedBySource
              ? t('badges.blockedBySourceTooltip', `Source module "${sourceLabel}" is disabled. Enable it to activate this widget.`)
              : isBlockedByGlobal
              ? t('badges.disabledGloballyTooltip', 'This feature is disabled in Global Defaults. Enable it in the Global Defaults tab first.')
              : isChild && !parentActive
              ? t('badges.disabledByParentClickToEnable', 'Disabled by parent (Click to enable with parent)')
              : isEffectivelyEnabled
              ? t('actions.disable', 'Click to disable')
              : t('actions.enable', 'Click to enable')
          }
        >
          <div
            role="switch"
            aria-checked={isEffectivelyEnabled}
            aria-disabled={isBlocked}
            aria-label={section.title}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                handleSwitchToggle(e);
              }
            }}
            className={`relative inline-flex items-center rounded-full transition-all duration-200 shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-main)] select-none ${
              isBlocked
                ? 'opacity-40 cursor-not-allowed'
                : 'cursor-pointer hover:ring-2 hover:ring-[var(--accent-main)]/35'
            } ${
              isChild ? 'w-9 h-5 p-0.5' : 'w-11 h-6 p-0.5 @[480px]:p-1'
            } ${
              isEffectivelyEnabled
                ? 'theme-bg-accent shadow-xs'
                : 'theme-bg-sub opacity-85'
            }`}
          >
            <span
              className={`inline-block rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out shrink-0 w-4 h-4 ${
                isEffectivelyEnabled
                  ? isChild
                    ? 'translate-x-4'
                    : 'translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </div>
        </div>
      ) : hasChildren ? (
        <div className="shrink-0 flex items-center pl-2 @[480px]:pl-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand?.();
            }}
            className="p-2 rounded-xl theme-bg-sub/60 hover:theme-bg-sub theme-text-secondary hover:theme-text-primary transition-colors cursor-pointer flex items-center justify-center"
            aria-label={section.title}
            aria-expanded={isExpanded}
          >
            <ChevronIcon isOpen={isExpanded} className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default SectionToggleCard;
