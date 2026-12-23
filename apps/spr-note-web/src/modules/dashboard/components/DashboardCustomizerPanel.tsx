import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../i18n';
import type { DashboardRole, DashboardLayoutItem, WidgetDefinition } from '../types';
import { 
  getAvailableWidgets, 
  WIDGET_REGISTRY, 
  isWidgetFeaturePermitted, 
  resetLayout 
} from '../widgetRegistry';
import { MODULE_CATEGORIES } from '../widgetCategories';
import DashboardWidgetCardItem from './DashboardWidgetCardItem';
import DrawerContainer, { DrawerSection } from '../../../components/layout/DrawerContainer';
import CustomButton from '../../../components/ui/CustomButton';
import CustomCheckbox from '../../../components/ui/CustomCheckbox';
import { useRoleManagement } from '../../admin/role-management/hooks/useRoleManagement';
import { useTenant } from '../../../context/TenantContext';
import { useFeatureControl } from '../../../context/FeatureControlContext';
import { normalizeRoleCode } from '../../../utils/roleUtils';
import {
  CheckCircleIcon,
  RefreshIcon,
  SparklesIcon,
  AdjustmentsHorizontalIcon,
  ShieldCheckIcon,
} from '../../../components/ui/Icons';

export interface DashboardCustomizerPanelProps {
  role: DashboardRole;
  currentLayout: DashboardLayoutItem[];
  onSaveLayout: (newLayout: DashboardLayoutItem[], saveAsRoleDefault?: boolean, targetRole?: DashboardRole) => void;
  onResetLayout: (targetRole?: DashboardRole) => void;
  isSuperAdmin: boolean;
  isFeatureEnabledOverride?: (featureKey?: string) => boolean;
  onClose: () => void;
}

const activeHighlightTimers = new Map<string, number>();
const activeHighlightedWidgetIds = new Set<string>();

/**
 * Removes any transient focus/highlight glow from a widget (or all widgets).
 * Always clears inline boxShadow/borderRadius directly rather than restoring captured snapshot values.
 */
const clearWidgetHighlight = (widgetId?: string) => {
  const idsToClear = widgetId ? [widgetId] : Array.from(activeHighlightedWidgetIds);
  idsToClear.forEach((id) => {
    const existingTimer = activeHighlightTimers.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      activeHighlightTimers.delete(id);
    }
    const targets = [
      document.getElementById(`dashboard-widget-body-${id}`),
      document.getElementById(`dashboard-widget-${id}`),
    ];
    targets.forEach((el) => {
      if (el) {
        el.style.removeProperty('box-shadow');
        el.style.removeProperty('border-radius');
      }
    });
    activeHighlightedWidgetIds.delete(id);
  });
};

/**
 * Smoothly scrolls the main dashboard viewport to the affected widget and applies a brief highlight pulse
 */
const scrollAndHighlightDashboardWidget = (widgetId: string) => {
  clearWidgetHighlight(widgetId);

  const attemptScroll = (retryCount = 0) => {
    const bodyEl = document.getElementById(`dashboard-widget-body-${widgetId}`);
    const outerEl = document.getElementById(`dashboard-widget-${widgetId}`);
    const targetEl = bodyEl || outerEl;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.add('transition-shadow', 'duration-300');
      targetEl.style.boxShadow = '0 0 0 3px var(--accent-main, #6366f1)';
      targetEl.style.borderRadius = '1.5rem';
      activeHighlightedWidgetIds.add(widgetId);

      const fadeTimer = window.setTimeout(() => {
        clearWidgetHighlight(widgetId);
      }, 1200);
      activeHighlightTimers.set(widgetId, fadeTimer);
    } else if (retryCount < 6) {
      const retryTimer = window.setTimeout(() => attemptScroll(retryCount + 1), 60);
      activeHighlightTimers.set(widgetId, retryTimer);
    }
  };

  const startTimer = window.setTimeout(() => attemptScroll(0), 50);
  activeHighlightTimers.set(widgetId, startTimer);
};

export default function DashboardCustomizerPanel({
  role,
  currentLayout,
  onSaveLayout,
  onResetLayout,
  isSuperAdmin,
  isFeatureEnabledOverride,
  onClose,
}: DashboardCustomizerPanelProps) {
  const { t } = useTranslation('dashboard');
  const [draftLayout, setDraftLayout] = useState<DashboardLayoutItem[]>(currentLayout);
  const [expandedWidgetId, setExpandedWidgetId] = useState<string | null>(null);

  // Guarantee zero leftover highlight outlines whenever Customizer unmounts or closes
  useEffect(() => {
    return () => {
      clearWidgetHighlight();
    };
  }, []);

  const handleSafeClose = () => {
    clearWidgetHighlight();
    onClose();
  };

  const navigate = useNavigate();
  const { roles = [] } = useRoleManagement();
  const { activeTenantId } = useTenant();
  const { isFeatureEnabled: contextIsFeatureEnabled } = useFeatureControl();
  const effectiveIsFeatureEnabled = isFeatureEnabledOverride || contextIsFeatureEnabled;

  const [saveAsDefault, setSaveAsDefault] = useState<boolean>(() => {
    try {
      const templateKey = `spr_dashboard_template_${activeTenantId || 'default'}_${role}_v1`;
      return Boolean(localStorage.getItem(templateKey));
    } catch {
      return false;
    }
  });

  // Sync draftLayout whenever currentLayout changes externally
  useEffect(() => {
    setDraftLayout(currentLayout);
  }, [currentLayout]);

  // Resolve active role details safely
  const normalizedRoleCode = normalizeRoleCode(role) || 'ADMIN';
  const roleRecord = useMemo(
    () => roles.find((r) => r.code?.toUpperCase() === normalizedRoleCode),
    [roles, normalizedRoleCode]
  );
  const roleDisplayName = roleRecord?.name || normalizedRoleCode.replace(/_/g, ' ');

  // Filter eligible widgets strictly via Feature & Module Control (`dashboard_widget_*` & module flags)
  const eligibleWidgets = useMemo(
    () => getAvailableWidgets(effectiveIsFeatureEnabled),
    [effectiveIsFeatureEnabled]
  );

  const allCategorizedWidgetIds = useMemo(
    () => new Set(MODULE_CATEGORIES.flatMap((s) => s.widgetIds)),
    []
  );

  const uncategorizedWidgets = useMemo(
    () => eligibleWidgets.filter((w) => !allCategorizedWidgetIds.has(w.id)),
    [eligibleWidgets, allCategorizedWidgetIds]
  );

  // Toggle widget visibility with INSTANT LIVE SYNC & AUTO-SCROLL
  const handleToggleWidget = (widgetId: string) => {
    const widgetDef = WIDGET_REGISTRY[widgetId];
    if (widgetDef && !isWidgetFeaturePermitted(widgetDef, effectiveIsFeatureEnabled)) {
      return;
    }

    const existing = draftLayout.find((i) => i.widgetId === widgetId);
    let nextLayout: DashboardLayoutItem[];
    const isCurrentlyVisible = existing ? existing.isVisible !== false : false;
    const willBeVisible = !isCurrentlyVisible;

    if (existing) {
      if (!willBeVisible) {
        // If turning OFF, immediately scroll to where the widget currently is so user sees the change!
        const el = document.getElementById(`dashboard-widget-${widgetId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      nextLayout = draftLayout.map((i) =>
        i.widgetId === widgetId ? { ...i, isVisible: willBeVisible } : i
      );
    } else {
      const newItem: DashboardLayoutItem = {
        widgetId,
        order: draftLayout.length + 1,
        colSpan: widgetDef ? widgetDef.defaultColSpan : 1,
        isVisible: true,
      };
      nextLayout = [...draftLayout, newItem];
    }
    setDraftLayout(nextLayout);
    // Instant Live Dashboard Update & Persistence
    onSaveLayout(nextLayout, isSuperAdmin ? saveAsDefault : false, role);

    if (willBeVisible) {
      scrollAndHighlightDashboardWidget(widgetId);
    }
  };

  // Update widget-specific sub-settings with INSTANT LIVE SYNC & AUTO-SCROLL
  const handleUpdateWidgetSettings = (widgetId: string, updatedSettings: Record<string, any>) => {
    const existing = draftLayout.find((i) => i.widgetId === widgetId);
    let nextLayout: DashboardLayoutItem[];
    if (existing) {
      nextLayout = draftLayout.map((i) => {
        if (i.widgetId !== widgetId) return i;
        return {
          ...i,
          isVisible: true,
          settings: {
            ...(i.settings || {}),
            ...updatedSettings,
          },
        };
      });
    } else {
      const widgetDef = WIDGET_REGISTRY[widgetId];
      const newItem: DashboardLayoutItem = {
        widgetId,
        order: draftLayout.length + 1,
        colSpan: widgetDef ? widgetDef.defaultColSpan : 4,
        isVisible: true,
        settings: updatedSettings,
      };
      nextLayout = [...draftLayout, newItem];
    }
    setDraftLayout(nextLayout);
    // Instant Live Dashboard Update & Persistence
    onSaveLayout(nextLayout, isSuperAdmin ? saveAsDefault : false, role);
    scrollAndHighlightDashboardWidget(widgetId);
  };

  // Super Admin institutional default save toggle
  const handleSaveAsDefaultToggle = (checked: boolean) => {
    setSaveAsDefault(checked);
    onSaveLayout(draftLayout, checked, role);
  };

  // Instant Reset to Defaults
  const handleReset = () => {
    onResetLayout(role);
  };

  /**
   * Render individual widget row using DashboardWidgetCardItem.
   */
  const renderWidgetCard = (widgetDef: WidgetDefinition) => {
    const layoutItem = draftLayout.find((i) => i.widgetId === widgetDef.id);
    const isVisible = layoutItem ? layoutItem.isVisible !== false : false;

    return (
      <DashboardWidgetCardItem
        key={`list-${widgetDef.id}`}
        widgetDef={widgetDef}
        role={role}
        checked={isVisible}
        onToggle={() => handleToggleWidget(widgetDef.id)}
        isExpanded={expandedWidgetId === widgetDef.id}
        onToggleExpand={() =>
          setExpandedWidgetId(expandedWidgetId === widgetDef.id ? null : widgetDef.id)
        }
        settings={layoutItem?.settings}
        onUpdateSettings={(newSettings) =>
          handleUpdateWidgetSettings(widgetDef.id, newSettings)
        }
        isSuperAdmin={isSuperAdmin}
        isFeatureEnabledOverride={effectiveIsFeatureEnabled}
        onNavigateToFeatureControl={() => {
          handleSafeClose();
          navigate('/section-control');
        }}
      />
    );
  };

  return (
    <DrawerContainer
      padding="none"
      className="space-y-6 pt-2 pb-16 @container text-left rtl:text-right"
      footer={
        <div className="w-full flex flex-col gap-3 pt-3 border-0">
          {/* Canonical CustomCheckbox for Super Admin Default Layout Save */}
          {isSuperAdmin && (
            <div className="px-0.5">
              <CustomCheckbox
                checked={saveAsDefault}
                onChange={handleSaveAsDefaultToggle}
                label={t(
                  'saveInstitutionalDefault',
                  'Save as institutional default layout for all {role}s',
                  { role: roleDisplayName }
                )}
                size="sm"
              />
            </div>
          )}

          {/* Bottom Action Line outside any card box */}
          <div className="flex items-center justify-between gap-3 w-full">
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={RefreshIcon}
              onClick={handleReset}
              className="rounded-xl px-4"
            >
              {t('resetDefaults', 'Reset Defaults')}
            </CustomButton>

            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={CheckCircleIcon}
              onClick={handleSafeClose}
              className="rounded-xl px-6"
            >
              {t('done', 'Done')}
            </CustomButton>
          </div>
        </div>
      }
    >
      {/* 1. Top Description Header - Flush with start margin */}
      <div className="space-y-1 pb-1">
        <h3 className="text-xs font-bold theme-text-primary">
          {t('workspaceCustomizerFor', 'Workspace Customizer for {role}', {
            role: roleDisplayName,
          })}
        </h3>
        <p className="text-[11px] theme-text-secondary leading-relaxed">
          {t('customizerLiveSubtitle', 'Changes reflect live on your workspace in real-time')}
        </p>
      </div>

      {/* 2. Module-Wise Categorized Sections or Empty State */}
      {eligibleWidgets.length === 0 ? (
        <div className="p-8 rounded-2xl theme-bg-app border-0 text-center flex flex-col items-center justify-center space-y-3 my-4 animate-fade-in">
          <div className="w-12 h-12 rounded-2xl theme-bg-accent-soft text-[var(--accent-main)] flex items-center justify-center">
            <ShieldCheckIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-bold theme-text-primary">
              {t('noWidgetsPermittedRole', 'No Widgets Permitted for {role}', {
                role: roleDisplayName,
              })}
            </div>
            <p className="text-[11px] theme-text-secondary max-w-xs leading-relaxed">
              {t(
                'noWidgetsPermittedRoleDesc',
                'No widgets are currently enabled for this role under App Management → Feature & Module Control. Enable widgets there to customize them here.'
              )}
            </p>
          </div>
          {isSuperAdmin && (
            <CustomButton
              type="button"
              variant="secondary"
              size="xs"
              icon={ShieldCheckIcon}
              onClick={() => {
                handleSafeClose();
                navigate('/section-control');
              }}
              className="mt-2 rounded-xl"
            >
              {t('configureInFeatureControl', 'Configure in Feature Control')}
            </CustomButton>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {MODULE_CATEGORIES.map((moduleCat) => {
            const eligibleModuleWidgets = eligibleWidgets.filter((w) =>
              moduleCat.widgetIds.includes(w.id)
            );

            if (eligibleModuleWidgets.length === 0) return null;

            const ModuleIcon = moduleCat.icon;

            return (
              <DrawerSection
                key={moduleCat.id}
                title={t(`categoryTitle_${moduleCat.id}`, moduleCat.title)}
                icon={ModuleIcon}
                className="first:pt-0 pt-4"
              >
                {/* Render Clean Widget Cards List */}
                <div className="space-y-2.5">
                  {eligibleModuleWidgets.map(renderWidgetCard)}
                </div>
              </DrawerSection>
            );
          })}

          {/* Safeguard: Uncategorized Widgets Section */}
          {uncategorizedWidgets.length > 0 && (
            <DrawerSection
              title={t('additionalWidgets', 'Additional Widgets')}
              icon={SparklesIcon}
              className="pt-4"
            >
              <div className="space-y-2.5">
                {uncategorizedWidgets.map(renderWidgetCard)}
              </div>
            </DrawerSection>
          )}
        </div>
      )}
    </DrawerContainer>
  );
}
