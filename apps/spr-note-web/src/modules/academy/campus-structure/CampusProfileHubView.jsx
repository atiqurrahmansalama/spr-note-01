import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BuildingOfficeIcon,
  DepartmentIcon,
  ClassIcon,
  UsersIcon,
  StudentIcon,
  CheckCircleIcon,
  TeacherIcon,
  SparklesIcon,
  PlusIcon,
  SessionsIcon,
  CalendarIcon,
} from '../../../components/ui/Icons';
import PageHeader from '../../../components/ui/PageHeader';
import MetricsGrid from '../../../components/ui/MetricsGrid';
import { PageContainer } from '../../../components/layout';
import TabSwitcher from '../../../components/ui/TabSwitcher';
import CustomButton from '../../../components/ui/CustomButton';
import BranchManagementView from './branches/BranchManagementView';
import DepartmentManagementView from './departments/DepartmentManagementView';
import InstitutionListView from './academies/InstitutionListView';
import { AcademicYearsManagementView, AcademicYearDrawerForm, AcademicSessionSwitcherDrawer } from './academic-years';
import BranchForm from './branches/BranchForm';
import DepartmentForm from './departments/DepartmentForm';
import InstitutionOnboardingForm from './academies/InstitutionOnboardingForm';
import { getBranchMetrics } from '../../../api/academy';
import { getInstitutionMetrics } from '../../../api/institutions';
import { fetchWithAuth } from '../../../utils/authService';
import { academicYearsStore } from '../../../utils/localStore';
import { useAuth } from '../../../context/AuthContext';
import { useTenant } from '../../../context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';
import { useToast } from '../../../context/ToastContext';
import { useFeatureControl } from '../../../context/FeatureControlContext';

export default function CampusProfileHubView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabParam = searchParams.get('tab') || '';
  
  const { user } = useAuth();
  const { refreshInstitutions, activeTenantId, currentInstitution, isMultiTenantAdmin } = useTenant();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { showToast } = useToast();
  const { isSectionEnabled, quotas } = useFeatureControl();

  const isSuperAdmin = Boolean(
    isMultiTenantAdmin ||
    user?.is_superuser ||
    (user?.user_type && user.user_type.toUpperCase() === 'SUPER_ADMIN')
  );

  // Dynamic Tabs Resolution based on feature control group + tab permissions
  const visibleTabs = useMemo(() => {
    const allCandidateTabs = [
      { id: 'academies', label: 'Academies', icon: BuildingOfficeIcon, groupKey: 'campus_group_academies', featureKey: 'campus_tab_academies' },
      { id: 'branches', label: 'Branches', icon: BuildingOfficeIcon, groupKey: 'campus_group_branches', featureKey: 'campus_tab_branches' },
      { id: 'academic_years', label: 'Academic Years', icon: SessionsIcon, featureKey: 'campus_tab_academic_years' },
      { id: 'departments', label: 'Departments', icon: DepartmentIcon, groupKey: 'campus_group_departments', featureKey: 'campus_tab_departments' },
    ];

    const featureAllowedTabs = allCandidateTabs.filter(
      (tab) =>
        isSectionEnabled(tab.featureKey) &&
        (!tab.groupKey || isSectionEnabled(tab.groupKey))
    );

    return featureAllowedTabs.map(({ featureKey, groupKey, ...t }) => t);
  }, [isSectionEnabled]);

  const defaultTab = visibleTabs[0]?.id || 'academic_years';

  // Valid active tab: must be one of visibleTabs IDs
  const activeTab = visibleTabs.some((t) => t.id === activeTabParam)
    ? activeTabParam
    : defaultTab;

  useEffect(() => {
    if (activeTabParam !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTabParam, activeTab, setSearchParams]);

  // Metrics cache per tab
  const [branchMetrics, setBranchMetrics] = useState({
    total_branches: 0,
    main_campuses: 0,
    sub_branches: 0,
    total_capacity: 0,
    active_in_charges: 0,
  });

  const [deptMetrics, setDeptMetrics] = useState({
    total_departments: 0,
    total_classes: 0,
    total_enrolled_students: 0,
    quran_tracker_count: 0,
  });

  const [instMetrics, setInstMetrics] = useState({
    total_institutions: 0,
    verified_institutions: 0,
    total_active_students: 0,
    total_staff: 0,
  });

  const [academicYearMetrics, setAcademicYearMetrics] = useState({
    total_years: 0,
    active_year_name: 'None',
    total_terms: 0,
    avg_terms_per_year: 0,
  });

  const loadAllMetrics = useCallback(async () => {
    try {
      const [brRes, instRes, deptRes] = await Promise.allSettled([
        getBranchMetrics(),
        getInstitutionMetrics(),
        fetchWithAuth('/api/v1/departments/metrics/'),
      ]);

      if (brRes.status === 'fulfilled') {
        setBranchMetrics(brRes.value);
      }
      if (instRes.status === 'fulfilled') {
        setInstMetrics(instRes.value);
      }
      if (deptRes.status === 'fulfilled' && deptRes.value.ok) {
        const d = await deptRes.value.json();
        setDeptMetrics(d);
      } else {
        const listRes = await fetchWithAuth('/api/v1/departments/');
        if (listRes.ok) {
          const listData = await listRes.json();
          const items = Array.isArray(listData) ? listData : listData.results || [];
          setDeptMetrics({
            total_departments: items.length,
            total_classes: items.reduce((acc, i) => acc + (i.classes_count || 0), 0),
            total_enrolled_students: items.reduce((acc, i) => acc + (i.students_count || 0), 0),
            quran_tracker_count: items.filter((i) => i.has_quran_tracker).length,
          });
        }
      }
    } catch {
      // Graceful fallback
    }

    // Load Academic Years metrics
    try {
      const years = academicYearsStore.getAcademicYears(activeTenantId);
      const activeYear = academicYearsStore.getActiveYear(activeTenantId);
      const totalTerms = years.reduce((acc, y) => acc + (y.terms?.length || 0), 0);
      setAcademicYearMetrics({
        total_years: years.length,
        active_year_name: activeYear ? activeYear.name : 'None',
        total_terms: totalTerms,
        avg_terms_per_year: years.length > 0 ? (totalTerms / years.length).toFixed(1) : 0,
      });
    } catch {}
  }, [activeTenantId]);

  useEffect(() => {
    loadAllMetrics();

    const handleTenantChanged = () => {
      loadAllMetrics();
    };
    const handleYearsUpdated = () => {
      loadAllMetrics();
    };
    const handleDeptsUpdated = () => {
      loadAllMetrics();
    };
    const handleBranchesUpdated = () => {
      loadAllMetrics();
    };

    window.addEventListener('spr_tenant_changed', handleTenantChanged);
    window.addEventListener('spr_academic_years_updated', handleYearsUpdated);
    window.addEventListener('spr_departments_updated', handleDeptsUpdated);
    window.addEventListener('spr_branches_updated', handleBranchesUpdated);
    return () => {
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
      window.removeEventListener('spr_academic_years_updated', handleYearsUpdated);
      window.removeEventListener('spr_departments_updated', handleDeptsUpdated);
      window.removeEventListener('spr_branches_updated', handleBranchesUpdated);
    };
  }, [loadAllMetrics]);

  const handleTabChange = (tabId) => {
    setSearchParams({ tab: tabId });
  };

  // Universal Drawer Registration for Campus Hub (survives F5 refresh)
  useDrawerRegistration(
    'campus-action',
    (params) => {
      const type = params.get('type') || activeTab;

      if (type === 'branches') {
        return {
          title: 'Register Academic Branch',
          category: 'Academy & Campus',
          size: 'md',
          content: (
            <BranchForm
              key="register-branch-drawer"
              onSaved={() => {
                loadAllMetrics();
                closeDrawer();
                showToast('Academic branch registered successfully.', 'success');
              }}
              onCancel={closeDrawer}
            />
          ),
        };
      }

      if (type === 'departments') {
        return {
          title: 'Create Academic Department',
          category: 'Academy & Campus',
          size: 'md',
          content: (
            <DepartmentForm
              key={`register-dept-drawer-${activeTenantId || 'default'}`}
              onSaved={() => {
                loadAllMetrics();
                closeDrawer();
                showToast('Department created successfully.', 'success');
              }}
              onCancel={closeDrawer}
            />
          ),
        };
      }

      if (type === 'switch_session' || type === 'switch_academic_session') {
        return {
          title: 'Switch Active Session & Term',
          category: 'Academy & Campus',
          size: 'md',
          content: (
            <AcademicSessionSwitcherDrawer
              key="switch-session-drawer"
              onSaved={() => {
                loadAllMetrics();
                closeDrawer();
              }}
              onCancel={closeDrawer}
            />
          ),
        };
      }

      if (type === 'academic_years') {
        const mode = params.get('mode') || 'add';
        const yearId = params.get('yearId');
        const years = academicYearsStore.getAcademicYears(activeTenantId);
        const foundYear = yearId ? years.find((y) => y.id === yearId) : null;

        return {
          title: mode === 'edit' ? 'Edit Academic Year & Terms' : 'Create Academic Year',
          category: 'Academy & Campus',
          size: 'md',
          content: (
            <AcademicYearDrawerForm
              key={`acad-year-drawer-${activeTenantId || 'default'}-${yearId || mode}`}
              year={foundYear}
              onSave={(savedData) => {
                if (savedData.id && foundYear) {
                  academicYearsStore.updateAcademicYear(activeTenantId, savedData.id, savedData);
                  showToast('Academic year updated successfully.', 'success');
                } else {
                  academicYearsStore.addAcademicYear(activeTenantId, savedData);
                  showToast('New academic year created successfully.', 'success');
                }
                loadAllMetrics();
                closeDrawer();
              }}
              onCancel={closeDrawer}
            />
          ),
        };
      }

      // type === 'academies'
      return {
        title: 'Onboard New Academy',
        category: 'Academy & Campus',
        size: 'md',
        content: (
          <InstitutionOnboardingForm
            showStructureQuotas={false}
            onSuccess={() => {
              loadAllMetrics();
              refreshInstitutions();
              closeDrawer();
              showToast('New Academy onboarded successfully.', 'success');
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [activeTab, activeTenantId, loadAllMetrics, refreshInstitutions, closeDrawer, showToast]
  );

  // Effective multi-mode & structure quota limits
  const effectiveQuotas = useMemo(() => {
    const multiAcademy = isSectionEnabled('campus_group_academies') && isSectionEnabled('campus_multi_academy');
    const multiBranch = isSectionEnabled('campus_group_branches') && isSectionEnabled('campus_multi_branch');
    const multiDept = isSectionEnabled('campus_group_departments') && isSectionEnabled('campus_multi_department');
    return {
      maxInstitutions: multiAcademy ? (currentInstitution?.max_institutions ?? quotas?.max_institutions ?? 1) : 1,
      maxBranches: multiBranch ? (currentInstitution?.max_branches ?? quotas?.max_branches ?? 5) : 1,
      maxDepartments: multiDept ? (currentInstitution?.max_departments ?? quotas?.max_departments ?? 10) : 1,
      multiAcademy,
      multiBranch,
      multiDept,
    };
  }, [currentInstitution, quotas, isSectionEnabled]);

  // Primary Action Button handler based on active tab & structure quota enforcement
  const handlePrimaryAction = () => {
    if (!isSuperAdmin) {
      if (activeTab === 'academies' && instMetrics.total_institutions >= effectiveQuotas.maxInstitutions) {
        showToast(
          `Academy limit reached (${effectiveQuotas.maxInstitutions}). Update quota in Feature & Module Control.`,
          'warning'
        );
        return;
      }
      if (activeTab === 'branches' && branchMetrics.total_branches >= effectiveQuotas.maxBranches) {
        showToast(
          `Branch limit reached (${effectiveQuotas.maxBranches}). Update quota in Feature & Module Control.`,
          'warning'
        );
        return;
      }
      if (activeTab === 'departments' && deptMetrics.total_departments >= effectiveQuotas.maxDepartments) {
        showToast(
          `Department limit reached (${effectiveQuotas.maxDepartments}). Update quota in Feature & Module Control.`,
          'warning'
        );
        return;
      }
    }
    openDrawer('campus-action', { type: activeTab });
  };

  const getPrimaryActionConfig = () => {
    if (activeTab === 'branches') {
      return {
        label: 'Add Academic Branch',
        icon: PlusIcon,
      };
    }
    if (activeTab === 'departments') {
      return {
        label: 'Add Department',
        icon: PlusIcon,
      };
    }
    if (activeTab === 'academic_years') {
      return {
        label: 'Add Academic Year',
        icon: PlusIcon,
      };
    }
    // Academies tab
    return {
      label: 'Onboard Academy',
      icon: PlusIcon,
    };
  };

  // 4 Dynamic Cards depending on the active tab (100% Theme colors)
  const getDynamicCards = () => {
    if (activeTab === 'branches') {
      return [
        {
          label: 'Total Campuses',
          value: branchMetrics.total_branches ?? 0,
          icon: BuildingOfficeIcon,
          color: 'accent',
          subLabel: `${branchMetrics.main_campuses ?? 0} Main Hubs`,
        },
        {
          label: 'Main Campuses',
          value: branchMetrics.main_campuses ?? 0,
          icon: BuildingOfficeIcon,
          color: 'accent',
          subLabel: 'Central Head Offices',
        },
        {
          label: 'Student Capacity',
          value: branchMetrics.total_capacity ?? 0,
          icon: StudentIcon,
          color: 'accent',
          subLabel: 'Allocated Seats',
        },
        {
          label: 'Campus In-Charges',
          value: branchMetrics.active_in_charges ?? 0,
          icon: TeacherIcon,
          color: 'accent',
          subLabel: 'Assigned Leadership',
        },
      ];
    }

    if (activeTab === 'departments') {
      return [
        {
          label: 'Academic Departments',
          value: deptMetrics.total_departments ?? 0,
          icon: DepartmentIcon,
          color: 'accent',
          subLabel: 'Active Divisions',
        },
        {
          label: 'Quran Tracker Depts',
          value: deptMetrics.quran_tracker_count ?? 0,
          icon: SparklesIcon,
          color: 'accent',
          subLabel: 'Hifz Enabled',
        },
        {
          label: 'Assigned Classes',
          value: deptMetrics.total_classes ?? 0,
          icon: ClassIcon,
          color: 'accent',
          subLabel: 'Across Departments',
        },
        {
          label: 'Enrolled Students',
          value: deptMetrics.total_enrolled_students ?? 0,
          icon: UsersIcon,
          color: 'accent',
          subLabel: 'Department Roll',
        },
      ];
    }

    if (activeTab === 'academic_years') {
      return null;
    }

    // Default: 'academies' tab (First tab)
    return [
      {
        label: 'Total Academies',
        value: instMetrics.total_institutions ?? 0,
        icon: BuildingOfficeIcon,
        color: 'accent',
        subLabel: 'Registered Institutions',
      },
      {
        label: 'Verified Campuses',
        value: instMetrics.verified_institutions ?? 0,
        icon: CheckCircleIcon,
        color: 'accent',
        subLabel: 'Certified Organizations',
      },
      {
        label: 'Active Students',
        value: instMetrics.total_active_students ?? 0,
        icon: UsersIcon,
        color: 'accent',
        subLabel: 'System-Wide Enrollment',
      },
      {
        label: 'Faculty & Staff',
        value: instMetrics.total_staff ?? 0,
        icon: TeacherIcon,
        color: 'accent',
        subLabel: 'Active Educators',
      },
    ];
  };

  const dynamicCards = getDynamicCards();
  const actionConfig = getPrimaryActionConfig();
  const ActionIcon = actionConfig.icon;

  return (
    <PageContainer>
      {/* 1. Header Overview with Reusable PageHeader */}
      <PageHeader
        title="Campus Structure"
        subtitle="Unified central console for institutional academies, multi-campus branches, and academic departments."
        icon={BuildingOfficeIcon}
      />

      {/* 2. Top Toolbar Row: Theme-Aware TabSwitcher on Left + Dynamic Action Button on Far Right */}
      <TabSwitcher
        tabs={visibleTabs}
        activeTab={activeTab}
        onChange={handleTabChange}
        rightContent={
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={ActionIcon}
            onClick={handlePrimaryAction}
            className="w-full sm:w-auto"
          >
            {actionConfig.label}
          </CustomButton>
        }
      />

      {/* 3. Dynamic Short Total Cards (Synchronized with selected Tab) */}
      {dynamicCards && dynamicCards.length > 0 && (
        <div className="w-full">
          <MetricsGrid items={dynamicCards} />
        </div>
      )}

      {/* 4. Tab Body Content (Persistent display switching to eliminate any layout jumping) */}
      <div className="w-full min-h-[460px]">
        <div className={activeTab === 'academies' ? 'block' : 'hidden'}>
          <InstitutionListView hideHeader hideMetrics isEmbedded showStructureQuotas={false} />
        </div>
        <div className={activeTab === 'branches' ? 'block' : 'hidden'}>
          <BranchManagementView hideHeader hideMetrics isEmbedded />
        </div>
        <div className={activeTab === 'departments' ? 'block' : 'hidden'}>
          <DepartmentManagementView hideHeader hideMetrics isEmbedded />
        </div>
        <div className={activeTab === 'academic_years' ? 'block' : 'hidden'}>
          <AcademicYearsManagementView isEmbedded hideHeader hideMetrics />
        </div>
      </div>
    </PageContainer>
  );
}
