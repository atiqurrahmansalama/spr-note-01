import React, { useMemo } from 'react';
import PageContainer from '../../../components/layout/PageContainer';
import TabSwitcher from '../../../components/ui/TabSwitcher';
import FloatingActionDock from '../../../components/ui/FloatingActionDock';
import { SectionControlSkeleton } from '../../../components/ui/ModuleSkeletons';
import {
  GlobeIcon,
  UsersIcon,
  BuildingLibraryIcon,
  StudentIcon,
  TimerIcon,
  CheckIcon,
  UndoIcon,
} from '../../../components/ui/Icons';
import { useSectionTranslation } from './hooks/useSectionTranslation';
import { useSectionControl } from './hooks/useSectionControl';
import { ScopeType } from './types';
import { useFeatureControl } from '../../../context/FeatureControlContext';
import {
  SectionTargetBar,
  SectionCategoryGroup,
  SectionAuditLogTable,
} from './components';

/**
 * SectionControlView
 * Enterprise orchestrator for Feature & Module Control (Multi-Tier Feature Toggles).
 * Supports Global, Role, Group, and User scopes with real-time inheritance evaluation and audit logs.
 */
export interface SectionControlViewProps {
  embedded?: boolean;
  isolatedMode?: boolean;
  forcedScope?: ScopeType;
  forcedRole?: string;
  forcedUser?: string;
  forcedAcademy?: string;
  hideTabs?: boolean;
  hideTargetSelector?: boolean;
}

export const SectionControlView: React.FC<SectionControlViewProps> = ({
  embedded = false,
  isolatedMode = false,
  forcedScope,
  forcedRole,
  forcedUser,
  forcedAcademy,
  hideTabs = false,
  hideTargetSelector = false,
}) => {
  const { t, formatNumber } = useSectionTranslation();
  const {
    activeScope,
    setActiveScope,
    selectedRole,
    setSelectedRole,
    selectedAcademy,
    setSelectedAcademy,
    selectedAcademyRole,
    setSelectedAcademyRole,
    selectedAcademyUser,
    setSelectedAcademyUser,
    filteredAcademyUsers,
    selectedUser,
    setSelectedUser,
    dbRoles,
    dbAcademies,
    dbUsers,
    categories,
    isStructureScope,
    structureQuotas,
    modifiedQuotas,
    modifiedFlags,
    modifiedCount,
    totalSectionsCount,
    searchFilter,
    setSearchFilter,
    loading,
    saving,
    resetting,
    auditLogs,
    loadingLogs,
    handleToggle,
    handleQuotaChange,
    handleSaveBatch,
    handleDiscardChanges,
    handleResetOverrides,
    loadAuditLogs,
  } = useSectionControl({
    isolatedMode: isolatedMode || Boolean(forcedScope),
    forcedScope,
    forcedRole,
    forcedUser,
    forcedAcademy,
  });

  const [auditSearchQuery, setAuditSearchQuery] = React.useState<string>('');
  const [auditScopeFilter, setAuditScopeFilter] = React.useState<string>('ALL');

  // Filtered audit records with instant client-side responsiveness
  const filteredAuditLogs = useMemo(() => {
    let result = auditLogs;
    if (auditScopeFilter && auditScopeFilter !== 'ALL') {
      result = result.filter(
        (log) => (log.scope_type || '').toUpperCase() === auditScopeFilter.toUpperCase()
      );
    }
    if (auditSearchQuery.trim()) {
      const q = auditSearchQuery.toLowerCase().trim();
      result = result.filter(
        (log) =>
          (log.section_key || '').toLowerCase().includes(q) ||
          (log.changed_by || '').toLowerCase().includes(q) ||
          (log.target_identifier || '').toLowerCase().includes(q) ||
          (log.scope_type || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [auditLogs, auditScopeFilter, auditSearchQuery]);

  const { isSectionEnabled } = useFeatureControl();

  // Tab definitions for TabSwitcher (controlled via feature flags per tab)
  const allTabs = useMemo(
    () => [
      {
        id: 'global',
        label: t('tabs.global', 'Global Defaults'),
        icon: GlobeIcon,
        sectionKey: 'section_control_tab_global',
      },
      {
        id: 'role',
        label: t('tabs.role', 'Role Scopes'),
        icon: UsersIcon,
        sectionKey: 'section_control_tab_role',
      },
      {
        id: 'academy',
        label: t('tabs.academy', 'Academy Overrides'),
        icon: BuildingLibraryIcon,
        sectionKey: 'section_control_tab_academy',
      },
      {
        id: 'user',
        label: t('tabs.user', 'User Overrides'),
        icon: StudentIcon,
        sectionKey: 'section_control_tab_user',
      },
      {
        id: 'audit',
        label: t('tabs.audit', 'Audit Trail'),
        icon: TimerIcon,
        badge: auditLogs.length > 0 ? formatNumber(auditLogs.length) : undefined,
        sectionKey: 'section_control_tab_audit',
      },
    ],
    [t, auditLogs.length, formatNumber]
  );

  const tabs = useMemo(() => {
    return allTabs.filter((tab) => !tab.sectionKey || isSectionEnabled(tab.sectionKey));
  }, [allTabs, isSectionEnabled]);

  // Check if any sections match active search filter
  const hasMatchingSections = useMemo(() => {
    if (!searchFilter.trim()) return categories.length > 0;
    const q = searchFilter.toLowerCase();
    const checkMatch = (item: any): boolean => {
      const localizedTitle = t(`features.${item.section_key}`, item.title || '');
      const localizedDesc = item.description
        ? t(`descriptions.${item.section_key}`, item.description)
        : '';
      if (
        item.section_key?.toLowerCase().includes(q) ||
        item.title?.toLowerCase().includes(q) ||
        localizedTitle.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        localizedDesc.toLowerCase().includes(q)
      ) {
        return true;
      }
      return Boolean(item.children && item.children.some(checkMatch));
    };

    return categories.some((cat) => cat.sections.some(checkMatch));
  }, [categories, searchFilter, t]);

  // Real-time authoritative feature stats across all active sections
  const featureStats = useMemo(() => {
    let total = 0;
    let enabled = 0;

    const countSection = (sec: any) => {
      total += 1;
      const isItemEnabled =
        modifiedFlags[sec.section_key] !== undefined
          ? Boolean(modifiedFlags[sec.section_key])
          : Boolean(sec.effective_enabled ?? sec.is_enabled);
      if (isItemEnabled) {
        enabled += 1;
      }
      if (Array.isArray(sec.children)) {
        sec.children.forEach(countSection);
      }
    };

    categories.forEach((cat) => {
      if (Array.isArray(cat.sections)) {
        cat.sections.forEach(countSection);
      }
    });

    return {
      total,
      enabled,
      disabled: Math.max(0, total - enabled),
      percentage: total > 0 ? Math.round((enabled / total) * 100) : 0,
    };
  }, [categories, modifiedFlags]);

  const innerContent = (
    <>
      {/* 1. Scope Tabs (hidden when scoped directly inside a User / Role drawer) */}
      {!hideTabs && (
        <TabSwitcher
          tabs={tabs}
          activeTab={activeScope}
          onChange={(scopeId: string) => setActiveScope(scopeId as ScopeType)}
        />
      )}

      {/* 2. Reusable Scope Target & Section Filter Toolbar below tabs (Reused across ALL tabs including Audit Trail) */}
      <SectionTargetBar
        activeScope={activeScope}
        selectedRole={selectedRole}
        onSelectRole={setSelectedRole}
        dbRoles={dbRoles}
        dbAcademies={dbAcademies}
        selectedAcademy={selectedAcademy}
        onSelectAcademy={setSelectedAcademy}
        selectedAcademyRole={selectedAcademyRole}
        onSelectAcademyRole={setSelectedAcademyRole}
        selectedAcademyUser={selectedAcademyUser}
        onSelectAcademyUser={setSelectedAcademyUser}
        filteredAcademyUsers={filteredAcademyUsers}
        dbUsers={dbUsers}
        selectedUser={selectedUser}
        onSelectUser={setSelectedUser}
        searchFilter={activeScope === 'audit' ? auditSearchQuery : searchFilter}
        onSearchFilterChange={activeScope === 'audit' ? setAuditSearchQuery : setSearchFilter}
        auditScopeFilter={auditScopeFilter}
        onAuditScopeFilterChange={setAuditScopeFilter}
        onRefreshAuditLogs={() => loadAuditLogs(auditScopeFilter, auditSearchQuery)}
        loadingAuditLogs={loadingLogs}
        totalSectionsCount={featureStats.total || totalSectionsCount}
        enabledSectionsCount={featureStats.enabled}
        disabledSectionsCount={featureStats.disabled}
        activePercentage={featureStats.percentage}
        modifiedCount={modifiedCount}
        categories={categories}
        modifiedFlags={modifiedFlags}
        hideTargetSelector={hideTargetSelector}
      />

      {/* 3. Main Content Viewport */}
      {activeScope === 'audit' ? (
        <SectionAuditLogTable
          logs={filteredAuditLogs}
          loading={loadingLogs}
        />
      ) : loading && categories.length === 0 ? (
        <SectionControlSkeleton />
      ) : (
        <div className="relative space-y-5">
          <div
            className={`space-y-5 transition-opacity duration-150 ${
              loading ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            {categories.length === 0 ? (
              <div className="p-8 text-center rounded-2xl theme-bg-surface border-0 shadow-xs">
                <p className="text-xs @[480px]:text-sm theme-text-secondary">
                  {t('empty.noSections', 'No configuration sections found.')}
                </p>
              </div>
            ) : searchFilter && !hasMatchingSections ? (
              <div className="p-8 text-center rounded-2xl theme-bg-surface border-0 shadow-xs space-y-3">
                <p className="text-xs @[480px]:text-sm theme-text-secondary">
                  {t(
                    'empty.noSearchResults',
                    `No features matched "${searchFilter}". Try a different search term.`,
                    { query: searchFilter }
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="hidden"
                />
              </div>
            ) : (
              categories.map((category) => (
                <SectionCategoryGroup
                  key={category.key}
                  category={category}
                  modifiedFlags={modifiedFlags}
                  searchFilter={searchFilter}
                  isGlobalScope={activeScope === 'global'}
                  hideDescriptions={embedded}
                  onToggle={handleToggle}
                  showStructureQuotas={isStructureScope}
                  structureQuotas={structureQuotas}
                  modifiedQuotas={modifiedQuotas}
                  onQuotaChange={handleQuotaChange}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* 4. Reusable Floating Action Dock for Unsaved Changes (Rule 14: Borderless, soft-surface floating pill) */}
      <FloatingActionDock
        visible={modifiedCount > 0 && activeScope !== 'audit'}
        title={t('status.unsavedNotice', '{{count}} unsaved changes in this scope.', {
          count: formatNumber(modifiedCount),
        })}
        onSecondaryClick={handleDiscardChanges}
        secondaryLabel={t('actions.discardChanges', 'Discard')}
        secondaryIcon={UndoIcon}
        isSecondaryDisabled={saving}
        onPrimaryClick={handleSaveBatch}
        primaryLabel={`${t('actions.saveChanges', 'Save Changes')} (${formatNumber(modifiedCount)})`}
        primaryIcon={CheckIcon}
        isPrimaryLoading={saving}
        primaryLoadingText={t('actions.saving', 'Saving...')}
      />
    </>
  );

  if (embedded) {
    return <div className="@container space-y-4 @[520px]:space-y-6 pb-28">{innerContent}</div>;
  }

  return (
    <PageContainer maxWidth="7xl" className="@container space-y-4 @[520px]:space-y-6 pb-32 @[520px]:pb-36">
      {innerContent}
    </PageContainer>
  );
};

export default SectionControlView;
