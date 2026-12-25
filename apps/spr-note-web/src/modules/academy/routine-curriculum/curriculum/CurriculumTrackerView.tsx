import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import {
  BookOpenIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  ClassIcon,
  FilledCheckCircleIcon,
  TimelineIcon,
  EyeIcon,
  ClockIcon,
} from '@/components/ui/Icons';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import DataTable from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import Pagination from '@/components/ui/Pagination';
import EmptyState from '@/components/ui/EmptyState';
import MetricsGrid from '@/components/ui/MetricsGrid';
import ActionMenu from '@/components/ui/ActionMenu';
import { ClassSelect, TeacherSelect, SemesterSelect } from '@/components/selectors';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { curriculumStore, periodSequencesStore, getOrdinalPeriodLabel } from '@/utils/localStore';
import { fetchWithAuth } from '@/utils/authService';
import RoutineCurriculumToolbar from '../components/RoutineCurriculumToolbar';
import {
  buildRoutineCurriculumKpiCards,
  computeCurriculumMetrics,
  computePeriodMetrics,
  computeRoutineMetrics,
  computeSyllabusProgressStats,
  getCleanPeriodTitle,
  resolveClassDisplayName,
  resolveTeacherDisplayName,
} from '../hooks';
import { useRoutineCurriculumTranslation } from '../locales';
import type { PeriodSlot, SyllabusItem } from '../types';
import SyllabusProgressDrawer from './SyllabusProgressDrawer';
import SyllabusDrawerForm from './SyllabusDrawerForm';
import SyllabusDetailsDrawer from './SyllabusDetailsDrawer';

export interface CurriculumTrackerViewProps {
  activeTenantId: string;
  classes?: any[];
  sections?: any[];
  teachers?: any[];
  periodSlots?: PeriodSlot[];
  onOpenAddDrawer?: () => void;
  hideHeader?: boolean;
  hideMetrics?: boolean;
  isEmbedded?: boolean;
}

export default function CurriculumTrackerView({
  activeTenantId,
  classes = [],
  sections = [],
  teachers = [],
  periodSlots = [],
  onOpenAddDrawer,
  hideHeader = true,
  hideMetrics = false,
  isEmbedded = true,
}: CurriculumTrackerViewProps) {
  const { showToast } = useToast();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();
  const { t, formatNumber, language, localizeEntity } = useRoutineCurriculumTranslation();

  const [items, setItems] = useState<SyllabusItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [version, setVersion] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      const saved = localStorage.getItem('spr_curriculum_view_mode');
      return saved === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleViewModeChange = (mode: 'table' | 'grid') => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_curriculum_view_mode', mode);
    } catch {}
  };

  // Fallback lookups when rendered standalone
  const [internalSections, setInternalSections] = useState<any[]>([]);
  const [internalTeachers, setInternalTeachers] = useState<any[]>([]);
  const [internalPeriods, setInternalPeriods] = useState<PeriodSlot[]>([]);

  useEffect(() => {
    if (sections && Array.isArray(sections) && sections.length > 0) {
      setInternalSections(sections);
      return;
    }
    let isMounted = true;
    const tenantParam =
      activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
    fetchWithAuth(`/api/v1/academy/sections/?page_size=500&all=true${tenantParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !isMounted) return;
        setInternalSections(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [sections, activeTenantId]);

  useEffect(() => {
    if (teachers && Array.isArray(teachers) && teachers.length > 0) {
      setInternalTeachers(teachers);
      return;
    }
    let isMounted = true;
    const tenantParam =
      activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
    fetchWithAuth(`/api/v1/staff/?page_size=500${tenantParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !isMounted) return;
        setInternalTeachers(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [teachers, activeTenantId]);

  useEffect(() => {
    if (periodSlots && Array.isArray(periodSlots) && periodSlots.length > 0) {
      setInternalPeriods(periodSlots);
      return;
    }
    let isMounted = true;
    const tenantParam =
      activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
    fetchWithAuth(`/api/v1/academy/periods/?page_size=500&all=true${tenantParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !isMounted) return;
        setInternalPeriods(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [periodSlots, activeTenantId]);

  const allSections = sections.length > 0 ? sections : internalSections;
  const allTeachers = teachers.length > 0 ? teachers : internalTeachers;
  const allPeriodSlots = periodSlots.length > 0 ? periodSlots : internalPeriods;

  // Filter States (search powered by top Global Search)
  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [teacherFilter, setTeacherFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [deletingItem, setDeletingItem] = useState<SyllabusItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const normalizedTenantId =
    activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : 'default';

  const loadItems = useCallback(() => {
    setLoading(true);
    try {
      const data = curriculumStore.getItems(normalizedTenantId);
      setItems(Array.isArray(data) ? data : []);
    } catch {
      showToast('Failed to load curriculum records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [normalizedTenantId, showToast]);

  useEffect(() => {
    setClassFilter('ALL');
    setSectionFilter('ALL');
    setPeriodFilter('ALL');
    setSemesterFilter('ALL');
    setTeacherFilter('ALL');
    setStatusFilter('ALL');
    loadItems();
  }, [loadItems, version]);

  useEffect(() => {
    const handleStoreUpdate = () => setVersion((v) => v + 1);
    window.addEventListener('spr_curriculum_updated', handleStoreUpdate);
    return () => window.removeEventListener('spr_curriculum_updated', handleStoreUpdate);
  }, []);

  const availableSectionsForFilter = useMemo(() => {
    if (classFilter === 'ALL') return [];
    return allSections.filter((sec) => {
      const rawSecClass =
        sec.student_class !== undefined
          ? sec.student_class
          : sec.student_class_id || sec.class_id || sec.class;
      const secClassId = rawSecClass
        ? typeof rawSecClass === 'object'
          ? String(rawSecClass.id || '')
          : String(rawSecClass)
        : '';
      return secClassId === String(classFilter);
    });
  }, [allSections, classFilter]);

  const hasSectionsForClass = classFilter !== 'ALL' && availableSectionsForFilter.length > 0;

  const availablePeriods = useMemo(() => {
    if (!allPeriodSlots || allPeriodSlots.length === 0) return [];
    if (classFilter === 'ALL') return allPeriodSlots;

    return allPeriodSlots.filter((p) => {
      const rawCls =
        p.student_class !== undefined ? p.student_class : p.student_class_id || (p as any).class_id;
      const pClsId = rawCls
        ? typeof rawCls === 'object'
          ? String((rawCls as any).id || '')
          : String(rawCls)
        : '';
      if (pClsId && pClsId !== String(classFilter)) return false;

      if (sectionFilter !== 'ALL') {
        const rawSec = p.section !== undefined ? p.section : p.section_id;
        const pSecId = rawSec
          ? typeof rawSec === 'object'
            ? String((rawSec as any).id || '')
            : String(rawSec)
          : '';
        if (pSecId && pSecId !== String(sectionFilter)) return false;
      }
      return true;
    });
  }, [allPeriodSlots, classFilter, sectionFilter]);

  const periodOptions = useMemo(() => {
    const opts = [{ value: 'ALL', label: t('allPeriods', 'All Periods') }];
    const seen = new Set<string>();

    availablePeriods.forEach((p) => {
      const pId = String(p.id);
      if (seen.has(pId)) return;
      seen.add(pId);

      const seqLabel =
        periodSequencesStore.getLabelForOrder(activeTenantId, p.period_order) ||
        getOrdinalPeriodLabel(p.period_order || 1);

      const rawSec = p.section !== undefined ? p.section : p.section_id;
      const secId = rawSec
        ? typeof rawSec === 'object'
          ? String((rawSec as any).id || '')
          : String(rawSec)
        : '';
      const secName =
        p.section_name ||
        (typeof rawSec === 'object' ? (rawSec as any)?.section_name : null) ||
        (secId ? allSections.find((s) => String(s.id) === secId)?.section_name : null);
      const secBadge = secName ? ` • ${secName}` : '';

      const label = p.period_name
        ? `${seqLabel}: ${p.period_name.replace(/^(1st|2nd|3rd|\d+th)\s+Period:?\s*/i, '')}${secBadge}`
        : `${seqLabel}${secBadge}`;

      opts.push({ value: pId, label });
    });

    return opts;
  }, [availablePeriods, activeTenantId, allSections, t]);

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allStatuses', 'All Statuses') },
      { value: 'IN_PROGRESS', label: t('inProgress', 'In Progress') },
      { value: 'COMPLETED', label: t('completed', 'Completed') },
      { value: 'NOT_STARTED', label: t('notStarted', 'Not Started') },
    ],
    [t]
  );

  // Filtered Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const teacherName = resolveTeacherDisplayName(allTeachers, item.teacherId, item.teacherName, language).toLowerCase();
        const matchName = item.name?.toLowerCase().includes(q);
        const matchSub = item.subject?.toLowerCase().includes(q);
        const matchTeacher = item.teacherName?.toLowerCase().includes(q) || teacherName.includes(q);
        const matchSection = item.sectionName?.toLowerCase().includes(q);
        const matchNotes = item.notes?.toLowerCase().includes(q);
        if (!matchName && !matchSub && !matchTeacher && !matchSection && !matchNotes) return false;
      }

      if (
        classFilter !== 'ALL' &&
        String(item.classId) !== String(classFilter) &&
        item.className !== classFilter
      ) {
        return false;
      }

      if (sectionFilter !== 'ALL') {
        if (item.sectionId && String(item.sectionId) !== String(sectionFilter)) {
          return false;
        }
      }

      if (periodFilter !== 'ALL') {
        const matchSlotId =
          String(item.periodSlotId) === String(periodFilter) ||
          String(item.period_slot) === String(periodFilter);
        const matchOrder = String(item.period_order) === String(periodFilter);
        const selectedPeriodObj = allPeriodSlots.find((p) => String(p.id) === String(periodFilter));
        const matchPeriodOrder =
          selectedPeriodObj &&
          (String(item.period_order) === String(selectedPeriodObj.period_order) ||
            String(item.periodSlotId) === String(selectedPeriodObj.id));
        if (!matchSlotId && !matchOrder && !matchPeriodOrder) return false;
      }

      if (semesterFilter !== 'ALL') {
        const itemSemesters =
          Array.isArray(item.semesters) && item.semesters.length > 0
            ? item.semesters
            : item.semester
              ? item.semester.split(',').map((s) => s.trim())
              : [];
        const matchesSem =
          itemSemesters.some((s) => s.toLowerCase() === semesterFilter.toLowerCase()) ||
          item.semester === semesterFilter ||
          (item.semester && item.semester.toLowerCase().includes(semesterFilter.toLowerCase()));
        if (!matchesSem) return false;
      }

      if (teacherFilter !== 'ALL') {
        const teacherName = resolveTeacherDisplayName(allTeachers, item.teacherId, item.teacherName, language);
        if (
          String(item.teacherId) !== String(teacherFilter) &&
          item.teacherName !== teacherFilter &&
          teacherName !== teacherFilter
        ) {
          return false;
        }
      }

      if (statusFilter !== 'ALL') {
        const start = Number(item.startPage) || 1;
        const end = Number(item.endPage) || start;
        const cur = Number(item.currentPage) || 0;
        if (statusFilter === 'COMPLETED' && cur < end) return false;
        if (statusFilter === 'IN_PROGRESS' && (cur < start || cur >= end)) return false;
        if (statusFilter === 'NOT_STARTED' && cur >= start) return false;
      }

      return true;
    });
  }, [
    items,
    searchQuery,
    classFilter,
    sectionFilter,
    periodFilter,
    semesterFilter,
    teacherFilter,
    statusFilter,
    allPeriodSlots,
    allTeachers,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, classFilter, sectionFilter, periodFilter, semesterFilter, teacherFilter, statusFilter, normalizedTenantId]);

  const paginatedItems = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredItems.slice(startIdx, startIdx + pageSize);
  }, [filteredItems, currentPage, pageSize]);

  const kpiCards = useMemo(() => {
    const curriculumMetrics = computeCurriculumMetrics(items);
    const periodMetrics = computePeriodMetrics(allPeriodSlots, activeTenantId);
    const routineMetrics = computeRoutineMetrics([], 0, 6);
    return buildRoutineCurriculumKpiCards(
      'curriculum',
      { curriculumMetrics, periodMetrics, routineMetrics },
      t,
      formatNumber
    );
  }, [items, allPeriodSlots, activeTenantId, t, formatNumber]);

  const handleUpdateProgress = useCallback(
    (item: SyllabusItem) => {
      openRightSidebar({
        drawerKey: `syllabus-progress-${item.id}`,
        title: 'Update Syllabus Progress',
        subtitle: `${item.name} • ${resolveClassDisplayName(classes, item.classId, item.className, language) || 'Class'}`,
        icon: BookOpenIcon,
        width: 'md',
        content: (
          <SyllabusProgressDrawer
            key={`syllabus-progress-${activeTenantId}-${item.id}`}
            item={item}
            activeTenantId={activeTenantId}
            onSaveSuccess={() => {
              closeRightSidebar();
              setVersion((v) => v + 1);
            }}
            onCancel={closeRightSidebar}
          />
        ),
      });
    },
    [openRightSidebar, closeRightSidebar, activeTenantId, classes]
  );

  const handleOpenAddBook = useCallback(() => {
    if (onOpenAddDrawer) {
      onOpenAddDrawer();
      return;
    }
    openRightSidebar({
      drawerKey: `syllabus-add-${activeTenantId}`,
      title: t('configureSyllabusTitle', 'Configure Course Syllabus'),
      subtitle: t(
        'configureSyllabusSubtitle',
        'Setup textbook target pages, assigned teachers, and academic terms'
      ),
      icon: BookOpenIcon,
      width: 'lg',
      content: (
        <SyllabusDrawerForm
          key={`syllabus-add-${activeTenantId}`}
          activeTenantId={activeTenantId}
          classes={classes}
          sections={allSections}
          teachers={allTeachers}
          periodSlots={allPeriodSlots}
          onSaveSuccess={() => {
            closeRightSidebar();
            setVersion((v) => v + 1);
          }}
          onCancel={closeRightSidebar}
        />
      ),
    });
  }, [
    onOpenAddDrawer,
    openRightSidebar,
    closeRightSidebar,
    activeTenantId,
    classes,
    allSections,
    allTeachers,
    allPeriodSlots,
    t,
  ]);

  const handleEditItem = useCallback(
    (item: SyllabusItem) => {
      openRightSidebar({
        drawerKey: `syllabus-edit-${item.id}`,
        title: t('editSyllabusTitle', 'Edit Course Syllabus'),
        subtitle: `${item.name} • ${resolveClassDisplayName(classes, item.classId, item.className, language) || 'Class'}`,
        icon: BookOpenIcon,
        width: 'lg',
        content: (
          <SyllabusDrawerForm
            key={`syllabus-edit-${activeTenantId}-${item.id}`}
            item={item}
            activeTenantId={activeTenantId}
            classes={classes}
            sections={allSections}
            teachers={allTeachers}
            periodSlots={allPeriodSlots}
            onSaveSuccess={() => {
              closeRightSidebar();
              setVersion((v) => v + 1);
            }}
            onCancel={closeRightSidebar}
          />
        ),
      });
    },
    [openRightSidebar, closeRightSidebar, activeTenantId, classes, allSections, allTeachers, allPeriodSlots]
  );

  const handleViewDetails = useCallback(
    (item: SyllabusItem) => {
      openRightSidebar({
        drawerKey: `syllabus-details-${item.id}`,
        title: 'Syllabus Details',
        subtitle: `${item.name} • ${resolveClassDisplayName(classes, item.classId, item.className, language) || 'Class'}`,
        icon: BookOpenIcon,
        width: 'lg',
        content: (
          <SyllabusDetailsDrawer
            key={`syllabus-details-${activeTenantId}-${item.id}`}
            item={item}
            activeTenantId={activeTenantId}
            teachers={allTeachers}
            onEdit={(it) => handleEditItem(it)}
            onDelete={(it) => {
              closeRightSidebar();
              setDeletingItem(it);
            }}
            onUpdateProgress={(it) => handleUpdateProgress(it)}
            onClose={closeRightSidebar}
          />
        ),
      });
    },
    [openRightSidebar, closeRightSidebar, activeTenantId, classes, allTeachers, handleEditItem, handleUpdateProgress]
  );

  const handleDeleteItem = useCallback((item: SyllabusItem) => {
    setDeletingItem(item);
  }, []);

  const handleConfirmDeleteItem = () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      curriculumStore.deleteItem(activeTenantId, deletingItem.id);
      showToast(`Removed "${deletingItem.name}" from curriculum.`, 'info');
      setVersion((v) => v + 1);
      setDeletingItem(null);
    } catch {
      showToast('Failed to remove syllabus item.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setClassFilter('ALL');
    setSectionFilter('ALL');
    setPeriodFilter('ALL');
    setSemesterFilter('ALL');
    setTeacherFilter('ALL');
    setStatusFilter('ALL');
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() !== '' ||
      classFilter !== 'ALL' ||
      sectionFilter !== 'ALL' ||
      periodFilter !== 'ALL' ||
      semesterFilter !== 'ALL' ||
      teacherFilter !== 'ALL' ||
      statusFilter !== 'ALL'
  );

  const activeFilterCount = [
    searchQuery.trim() !== '',
    classFilter !== 'ALL',
    sectionFilter !== 'ALL',
    periodFilter !== 'ALL',
    semesterFilter !== 'ALL',
    teacherFilter !== 'ALL',
    statusFilter !== 'ALL',
  ].filter(Boolean).length;

  const getRowMenuItems = useCallback(
    (item: SyllabusItem) => [
      {
        label: 'View Full Details',
        icon: EyeIcon,
        onClick: () => handleViewDetails(item),
      },
      {
        label: 'Update Page Milestone',
        icon: TimelineIcon,
        onClick: () => handleUpdateProgress(item),
      },
      {
        label: 'Edit Syllabus Item',
        icon: EditIcon,
        onClick: () => handleEditItem(item),
      },
      { divider: true },
      {
        label: 'Remove from Curriculum',
        icon: TrashIcon,
        danger: true,
        onClick: () => handleDeleteItem(item),
      },
    ],
    [handleViewDetails, handleUpdateProgress, handleEditItem, handleDeleteItem]
  );

  const tableColumns = useMemo(
    () => [
      {
        header: t('colTextbookTitle', 'Textbook Title'),
        key: 'name',
        headerClassName: 'py-3 px-4 min-w-[200px] max-w-[280px]',
        cellClassName: 'py-3.5 px-4 font-bold theme-text-primary max-w-[280px]',
        render: (item: SyllabusItem) => (
          <div className="space-y-0.5 overflow-hidden">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="truncate">{localizeEntity(item, 'name', item.name)}</span>
              {item.volumes && item.volumes.length > 1 && (
                <span className="px-1.5 py-0.5 rounded-lg text-[9px] font-mono font-bold uppercase tracking-wider theme-bg-accent theme-accent-text shrink-0">
                  {formatNumber(item.volumes.length)} {t('volShort', 'Vol')}
                </span>
              )}
            </div>
            {item.subject && (
              <div className="text-[10px] theme-text-secondary font-medium truncate">
                {item.subject}
              </div>
            )}
            {(item.startChapter || item.endChapter) && (
              <div className="text-[10px] theme-accent font-medium truncate">
                {item.startChapter && item.endChapter
                  ? `${item.startChapter} ${t('toSeparator', 'to')} ${item.endChapter}`
                  : item.startChapter || item.endChapter}
              </div>
            )}
          </div>
        ),
      },
      {
        header: t('colClassTerm', 'Class & Term'),
        key: 'className',
        headerClassName: 'py-3 px-4',
        cellClassName: 'py-3.5 px-4',
        render: (item: SyllabusItem) => {
          const sems =
            Array.isArray(item.semesters) && item.semesters.length > 0
              ? item.semesters.join(', ')
              : item.semester || t('firstSemesterFallback', '1st Semester');
          const clsName = resolveClassDisplayName(classes, item.classId, item.className, language);
          const secDisplay = item.sectionName ? ` • ${item.sectionName}` : '';
          return (
            <div>
              <div className="font-semibold theme-text-primary">
                {clsName || t('allClasses', 'All Classes')}
                {secDisplay}
              </div>
              <div className="text-[10px] theme-text-secondary truncate max-w-[140px]">{sems}</div>
            </div>
          );
        },
      },
      {
        header: t('colRoutinePeriod', 'Routine Period'),
        key: 'periodName',
        headerClassName: 'py-3 px-4',
        cellClassName: 'py-3.5 px-4 font-semibold theme-text-primary',
        render: (item: SyllabusItem) => {
          const clean = getCleanPeriodTitle(item.periodName);
          return clean ? (
            <span>{clean}</span>
          ) : (
            <span className="text-xs theme-text-muted italic font-normal">
              {t('noPeriodAssigned', 'No Period Assigned')}
            </span>
          );
        },
      },
      {
        header: t('teacher', 'Teacher'),
        key: 'teacherName',
        headerClassName: 'py-3 px-4',
        cellClassName: 'py-3.5 px-4',
        render: (item: SyllabusItem) => {
          const teacherName = resolveTeacherDisplayName(allTeachers, item.teacherId, item.teacherName, language);
          return teacherName ? (
            <span className="font-medium theme-text-primary truncate">{teacherName}</span>
          ) : (
            <span className="text-xs theme-text-muted italic font-normal">
              {t('noTeacherAssigned', 'No Teacher Assigned')}
            </span>
          );
        },
      },
      {
        header: t('colPageSpan', 'Page Span'),
        key: 'pages',
        align: 'center',
        headerClassName: 'py-3 px-4 text-center',
        cellClassName: 'py-3.5 px-4 text-center font-semibold',
        render: (item: SyllabusItem) => {
          const { start, end, total } = computeSyllabusProgressStats(item);
          return (
            <div>
              <span className="font-mono text-xs">
                {formatNumber(start)} {t('toSeparator', 'to')} {formatNumber(end)}
              </span>
              <div className="text-[10px] theme-text-secondary">
                {formatNumber(total)} {t('pagesUnit', 'pages')}
              </div>
            </div>
          );
        },
      },
      {
        header: t('colProgress', 'Progress'),
        key: 'progress',
        headerClassName: 'py-3 px-4 min-w-[180px]',
        cellClassName: 'py-3.5 px-4',
        render: (item: SyllabusItem) => {
          const { cur, end, pct } = computeSyllabusProgressStats(item);
          return (
            <div
              onClick={(e) => {
                e.stopPropagation();
                handleUpdateProgress(item);
              }}
              className="space-y-1.5 cursor-pointer group/progress p-1 -m-1 rounded-lg hover:theme-bg-app transition"
              title={t('clickUpdateMilestone', 'Click to update page milestone in drawer')}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="theme-text-secondary group-hover/progress:theme-text-primary transition-colors font-mono">
                  {formatNumber(cur)} / {formatNumber(end)} {t('pgsShort', 'pgs')}
                </span>
                <span
                  className={
                    pct >= 100
                      ? 'text-emerald-500 dark:text-emerald-400 font-extrabold'
                      : pct >= 50
                        ? 'theme-accent font-extrabold'
                        : 'text-amber-500 dark:text-amber-400 font-extrabold'
                  }
                >
                  {formatNumber(pct)}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full theme-bg-elevated overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pct >= 100
                      ? 'bg-emerald-500'
                      : pct >= 50
                        ? 'theme-bg-accent'
                        : 'bg-amber-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        header: t('colActions', 'Actions'),
        key: 'actions',
        align: 'right',
        headerClassName: 'py-3 px-4 text-right w-14',
        cellClassName: 'py-3.5 px-4 text-right',
        render: (item: SyllabusItem) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={getRowMenuItems(item)} align="right" />
          </div>
        ),
      },
    ],
    [classes, allTeachers, handleUpdateProgress, getRowMenuItems, t, formatNumber]
  );

  const renderCard = useCallback(
    (item: SyllabusItem) => {
      const { start, end, cur, total, covered, pct } = computeSyllabusProgressStats(item);
      const clsName = resolveClassDisplayName(classes, item.classId, item.className, language);
      const teacherName = resolveTeacherDisplayName(allTeachers, item.teacherId, item.teacherName, language);
      const cleanPeriod = getCleanPeriodTitle(item.periodName);

      return (
        <div
          key={item.id}
          onClick={() => handleViewDetails(item)}
          className="rounded-3xl border-0 ring-0 theme-bg-surface p-5 shadow-xs hover:theme-bg-elevated/40 transition-all flex flex-col justify-between space-y-3.5 group cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent border-0">
                {item.subject || t('generalLabel', 'General')}
              </span>
              {item.volumes && item.volumes.length > 1 && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider theme-bg-accent theme-accent-text border-0">
                  {formatNumber(item.volumes.length)} {t('volsShort', 'Vols')}
                </span>
              )}
              {item.sectionName && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider theme-bg-app theme-text-primary border-0">
                  {item.sectionName}
                </span>
              )}
            </div>

            <div onClick={(e) => e.stopPropagation()}>
              <ActionMenu items={getRowMenuItems(item)} align="right" />
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold theme-text-primary group-hover:theme-accent transition-colors line-clamp-1">
              {localizeEntity(item, 'name', item.name)}
            </h4>
            {(item.startChapter || item.endChapter) && (
              <div className="text-[11px] font-medium theme-accent mt-0.5 truncate">
                {item.startChapter && item.endChapter
                  ? `${item.startChapter} to ${item.endChapter}`
                  : item.startChapter || item.endChapter}
              </div>
            )}
            <div className="flex items-center gap-1.5 mt-1.5 text-xs theme-text-secondary flex-wrap">
              <ClassIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span className="font-semibold theme-text-primary">
                {clsName || t('allClasses', 'All Classes')}
              </span>
              {cleanPeriod && (
                <>
                  <span>•</span>
                  <span className="font-medium theme-text-primary">{cleanPeriod}</span>
                </>
              )}
              {teacherName && (
                <>
                  <span>•</span>
                  <span className="truncate">{teacherName}</span>
                </>
              )}
            </div>
          </div>

          <div
            onClick={(e) => {
              e.stopPropagation();
              handleUpdateProgress(item);
            }}
            className="space-y-1.5 p-3 rounded-2xl theme-bg-app border-0 hover:brightness-105 transition"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold theme-text-secondary">{t('covered', 'Covered')}</span>
              <span className="font-bold theme-text-primary font-mono">
                {formatNumber(cur)} / {formatNumber(end)} pgs ({formatNumber(pct)}%)
              </span>
            </div>

            <div className="w-full h-2 rounded-full theme-bg-elevated overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  pct >= 100
                    ? 'bg-emerald-500'
                    : pct >= 50
                      ? 'theme-bg-accent'
                      : 'bg-amber-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] theme-text-secondary pt-0.5 font-mono">
              <span>
                Pages {formatNumber(start)} to {formatNumber(end)} ({formatNumber(total)})
              </span>
              <span className="font-semibold">
                {pct >= 100 ? t('completed', 'Completed') : `${formatNumber(total - covered)} left`}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                pct >= 100
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : pct > 0
                    ? 'theme-accent'
                    : 'theme-text-secondary'
              }`}
            >
              {pct >= 100 ? (
                <FilledCheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
              ) : pct > 0 ? (
                <ClockIcon className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <BookOpenIcon className="w-3.5 h-3.5 shrink-0 opacity-70" />
              )}
              <span>
                {pct >= 100
                  ? t('completed', 'Completed')
                  : pct > 0
                    ? t('inProgress', 'In Progress')
                    : t('notStarted', 'Not Started')}
              </span>
            </span>

            <span className="text-[11px] font-mono font-bold theme-text-secondary">
              {formatNumber(pct)}%
            </span>
          </div>
        </div>
      );
    },
    [
      classes,
      allTeachers,
      handleViewDetails,
      handleUpdateProgress,
      getRowMenuItems,
      t,
      formatNumber,
    ]
  );

  const scopeItems = useMemo(() => {
    const list: Array<{ label: string; value?: string }> = [];
    if (searchQuery.trim()) list.push({ label: 'Search', value: `"${searchQuery.trim()}"` });
    if (classFilter !== 'ALL') {
      const matched = classes.find((c) => String(c.id) === String(classFilter));
      if (matched) list.push({ label: t('class', 'Class'), value: matched.name });
    }
    if (sectionFilter !== 'ALL') {
      const matched = availableSectionsForFilter.find((s) => String(s.id) === String(sectionFilter));
      if (matched) list.push({ label: t('section', 'Section'), value: matched.section_name || matched.name });
    }
    if (periodFilter !== 'ALL') {
      const matched = periodOptions.find((p) => p.value === periodFilter);
      if (matched) list.push({ label: t('period', 'Period'), value: matched.label });
    }
    if (semesterFilter !== 'ALL') list.push({ label: t('semester', 'Semester'), value: semesterFilter });
    if (teacherFilter !== 'ALL') {
      const matchedName = resolveTeacherDisplayName(allTeachers, teacherFilter);
      if (matchedName) list.push({ label: t('teacher', 'Teacher'), value: matchedName });
    }
    if (statusFilter !== 'ALL') {
      const matched = statusOptions.find((s) => s.value === statusFilter);
      if (matched) list.push({ label: t('status', 'Status'), value: matched.label });
    }
    return list;
  }, [
    searchQuery,
    classFilter,
    sectionFilter,
    periodFilter,
    semesterFilter,
    teacherFilter,
    statusFilter,
    classes,
    availableSectionsForFilter,
    periodOptions,
    allTeachers,
    statusOptions,
    t,
  ]);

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
            <BookOpenIcon className="w-4 h-4 theme-accent" />
            <h5 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('curriculumSubjects', 'Curriculum & Subjects')} ({formatNumber(items.length)})
            </h5>
          </div>
          <CustomButton variant="primary" size="sm" icon={PlusIcon} onClick={handleOpenAddBook}>
            {t('addBook', 'Add Book')}
          </CustomButton>
        </div>
      )}

      {!hideMetrics && <MetricsGrid items={kpiCards} variant="kpi" cols={4} />}

      {/* Reusable Container-Responsive FilterBox Toolbar */}
      <RoutineCurriculumToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('searchSyllabus', 'Search textbook, subject, teacher...')}
        storageKey="spr_curriculum_filters_expanded"
        primaryGridClassName="grid grid-cols-2 @[760px]:grid-cols-4 gap-3 w-full items-end"
        primaryFilters={
          <>
            <ClassSelect
              label={t('class', 'Class')}
              value={classFilter}
              onChange={(val: string) => {
                setClassFilter(val || 'ALL');
                setSectionFilter('ALL');
                setPeriodFilter('ALL');
              }}
              classes={classes}
              allowAll={true}
              allLabel={t('allClasses', 'All Classes')}
              size="md"
            />

            {hasSectionsForClass && (
              <CustomSelect
                label={t('section', 'Section')}
                options={[
                  { value: 'ALL', label: t('allSections', 'All Sections') },
                  ...availableSectionsForFilter.map((s) => ({
                    value: String(s.id),
                    label: s.section_name || s.name || `Section`,
                  })),
                ]}
                value={sectionFilter}
                onChange={(val: string) => {
                  setSectionFilter(val || 'ALL');
                  setPeriodFilter('ALL');
                }}
                size="md"
              />
            )}

            <CustomSelect
              label={t('period', 'Period')}
              options={periodOptions}
              value={periodFilter}
              onChange={(val: string) => setPeriodFilter(val || 'ALL')}
              size="md"
            />
          </>
        }
        secondaryGridClassName="grid grid-cols-2 @[760px]:grid-cols-4 gap-3 w-full items-end"
        secondaryFilters={
          <>
            <SemesterSelect
              label={t('semester', 'Semester')}
              value={semesterFilter}
              onChange={(val: string) => setSemesterFilter(val || 'ALL')}
              allowAll={true}
              allLabel={t('allSemesters', 'All Semesters')}
              size="md"
            />

            <TeacherSelect
              label={t('teacher', 'Teacher')}
              value={teacherFilter}
              onChange={(val: string) => setTeacherFilter(val || 'ALL')}
              teachers={allTeachers}
              allLabel={t('allTeachers', 'All Teachers')}
              onlyTeachers={true}
              size="md"
            />

            <CustomSelect
              label={t('status', 'Status')}
              options={statusOptions}
              value={statusFilter}
              onChange={(val: string) => setStatusFilter(val || 'ALL')}
              size="md"
            />
          </>
        }
        scopeItems={scopeItems}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onRefresh={loadItems}
        loading={loading}
        totalCount={filteredItems.length}
        entityName={t('curriculumBooks', 'Books')}
      />

      {/* Explicit EmptyState or Table / Card Grid */}
      {!loading && filteredItems.length === 0 ? (
        <EmptyState
          icon={BookOpenIcon}
          iconVariant="sub"
          title={
            hasActiveFilters
              ? t('noMatchingBooks', 'No Matching Curriculum Books')
              : t('noBooksFound', 'No Curriculum Books Found')
          }
          description={
            hasActiveFilters
              ? t('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t(
                  'emptyBooksDesc',
                  'Add your first textbook or course syllabus to track chapter and page milestones.'
                )
          }
          action={
            hasActiveFilters
              ? {
                  label: t('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : {
                  label: t('addBook', 'Add Book'),
                  icon: PlusIcon,
                  onClick: handleOpenAddBook,
                }
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={paginatedItems}
          showSerial={true}
          serialHeader={t('slLabel', 'SL')}
          startIndex={(currentPage - 1) * pageSize + 1}
          isLoading={loading}
          loadingMessage={t('loadingBooks', 'Loading curriculum books...')}
          keyExtractor={(it: SyllabusItem, idx: number) => it.id || `book_${idx}`}
          cellPaddingClass="py-3.5 px-4 @[520px]:px-5"
          headerClassName="py-3 px-4 @[520px]:px-5 text-xs uppercase tracking-wider font-bold"
          emptyIcon={BookOpenIcon}
          emptyTitle={t('noBooksFound', 'No Curriculum Books Found')}
          emptySubMessage={t(
            'emptyBooksDesc',
            'Add your first textbook or course syllabus to track chapter and page milestones.'
          )}
          onRowClick={(item: SyllabusItem) => handleViewDetails(item)}
        />
      ) : (
        <DataCardGrid
          data={paginatedItems}
          renderCard={renderCard}
          isLoading={loading}
          loadingMessage={t('loadingBooks', 'Loading curriculum books...')}
          emptyIcon={BookOpenIcon}
          emptyTitle={t('noBooksFound', 'No Curriculum Books Found')}
          emptySubMessage={t(
            'emptyBooksDesc',
            'Add your first textbook or course syllabus to track chapter and page milestones.'
          )}
          gridClassName="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-4"
        />
      )}

      {!loading && filteredItems.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredItems.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[12, 24, 48, 100]}
          itemLabel={t('curriculumBooks', 'Curriculum Books')}
        />
      )}

      {/* Delete Impact Confirmation Modal */}
      {deletingItem && (
        <DeleteImpactModal
          isOpen={Boolean(deletingItem)}
          onClose={() => !isDeleting && setDeletingItem(null)}
          onConfirm={handleConfirmDeleteItem}
          title={t('removeFromCurriculumTitle', 'Remove from Curriculum')}
          subtitle={deletingItem?.name || ''}
          entityName={deletingItem?.name || ''}
          entityType={t('colTextbookTitle', 'Curriculum Book')}
          requireAck={false}
          requireNameMatch={false}
          isDeleting={isDeleting}
          confirmButtonText={t('removeBookBtn', 'Remove Book')}
          warningMessage={t(
            'removeBookWarning',
            'Removing this textbook will delete its page milestone tracking, assigned teacher schedule, and progress records.'
          )}
        />
      )}
    </PageContainer>
  );
}
