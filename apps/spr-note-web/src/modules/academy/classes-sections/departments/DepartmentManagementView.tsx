import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import {
  DepartmentIcon,
  ClassIcon,
  EditIcon,
  TrashIcon,
  TeacherIcon,
  TrendingUpIcon,
  BookOpenIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import DataTable from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import EmptyState from '@/components/ui/EmptyState';
import MetricsGrid from '@/components/ui/MetricsGrid';
import Pagination from '@/components/ui/Pagination';
import { ConfirmModal } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { getDepartments, updateDepartment, deleteDepartment } from '@/api/academy';
import { useRowReorder } from '@/hooks';
import ClassesSectionsToolbar from '../components/ClassesSectionsToolbar';
import { buildClassesHubKpiCards, useClassesHubMetrics } from '../hooks';
import { useClassesSectionsTranslation } from '../locales';
import DepartmentForm from './DepartmentForm';
import type { AcademicDepartment, DepartmentManagementViewProps } from '../types';

export default function DepartmentManagementView({
  hideHeader = false,
  hideMetrics = false,
  isEmbedded = false,
}: DepartmentManagementViewProps) {
  const { showToast } = useToast();
  const { activeTenantId } = useTenant();
  const { isSectionEnabled } = useFeatureControl();
  const navigate = useNavigate();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { t, formatNumber, localizeEntity } = useClassesSectionsTranslation();

  const canAddDepartment =
    isSectionEnabled('campus_group_departments') !== false &&
    isSectionEnabled('campus_tab_departments') !== false;

  const { deptMetrics, classMetrics, sectionMetrics, groupMetrics } =
    useClassesHubMetrics(activeTenantId);

  const [departments, setDepartments] = useState<AcademicDepartment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [trackingFilter, setTrackingFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [deletingDept, setDeletingDept] = useState<AcademicDepartment | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'table' | 'card'>(() => {
    try {
      const saved = localStorage.getItem('spr_dept_view_mode');
      return saved === 'card' || saved === 'grid' ? 'card' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'card') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_dept_view_mode', mode);
    } catch {}
  };

  const loadDepartments = useCallback(
    async (isSilent = false) => {
      if (!isSilent) {
        setLoading(true);
      }
      try {
        const params: Record<string, any> = { page_size: 500, all: true };
        if (activeTenantId && activeTenantId !== 'ALL') {
          params.institution = activeTenantId;
        }
        const data = await getDepartments(params);
        setDepartments(Array.isArray(data) ? data : data.results || []);
      } catch (e: any) {
        showToast(e?.message || 'Failed to load departments.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [activeTenantId, showToast]
  );

  // Immediately clear stale tenant data when active institution changes
  useEffect(() => {
    setDepartments([]);
    setCurrentPage(1);
    loadDepartments(false);

    const handleSilentRefresh = () => loadDepartments(true);
    const handleTenantChanged = () => {
      setDepartments([]);
      setCurrentPage(1);
      loadDepartments(false);
    };

    const refreshEvents = [
      'spr_departments_updated',
      'spr_class_updated',
      'spr_section_updated',
      'spr_student_updated',
      'spr_admission_updated',
    ];
    refreshEvents.forEach((evt) => window.addEventListener(evt, handleSilentRefresh));
    window.addEventListener('spr_tenant_changed', handleTenantChanged);

    return () => {
      refreshEvents.forEach((evt) => window.removeEventListener(evt, handleSilentRefresh));
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [loadDepartments]);

  // Drawer Registration
  useDrawerRegistration(
    'department',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const deptId = params.get('id');
      const foundDept = deptId ? departments.find((d) => String(d.id) === String(deptId)) : null;

      return {
        title: mode === 'add' ? 'Create Academic Department' : `Edit: ${foundDept?.name || 'Department'}`,
        category: 'Academic Structure',
        size: 'md',
        content: (
          <DepartmentForm
            key={
              deptId
                ? `edit-dept-${activeTenantId || 'default'}-${deptId}`
                : `add-dept-${activeTenantId || 'default'}`
            }
            department={foundDept}
            editingDepartment={foundDept}
            onSaved={() => {
              loadDepartments(true);
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [departments, activeTenantId, loadDepartments, closeDrawer]
  );

  const handleOpenEdit = (dept: AcademicDepartment) => {
    openDrawer('department', { mode: 'edit', id: dept.id });
  };

  const handleDelete = (dept: AcademicDepartment) => {
    setDeletingDept(dept);
  };

  const confirmDelete = async () => {
    if (!deletingDept) return;
    setIsDeleting(true);
    try {
      await deleteDepartment(deletingDept.id);
      showToast(`Department "${deletingDept.name}" deleted successfully.`, 'success');
      setDeletingDept(null);
      window.dispatchEvent(new CustomEvent('spr_departments_updated'));
      loadDepartments(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete department.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const { getReorderActionItems } = useRowReorder<AcademicDepartment>({
    items: departments,
    setItems: setDepartments,
    onUpdateOrder: async (dept, newRank) => {
      await updateDepartment(dept.id, { order_rank: newRank });
    },
    successMessage: 'Department order updated successfully.',
    errorMessage: 'Failed to update department order.',
  });

  const filteredDepartments = useMemo(() => {
    return departments.filter((dept) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = dept.name?.toLowerCase().includes(q);
        const matchCode = dept.code?.toLowerCase().includes(q);
        const matchHead = (dept.dean_name || dept.department_head_name)?.toLowerCase().includes(q);
        const matchDesc = dept.description?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchHead && !matchDesc) return false;
      }

      if (trackingFilter === 'PROGRESS' && !dept.has_quran_tracker) return false;
      if (trackingFilter === 'CLASS' && dept.has_quran_tracker) return false;
      return true;
    });
  }, [departments, searchQuery, trackingFilter]);

  // Reset pagination when search/filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, trackingFilter, activeTenantId]);

  const paginatedDepartments = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDepartments.slice(start, start + pageSize);
  }, [filteredDepartments, currentPage, pageSize]);

  const kpiCards = useMemo(
    () =>
      buildClassesHubKpiCards(
        'departments',
        { deptMetrics, classMetrics, sectionMetrics, groupMetrics },
        t,
        formatNumber
      ),
    [deptMetrics, classMetrics, sectionMetrics, groupMetrics, t, formatNumber]
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setTrackingFilter('ALL');
  };

  const getActionMenuItems = (dept: AcademicDepartment) => [
    {
      label: t('editDepartment', 'Edit Department'),
      icon: EditIcon,
      onClick: () => handleOpenEdit(dept),
    },
    {
      label: t('classes', 'View Classes'),
      icon: ClassIcon,
      onClick: () => navigate(`/academy/classes-sections?tab=classes&department=${dept.id}`),
    },
    { divider: true },
    ...getReorderActionItems(dept, departments.length),
    { divider: true },
    {
      label: t('deleteDepartment', 'Delete Department'),
      icon: TrashIcon,
      danger: true,
      onClick: () => handleDelete(dept),
    },
  ];

  const tableColumns = [
    {
      key: 'index',
      header: t('slHeader', 'SL'),
      align: 'center',
      sortable: false,
      headerClassName: 'w-14 px-2 text-center font-mono text-xs',
      cellClassName: 'w-14 px-2 text-center font-mono text-xs tabular-nums',
      render: (_: any, rowIdx: number) => (
        <span className="font-mono text-xs font-bold theme-text-secondary">
          {formatNumber((currentPage - 1) * pageSize + rowIdx + 1)}
        </span>
      ),
    },
    {
      key: 'name',
      header: t('department', 'Department'),
      headerClassName: 'min-w-[220px]',
      cellClassName: 'min-w-[220px]',
      render: (dept: AcademicDepartment) => (
        <div className="py-1 space-y-1.5">
          {/* Line 1: Department Name & Code */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-sm theme-text-primary">
              {localizeEntity(dept, 'name', dept.name)}
            </span>
            {dept.code && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0 inline-block">
                {localizeEntity(dept, 'code', dept.code)}
              </span>
            )}
          </div>
          {/* Line 2: Assessment Mode */}
          <div>
            {dept.has_quran_tracker ? (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--accent-main)]/15 theme-accent border-0 inline-flex items-center gap-1">
                <TrendingUpIcon className="w-3 h-3 shrink-0" />
                <span>{t('progressAssessment', 'Progress Assessment')}</span>
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0 inline-flex items-center gap-1">
                <BookOpenIcon className="w-3 h-3 shrink-0" />
                <span>{t('classAssessment', 'Class Assessment')}</span>
              </span>
            )}
          </div>
          {dept.description && (
            <p className="text-xs theme-text-secondary line-clamp-1">{dept.description}</p>
          )}
        </div>
      ),
    },
    {
      key: 'dean_name',
      header: t('departmentHeadHeader', 'Department Head'),
      headerClassName: 'min-w-[180px]',
      cellClassName: 'min-w-[180px]',
      render: (dept: AcademicDepartment) => (
        <div className="flex items-center gap-1.5 theme-text-secondary py-1 text-xs">
          <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span
            className={`font-semibold ${
              dept.dean_name || dept.department_head_name ? 'theme-text-primary' : 'theme-text-muted italic'
            }`}
          >
            {dept.dean_name || dept.department_head_name || t('noDepartmentHead', 'No Department Head')}
          </span>
        </div>
      ),
    },
    {
      key: 'classes',
      header: t('classes', 'Classes'),
      align: 'center',
      headerClassName: 'w-28 text-center',
      cellClassName: 'w-28 text-center',
      render: (dept: AcademicDepartment) => (
        <span className="text-xs font-bold font-mono theme-text-primary px-2.5 py-0.5 rounded-lg theme-bg-app border-0 inline-block">
          {formatNumber(dept.class_count || dept.classes_count || 0)}
        </span>
      ),
    },
    {
      key: 'students',
      header: t('enrolledStudents', 'Students'),
      align: 'center',
      headerClassName: 'w-28 text-center',
      cellClassName: 'w-28 text-center',
      render: (dept: AcademicDepartment) => (
        <span className="text-xs font-bold font-mono theme-accent px-2.5 py-0.5 rounded-lg bg-[var(--accent-main)]/15 border-0 inline-block">
          {formatNumber(dept.student_count || dept.students_count || 0)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actionsHeader', 'Actions'),
      align: 'right',
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (dept: AcademicDepartment) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <ActionMenu items={getActionMenuItems(dept)} align="right" />
        </div>
      ),
    },
  ];

  const renderDepartmentCard = (dept: AcademicDepartment) => (
    <div
      key={dept.id}
      onClick={() => handleOpenEdit(dept)}
      className="rounded-3xl theme-bg-surface border-0 ring-0 p-5 shadow-xs flex flex-col justify-between hover:theme-bg-elevated/40 transition-all space-y-4 group cursor-pointer"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold theme-text-primary text-sm leading-tight group-hover:theme-accent transition-colors truncate">
                {localizeEntity(dept, 'name', dept.name)}
              </h3>
              {dept.code && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0">
                  {localizeEntity(dept, 'code', dept.code)}
                </span>
              )}
            </div>
            <div>
              {dept.has_quran_tracker ? (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--accent-main)]/15 theme-accent border-0 inline-flex items-center gap-1">
                  <TrendingUpIcon className="w-3 h-3 shrink-0" />
                  <span>{t('progressAssessment', 'Progress Assessment')}</span>
                </span>
              ) : (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0 inline-flex items-center gap-1">
                  <BookOpenIcon className="w-3 h-3 shrink-0" />
                  <span>{t('classAssessment', 'Class Assessment')}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs theme-text-secondary pt-0.5">
              <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span
                className={`font-semibold ${
                  dept.dean_name || dept.department_head_name ? 'theme-text-primary' : 'theme-text-muted italic'
                }`}
              >
                {dept.dean_name || dept.department_head_name || t('noDepartmentHead', 'No Department Head')}
              </span>
            </div>
          </div>
          <div onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={getActionMenuItems(dept)} align="right" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-2.5 rounded-2xl theme-bg-app border-0 text-center">
        <div>
          <span className="block text-sm font-bold theme-text-primary font-mono">
            {formatNumber(dept.class_count || dept.classes_count || 0)}
          </span>
          <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
            {t('classes', 'Classes')}
          </span>
        </div>
        <div>
          <span className="block text-sm font-bold theme-accent font-mono">
            {formatNumber(dept.student_count || dept.students_count || 0)}
          </span>
          <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
            Students
          </span>
        </div>
      </div>
    </div>
  );

  const hasFilters = Boolean(searchQuery.trim() || trackingFilter !== 'ALL');

  return (
    <PageContainer
      isEmbedded={isEmbedded}
      maxWidth="7xl"
      animate={!isEmbedded}
      className="@container space-y-5"
    >
      {/* Standalone Header CTA */}
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <DepartmentIcon className="w-4 h-4 theme-accent" />
            <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('academicDepartments', 'Academic Departments')} ({formatNumber(departments.length)})
            </h5>
          </div>

          {canAddDepartment && (
            <CustomButton
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={() => openDrawer('department', { mode: 'add' })}
            >
              {t('addDepartment', 'Add Department')}
            </CustomButton>
          )}
        </div>
      )}

      {/* Standalone KPI Row */}
      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <ClassesSectionsToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('searchDepartments', 'Search departments by name, code, head...')}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        trackingFilter={{
          value: trackingFilter,
          onChange: setTrackingFilter,
        }}
        onRefresh={() => loadDepartments(false)}
        loading={loading}
        onResetFilters={handleResetFilters}
        totalCount={filteredDepartments.length}
        entityName={t('departments', 'Departments')}
      />

      {/* Main Content: Explicit EmptyState or Table / Card Grid */}
      {!loading && filteredDepartments.length === 0 ? (
        <EmptyState
          icon={DepartmentIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? t('noMatchingDepartments', 'No Matching Departments')
              : t('noDepartmentsFound', 'No Departments Found')
          }
          description={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptyDepartmentsDesc', 'Get started by adding your first academic faculty or department.')
          }
          action={
            hasFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : canAddDepartment
                ? {
                    label: t('addDepartment', 'Add Department'),
                    icon: PlusIcon,
                    onClick: () => openDrawer('department', { mode: 'add' }),
                  }
                : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedDepartments}
          isLoading={loading}
          loadingMessage="Loading academic departments..."
          keyExtractor={(d: AcademicDepartment, idx: number) => d.id || `dept_${idx}`}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={DepartmentIcon}
          emptyTitle={t('noDepartmentsFound', 'No Departments Found')}
          emptySubMessage={t(
            'emptyDepartmentsDesc',
            'Get started by adding your first academic faculty or department.'
          )}
          onRowClick={(dept: AcademicDepartment) => handleOpenEdit(dept)}
        />
      ) : (
        <DataCardGrid
          data={paginatedDepartments}
          renderCard={renderDepartmentCard}
          isLoading={loading}
          loadingMessage="Loading academic departments..."
          emptyIcon={DepartmentIcon}
          emptyTitle={t('noDepartmentsFound', 'No Departments Found')}
          emptySubMessage={t(
            'emptyDepartmentsDesc',
            'Get started by adding your first academic faculty or department.'
          )}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && filteredDepartments.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredDepartments.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel={t('departments', 'departments')}
          className="mt-4"
        />
      )}

      {/* Delete Confirmation Modal with Live Linked Stats */}
      {(() => {
        const deletingClassesCount = deletingDept
          ? (deletingDept.classes_count ?? deletingDept.class_count ?? 0)
          : 0;
        const deletingSectionsCount = deletingDept ? (deletingDept.sections_count ?? 0) : 0;
        const deletingStudentsCount = deletingDept
          ? (deletingDept.students_count ?? deletingDept.student_count ?? 0)
          : 0;
        const hasActiveAcademicData =
          deletingClassesCount > 0 || deletingStudentsCount > 0 || deletingSectionsCount > 0;

        return (
          <ConfirmModal
            isOpen={Boolean(deletingDept)}
            onClose={() => setDeletingDept(null)}
            onConfirm={confirmDelete}
            title="Delete Academic Department"
            subtitle="Critical Destructive Action"
            icon={TrashIcon}
            confirmText="Confirm Permanent Delete"
            confirmVariant="danger-solid"
            confirmIcon={TrashIcon}
            confirmLoading={isDeleting}
            confirmLoadingText="Deleting Department..."
            size="md"
            callout={
              hasActiveAcademicData
                ? {
                    type: 'danger',
                    title: 'Active Academic Records Linked',
                    message: `This department currently governs ${deletingClassesCount} academic class(es), ${deletingSectionsCount} section(s), and ${deletingStudentsCount} student(s). Deleting it will irrevocably disrupt related curriculum, attendance, and exam reporting.`,
                  }
                : {
                    type: 'warning',
                    title: 'Irreversible Action',
                    message: `You are about to delete "${deletingDept?.name}". This action cannot be rolled back.`,
                  }
            }
            consequences={[
              <span key="c_classes">
                <strong className="font-bold theme-text-primary">
                  {deletingClassesCount} Academic Class(es)
                </strong>{' '}
                and assigned course subjects will lose their departmental affiliation.
              </span>,
              <span key="c_sections">
                <strong className="font-bold theme-text-primary">
                  {deletingSectionsCount} Class Section(s)
                </strong>
                , timetable routines, and period slots will become orphaned.
              </span>,
              <span key="c_students">
                <strong className="font-bold theme-text-primary">
                  {deletingStudentsCount} Enrolled Student(s)
                </strong>{' '}
                will no longer be mapped to this department in transcripts and report cards.
              </span>,
              <span key="c_eval">
                Historical attendance logs, examination marksheets, and{' '}
                {deletingDept?.has_quran_tracker
                  ? 'Progress Assessment milestone records'
                  : 'classroom lesson evaluations'}{' '}
                tied to this department will be impacted.
              </span>,
            ]}
          >
            <div className="space-y-2 pt-0.5">
              <p className="text-xs font-semibold theme-text-primary">
                Are you sure you want to permanently delete{' '}
                <span className="font-bold underline decoration-[var(--color-danger)]/50">
                  "{deletingDept?.name}"
                </span>
                {deletingDept?.code ? ` [${deletingDept.code}]` : ''}?
              </p>

              <p className="text-[11px] theme-text-secondary leading-relaxed">
                Please ensure all active classes and enrolled students have been migrated or
                re-assigned before completing this deletion.
              </p>
            </div>
          </ConfirmModal>
        );
      })()}
    </PageContainer>
  );
}
