import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import {
  SectionIcon,
  TeacherIcon,
  EditIcon,
  TrashIcon,
  GroupIcon,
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
import { getSections, deleteSection, getDepartments } from '@/api/academy';
import { getBranchDisplayName } from '@/stores/academic';
import ClassesSectionsToolbar from '../components/ClassesSectionsToolbar';
import { buildClassesHubKpiCards, useClassesHubMetrics } from '../hooks';
import { useClassesSectionsTranslation } from '../locales';
import type {
  AcademicSection,
  AcademicClass,
  AcademicDepartment,
  TeacherUser,
  SectionManagementViewProps,
} from '../types';
import SectionForm from './SectionForm';
import SectionMigrationModal from './SectionMigrationModal';

export default function SectionManagementView({
  hideHeader = false,
  hideMetrics = false,
  isEmbedded = false,
}: SectionManagementViewProps) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { activeTenantId } = useTenant();
  const { isSectionEnabled } = useFeatureControl();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, formatNumber, localizeEntity } = useClassesSectionsTranslation();

  const canMigrateDelete = isSectionEnabled('sections_action_migrate_delete') !== false;
  const canAddSection = isSectionEnabled('sections_action_add_section') !== false;

  const { deptMetrics, classMetrics, sectionMetrics, groupMetrics } =
    useClassesHubMetrics(activeTenantId);

  const queryDept = searchParams.get('department') || 'ALL';
  const queryClass = searchParams.get('class') || searchParams.get('student_class') || 'ALL';

  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [departments, setDepartments] = useState<AcademicDepartment[]>([]);
  const [teachers, setTeachers] = useState<TeacherUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters & View Mode
  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [deptFilter, setDeptFilter] = useState<string>(queryDept);
  const [classFilter, setClassFilter] = useState<string>(queryClass);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [viewMode, setViewMode] = useState<'table' | 'card'>(() => {
    try {
      const saved = localStorage.getItem('spr_sections_view_mode');
      return saved === 'card' || saved === 'grid' ? 'card' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'card') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_sections_view_mode', mode);
    } catch {}
  };

  // Modals
  const [deletingSection, setDeletingSection] = useState<AcademicSection | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Sync URL params one-way without state-bounce loops
  useEffect(() => {
    setDeptFilter(queryDept);
  }, [queryDept]);

  useEffect(() => {
    setClassFilter(queryClass);
  }, [queryClass]);

  const loadData = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true);
        }
        const tenantParam =
          activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
        const [secRes, classRes, teacherRes, deptRes] = await Promise.allSettled([
          getSections({
            page_size: 500,
            all: true,
            ...(activeTenantId && activeTenantId !== 'ALL' ? { institution: activeTenantId } : {}),
          }),
          fetchWithAuth(`/api/v1/classes/?page_size=500&all=true${tenantParam}`),
          fetchWithAuth(`/api/v1/staff/?page_size=500${tenantParam}`),
          getDepartments({
            page_size: 500,
            all: true,
            ...(activeTenantId && activeTenantId !== 'ALL' ? { institution: activeTenantId } : {}),
          }),
        ]);

        if (secRes.status === 'fulfilled' && secRes.value) {
          const d = secRes.value;
          const list: AcademicSection[] = Array.isArray(d) ? d : (d as any).results || [];
          setSections(list.filter((s) => !s.is_deleted));
        }

        if (classRes.status === 'fulfilled' && classRes.value && classRes.value.ok) {
          const d = await classRes.value.json();
          const list: AcademicClass[] = Array.isArray(d) ? d : d.results || [];
          setClasses(list.filter((c) => !c.is_deleted));
        }

        if (deptRes.status === 'fulfilled' && deptRes.value) {
          const d = deptRes.value;
          const list = Array.isArray(d) ? d : (d as any).results || [];
          setDepartments(list.filter((dp: any) => !dp.is_deleted));
        }

        if (teacherRes.status === 'fulfilled' && teacherRes.value && teacherRes.value.ok) {
          const d = await teacherRes.value.json();
          const list: TeacherUser[] = Array.isArray(d) ? d : d.results || [];
          setTeachers(list.filter((u: any) => u.is_active && !u.is_deactivated));
        }
      } catch {
        showToast('Failed to load sections.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast, activeTenantId]
  );

  // Immediately clear stale tenant data when active institution changes
  useEffect(() => {
    setSections([]);
    setClasses([]);
    setDepartments([]);
    setTeachers([]);
    setCurrentPage(1);
    loadData(false);

    const handleTenantChanged = () => {
      setSections([]);
      setClasses([]);
      setDepartments([]);
      setTeachers([]);
      setCurrentPage(1);
      loadData(false);
    };
    const handleSilentRefresh = () => loadData(true);

    const refreshEvents = [
      'spr_section_updated',
      'spr_class_updated',
      'spr_departments_updated',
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
  }, [loadData]);

  // Drawer Registration for Add/Edit Section
  useDrawerRegistration(
    'section',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const sectionId = params.get('id');
      const foundSection = sectionId
        ? sections.find((s) => String(s.id) === String(sectionId))
        : null;

      return {
        title: mode === 'edit' ? t('editSection', 'Edit Section') : t('createNewSectionTitle', 'Create New Section'),
        subtitle:
          mode === 'edit'
            ? t('editSectionSubtitle', `Update configuration for ${foundSection?.section_name || foundSection?.name || 'Section'}`, {
                name: foundSection
                  ? localizeEntity(foundSection, ['section_name', 'name'], foundSection.section_name || foundSection.name)
                  : '',
              })
            : t('createNewSectionSubtitle', 'Add a section cohort or room division under a class'),
        size: 'md',
        content: (
          <SectionForm
            key={
              sectionId
                ? `edit-sec-${activeTenantId || 'default'}-${sectionId}`
                : `add-sec-${activeTenantId || 'default'}`
            }
            section={foundSection}
            classes={classes}
            teachers={teachers}
            defaultClassId={classFilter !== 'ALL' ? classFilter : null}
            onSaved={() => {
              loadData(true);
              window.dispatchEvent(new CustomEvent('spr_section_updated'));
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [sections, classes, teachers, activeTenantId, classFilter, loadData, closeDrawer, t]
  );

  const handleAdd = () => openDrawer('section', { mode: 'add' });
  const handleEdit = (section: AcademicSection) =>
    openDrawer('section', { mode: 'edit', id: section.id });
  const handleDeletePrompt = (section: AcademicSection) => {
    setDeletingSection(section);
    setIsDeleteModalOpen(true);
  };

  const performDirectDelete = async () => {
    if (!deletingSection) return;
    try {
      setIsDeleting(true);
      await deleteSection(deletingSection.id);
      showToast(
        `Section "${deletingSection.section_name || deletingSection.name}" deleted successfully.`,
        'success'
      );
      window.dispatchEvent(new CustomEvent('spr_section_updated'));
      setIsDeleteModalOpen(false);
      setDeletingSection(null);
      loadData(true);
    } catch (err: any) {
      showToast(err?.response?.data?.error || err?.message || 'Failed to delete section.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const classMap = useMemo(() => {
    const map = new Map<string | number, AcademicClass>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const eligibleClasses = useMemo(() => {
    if (deptFilter === 'ALL' || !deptFilter) return classes;
    return classes.filter(
      (c) => String(c.department || (c as any).department_id) === String(deptFilter)
    );
  }, [classes, deptFilter]);

  const handleDeptFilterChange = (val: string) => {
    const normalized = val || 'ALL';
    setDeptFilter(normalized);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (normalized === 'ALL') next.delete('department');
        else next.set('department', normalized);

        if (classFilter !== 'ALL' && normalized !== 'ALL') {
          const cls = classMap.get(classFilter);
          if (cls && String(cls.department || (cls as any).department_id) !== String(normalized)) {
            setClassFilter('ALL');
            next.delete('class');
            next.delete('student_class');
          }
        }
        return next;
      },
      { replace: true }
    );
  };

  const handleClassFilterChange = (val: string) => {
    const normalized = val || 'ALL';
    setClassFilter(normalized);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (normalized === 'ALL') {
          next.delete('class');
          next.delete('student_class');
        } else {
          next.set('class', normalized);
        }
        return next;
      },
      { replace: true }
    );
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setDeptFilter('ALL');
    setClassFilter('ALL');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('department');
        next.delete('class');
        next.delete('student_class');
        return next;
      },
      { replace: true }
    );
  };

  const filteredSections = useMemo(() => {
    return sections.filter((sec) => {
      if (!sec) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (sec.section_name || sec.name)?.toLowerCase().includes(q);
        const matchClass = (sec as any).student_class_name?.toLowerCase().includes(q);
        const matchRoom = sec.room_number?.toLowerCase().includes(q);
        const matchTeacher = (sec as any).class_teacher_name?.toLowerCase().includes(q);
        if (!matchName && !matchClass && !matchRoom && !matchTeacher) return false;
      }

      if (deptFilter !== 'ALL') {
        const parentClass = classMap.get(sec.student_class);
        const secDept =
          sec.department ||
          (sec as any).department_id ||
          parentClass?.department ||
          (parentClass as any)?.department_id;
        if (String(secDept) !== String(deptFilter)) {
          return false;
        }
      }

      if (classFilter !== 'ALL' && String(sec.student_class) !== String(classFilter)) {
        return false;
      }
      return true;
    });
  }, [sections, searchQuery, deptFilter, classFilter, classMap]);

  // Reset pagination when search/filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, deptFilter, classFilter, activeTenantId]);

  const paginatedSections = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSections.slice(start, start + pageSize);
  }, [filteredSections, currentPage, pageSize]);

  const kpiCards = useMemo(
    () =>
      buildClassesHubKpiCards(
        'sections',
        { deptMetrics, classMetrics, sectionMetrics, groupMetrics },
        t,
        formatNumber
      ),
    [deptMetrics, classMetrics, sectionMetrics, groupMetrics, t, formatNumber]
  );

  const getActionMenuItems = (section: AcademicSection) => [
    {
      label: t('editSection', 'Edit Section'),
      icon: EditIcon,
      onClick: () => handleEdit(section),
    },
    {
      label: t('groups', 'View Groups'),
      icon: GroupIcon,
      hidden: section.has_groups === false,
      onClick: () =>
        navigate(
          `/academy/classes-sections?tab=groups&student_class=${section.student_class}&section=${section.id}`
        ),
    },
    ...(canMigrateDelete
      ? [
          { divider: true },
          {
            label: t('deleteSection', 'Delete Section'),
            icon: TrashIcon,
            danger: true,
            onClick: () => handleDeletePrompt(section),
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
      key: 'section_name',
      header: t('sectionNameHeader', 'Section Name'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (sec: AcademicSection) => (
        <div className="py-1 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-sm theme-text-primary block">
              {localizeEntity(sec, ['section_name', 'name'], sec.section_name || sec.name)}
            </span>
            {sec.code && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0">
                {localizeEntity(sec, 'code', sec.code)}
              </span>
            )}
          </div>
          {sec.room_number && (
            <span className="text-[11px] theme-text-secondary block">
              {t('roomPrefix', 'Room')} {formatNumber(sec.room_number)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'student_class_name',
      header: t('class', 'Class'),
      headerClassName: 'min-w-[140px]',
      cellClassName: 'min-w-[140px]',
      render: (sec: AcademicSection) => (
        <span className="text-xs font-semibold theme-text-primary">
          {(sec as any).student_class_name || t('academicClassFallback', 'Academic Class')}
        </span>
      ),
    },
    {
      key: 'class_teacher_name',
      header: t('inChargeHeader', 'In-Charge Teacher'),
      headerClassName: 'min-w-[180px]',
      cellClassName: 'min-w-[180px]',
      render: (sec: AcademicSection) => (
        <div className="flex items-center gap-1.5 text-xs theme-text-secondary py-1">
          <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span
            className={`font-semibold ${
              (sec as any).class_teacher_name ? 'theme-text-primary' : 'theme-text-muted italic'
            }`}
          >
            {(sec as any).class_teacher_name || t('noInChargeTeacher', 'No In-Charge Teacher')}
          </span>
        </div>
      ),
    },
    {
      key: 'group_count',
      header: t('groups', 'Groups'),
      align: 'center',
      headerClassName: 'w-24 text-center',
      cellClassName: 'w-24 text-center',
      render: (sec: AcademicSection) => (
        <span className="text-xs font-semibold font-mono theme-text-secondary">
          {formatNumber(sec.group_count || 0)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actionsHeader', 'Actions'),
      align: 'right',
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (sec: AcademicSection) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <ActionMenu items={getActionMenuItems(sec)} align="right" />
        </div>
      ),
    },
  ];

  const renderSectionCard = (sec: AcademicSection) => (
    <div
      key={sec.id}
      onClick={() => handleEdit(sec)}
      className="rounded-3xl theme-bg-surface border-0 ring-0 p-5 shadow-xs flex flex-col justify-between hover:theme-bg-elevated/40 transition-all space-y-4 group cursor-pointer"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-bold theme-text-primary text-sm leading-tight truncate group-hover:theme-accent transition-colors">
              {localizeEntity(sec, ['section_name', 'name'], sec.section_name || sec.name)}
            </h3>
            <p className="text-xs font-medium theme-text-secondary mt-1 truncate">
              {(sec as any).student_class_name || 'Class'} &bull;{' '}
              {getBranchDisplayName((sec as any).branch_name || sec.branch) || 'Main Campus'}
            </p>
          </div>

          <div onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={getActionMenuItems(sec)} align="right" />
          </div>
        </div>

        <div className="text-xs theme-text-secondary flex items-center justify-between">
          <span>{t('inChargeLabel', 'In-Charge:')}</span>
          <span className="font-semibold theme-text-primary">
            {(sec as any).class_teacher_name || t('noInChargeTeacher', 'No In-Charge Teacher')}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-2xl theme-bg-app border-0 text-center">
          <div>
            <span className="block text-sm font-bold theme-accent font-mono">
              {formatNumber((sec as any).enrolled_students || sec.total_students || 0)}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              {t('enrolledStudents', 'Enrolled Students')}
            </span>
          </div>
          <div>
            <span className="block text-sm font-bold theme-text-primary font-mono">
              {formatNumber(sec.group_count || 0)}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              {t('groups', 'Study Groups')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const hasFilters = Boolean(searchQuery.trim() || classFilter !== 'ALL' || deptFilter !== 'ALL');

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
            <SectionIcon className="w-4 h-4 theme-accent" />
            <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('sections', 'Sections')} ({formatNumber(sections.length)})
            </h5>
          </div>

          {canAddSection && (
            <CustomButton variant="primary" size="sm" icon={PlusIcon} onClick={handleAdd}>
              {t('addSection', 'Add Section')}
            </CustomButton>
          )}
        </div>
      )}

      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <ClassesSectionsToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('searchSections', 'Search sections by name, room, teacher...')}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        departmentFilter={{
          value: deptFilter,
          onChange: handleDeptFilterChange,
          departments,
        }}
        classFilter={{
          value: classFilter,
          onChange: handleClassFilterChange,
          classes: eligibleClasses,
        }}
        onRefresh={() => loadData(false)}
        loading={loading}
        onResetFilters={handleResetFilters}
        totalCount={filteredSections.length}
        entityName={t('sections', 'Sections')}
      />

      {/* Main View Content */}
      {!loading && filteredSections.length === 0 ? (
        <EmptyState
          icon={SectionIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? t('noMatchingSections', 'No Matching Sections')
              : t('noSectionsFound', 'No Sections Found')
          }
          description={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptySectionsDesc', 'Sections allow dividing large classes into structured cohorts or rooms.')
          }
          action={
            hasFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : canAddSection
                ? {
                    label: t('addSection', 'Add Section'),
                    icon: PlusIcon,
                    onClick: handleAdd,
                  }
                : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedSections}
          loading={loading}
          loadingMessage="Loading class sections..."
          keyExtractor={(s: AcademicSection, idx: number) => s.id || `sec_${idx}`}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerCellClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={SectionIcon}
          emptyTitle={t('noSectionsFound', 'No Sections Found')}
          emptySubMessage={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptySectionsDesc', 'Sections allow dividing large classes into structured cohorts or rooms.')
          }
          onRowClick={(sec: AcademicSection) => handleEdit(sec)}
        />
      ) : (
        <DataCardGrid
          data={paginatedSections}
          renderCard={renderSectionCard}
          isLoading={loading}
          loadingMessage="Loading class sections..."
          emptyIcon={SectionIcon}
          emptyTitle={t('noSectionsFound', 'No Sections Found')}
          emptySubMessage={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptySectionsDesc', 'Sections allow dividing large classes into structured cohorts or rooms.')
          }
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && filteredSections.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredSections.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel={t('sections', 'sections')}
          className="mt-4"
        />
      )}

      {/* Delete Impact Modal */}
      {deletingSection && (
        <DeleteImpactModal
          isOpen={isDeleteModalOpen}
          onClose={() => {
            setIsDeleteModalOpen(false);
            setDeletingSection(null);
          }}
          title={t('deleteSection', 'Delete Section')}
          itemName={deletingSection.section_name || deletingSection.name}
          itemType="section"
          impactData={{
            direct_students: (deletingSection as any).enrolled_students || deletingSection.total_students || 0,
            groups: deletingSection.group_count || 0,
          }}
          onConfirm={performDirectDelete}
          onDirectDelete={performDirectDelete}
          onMigrateOpen={() => {
            setIsDeleteModalOpen(false);
            setIsMigrationModalOpen(true);
          }}
          isDeleting={isDeleting}
        />
      )}

      {/* Section Migration Modal */}
      {deletingSection && (
        <SectionMigrationModal
          isOpen={isMigrationModalOpen}
          onClose={() => {
            setIsMigrationModalOpen(false);
            setDeletingSection(null);
          }}
          deletingSection={deletingSection}
          availableSections={sections}
          onSuccess={() => {
            loadData(true);
            window.dispatchEvent(new CustomEvent('spr_section_updated'));
          }}
        />
      )}
    </PageContainer>
  );
}
