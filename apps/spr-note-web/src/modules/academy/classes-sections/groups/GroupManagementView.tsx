import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useSearchParams } from 'react-router-dom';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import {
  GroupIcon,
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
import { getDepartments } from '@/api/academy';
import ClassesSectionsToolbar from '../components/ClassesSectionsToolbar';
import { buildClassesHubKpiCards, useClassesHubMetrics } from '../hooks';
import { useClassesSectionsTranslation } from '../locales';
import type {
  AcademicGroup,
  AcademicClass,
  AcademicSection,
  AcademicDepartment,
  TeacherUser,
  GroupManagementViewProps,
} from '../types';
import GroupForm from './GroupForm';
import GroupMigrationModal from './GroupMigrationModal';

export default function GroupManagementView({
  hideHeader = false,
  hideMetrics = false,
  isEmbedded = false,
}: GroupManagementViewProps) {
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { activeTenantId } = useTenant();
  const { isSectionEnabled } = useFeatureControl();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, formatNumber, localizeEntity } = useClassesSectionsTranslation();

  const canMigrateDelete = isSectionEnabled('groups_action_migrate_delete') !== false;
  const canAddGroup = isSectionEnabled('groups_action_add_group') !== false;

  const { deptMetrics, classMetrics, sectionMetrics, groupMetrics } =
    useClassesHubMetrics(activeTenantId);

  const queryDept = searchParams.get('department') || 'ALL';
  const queryClass = searchParams.get('student_class') || searchParams.get('class') || 'ALL';
  const querySection = searchParams.get('section') || 'ALL';

  const [groups, setGroups] = useState<AcademicGroup[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [departments, setDepartments] = useState<AcademicDepartment[]>([]);
  const [teachers, setTeachers] = useState<TeacherUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters & View Mode
  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [deptFilter, setDeptFilter] = useState<string>(queryDept);
  const [classFilter, setClassFilter] = useState<string>(queryClass);
  const [sectionFilter, setSectionFilter] = useState<string>(querySection);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [viewMode, setViewMode] = useState<'table' | 'card'>(() => {
    try {
      const saved = localStorage.getItem('spr_groups_view_mode');
      return saved === 'card' || saved === 'grid' ? 'card' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'card') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_groups_view_mode', mode);
    } catch {}
  };

  // Modals
  const [deletingGroup, setDeletingGroup] = useState<AcademicGroup | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  useEffect(() => {
    setDeptFilter(queryDept);
  }, [queryDept]);

  useEffect(() => {
    setClassFilter(queryClass);
  }, [queryClass]);

  useEffect(() => {
    setSectionFilter(querySection);
  }, [querySection]);

  const loadGroups = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true);
        }
        const tenantParam =
          activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
        const res = await fetchWithAuth(`/api/v1/groups/?page_size=500&all=true${tenantParam}`);
        if (res.ok) {
          const data = await res.json();
          const list: AcademicGroup[] = Array.isArray(data) ? data : data.results || [];
          setGroups(list.filter((g) => !g.is_deleted));
        }
      } catch {
        showToast('Failed to load study groups.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast, activeTenantId]
  );

  const loadLookups = useCallback(async () => {
    try {
      const tenantParam =
        activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
      const [classRes, secRes, teacherRes, deptRes] = await Promise.allSettled([
        fetchWithAuth(`/api/v1/classes/?page_size=500&all=true${tenantParam}`),
        fetchWithAuth(`/api/v1/academy/sections/?page_size=500&all=true${tenantParam}`),
        fetchWithAuth(`/api/v1/staff/?page_size=500${tenantParam}`),
        getDepartments({
          page_size: 500,
          all: true,
          ...(activeTenantId && activeTenantId !== 'ALL' ? { institution: activeTenantId } : {}),
        }),
      ]);

      if (classRes.status === 'fulfilled' && classRes.value.ok) {
        const d = await classRes.value.json();
        const list: AcademicClass[] = Array.isArray(d) ? d : d.results || [];
        setClasses(list.filter((c) => !c.is_deleted));
      }

      if (secRes.status === 'fulfilled' && secRes.value.ok) {
        const d = await secRes.value.json();
        const list: AcademicSection[] = Array.isArray(d) ? d : d.results || [];
        setSections(list.filter((s) => !s.is_deleted));
      }

      if (deptRes.status === 'fulfilled' && deptRes.value) {
        const d = deptRes.value;
        const list = Array.isArray(d) ? d : (d as any).results || [];
        setDepartments(list.filter((dp: any) => !dp.is_deleted));
      }

      if (teacherRes.status === 'fulfilled' && teacherRes.value.ok) {
        const d = await teacherRes.value.json();
        const list: TeacherUser[] = Array.isArray(d) ? d : d.results || [];
        setTeachers(list.filter((u: any) => u.is_active && !u.is_deactivated));
      }
    } catch {}
  }, [activeTenantId]);

  // Immediately clear stale tenant data when active institution changes
  useEffect(() => {
    setGroups([]);
    setClasses([]);
    setSections([]);
    setDepartments([]);
    setTeachers([]);
    setCurrentPage(1);
    loadGroups(false);
    loadLookups();

    const handleTenantChanged = () => {
      setGroups([]);
      setClasses([]);
      setSections([]);
      setDepartments([]);
      setTeachers([]);
      setCurrentPage(1);
      loadGroups(false);
      loadLookups();
    };

    const handleSilentRefresh = () => {
      loadGroups(true);
      loadLookups();
    };

    const refreshEvents = [
      'spr_group_updated',
      'spr_class_updated',
      'spr_section_updated',
      'spr_departments_updated',
      'spr_student_updated',
      'spr_admission_updated',
    ];
    refreshEvents.forEach((evt) => window.addEventListener(evt, handleSilentRefresh));
    window.addEventListener('spr_tenant_changed', handleTenantChanged);

    return () => {
      refreshEvents.forEach((evt) => window.removeEventListener(evt, handleSilentRefresh));
      window.removeEventListener('spr_tenant_changed', handleTenantChanged);
    };
  }, [loadGroups, loadLookups]);

  // Drawer Registration for Add/Edit Group
  useDrawerRegistration(
    'group',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const groupId = params.get('id');
      const foundGroup = groupId ? groups.find((g) => String(g.id) === String(groupId)) : null;

      return {
        title: mode === 'edit' ? t('editStudyGroup', 'Edit Study Group') : t('createNewGroupTitle', 'Create New Group'),
        subtitle:
          mode === 'edit'
            ? t('editGroupSubtitle', `Update settings for ${foundGroup?.name || 'Group'}`, {
                name: foundGroup ? localizeEntity(foundGroup, 'name', foundGroup.name) : '',
              })
            : t('createNewGroupSubtitle', 'Configure a new study circle, batch, or student squad'),
        size: 'md',
        content: (
          <GroupForm
            key={
              groupId
                ? `edit-grp-${activeTenantId || 'default'}-${groupId}`
                : `add-grp-${activeTenantId || 'default'}`
            }
            editingGroup={foundGroup}
            classes={classes}
            teachers={teachers}
            defaultClassId={classFilter !== 'ALL' ? classFilter : ''}
            defaultSectionId={sectionFilter !== 'ALL' ? sectionFilter : ''}
            onSaved={() => {
              loadGroups(true);
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [groups, classes, teachers, activeTenantId, classFilter, sectionFilter, loadGroups, closeDrawer, t]
  );

  const handleOpenAdd = () => openDrawer('group', { mode: 'add' });
  const handleOpenEdit = (grp: AcademicGroup) =>
    openDrawer('group', { mode: 'edit', id: grp.id });
  const handleDeletePrompt = (group: AcademicGroup) => {
    setDeletingGroup(group);
    setIsDeleteModalOpen(true);
  };

  const performDirectDelete = async () => {
    if (!deletingGroup) return;
    try {
      setIsDeleting(true);
      const res = await fetchWithAuth(`/api/v1/groups/${deletingGroup.id}/`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast(`Group "${deletingGroup.name}" deleted successfully.`, 'success');
        window.dispatchEvent(new CustomEvent('spr_group_updated'));
        setIsDeleteModalOpen(false);
        setDeletingGroup(null);
        loadGroups(true);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to delete group.', 'error');
      }
    } catch {
      showToast('Network error while deleting group.', 'error');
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

  const eligibleSections = useMemo(() => {
    let list = sections;
    if (deptFilter !== 'ALL' && deptFilter) {
      list = list.filter((s) => {
        const parentClass = classMap.get(s.student_class);
        const secDept =
          s.department ||
          (s as any).department_id ||
          parentClass?.department ||
          (parentClass as any)?.department_id;
        return String(secDept) === String(deptFilter);
      });
    }
    if (classFilter !== 'ALL' && classFilter) {
      list = list.filter((s) => String(s.student_class) === String(classFilter));
    }
    return list;
  }, [sections, deptFilter, classFilter, classMap]);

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
            setSectionFilter('ALL');
            next.delete('student_class');
            next.delete('class');
            next.delete('section');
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
          next.delete('student_class');
          next.delete('class');
        } else {
          next.set('student_class', normalized);
        }
        if (sectionFilter !== 'ALL' && normalized !== 'ALL') {
          const sec = sections.find((s) => String(s.id) === String(sectionFilter));
          if (sec && String(sec.student_class) !== String(normalized)) {
            setSectionFilter('ALL');
            next.delete('section');
          }
        }
        return next;
      },
      { replace: true }
    );
  };

  const handleSectionFilterChange = (val: string) => {
    const normalized = val || 'ALL';
    setSectionFilter(normalized);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (normalized === 'ALL') next.delete('section');
        else next.set('section', normalized);
        return next;
      },
      { replace: true }
    );
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setDeptFilter('ALL');
    setClassFilter('ALL');
    setSectionFilter('ALL');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('department');
        next.delete('student_class');
        next.delete('class');
        next.delete('section');
        return next;
      },
      { replace: true }
    );
  };

  const filteredGroups = useMemo(() => {
    return groups.filter((grp) => {
      if (!grp) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = grp.name?.toLowerCase().includes(q);
        const matchClass = (grp as any).student_class_name?.toLowerCase().includes(q);
        const matchSection = (grp as any).section_name?.toLowerCase().includes(q);
        const matchMentor = (grp as any).mentor_teacher_name?.toLowerCase().includes(q);
        if (!matchName && !matchClass && !matchSection && !matchMentor) return false;
      }

      if (deptFilter !== 'ALL') {
        const parentClass = classMap.get(grp.student_class);
        const grpDept =
          grp.department ||
          (grp as any).department_id ||
          parentClass?.department ||
          (parentClass as any)?.department_id;
        if (String(grpDept) !== String(deptFilter)) {
          return false;
        }
      }

      if (classFilter !== 'ALL' && String(grp.student_class) !== String(classFilter)) {
        return false;
      }

      if (sectionFilter !== 'ALL' && String(grp.section) !== String(sectionFilter)) {
        return false;
      }

      return true;
    });
  }, [groups, searchQuery, deptFilter, classFilter, sectionFilter, classMap]);

  // Reset pagination when search/filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, deptFilter, classFilter, sectionFilter, activeTenantId]);

  const paginatedGroups = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredGroups.slice(start, start + pageSize);
  }, [filteredGroups, currentPage, pageSize]);

  const kpiCards = useMemo(
    () =>
      buildClassesHubKpiCards(
        'groups',
        { deptMetrics, classMetrics, sectionMetrics, groupMetrics },
        t,
        formatNumber
      ),
    [deptMetrics, classMetrics, sectionMetrics, groupMetrics, t, formatNumber]
  );

  const getActionMenuItems = (grp: AcademicGroup) => [
    {
      label: t('editGroup', 'Edit Group'),
      icon: EditIcon,
      onClick: () => handleOpenEdit(grp),
    },
    ...(canMigrateDelete
      ? [
          { divider: true },
          {
            label: t('deleteGroup', 'Delete Group'),
            icon: TrashIcon,
            danger: true,
            onClick: () => handleDeletePrompt(grp),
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
      header: t('groupNameHeader', 'Group Name'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (grp: AcademicGroup) => (
        <div className="flex items-center gap-2 flex-wrap py-1">
          <span className="font-bold text-sm theme-text-primary block">
            {localizeEntity(grp, 'name', grp.name)}
          </span>
          {grp.code && (
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg theme-bg-app theme-text-secondary border-0">
              {localizeEntity(grp, 'code', grp.code)}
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
      render: (grp: AcademicGroup) => (
        <span className="text-xs font-semibold theme-text-primary">
          {(grp as any).student_class_name || t('academicClassFallback', 'Academic Class')}
        </span>
      ),
    },
    {
      key: 'section_name',
      header: t('section', 'Section'),
      headerClassName: 'min-w-[140px]',
      cellClassName: 'min-w-[140px]',
      render: (grp: AcademicGroup) => (
        <span className="text-xs font-semibold theme-text-secondary">
          {(grp as any).section_name || t('directClassLevel', 'Direct Class Level')}
        </span>
      ),
    },
    {
      key: 'mentor_teacher_name',
      header: t('assignedMentorHeader', 'Assigned Mentor'),
      headerClassName: 'min-w-[160px]',
      cellClassName: 'min-w-[160px]',
      render: (grp: AcademicGroup) => (
        <div className="flex items-center gap-1.5 text-xs theme-text-secondary py-1">
          <TeacherIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
          <span
            className={`font-semibold ${
              (grp as any).mentor_teacher_name ? 'theme-text-primary' : 'theme-text-muted italic'
            }`}
          >
            {(grp as any).mentor_teacher_name || t('noMentorAssigned', 'No Mentor Assigned')}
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
      render: (grp: AcademicGroup) => (
        <span className="text-xs font-semibold font-mono theme-accent">
          {formatNumber((grp as any).student_count || grp.total_students || 0)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actionsHeader', 'Actions'),
      align: 'right',
      headerClassName: 'w-16 text-right',
      cellClassName: 'w-16 text-right',
      render: (grp: AcademicGroup) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <ActionMenu items={getActionMenuItems(grp)} align="right" />
        </div>
      ),
    },
  ];

  const renderGroupCard = (grp: AcademicGroup) => (
    <div
      key={grp.id}
      onClick={() => handleOpenEdit(grp)}
      className="rounded-3xl theme-bg-surface border-0 ring-0 p-5 shadow-xs flex flex-col justify-between hover:theme-bg-elevated/40 transition-all space-y-4 group cursor-pointer"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-bold theme-text-primary text-sm leading-tight truncate group-hover:theme-accent transition-colors">
              {localizeEntity(grp, 'name', grp.name)}
            </h3>
            <p className="text-xs font-medium theme-text-secondary mt-1 truncate">
              {(grp as any).student_class_name || 'Class'}
              {(grp as any).section_name ? ` • ${(grp as any).section_name}` : ''}
            </p>
          </div>

          <div onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={getActionMenuItems(grp)} align="right" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-2xl theme-bg-app border-0 text-center">
          <div className="min-w-0">
            <span className="block text-xs font-bold theme-text-primary truncate">
              {(grp as any).mentor_teacher_name || t('noMentorAssigned', 'No Mentor Assigned')}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              {t('mentorShortLabel', 'Mentor')}
            </span>
          </div>
          <div>
            <span className="block text-sm font-bold theme-accent font-mono">
              {formatNumber((grp as any).student_count || grp.total_students || 0)}
            </span>
            <span className="text-[9px] theme-text-secondary uppercase tracking-wider font-semibold">
              {t('assignedStudents', 'Students')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const hasFilters = Boolean(
    searchQuery.trim() || classFilter !== 'ALL' || sectionFilter !== 'ALL' || deptFilter !== 'ALL'
  );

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
            <GroupIcon className="w-4 h-4 theme-accent" />
            <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('groups', 'Groups')} ({formatNumber(groups.length)})
            </h5>
          </div>

          {canAddGroup && (
            <CustomButton variant="primary" size="sm" icon={PlusIcon} onClick={handleOpenAdd}>
              {t('addGroup', 'Add Group')}
            </CustomButton>
          )}
        </div>
      )}

      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <ClassesSectionsToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('searchGroups', 'Search groups by name, mentor, class...')}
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
        sectionFilter={{
          value: sectionFilter,
          onChange: handleSectionFilterChange,
          sections: eligibleSections,
          classId: classFilter !== 'ALL' ? classFilter : null,
        }}
        onRefresh={() => {
          loadGroups(false);
          loadLookups();
        }}
        loading={loading}
        onResetFilters={handleResetFilters}
        totalCount={filteredGroups.length}
        entityName={t('groups', 'Groups')}
      />

      {/* Main View Content */}
      {!loading && filteredGroups.length === 0 ? (
        <EmptyState
          icon={GroupIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? t('noMatchingGroups', 'No Matching Groups')
              : t('noGroupsFound', 'No Groups Found')
          }
          description={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptyGroupsDesc', 'Groups allow organizing students into study circles, halaqahs, or batches.')
          }
          action={
            hasFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : canAddGroup
                ? {
                    label: t('addGroup', 'Add Group'),
                    icon: PlusIcon,
                    onClick: handleOpenAdd,
                  }
                : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedGroups}
          loading={loading}
          loadingMessage="Loading study groups..."
          keyExtractor={(g: AcademicGroup, idx: number) => g.id || `grp_${idx}`}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerCellClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={GroupIcon}
          emptyTitle={t('noGroupsFound', 'No Groups Found')}
          emptySubMessage={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptyGroupsDesc', 'Groups allow organizing students into study circles, halaqahs, or batches.')
          }
          onRowClick={(grp: AcademicGroup) => handleOpenEdit(grp)}
        />
      ) : (
        <DataCardGrid
          data={paginatedGroups}
          renderCard={renderGroupCard}
          isLoading={loading}
          loadingMessage="Loading study groups..."
          emptyIcon={GroupIcon}
          emptyTitle={t('noGroupsFound', 'No Groups Found')}
          emptySubMessage={
            hasFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t('emptyGroupsDesc', 'Groups allow organizing students into study circles, halaqahs, or batches.')
          }
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && filteredGroups.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredGroups.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel={t('groups', 'groups')}
          className="mt-4"
        />
      )}

      {/* Delete Impact Modal */}
      {deletingGroup && (
        <DeleteImpactModal
          isOpen={isDeleteModalOpen}
          onClose={() => {
            setIsDeleteModalOpen(false);
            setDeletingGroup(null);
          }}
          title={t('deleteGroup', 'Delete Group')}
          itemName={deletingGroup.name}
          itemType="group"
          impactData={{
            direct_students: (deletingGroup as any).student_count || deletingGroup.total_students || 0,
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

      {/* Migration Modal */}
      {deletingGroup && (
        <GroupMigrationModal
          isOpen={isMigrationModalOpen}
          onClose={() => {
            setIsMigrationModalOpen(false);
            setDeletingGroup(null);
          }}
          deletingGroup={deletingGroup}
          availableGroups={groups}
          onSuccess={() => {
            loadGroups(true);
            window.dispatchEvent(new CustomEvent('spr_group_updated'));
          }}
        />
      )}
    </PageContainer>
  );
}
