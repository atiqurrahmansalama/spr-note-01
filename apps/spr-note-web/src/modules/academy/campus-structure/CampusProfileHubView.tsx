import React, { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  AcademicCapIcon,
  BuildingOfficeIcon,
  CalendarIcon,
  ClockIcon,
  PlusIcon,
  SessionsIcon,
  ShieldCheckIcon,
  StudentIcon,
  TeacherIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import MetricsGrid from '@/components/ui/MetricsGrid';
import TabSwitcher from '@/components/ui/TabSwitcher';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useDrawerRegistration, useRightSidebar } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { academicYearsStore } from '@/utils/localStore';
import { isUserSuperAdmin } from '@/utils/roleUtils';
import { BranchForm, BranchManagementView } from './branches';
import { InstitutionListView, InstitutionOnboardingForm } from './academies';
import {
  AcademicSessionSwitcherDrawer,
  AcademicYearDrawerForm,
  AcademicYearsManagementView,
} from './academic-years';
import { useCampusHubMetrics } from './hooks';
import { useCampusStructureTranslation } from './locales';
import type { CampusHubTabId, EffectiveCampusQuotas } from './types';

export default function CampusProfileHubView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { isSectionEnabled, quotas } = useFeatureControl();
  const {
    activeTenantId,
    availableInstitutions,
    currentInstitution,
    hasMultipleInstitutions,
    isMultiTenantAdmin,
    refreshInstitutions,
  } = useTenant();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshAcademicYears } = useAcademicSession();
  const { t, formatNumber } = useCampusStructureTranslation();

  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);
  const { branchMetrics, instMetrics, academicYearMetrics, loadAllMetrics } =
    useCampusHubMetrics(activeTenantId);

  const canShowAcademiesTab =
    isSuperAdmin ||
    Boolean(hasMultipleInstitutions) ||
    (Array.isArray(availableInstitutions) && availableInstitutions.length > 1);

  const visibleTabs = useMemo(() => {
    const candidates: Array<{
      id: CampusHubTabId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      visible: boolean;
    }> = [
      {
        id: 'academies',
        label: t('tabAcademies', 'Academies'),
        icon: BuildingOfficeIcon,
        visible:
          canShowAcademiesTab &&
          isSectionEnabled('campus_tab_academies') !== false &&
          isSectionEnabled('campus_group_academies') !== false,
      },
      {
        id: 'branches',
        label: t('tabBranches', 'Branches'),
        icon: BuildingOfficeIcon,
        visible:
          isSectionEnabled('campus_tab_branches') !== false &&
          isSectionEnabled('campus_group_branches') !== false,
      },
      {
        id: 'academic_years',
        label: t('tabAcademicYears', 'Academic Years'),
        icon: SessionsIcon,
        visible: isSectionEnabled('campus_tab_academic_years') !== false,
      },
    ];
    const filtered = candidates.filter((tab) => tab.visible);
    return filtered.length > 0 ? filtered : candidates.slice(1);
  }, [canShowAcademiesTab, isSectionEnabled, t]);

  const pathDefaultTab = useMemo<CampusHubTabId | null>(() => {
    const path = location.pathname;
    if (path.includes('/academy/branches') || path.includes('/branches')) return 'branches';
    if (path.includes('/academy/academic-years') || path.includes('/academic-years')) {
      return 'academic_years';
    }
    if (path.includes('/academy/academies') || path.includes('/institutions')) return 'academies';
    return null;
  }, [location.pathname]);

  const rawTab = (searchParams.get('tab') || pathDefaultTab) as CampusHubTabId | null;
  const activeTab = useMemo<CampusHubTabId>(() => {
    if (rawTab && visibleTabs.some((tab) => tab.id === rawTab)) {
      return rawTab;
    }
    return visibleTabs[0]?.id || 'branches';
  }, [rawTab, visibleTabs]);

  const [visitedTabs, setVisitedTabs] = useState<Record<CampusHubTabId, boolean>>({
    academies: activeTab === 'academies',
    branches: activeTab === 'branches',
    academic_years: activeTab === 'academic_years',
  });

  const handleTabChange = (tabId: string) => {
    const nextTab = tabId as CampusHubTabId;
    setVisitedTabs((prev) => (prev[nextTab] ? prev : { ...prev, [nextTab]: true }));
    if (nextTab === activeTab) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
  };

  const effectiveQuotas = useMemo<EffectiveCampusQuotas>(() => {
    const multiAcademy =
      isSectionEnabled('campus_group_academies') !== false &&
      isSectionEnabled('campus_multi_academy') !== false;
    const multiBranch =
      isSectionEnabled('campus_group_branches') !== false &&
      isSectionEnabled('campus_multi_branch') !== false;
    return {
      multiAcademy,
      multiBranch,
      maxInstitutions: multiAcademy
        ? Number(currentInstitution?.max_institutions ?? quotas?.max_institutions ?? 10) || 1
        : 1,
      maxBranches: multiBranch
        ? Number(currentInstitution?.max_branches ?? quotas?.max_branches ?? 10) || 1
        : 1,
    };
  }, [currentInstitution, quotas, isSectionEnabled]);

  useDrawerRegistration(
    'campus-action',
    (
      payload: {
        action?: CampusHubTabId | string;
        type?: CampusHubTabId | string;
        mode?: string;
        yearId?: string;
        data?: any;
      } = {}
    ) => {
      const action = payload.action || payload.type || activeTab;

      if (action === 'switch_session' || action === 'switch_academic_session') {
        return {
          title: t('switchSessionDrawer', 'Switch Active Session & Term'),
          subtitle: t('tabAcademicYears', 'Academic Years'),
          category: t('drawerCategory', 'Institution & Campus'),
          width: 'md',
          content: (
            <AcademicSessionSwitcherDrawer
              key={`switch-session-${activeTenantId || 'default'}-${payload.yearId || 'active'}`}
              onSaved={() => {
                closeDrawer();
                refreshAcademicYears?.();
                loadAllMetrics();
              }}
              onCancel={() => closeDrawer()}
            />
          ),
        };
      }

      if (action === 'academic_years' || action === 'edit_academic_year') {
        const editingYear =
          payload.data ||
          (payload.yearId
            ? academicYearsStore
                .getAcademicYears(activeTenantId)
                .find((y: any) => String(y.id) === String(payload.yearId)) || null
            : null);
        return {
          title: editingYear
            ? t('editYearDrawer', 'Edit Academic Year & Terms')
            : t('createYearDrawer', 'Create Academic Year'),
          subtitle: editingYear?.name || t('tabAcademicYears', 'Academic Years'),
          category: t('drawerCategory', 'Institution & Campus'),
          width: 'lg',
          content: (
            <AcademicYearDrawerForm
              key={editingYear ? `edit-ay-${editingYear.id}` : 'create-ay-new'}
              year={editingYear}
              onSave={(savedData) => {
                if (editingYear?.id) {
                  academicYearsStore.updateAcademicYear(activeTenantId, editingYear.id, savedData);
                } else {
                  academicYearsStore.addAcademicYear(activeTenantId, savedData);
                }
                showToast(t('hubTitle', 'Academic Year saved successfully!'), 'success');
                closeDrawer();
                refreshAcademicYears?.();
                window.dispatchEvent(new CustomEvent('spr_academic_years_updated'));
                loadAllMetrics();
              }}
              onCancel={() => closeDrawer()}
            />
          ),
        };
      }

      if (action === 'academies' || action === 'onboard_academy') {
        return {
          title: t('onboardAcademyDrawer', 'Onboard New Academy'),
          subtitle: t('tabAcademies', 'Academies'),
          category: t('drawerCategory', 'Institution & Campus'),
          width: 'lg',
          content: (
            <InstitutionOnboardingForm
              key="campus-hub-onboard-academy"
              isEmbedded={true}
              onSuccess={() => {
                closeDrawer();
                window.dispatchEvent(new CustomEvent('spr_institutions_updated'));
                refreshInstitutions?.();
                loadAllMetrics();
              }}
              onCancel={() => closeDrawer()}
            />
          ),
        };
      }

      return {
        title: payload.data?.id
          ? t('editBranchDrawer', 'Edit Branch')
          : t('registerBranchDrawer', 'Register Academic Branch'),
        subtitle: t('tabBranches', 'Branches'),
        category: t('drawerCategory', 'Institution & Campus'),
        width: 'md',
        content: (
          <BranchForm
            key={payload.data?.id ? `campus-edit-branch-${payload.data.id}` : 'campus-new-branch'}
            branch={payload.data || null}
            onSaved={() => {
              closeDrawer();
              loadAllMetrics();
            }}
            onCancel={() => closeDrawer()}
          />
        ),
      };
    },
    [activeTab, activeTenantId, closeDrawer, loadAllMetrics, refreshAcademicYears, refreshInstitutions, showToast, t]
  );

  const handlePrimaryAction = () => {
    if (!isSuperAdmin) {
      if (
        activeTab === 'academies' &&
        (instMetrics.total_institutions || 0) >= effectiveQuotas.maxInstitutions
      ) {
        showToast(
          t(
            'academyLimitReached',
            `Academy limit reached (${effectiveQuotas.maxInstitutions}). Update quota in Feature & Module Control.`,
            { count: formatNumber(effectiveQuotas.maxInstitutions) }
          ),
          'warning'
        );
        return;
      }

      if (
        activeTab === 'branches' &&
        (branchMetrics.total_branches || 0) >= effectiveQuotas.maxBranches
      ) {
        showToast(
          t(
            'branchLimitReached',
            `Branch limit reached (${effectiveQuotas.maxBranches}). Update quota in Feature & Module Control.`,
            { count: formatNumber(effectiveQuotas.maxBranches) }
          ),
          'warning'
        );
        return;
      }
    }

    openDrawer('campus-action', { action: activeTab });
  };

  const primaryActionLabel = useMemo(() => {
    if (activeTab === 'academies') return t('actionOnboardAcademy', 'Onboard Academy');
    if (activeTab === 'academic_years') return t('actionAddAcademicYear', 'Add Academic Year');
    return t('actionAddBranch', 'Add Academic Branch');
  }, [activeTab, t]);

  const activeMetrics = useMemo(() => {
    if (activeTab === 'academies') {
      return [
        {
          label: t('totalAcademies', 'Total Academies'),
          value: formatNumber(instMetrics.total_institutions || 0),
          subLabel: t('registeredInstitutions', 'Registered Institutions'),
          icon: BuildingOfficeIcon,
          color: 'accent',
        },
        {
          label: t('verifiedCampuses', 'Verified Campuses'),
          value: formatNumber(instMetrics.verified_institutions || 0),
          subLabel: t('certifiedOrganizations', 'Certified Organizations'),
          icon: ShieldCheckIcon,
          color: 'emerald',
        },
        {
          label: t('activeStudents', 'Active Students'),
          value: formatNumber(instMetrics.total_active_students || 0),
          subLabel: t('systemWideEnrollment', 'System-Wide Enrollment'),
          icon: StudentIcon,
          color: 'sky',
        },
        {
          label: t('facultyAndStaff', 'Faculty & Staff'),
          value: formatNumber(instMetrics.total_staff || 0),
          subLabel: t('activeEducators', 'Active Educators'),
          icon: UsersIcon,
          color: 'amber',
        },
      ];
    }

    if (activeTab === 'branches') {
      return [
        {
          label: t('totalCampuses', 'Total Campuses'),
          value: formatNumber(branchMetrics.total_branches || 0),
          subLabel: t('mainHubsCount', `${branchMetrics.main_campuses || 0} Main Hubs`, {
            count: formatNumber(branchMetrics.main_campuses || 0),
          }),
          icon: BuildingOfficeIcon,
          color: 'accent',
        },
        {
          label: t('mainCampuses', 'Main Campuses'),
          value: formatNumber(branchMetrics.main_campuses || 0),
          subLabel: t('centralHeadOffices', 'Central Head Offices'),
          icon: AcademicCapIcon,
          color: 'emerald',
        },
        {
          label: t('activeStudents', 'Active Students'),
          value: formatNumber(branchMetrics.total_students ?? 0),
          subLabel: t('sectionsCountLabel', `${branchMetrics.total_sections || 0} Sections`, {
            count: formatNumber(branchMetrics.total_sections || 0),
          }),
          icon: StudentIcon,
          color: 'sky',
        },
        {
          label: t('campusInCharges', 'Campus In-Charges'),
          value: formatNumber(branchMetrics.active_in_charges || 0),
          subLabel: t('assignedLeadership', 'Assigned Leadership'),
          icon: TeacherIcon,
          color: 'amber',
        },
      ];
    }

    if (activeTab === 'academic_years') {
      return [
        {
          label: t('totalAcademicYears', 'Academic Years'),
          value: formatNumber(academicYearMetrics.total_years || 0),
          subLabel: t('configuredSessions', 'Configured Sessions'),
          icon: SessionsIcon,
          color: 'accent',
        },
        {
          label: t('activeSessionLabel', 'Active Session'),
          value: academicYearMetrics.active_year_name || '—',
          subLabel: t('currentAcademicSession', 'Current Session'),
          icon: CalendarIcon,
          color: 'emerald',
        },
        {
          label: t('configuredTermsLabel', 'Configured Terms'),
          value: formatNumber(academicYearMetrics.total_terms || 0),
          subLabel: t('acrossAllSessions', 'Across All Sessions'),
          icon: AcademicCapIcon,
          color: 'sky',
        },
        {
          label: t('avgTermsPerYearLabel', 'Avg Terms / Year'),
          value: formatNumber(academicYearMetrics.avg_terms_per_year || 0),
          subLabel: t('termDensity', 'Term Density'),
          icon: ClockIcon,
          color: 'amber',
        },
      ];
    }

    return [];
  }, [activeTab, branchMetrics, instMetrics, academicYearMetrics, formatNumber, t]);

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <TabSwitcher
        tabs={visibleTabs}
        activeTab={activeTab}
        onChange={handleTabChange}
        inlineAction={{
          label: primaryActionLabel,
          icon: PlusIcon,
          onClick: handlePrimaryAction,
        }}
      />

      {activeMetrics.length > 0 && (
        <div className="@container w-full">
          <MetricsGrid items={activeMetrics} variant="kpi" cols={4} />
        </div>
      )}

      <div className="w-full">
        {canShowAcademiesTab && (visitedTabs.academies || activeTab === 'academies') && (
          <div className={activeTab === 'academies' ? 'block' : 'hidden'}>
            <ErrorBoundary>
              <InstitutionListView
                hideHeader={true}
                hideMetrics={true}
                isEmbedded={true}
                showStructureQuotas={isSuperAdmin}
              />
            </ErrorBoundary>
          </div>
        )}

        {(visitedTabs.branches || activeTab === 'branches') && (
          <div className={activeTab === 'branches' ? 'block' : 'hidden'}>
            <ErrorBoundary>
              <BranchManagementView
                hideHeader={true}
                hideMetrics={true}
                isEmbedded={true}
              />
            </ErrorBoundary>
          </div>
        )}

        {(visitedTabs.academic_years || activeTab === 'academic_years') && (
          <div className={activeTab === 'academic_years' ? 'block' : 'hidden'}>
            <ErrorBoundary>
              <AcademicYearsManagementView
                hideHeader={true}
                hideMetrics={true}
                isEmbedded={true}
              />
            </ErrorBoundary>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
