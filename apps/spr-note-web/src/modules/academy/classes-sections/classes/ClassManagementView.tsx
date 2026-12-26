import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import {
  ClassIcon,
  GroupIcon,
  SectionIcon,
  TeacherIcon,
  EditIcon,
  TrashIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import DataTable from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import EmptyState from '@/components/ui/EmptyState';
import MetricsGrid from '@/components/ui/MetricsGrid';
import Pagination from '@/components/ui/Pagination';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { PageContainer } from '@/components/layout';
import ClassesSectionsToolbar from '../components/ClassesSectionsToolbar';
import { buildClassesHubKpiCards, useClassesHubMetrics } from '../hooks';
import { useClassesSectionsTranslation } from '../locales';
import type { AcademicClass, ClassManagementViewProps } from '../types';
import ClassForm from './ClassForm';
import ClassMigrationModal from './ClassMigrationModal';

export default function ClassManagementView({
  hideHeader = false,
  hideMetrics = false,
  isEmbedded = false,
  isSuperAdmin = false,
  showSectionsTab = true,
  showGroupsTab = true,
}: ClassManagementViewProps) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { activeTenantId } = useTenant();
  const { isSectionEnabled } = useFeatureControl();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, formatNumber, localizeEntity } = useClassesSectionsTranslation();

  const canMigrateDelete = isSectionEnabled('classes_action_migrate_delete') !== false;
  const canAddClass = isSectionEnabled('classes_action_add_class') !== false;

  const { deptMetrics, classMetrics, sectionMetrics, groupMetrics } =
    useClassesHubMetrics(activeTenantId);

  const queryDept = searchParams.get('department') || 'ALL';

  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [deptFilter, setDeptFilter] = useState<string>(queryDept);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setDeptFilter(queryDept);
  }, [queryDept]);

  const handleDeptFilterChange = (val: string) => {
    const normalized = val || 'ALL';
    setDeptFilter(normalized);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (normalized === 'ALL') next.delete('department');
        else next.set('department', normalized);
        return next;
      },
      { replace: true }
    );
  };

  const [viewMode, setViewMode] = useState<'table' | 'card'>(() => {
    try {
      const saved = localStorage.getItem('spr_classes_view_mode');
      return saved === 'card' || saved === 'grid' ? 'card' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'card') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_classes_view_mode', mode);
    } catch {}
  };

  // Modals
  const [deletingClass, setDeletingClass] = useState<AcademicClass | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadClasses = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true);
        }
        const tenantParam =
          activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
        const res = await fetchWithAuth(`/api/v1/classes/?page_size=500&all=true${tenantParam}`);
        if (res.ok) {
          const data = await res.json();
          const list: AcademicClass[] = Array.isArray(data) ? data : data.results || [];
          setClasses(list.filter((c) => !c.is_deleted));
        }
      } catch {
        showToast('Failed to load classes.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast, activeTenantId]
  );

  // Immediately clear stale tenant data when active institution changes
  useEffect(() => {
    setClasses([]);
    setCurrentPage(1);
    loadClasses(false);

    const handleTenantChanged = () => {
      setClasses([]);
      setCurrentPage(1);
      loadClasses(false);
    };
    const handleSilentRefresh = () => loadClasses(true);

    const refreshEvents = [
      'spr_class_updated',
      'spr_departments_updated',
      'spr_section_updated',
      'spr_group_updated',
      'spr_student_updated',
      'spr_admission_updated',
    ];
    refreshEvents.forEach((evt) => window.addEventListener(evt, handleSilentRefresh));
    window.addEventListener('spr_tenant_changed', handleTenantChanged);

    return () => {
      refreshEvents.forEach((evt) => window.removeEventListener(evt, handleSilentRefresh));
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [loadClasses]);

  const displayedClasses = useMemo(() => {
    return classes.filter((cls) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = cls.name?.toLowerCase().includes(q);
        const matchCode = cls.code?.toLowerCase().includes(q);
        const matchDept = cls.department_name?.toLowerCase().includes(q);
        const matchTeacher = cls.class_teacher_name?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchDept && !matchTeacher) return false;
      }

      if (deptFilter !== 'ALL' && String(cls.department) !== String(deptFilter)) {
        return false;
      }
      return true;
    });
  }, [classes, searchQuery, deptFilter]);

  // Reset pagination when search/filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, deptFilter, activeTenantId]);

  const paginatedClasses = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return displayedClasses.slice(start, start + pageSize);
  }, [displayedClasses, currentPage, pageSize]);

  const kpiCards = useMemo(
    () =>
      buildClassesHubKpiCards(
        'classes',
        { deptMetrics, classMetrics, sectionMetrics, groupMetrics },
        t,
        formatNumber
      ),
    [deptMetrics, classMetrics, sectionMetrics, groupMetrics, t, formatNumber]
  );

  // Drawer Registration for Add/Edit Class
  useDrawerRegistration(
    'class',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const classId = params.get('id');
      const foundClass = classId ? classes.find((c) => String(c.id) === String(classId)) : null;

      return {
        title: mode === 'edit' ? t('editClass', 'Edit Class') : t('createNewClassTitle', 'Create New Class'),
        subtitle:
          mode === 'edit'
            ? t('editClassSubtitle', `Update settings for ${foundClass?.name || 'Class'}`, {
                name: foundClass ? localizeEntity(foundClass, 'name', foundClass.name) : '',
              })
            : t('createNewClassSubtitle', 'Define a new academic grade or classroom unit'),
        size: 'md',
        content: (
          <ClassForm
            key={
              classId
                ? `edit-class-${activeTenantId || 'default'}-${classId}`
                : `add-class-${activeTenantId || 'default'}`
            }
            editingClass={foundClass}
            defaultDepartmentId={deptFilter !== 'ALL' ? deptFilter : ''}
            onSaved={() => {
              loadClasses(true);
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [classes, activeTenantId, deptFilter, loadClasses, closeDrawer, t]
  );

  const handleOpenEdit = (cls: AcademicClass) => {
    openDrawer('class', { mode: 'edit', id: cls.id });
  };

  const handleDeletePrompt = (cls: AcademicClass) => {
    setDeletingClass(cls);
    setIsDeleteModalOpen(true);
  };

  const performDirectDelete = async () => {
    if (!deletingClass) return;
    try {
      setIsDeleting(true);
      const res = await fetchWithAuth(`/api/v1/classes/${deletingClass.id}/`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast(`Class "${deletingClass.name}" deleted successfully.`, 'success');
        setIsDeleteModalOpen(false);
        setDeletingClass(null);
        loadClasses(true);
        window.dispatchEvent(new CustomEvent('spr_class_updated'));
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to delete class.', 'error');
      }
    } catch {
      showToast('Network error while deleting class.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    handleDeptFilterChange('ALL');
  };

  const getActionMenuItems = (cls: AcademicClass) => [
    {
      label: t('editClass', 'Edit Class'),
      icon: EditIcon,
      onClick: () => handleOpenEdit(cls),
    },
    {
      label: t('sections', 'View Sections'),
      icon: SectionIcon,
      hidden: cls.has_sections === false || (!isSuperAdmin && !showSectionsTab),
      onClick: () => navigate(`/academy/classes-sections?tab=sections&class=${cls.id}`),
    },
    {
      label: t('groups', 'View Groups'),
      icon: GroupIcon,
      hidden: (cls.has_groups === false && cls.has_sections === false) || (!isSuperAdmin && !showGroupsTab),
      onClick: () => navigate(`/academy/classes-sections?tab=groups&student_class=${cls.id}`),
    },
    ...(canMigrateDelete
      ? [
          { divider: true },
          {
            label: t('deleteClass', 'Delete Class'),
            icon: TrashIcon,
            danger: true,
            onClick: () => handleDeletePrompt(cls),
          },
        ]
      : []),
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
      header: t('classNameCodeHeader', 'Class Name & Code'),
      headerClassName: 'min-w-[200px]',
      cellClassName: 'min-w-[200px]',
      render: (cls: AcademicClass) => (
        <div className="space-y-0.5 py-1">
          <span className="font-bold text-sm theme-text-primary block">
            {localizeEntity(cls, 'name', cls.name)}
          </span>
          {cls.code && (
            <span className="text-xs font-mono theme-text-secondary block">
              {localizeEntity(cls, 'code', cls.code)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'department',
      header: t('department', 'Department'),
      headerClassName: 'min-w-[140px]',
      cellClassName: 'min-w-[140px]',
      render: (cls: AcademicClass) => (
        <span className="text-xs font-semibold theme-text-primary">
          {cls.department_name || (cls as any).department_type || t('generalLabel', 'General')}
        </span>
      ),
    },
    {
      key: 'class_teacher_name',
      header: t('classTeacherHeader', 'Class Teacher'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (cls: AcademicClass) => (
        <div className="flex items-center gap-1.5 text-xs theme-text-secondary py-1">
          <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span
            className={`font-semibold ${
              cls.class_teacher_name ? 'theme-text-primary' : 'theme-text-muted italic'
            }`}
          >
            {cls.class_teacher_name || t('noClassTeacher', 'No Class Teacher')}
          </span>
        </div>
      ),
    },
    {
      key: 'student_count',
      header: t('studentsHeader', 'Students'),
      align: 'center',
      headerClassName: 'w-24 text-center',
      cellClassName: 'w-24 text-center',
      render: (cls: AcademicClass) => (
        <span className="text-xs font-semibold font-mono theme-accent">
          {formatNumber((cls as any).student_count || cls.total_students || 0)}
        </span>
      ),
    },
    {
      key: 'section_count',
      header: t('sections', 'Sections'),
      align: 'center',
      headerClassName: 'w-24 text-center',
      cellClassName: 'w-24 text-center',
      render: (cls: AcademicClass) => (
        <span className="text-xs font-semibold font-mono theme-text-secondary">
          {formatNumber((cls as any).section_count || cls.sections_count || 0)}
        </span>
      ),
    },
    {
      key: 'group_count',
      header: t('groups', 'Groups'),
      align: 'center',
      headerClassName: 'w-24 text-center',
      cellClassName: 'w-24 text-center',
      render: (cls: AcademicClass) => (
        <span className="text-xs font-semibold font-mono theme-text-secondary">
          {formatNumber((cls as any).group_count || cls.groups_count || 0)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actionsHeader', 'Actions'),
      align: 'right',
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (cls: AcademicClass) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <ActionMenu items={getActionMenuItems(cls)} align="right" />
        </div>
      ),
    },
  ];

  const renderClassCard = (cls: AcademicClass) => (
    <div
      key={cls.id}
      onClick={() => handleOpenEdit(cls)}
      className="rounded-3xl theme-bg-surface border-0 ring-0 p-5 shadow-xs flex flex-col justify-between hover:theme-bg-elevated/40 transition-all space-y-4 group cursor-pointer"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-bold theme-text-primary text-sm leading-tight truncate group-hover:theme-accent transition-colors">
                {localizeEntity(cls, 'name', cls.name)}
              </h3>
              {cls.code && (
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0">
                  {cls.code}
                </span>
              )}
            </div>
            <p className="text-xs font-medium theme-text-secondary mt-1">
              {cls.department_name || (cls as any).department_type || 'General'}
            </p>
          </div>

          <div onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={getActionMenuItems(cls)} align="right" />
          </div>
        </div>

        <div className="text-xs theme-text-secondary flex items-center justify-between">
          <span>{t('teacher', 'Teacher')}:</span>
          <span className="font-semibold theme-text-primary">
            {cls.class_teacher_name || 'No Class Teacher'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-2.5 rounded-2xl theme-bg-app border-0 text-center">
          <div>
            <span className="block text-sm font-bold theme-accent font-mono">
              {formatNumber((cls as any).student_count || cls.total_students || 0)}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              Students
            </span>
          </div>
          <div>
            <span className="block text-sm font-bold theme-text-primary font-mono">
              {formatNumber((cls as any).section_count || cls.sections_count || 0)}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              {t('sections', 'Sections')}
            </span>
          </div>
          <div>
            <span className="block text-sm font-bold theme-text-primary font-mono">
              {formatNumber((cls as any).group_count || cls.groups_count || 0)}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              {t('groups', 'Groups')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const hasFilters = Boolean(searchQuery.trim() || deptFilter !== 'ALL');

  return (
    <PageContainer
      isEmbedded={isEmbedded}
      maxWidth="7xl"
      animate={!isEmbedded}
      className="@container space-y-5"
    >
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <ClassIcon className="w-4 h-4 theme-accent" />
            <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('classes', 'Classes')} ({formatNumber(classes.length)})
            </h5>
          </div>

          {canAddClass && (
            <CustomButton
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={() => openDrawer('class', { mode: 'add' })}
            >
              {t('addClass', 'Add Class')}
            </CustomButton>
          )}
        </div>
      )}

      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <ClassesSectionsToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('searchClasses', 'Search classes by name, code, teacher...')}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        departmentFilter={{
          value: deptFilter,
          onChange: handleDeptFilterChange,
        }}
        onRefresh={() => loadClasses(false)}
        loading={loading}
        onResetFilters={handleResetFilters}
        totalCount={displayedClasses.length}
        entityName={t('classes', 'Classes')}
      />

      {/* Main View Content */}
      {!loading && displayedClasses.length === 0 ? (
        <EmptyState
          icon={ClassIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? t('noMatchingClasses', 'No Matching Classes')
              : t('noClassesFound', 'No Classes Found')
          }
          description={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptyClassesDesc', 'Get started by defining your institution academic classes and grades.')
          }
          action={
            hasFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : canAddClass
                ? {
                    label: t('addClass', 'Add Class'),
                    icon: PlusIcon,
                    onClick: () => openDrawer('class', { mode: 'add' }),
                  }
                : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedClasses}
          loading={loading}
          loadingMessage="Loading academic classes..."
          keyExtractor={(c: AcademicClass, idx: number) => c.id || `class_${idx}`}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerCellClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={ClassIcon}
          emptyTitle={t('noClassesFound', 'No Classes Found')}
          emptySubMessage={t(
            'emptyClassesDesc',
            'Get started by creating your first academic class or grade.'
          )}
          onRowClick={(cls: AcademicClass) => handleOpenEdit(cls)}
        />
      ) : (
        <DataCardGrid
          data={paginatedClasses}
          renderCard={renderClassCard}
          isLoading={loading}
          loadingMessage="Loading academic classes..."
          emptyIcon={ClassIcon}
          emptyTitle={t('noClassesFound', 'No Classes Found')}
          emptySubMessage={t(
            'emptyClassesDesc',
            'Get started by creating your first academic class or grade.'
          )}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && displayedClasses.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={displayedClasses.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel={t('classes', 'classes')}
          className="mt-4"
        />
      )}

      {/* Delete Impact Modal */}
      {deletingClass && (
        <DeleteImpactModal
          isOpen={isDeleteModalOpen}
          onClose={() => {
            setIsDeleteModalOpen(false);
            setDeletingClass(null);
          }}
          title={t('deleteClass', 'Delete Class')}
          itemName={deletingClass.name}
          itemType="class"
          impactData={{
            direct_students: (deletingClass as any).student_count || deletingClass.total_students || 0,
            sections: (deletingClass as any).section_count || deletingClass.sections_count || 0,
            groups: (deletingClass as any).group_count || deletingClass.groups_count || 0,
          }}
          onDirectDelete={performDirectDelete}
          onMigrateOpen={() => {
            setIsDeleteModalOpen(false);
            setIsMigrationModalOpen(true);
          }}
          onConfirm={performDirectDelete}
          isDeleting={isDeleting}
        />
      )}

      {/* Migration Modal */}
      {deletingClass && (
        <ClassMigrationModal
          isOpen={isMigrationModalOpen}
          onClose={() => {
            setIsMigrationModalOpen(false);
            setDeletingClass(null);
          }}
          deletingClass={deletingClass}
          availableClasses={classes}
          onSuccess={() => {
            loadClasses(true);
            window.dispatchEvent(new CustomEvent('spr_class_updated'));
          }}
        />
      )}
    </PageContainer>
  );
}
