import React, { useState, useMemo, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { TabSwitcher } from '@/components/ui';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import DailyClassroomFilterControls from './components/DailyClassroomFilterControls';
import { PageContainer } from '@/components/layout';
import {
  BookOpenIcon,
  ChecklistIcon,
  LayersIcon,
  PlusIcon,
  TrendingUpIcon,
} from '@/components/ui/Icons';
import { useAcademicData } from './hooks/useAcademicData';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useDailyClassroomAssessment } from './lesson-management/lesson-assessments/hooks';
import useDailyClassroomData from './hooks/useDailyClassroomData';
import useDailyClassroomFilters from './hooks/useDailyClassroomFilters';
import { getClassroomTodayDate } from '@/constants/calendarConstants';
import { doesLessonMatchClass, getClassId, normalizeToISODate } from './utils/dailyClassroomUtils';
import { HubTabSkeletonLoader, DrawerFallbackSkeleton } from './components';
import { useLessonManagementTranslation } from './lesson-management/locales';
import { useDailyProgressTranslation } from './progress-management/daily-progress/locales';
import AccessDeniedView from '@/components/common/AccessDeniedView';

// ── Lazy-Loaded Feature Views & Drawers for Instant Sub-50ms Mounts ──────────
const LessonDeliveryManagementView = lazy(
  () => import('./lesson-management/daily-lessons/DailyLessonsView')
);
const LessonPlanDrawer = lazy(
  () => import('./lesson-management/daily-lessons/LessonPlanDrawer')
);
const LessonAnalyticsView = lazy(
  () => import('./lesson-management/analytics/LessonAnalyticsView')
);
const StudentAssessmentManagementView = lazy(
  () => import('./lesson-management/lesson-assessments/LessonAssessmentsView')
);
const StudentAssessmentDrawer = lazy(
  () => import('./lesson-management/lesson-assessments/StudentAssessmentDrawer')
);
const HifzReportBuilderModule = lazy(
  () => import('./progress-management/daily-progress/DailyProgressView')
);
const StudentReportsView = lazy(
  () => import('./progress-management/progress-reports/ProgressReportsView')
);

const LESSON_MANAGEMENT_TABS = [
  { id: 'LESSON', label: 'Daily Lessons', icon: BookOpenIcon, path: '/studies/daily-lessons', featureKey: 'lesson_tab_daily_lessons' },
  { id: 'LESSON_ASSESSMENT', label: 'Lesson Assessments', icon: ChecklistIcon, path: '/studies/lesson-assessments', featureKey: 'lesson_tab_assessments' },
  { id: 'LESSON_ANALYTICS', label: 'Analytics', icon: TrendingUpIcon, path: '/studies/lesson-analytics', featureKey: 'lesson_tab_analytics' },
];

const PROGRESS_MANAGEMENT_TABS = [
  { id: 'PROGRESS', label: 'Daily Progress', icon: TrendingUpIcon, path: '/studies/daily-progress/quran', featureKey: 'progress_tab_daily_progress' },
  { id: 'PROGRESS_ASSESSMENT', label: 'Progress Reports', icon: ChecklistIcon, path: '/studies/progress-reports/records', featureKey: 'progress_tab_reports' },
];

const normalizeTabId = (tab: string | null, isProgress: boolean) => {
  if (!tab) return isProgress ? 'PROGRESS' : 'LESSON';
  const upper = String(tab).toUpperCase();
  if (upper === 'ASSESSMENT' || upper === 'LESSON_ASSESSMENTS' || upper === 'RECITATIONS') {
    return 'LESSON_ASSESSMENT';
  }
  if (upper === 'LESSON_ANALYTICS') {
    return 'LESSON_ANALYTICS';
  }
  if (upper === 'PROGRESS_ANALYTICS') {
    return 'PROGRESS_ASSESSMENT';
  }
  if (upper === 'ANALYTICS') {
    return isProgress ? 'PROGRESS_ASSESSMENT' : 'LESSON_ANALYTICS';
  }
  if (
    upper === 'PROGRESS_ASSESSMENT' ||
    upper === 'PROGRESS_ASSESSMENTS' ||
    upper === 'PROGRESS_REPORTS' ||
    upper === 'STUDENT_REPORTS' ||
    upper === 'REPORTS'
  ) {
    return 'PROGRESS_ASSESSMENT';
  }
  if (isProgress && (upper === 'LESSON' || upper === 'LESSON_ASSESSMENT' || upper === 'LESSON_ANALYTICS')) {
    return 'PROGRESS';
  }
  if (!isProgress && (upper === 'PROGRESS' || upper === 'PROGRESS_ASSESSMENT' || upper === 'PROGRESS_ANALYTICS')) {
    return 'LESSON';
  }
  return upper;
};

export interface DailyClassroomHubViewProps {
  hideHeader?: boolean;
  isEmbedded?: boolean;
  hubType?: 'AUTO' | 'LESSON_MANAGEMENT' | 'PROGRESS_MANAGEMENT' | string;
  defaultTab?: string | null;
  defaultMode?: 'QURAN' | 'BOOK';
  defaultReportView?: 'RECORD_REPORTS' | 'STUDENT_VIEW';
}

export default function DailyClassroomHubView({
  hideHeader = false,
  isEmbedded = false,
  hubType = 'AUTO',
  defaultTab = null,
  defaultMode,
  defaultReportView,
}: DailyClassroomHubViewProps) {
  const { activeTenantId } = useTenant();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { isSectionEnabled } = useFeatureControl();
  const { t: tLesson } = useLessonManagementTranslation();
  const { t: tProgress } = useDailyProgressTranslation();
  const tenantId = activeTenantId || 'default';

  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname.toLowerCase();

  const isProgressHub = useMemo(() => {
    if (hubType === 'PROGRESS_MANAGEMENT') return true;
    if (hubType === 'LESSON_MANAGEMENT') return false;
    if (
      path.includes('/progress-management') ||
      path.includes('/daily-progress') ||
      path.includes('/progress-reports') ||
      path.includes('/progress-assessments') ||
      path.includes('/progress-analytics') ||
      defaultTab === 'PROGRESS' ||
      defaultTab === 'PROGRESS_ASSESSMENT' ||
      defaultTab === 'PROGRESS_ANALYTICS'
    ) {
      return true;
    }
    return false;
  }, [hubType, path, defaultTab]);

  const isQuranAllowed = isSectionEnabled('progress_mode_quran');
  const isBookAllowed = isSectionEnabled('progress_mode_book');

  const rawTabs = useMemo(() => {
    if (!isProgressHub) {
      return [
        { id: 'LESSON', label: tLesson('tabs.dailyLessons', 'Daily Lessons'), icon: BookOpenIcon, path: '/studies/daily-lessons', featureKey: 'lesson_tab_daily_lessons' },
        { id: 'LESSON_ASSESSMENT', label: tLesson('tabs.assessments', 'Lesson Assessments'), icon: ChecklistIcon, path: '/studies/lesson-assessments', featureKey: 'lesson_tab_assessments' },
        { id: 'LESSON_ANALYTICS', label: tLesson('tabs.analytics', 'Analytics'), icon: TrendingUpIcon, path: '/studies/lesson-analytics', featureKey: 'lesson_tab_analytics' },
      ];
    }
    const dailyProgressPath = !isQuranAllowed && isBookAllowed
      ? '/studies/daily-progress/book'
      : '/studies/daily-progress/quran';
    return [
      { id: 'PROGRESS', label: tProgress('dailyProgressTab', 'Daily Progress'), icon: TrendingUpIcon, path: dailyProgressPath, featureKey: 'progress_tab_daily_progress' },
      { id: 'PROGRESS_ASSESSMENT', label: tProgress('progressReportsTab', 'Progress Reports'), icon: ChecklistIcon, path: '/studies/progress-reports/records', featureKey: 'progress_tab_reports' },
    ];
  }, [isProgressHub, isQuranAllowed, isBookAllowed, tLesson, tProgress]);

  const activeTabs = useMemo(() => {
    return rawTabs.filter((tab) => !tab.featureKey || isSectionEnabled(tab.featureKey));
  }, [rawTabs, isSectionEnabled]);

  const hubTitle = isProgressHub ? 'Progress Management' : tLesson('hubTitle', 'Lesson Management');
  const HubIcon = isProgressHub ? TrendingUpIcon : BookOpenIcon;

  const [searchParams] = useSearchParams();

  // ── Tab State Resolution & Keep-Alive Memory Tracking ─────────────────────────
  const [activeTab, setActiveTab] = useState(() => {
    const fromParam = searchParams.get('tab');
    if (fromParam) return normalizeTabId(fromParam, isProgressHub);
    if (defaultTab) return normalizeTabId(defaultTab, isProgressHub);

    if (isProgressHub) {
      if (path.includes('/progress-analytics') || path.includes('/progress-reports') || path.includes('/progress-assessments')) return 'PROGRESS_ASSESSMENT';
      return 'PROGRESS';
    } else {
      if (path.includes('/lesson-analytics')) return 'LESSON_ANALYTICS';
      if (path.includes('/lesson-assessments')) return 'LESSON_ASSESSMENT';
      return 'LESSON';
    }
  });

  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set([activeTab]));
  const [lessonViewMode, setLessonViewMode] = useState<'table' | 'grid'>(() => {
    try {
      return localStorage.getItem('spr_lesson_mgmt_view_mode') === 'grid' ? 'grid' : 'table';
    } catch {
      return 'table';
    }
  });
  const handleLessonViewModeChange = useCallback((mode: 'table' | 'grid') => {
    setLessonViewMode(mode);
    try {
      localStorage.setItem('spr_lesson_mgmt_view_mode', mode);
    } catch {}
  }, []);
  const isNavigatingToEditRef = useRef(false);

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  // Sync tab on URL / Prop changes
  useEffect(() => {
    const fromParam = searchParams.get('tab');
    if (fromParam) {
      const normalized = normalizeTabId(fromParam, isProgressHub);
      setActiveTab((prev) => (prev !== normalized ? normalized : prev));
      return;
    }

    if (isProgressHub) {
      if (isNavigatingToEditRef.current) {
        if (path.includes('/daily-progress')) {
          isNavigatingToEditRef.current = false;
        } else {
          return;
        }
      }

      if (path.includes('/progress-analytics') || path.includes('/progress-reports') || path.includes('/progress-assessments')) {
        setActiveTab((prev) => (prev !== 'PROGRESS_ASSESSMENT' ? 'PROGRESS_ASSESSMENT' : prev));
      } else if (path.includes('/daily-progress') || path.includes('/progress-management')) {
        setActiveTab((prev) => (prev !== 'PROGRESS' ? 'PROGRESS' : prev));
      } else if (defaultTab) {
        const normalized = normalizeTabId(defaultTab, isProgressHub);
        setActiveTab((prev) => (prev !== normalized ? normalized : prev));
      }
    } else {
      if (path.includes('/lesson-analytics')) {
        setActiveTab((prev) => (prev !== 'LESSON_ANALYTICS' ? 'LESSON_ANALYTICS' : prev));
      } else if (path.includes('/lesson-assessments')) {
        setActiveTab((prev) => (prev !== 'LESSON_ASSESSMENT' ? 'LESSON_ASSESSMENT' : prev));
      } else if (path.includes('/daily-lessons') || path.includes('/lesson-management')) {
        setActiveTab((prev) => (prev !== 'LESSON' ? 'LESSON' : prev));
      } else if (defaultTab) {
        const normalized = normalizeTabId(defaultTab, isProgressHub);
        setActiveTab((prev) => (prev !== normalized ? normalized : prev));
      }
    }
  }, [path, defaultTab, searchParams, isProgressHub]);

  // Auto-fallback if the currently selected tab is disabled
  useEffect(() => {
    if (activeTabs.length > 0 && !activeTabs.some((t) => t.id === activeTab)) {
      setActiveTab(activeTabs[0].id);
    }
  }, [activeTabs, activeTab]);

  // ── Progress Mode Feature Flags ───────────────────────────────────────────
  // Note: isQuranAllowed and isBookAllowed are derived above for rawTabs

  // ── Progress Mode State (Quran vs Book/Subject) ───────────────────────────
  const [progressMode, setProgressMode] = useState<'QURAN' | 'BOOK'>(() => {
    if (isQuranAllowed && !isBookAllowed) return 'BOOK'; // If Quran disabled, force BOOK
    if (!isQuranAllowed && isBookAllowed) return 'BOOK';
    if (isQuranAllowed && !isBookAllowed) return 'QURAN';
    if (path.includes('/daily-progress/book')) return 'BOOK';
    if (path.includes('/daily-progress/quran') && isQuranAllowed) return 'QURAN';
    if (defaultMode) return defaultMode;
    try {
      const saved = (localStorage.getItem('spr_daily_progress_mode') as 'QURAN' | 'BOOK');
      if (saved === 'QURAN' && !isQuranAllowed && isBookAllowed) return 'BOOK';
      if (saved === 'BOOK' && !isBookAllowed && isQuranAllowed) return 'QURAN';
      return saved || 'QURAN';
    } catch {
      return 'QURAN';
    }
  });

  // Normalize progress mode if one of the modes is restricted
  useEffect(() => {
    if (isQuranAllowed && !isBookAllowed && progressMode !== 'QURAN') {
      setProgressMode('QURAN');
      try { localStorage.setItem('spr_daily_progress_mode', 'QURAN'); } catch {}
      if (path.includes('/daily-progress/book')) {
        navigate('/studies/daily-progress/quran', { replace: true });
      }
    } else if (!isQuranAllowed && isBookAllowed && progressMode !== 'BOOK') {
      setProgressMode('BOOK');
      try { localStorage.setItem('spr_daily_progress_mode', 'BOOK'); } catch {}
      if (path.includes('/daily-progress/quran')) {
        navigate('/studies/daily-progress/book', { replace: true });
      }
    }
  }, [isQuranAllowed, isBookAllowed, progressMode, path, navigate]);

  // Sync mode on URL path changes
  useEffect(() => {
    if (path.includes('/daily-progress/book')) {
      if (isBookAllowed) {
        setProgressMode('BOOK');
        try { localStorage.setItem('spr_daily_progress_mode', 'BOOK'); } catch {}
      } else if (isQuranAllowed) {
        setProgressMode('QURAN');
        try { localStorage.setItem('spr_daily_progress_mode', 'QURAN'); } catch {}
        navigate('/studies/daily-progress/quran', { replace: true });
      }
    } else if (path.includes('/daily-progress/quran')) {
      if (isQuranAllowed) {
        setProgressMode('QURAN');
        try { localStorage.setItem('spr_daily_progress_mode', 'QURAN'); } catch {}
      } else if (isBookAllowed) {
        setProgressMode('BOOK');
        try { localStorage.setItem('spr_daily_progress_mode', 'BOOK'); } catch {}
        navigate('/studies/daily-progress/book', { replace: true });
      }
    }
  }, [path, isQuranAllowed, isBookAllowed, navigate]);

  const handleProgressModeChange = useCallback((mode: 'QURAN' | 'BOOK') => {
    setProgressMode(mode);
    try {
      localStorage.setItem('spr_daily_progress_mode', mode);
      window.dispatchEvent(new CustomEvent('spr_daily_progress_mode_change', { detail: mode }));
    } catch {}
    const dateParam = searchParams.get('date');
    const query = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
    navigate(`/studies/daily-progress/${mode.toLowerCase()}${query}`, { replace: true });
  }, [navigate, searchParams]);

  useEffect(() => {
    const handleSync = (e: any) => {
      if (e?.detail && (e.detail === 'QURAN' || e.detail === 'BOOK')) {
        setProgressMode(e.detail);
      }
    };
    window.addEventListener('spr_daily_progress_mode_change', handleSync);
    return () => window.removeEventListener('spr_daily_progress_mode_change', handleSync);
  }, []);

  // ── Global Academic Data ──────────────────────────────────────────────────────
  const {
    departments = [],
    classes = [],
    sections = [],
    groups = [],
    students = [],
    periodSlots = [],
  } = useAcademicData() || {};

  // ── Persistent Filter Selection State ─────────────────────────────────────────
  const FILTER_STORAGE_KEY = `spr_daily_classroom_filters_${tenantId}_${isProgressHub ? 'progress' : 'lesson'}`;

  const [selectedDate, setSelectedDate] = useState(() => {
    const fromUrl = searchParams.get('date');
    if (fromUrl) return fromUrl;
    return getClassroomTodayDate();
  });

  const [selectedDepartmentId, setSelectedDepartmentId] = useState(() => {
    try {
      const fromUrl = searchParams.get('department');
      if (fromUrl) return fromUrl;
      const saved = localStorage.getItem(FILTER_STORAGE_KEY);
      return saved ? JSON.parse(saved).departmentId || '' : '';
    } catch {
      return '';
    }
  });

  const [selectedClassId, setSelectedClassId] = useState(() => {
    try {
      const fromUrl = searchParams.get('class');
      if (fromUrl) return fromUrl;
      const saved = localStorage.getItem(FILTER_STORAGE_KEY);
      return saved ? JSON.parse(saved).classId || '' : '';
    } catch {
      return '';
    }
  });

  const [selectedSectionId, setSelectedSectionId] = useState(() => {
    try {
      const fromUrl = searchParams.get('section');
      if (fromUrl) return fromUrl;
      const saved = localStorage.getItem(FILTER_STORAGE_KEY);
      return saved ? JSON.parse(saved).sectionId || '' : '';
    } catch {
      return '';
    }
  });

  const [selectedGroupId, setSelectedGroupId] = useState(() => {
    try {
      const fromUrl = searchParams.get('group');
      if (fromUrl) return fromUrl;
      const saved = localStorage.getItem(FILTER_STORAGE_KEY);
      return saved ? JSON.parse(saved).groupId || '' : '';
    } catch {
      return '';
    }
  });
  const [activePeriodId, setActivePeriodId] = useState('1');

  // Persist filter selections to localStorage across page refreshes
  useEffect(() => {
    try {
      localStorage.setItem(
        FILTER_STORAGE_KEY,
        JSON.stringify({
          departmentId: selectedDepartmentId || '',
          classId: selectedClassId || '',
          sectionId: selectedSectionId || '',
          groupId: selectedGroupId || '',
        })
      );
    } catch {}
  }, [selectedDepartmentId, selectedClassId, selectedSectionId, selectedGroupId, FILTER_STORAGE_KEY]);

  useEffect(() => {
    const handleTimezoneSettingsUpdate = () => {
      if (!searchParams.get('date')) {
        setSelectedDate(getClassroomTodayDate());
      }
    };

    window.addEventListener('spr_classroom_settings_updated', handleTimezoneSettingsUpdate);
    window.addEventListener('spr_calendar_settings_updated', handleTimezoneSettingsUpdate);
    window.addEventListener('spr_date_time_updated', handleTimezoneSettingsUpdate);
    return () => {
      window.removeEventListener('spr_classroom_settings_updated', handleTimezoneSettingsUpdate);
      window.removeEventListener('spr_calendar_settings_updated', handleTimezoneSettingsUpdate);
      window.removeEventListener('spr_date_time_updated', handleTimezoneSettingsUpdate);
    };
  }, [searchParams]);

  // ── Custom Hooks ─────────────────────────────────────────────────────────────
  const { lessons, evaluations, curriculumBooks, loadData } = useDailyClassroomData(
    tenantId,
    selectedDate,
    { enabled: !isProgressHub }
  );

  const {
    hasDepartments,
    departmentSelectOptions,
    classSelectOptions,
    selectedClassObj,
    hasSectionsForClass,
    sectionSelectOptions,
    hasGroups,
    groupSelectOptions,
    allPeriodFilterOptions,
    baseFilteredLessons,
    filteredLessons,
    enrolledStudents,
    getSlotLessonsCount,
    getBookNamesForPeriod,
    getPeriodTimeForSlot,
  } = useDailyClassroomFilters({
    lessons,
    departments,
    classes,
    sections,
    groups,
    students,
    periodSlots,
    curriculumBooks,
    selectedDate,
    selectedDepartmentId,
    selectedClassId,
    selectedSectionId,
    selectedGroupId,
    activePeriodId,
    setSelectedDepartmentId,
    setSelectedClassId,
    setSelectedSectionId,
    setSelectedGroupId,
    setActivePeriodId,
  });

  const effectiveClassId = selectedClassId;

  const { assessmentRows, assessmentMetrics, getSlotAssessmentCount } = useDailyClassroomAssessment({
    enrolledStudents: isProgressHub ? [] : enrolledStudents,
    evaluations: isProgressHub ? [] : evaluations,
    lessons: isProgressHub ? [] : lessons,
    classes: isProgressHub ? [] : classes,
    selectedDate,
    activePeriodId,
    filteredLessons: isProgressHub ? [] : filteredLessons,
    baseFilteredLessons: isProgressHub ? [] : baseFilteredLessons,
  });

  // ── Lesson Metrics ────────────────────────────────────────────────────────────
  const lessonMetrics = useMemo(() => {
    const assignedCount = filteredLessons.filter((l) => l.is_assigned).length;
    const pendingCount = filteredLessons.filter((l) => !l.is_assigned).length;

    return [
      {
        label: 'Assigned Lessons',
        value: assignedCount,
        subValue: `Delivered for ${selectedDate || 'selected date'}`,
      },
      {
        label: 'Pending Routine Slots',
        value: pendingCount,
        subValue: `${filteredLessons.length} total scheduled slots`,
      },
      {
        label: 'Enrolled Classes',
        value: classes.length,
        subValue: 'Active divisions',
      },
      {
        label: 'Instructions Dispatched',
        value: filteredLessons.filter((l) => l.is_assigned && l.lesson_instructions).length,
        subValue: 'Guidelines attached',
      },
    ];
  }, [filteredLessons, classes, selectedDate]);

  // ── Tab Switching ────────────────────────────────────────────────────────────
  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    let targetPath = '';
    if (isProgressHub) {
      if (tabId === 'PROGRESS_ASSESSMENT') {
        targetPath = '/studies/progress-reports/records';
      } else {
        const mode = progressMode === 'BOOK' ? 'book' : 'quran';
        targetPath = `/studies/daily-progress/${mode}`;
      }
    } else {
      if (tabId === 'LESSON_ANALYTICS') {
        targetPath = '/studies/lesson-analytics';
      } else if (tabId === 'LESSON_ASSESSMENT') {
        targetPath = '/studies/lesson-assessments';
      } else {
        targetPath = '/studies/daily-lessons';
      }
    }

    const dateParam = searchParams.get('date');
    const query = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
    navigate(`${targetPath}${query}`, { replace: true });
  };

  // Sync tab and state when an existing report is selected for editing from Reports table
  useEffect(() => {
    const handleEditReportEvent = (e: any) => {
      if (isProgressHub) {
        const rep = e?.detail;
        if (!rep) return;
        const isBook = Boolean(
          rep.mode === "BOOK" ||
          rep.progress_mode === "BOOK" ||
          rep.curriculum_book_name ||
          rep.book_name ||
          rep.book_title ||
          rep.lesson_title ||
          rep.lesson_covered ||
          (Array.isArray(rep.bookPageData) && rep.bookPageData.length > 0)
        );
        isNavigatingToEditRef.current = true;
        const mode = isBook ? 'BOOK' : 'QURAN';
        setProgressMode(mode);
        setActiveTab('PROGRESS');
        setVisitedTabs((prev) => new Set(prev).add('PROGRESS'));

        // 1. Strict Date Sync
        const rawDate = rep.report_date || rep.isoDateOnly || rep.date || rep.record_date || rep.selectedDate || rep.created_at;
        const normalizedDate = normalizeToISODate(rawDate);
        if (normalizedDate) {
          setSelectedDate(normalizedDate);
        }

        // 2. Strict Academic Hierarchy Sync
        const deptId = rep.departmentId || rep.department_id || rep.department;
        const clsId = rep.classId || rep.class_id || rep.academic_class_id || rep.academic_class;
        const secId = rep.sectionId || rep.section_id || rep.section;
        if (deptId) setSelectedDepartmentId(String(deptId));
        if (clsId) setSelectedClassId(String(clsId));
        if (secId) setSelectedSectionId(String(secId));

        const targetDate = normalizedDate || selectedDate;
        const query = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
        navigate(`/studies/daily-progress/${mode.toLowerCase()}${query}`, { replace: true });
      }
    };
    window.addEventListener('spr_edit_report', handleEditReportEvent);
    return () => window.removeEventListener('spr_edit_report', handleEditReportEvent);
  }, [isProgressHub, navigate, selectedDate]);

  useEffect(() => {
    const handleSwitchTabEvent = (e: any) => {
      const targetTab = e?.detail?.tab;
      if (targetTab) {
        handleTabChange(targetTab);
        if (e?.detail?.date) {
          const normDate = normalizeToISODate(e.detail.date);
          if (normDate) setSelectedDate(normDate);
        }
      }
    };
    window.addEventListener('spr_switch_classroom_tab', handleSwitchTabEvent);
    return () => window.removeEventListener('spr_switch_classroom_tab', handleSwitchTabEvent);
  }, [handleTabChange]);

  // ── Drawer Registrations ──────────────────────────────────────────────────────
  useDrawerRegistration(
    'lesson_plan',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const lessonId = mode === 'edit' || mode === 'duplicate' ? params.get('id') : null;
      const foundLesson = (mode === 'edit' || mode === 'duplicate') && lessonId
        ? lessons.find((l) => String(l.id) === String(lessonId))
        : null;

      let effectiveLesson = foundLesson;
      if (mode === 'duplicate' && foundLesson) {
        let nextStart = foundLesson.start_unit || '';
        let nextEnd = foundLesson.end_unit || '';
        const sNum = parseInt(foundLesson.start_unit, 10);
        const eNum = parseInt(foundLesson.end_unit, 10);
        if (!isNaN(sNum) && !isNaN(eNum) && eNum >= sNum) {
          const span = eNum - sNum + 1;
          nextStart = String(eNum + 1);
          nextEnd = String(eNum + span);
        }
        effectiveLesson = {
          ...foundLesson,
          id: '',
          start_unit: nextStart,
          end_unit: nextEnd,
          lesson_title: foundLesson.lesson_title ? `${foundLesson.lesson_title} (Copy)` : '',
        };
      }

      if (mode === 'add') {
        const pBookId = params.get('bookId') || '';
        const pBookName = params.get('bookName') || '';
        const pSubjectName = params.get('subjectName') || '';
        const pPeriodSlot = params.get('periodSlot') || '';
        const pPeriodName = params.get('periodName') || '';
        const pClassId = params.get('classId') || '';
        const pSectionId = params.get('sectionId') || '';
        const pTeacherName = params.get('teacherName') || '';
        const pTeacherId = params.get('teacherId') || '';

        if (pBookId || pBookName || pPeriodSlot || pClassId || pTeacherName) {
          effectiveLesson = {
            curriculum_book_id: pBookId,
            curriculum_book_name: pBookName,
            subject_name: pSubjectName,
            period_slot: pPeriodSlot,
            period_slot_id: pPeriodSlot,
            period_name: pPeriodName,
            academic_class: pClassId,
            academic_class_id: pClassId,
            section: pSectionId,
            section_id: pSectionId,
            teacher: pTeacherId,
            teacher_id: pTeacherId,
            teacher_name: pTeacherName,
            lesson_date: selectedDate,
          };
        }
      }

      const targetClassId =
        effectiveLesson?.academic_class_id ||
        effectiveLesson?.academic_class ||
        effectiveClassId || '';
      const targetSectionId =
        effectiveLesson?.section_id ||
        effectiveLesson?.section ||
        selectedSectionId || '';
      const targetPeriodId =
        effectiveLesson?.period_slot ||
        effectiveLesson?.period_slot_id ||
        activePeriodId || '1';
      const targetDeptId = selectedDepartmentId || '';

      return {
        title:
          mode === 'edit'
            ? 'Edit Lesson Plan & Assignment'
            : mode === 'duplicate'
            ? 'Duplicate Daily Sabaq & Lesson'
            : 'Assign Daily Sabaq & Lesson',
        subtitle:
          mode === 'edit'
            ? `Update details for ${foundLesson?.lesson_title || 'Lesson'}`
            : mode === 'duplicate'
            ? `Duplicating from ${foundLesson?.curriculum_book_name || 'Lesson'}`
            : 'Define homework, instruction milestones, and target page span',
        category: 'Academic Learning',
        size: 'md',
        width: 'md',
        content: (
          <Suspense fallback={<DrawerFallbackSkeleton />}>
            <LessonPlanDrawer
              key={`lesson-plan-drawer-${mode}-${lessonId || 'new'}-${targetDeptId}-${targetClassId}-${targetSectionId}-${targetPeriodId}-${selectedDate}-${effectiveLesson?.curriculum_book_id || 'none'}`}
              lesson={effectiveLesson}
              defaultDepartmentId={targetDeptId}
              defaultClassId={targetClassId}
              defaultSectionId={targetSectionId}
              defaultPeriodId={targetPeriodId}
              defaultDate={selectedDate}
              onSaveSuccess={() => { loadData(); closeDrawer(); }}
              onCancel={closeDrawer}
            />
          </Suspense>
        ),
      };
    },
    [lessons, selectedDepartmentId, effectiveClassId, selectedSectionId, activePeriodId, selectedDate, loadData, closeDrawer]
  );

  useDrawerRegistration(
    'student_assessment',
    (params: URLSearchParams) => {
      const studentId = params.get('studentId') || '';
      const date = params.get('date') || selectedDate;
      const paramBookId = params.get('bookId') || '';
      const paramBookName = params.get('bookName') || '';
      const paramSubjectName = params.get('subjectName') || '';
      const paramLessonTitle = params.get('lessonTitle') || '';
      const paramStartUnit = params.get('startUnit') || '';
      const paramEndUnit = params.get('endUnit') || '';

      const foundStudent = (students || []).find((s: any) => String(s.id) === String(studentId));
      const foundEval = (evaluations || []).find((e: any) => String(e.student) === String(studentId) && e.evaluation_date === date);

      const stCls = foundStudent?.student_class !== undefined ? foundStudent.student_class : foundStudent?.class_id || (foundStudent as any)?.class;
      const stClsId = typeof stCls === 'object' ? String(stCls?.id || '') : String(stCls || '');
      const relevantLesson =
        filteredLessons.find((l) => doesLessonMatchClass(l, stClsId, classes)) ||
        baseFilteredLessons.find((l) => doesLessonMatchClass(l, stClsId, classes));

      const effectiveAssignedLesson =
        paramBookName || paramLessonTitle
          ? {
              curriculum_book_id: paramBookId || relevantLesson?.curriculum_book_id || '',
              curriculum_book_name: paramBookName || relevantLesson?.curriculum_book_name || '',
              subject_name: paramSubjectName || relevantLesson?.subject_name || '',
              lesson_title: paramLessonTitle || relevantLesson?.lesson_title || '',
              start_unit: paramStartUnit || (relevantLesson?.start_unit ? String(relevantLesson.start_unit) : ''),
              end_unit: paramEndUnit || (relevantLesson?.end_unit ? String(relevantLesson.end_unit) : ''),
            }
          : relevantLesson;

      return {
        title: foundEval ? 'Edit Student Assessment' : 'Evaluate Student Performance',
        subtitle: foundStudent
          ? `${foundStudent.name_en || foundStudent.name} (${foundStudent.uniq_id || foundStudent.roll_number || 'N/A'})`
          : 'Evaluate performance, mistakes, stucks, and lesson scores',
        category: 'Academic Learning',
        size: 'md',
        width: 'md',
        content: (
          <Suspense fallback={<DrawerFallbackSkeleton />}>
            <StudentAssessmentDrawer
              key={`assessment-drawer-${studentId}-${date}-${effectiveAssignedLesson?.curriculum_book_name || 'none'}-${effectiveAssignedLesson?.lesson_title || 'none'}`}
              studentId={studentId}
              date={date}
              evaluation={foundEval}
              assignedLesson={effectiveAssignedLesson}
              defaultDepartmentId={selectedDepartmentId || ''}
              defaultClassId={effectiveClassId || ''}
              defaultSectionId={selectedSectionId || ''}
              defaultPeriodId={activePeriodId || '1'}
              onSaveSuccess={() => { loadData(); closeDrawer(); }}
              onCancel={closeDrawer}
            />
          </Suspense>
        ),
      };
    },
    [students, evaluations, filteredLessons, baseFilteredLessons, classes, departments, selectedDate, selectedDepartmentId, effectiveClassId, selectedSectionId, activePeriodId, loadData, closeDrawer]
  );

  // ── Action Handlers ───────────────────────────────────────────────────────────
  const handleOpenAddLesson = (rowDefaults: any = null) => {
    if (rowDefaults && typeof rowDefaults === 'object' && !rowDefaults.nativeEvent) {
      openDrawer('lesson_plan', {
        mode: 'add',
        bookId: rowDefaults.curriculum_book_id || '',
        bookName: rowDefaults.curriculum_book_name || '',
        subjectName: rowDefaults.subject_name || '',
        periodSlot: rowDefaults.period_slot || rowDefaults.period_slot_id || '',
        periodName: rowDefaults.period_name || '',
        classId: rowDefaults.academic_class_id || rowDefaults.academic_class || rowDefaults.class_id || effectiveClassId || '',
        sectionId: rowDefaults.section_id || rowDefaults.section || selectedSectionId || '',
        teacherId: rowDefaults.teacher_id || rowDefaults.teacher || '',
        teacherName: rowDefaults.teacher_name || '',
      });
    } else {
      openDrawer('lesson_plan', { mode: 'add' });
    }
  };

  const handleEditLesson = (lesson: any) => {
    if (!lesson) return;
    openDrawer('lesson_plan', {
      mode: 'edit',
      id: String(lesson.id),
      classId: lesson.academic_class_id || lesson.academic_class || lesson.class_id || effectiveClassId || '',
      sectionId: lesson.section_id || lesson.section || selectedSectionId || '',
    });
  };

  const handleDuplicateLesson = (lesson: any) => {
    if (!lesson) return;
    openDrawer('lesson_plan', {
      mode: 'duplicate',
      id: String(lesson.id),
      classId: lesson.academic_class_id || lesson.academic_class || lesson.class_id || effectiveClassId || '',
      sectionId: lesson.section_id || lesson.section || selectedSectionId || '',
    });
  };

  const handleOpenAssessmentDrawer = (studentId: string | number, rowData: any = null) => {
    openDrawer('student_assessment', {
      studentId: String(studentId || ''),
      date: selectedDate,
      classId: effectiveClassId || '',
      sectionId: selectedSectionId || '',
      periodId: activePeriodId || '1',
      bookId: rowData?.curriculum_book_id || '',
      bookName: rowData?.curriculum_book_name || '',
      subjectName: rowData?.subject_name || '',
      lessonTitle: rowData?.lesson_title || rowData?.lesson_covered || '',
      startUnit: rowData?.start_unit ? String(rowData.start_unit) : '',
      endUnit: rowData?.end_unit ? String(rowData.end_unit) : '',
    });
  };

  const sharedFilterProps = useMemo(() => ({
    maxColumns: (isProgressHub ? (3 as const) : undefined) as (1 | 2 | 3 | 4 | 5 | 6 | undefined),
    showDate: true,
    dateLabel: isProgressHub ? 'Progress Date' : 'Delivery Date',
    selectedDate,
    onDateChange: (newDate: string) => {
      setSelectedDate(newDate);
      const params = new URLSearchParams(searchParams);
      if (newDate) {
        params.set('date', newDate);
      } else {
        params.delete('date');
      }
      navigate(`?${params.toString()}`, { replace: true });
    },
    hasDepartments,
    selectedDepartmentId,
    onDepartmentChange: (val: any) => {
      setSelectedDepartmentId(val || '');
      setSelectedClassId('');
      setSelectedSectionId('');
      setSelectedGroupId('');
    },
    departmentSelectOptions,
    selectedClassId,
    onClassChange: (val: any) => {
      setSelectedClassId(val || '');
      setSelectedSectionId('');
      setSelectedGroupId('');
    },
    classSelectOptions,
    hasSectionsForClass,
    selectedSectionId,
    onSectionChange: (val: any) => {
      setSelectedSectionId(val || '');
      setSelectedGroupId('');
    },
    sectionSelectOptions,
    hasGroups: true,
    selectedGroupId,
    onGroupChange: (val: any) => {
      setSelectedGroupId(val || '');
    },
    groupSelectOptions,
    showPeriodSwitcher: true,
    allPeriodFilterOptions,
    activePeriodId,
    onPeriodChange: setActivePeriodId,
    getPeriodSubtitle: getPeriodTimeForSlot,
    onBatchHierarchyChange: ({ departmentId, classId, sectionId }: { departmentId?: string; classId?: string; sectionId?: string }) => {
      if (departmentId !== undefined) setSelectedDepartmentId(departmentId || '');
      if (classId !== undefined) setSelectedClassId(classId || '');
      if (sectionId !== undefined) setSelectedSectionId(sectionId || '');
      const params = new URLSearchParams(searchParams);
      if (departmentId !== undefined) {
        if (departmentId) params.set('department', departmentId);
        else params.delete('department');
      }
      if (classId !== undefined) {
        if (classId) params.set('class', classId);
        else params.delete('class');
      }
      if (sectionId !== undefined) {
        if (sectionId) params.set('section', sectionId);
        else params.delete('section');
      }
      const targetBase = isProgressHub
        ? (activeTab === 'PROGRESS'
            ? `/studies/daily-progress/${progressMode === 'BOOK' ? 'book' : 'quran'}`
            : '/studies/progress-reports/records')
        : (activeTab === 'LESSON_ANALYTICS'
            ? '/studies/lesson-analytics'
            : activeTab === 'LESSON_ASSESSMENT'
            ? '/studies/lesson-assessments'
            : '/studies/daily-lessons');
      const targetQuery = params.toString() ? `?${params.toString()}` : '';
      navigate(`${targetBase}${targetQuery}`, { replace: true });
    },
    setAcademicFilters: ({ departmentId, classId, sectionId }: { departmentId?: string; classId?: string; sectionId?: string }) => {
      if (departmentId !== undefined) setSelectedDepartmentId(departmentId || '');
      if (classId !== undefined) setSelectedClassId(classId || '');
      if (sectionId !== undefined) setSelectedSectionId(sectionId || '');
      const params = new URLSearchParams(searchParams);
      if (departmentId !== undefined) {
        if (departmentId) params.set('department', departmentId);
        else params.delete('department');
      }
      if (classId !== undefined) {
        if (classId) params.set('class', classId);
        else params.delete('class');
      }
      if (sectionId !== undefined) {
        if (sectionId) params.set('section', sectionId);
        else params.delete('section');
      }
      const targetBase = isProgressHub
        ? (activeTab === 'PROGRESS'
            ? `/studies/daily-progress/${progressMode === 'BOOK' ? 'book' : 'quran'}`
            : '/studies/progress-reports/records')
        : (activeTab === 'LESSON_ANALYTICS'
            ? '/studies/lesson-analytics'
            : activeTab === 'LESSON_ASSESSMENT'
            ? '/studies/lesson-assessments'
            : '/studies/daily-lessons');
      const targetQuery = params.toString() ? `?${params.toString()}` : '';
      navigate(`${targetBase}${targetQuery}`, { replace: true });
    },
    progressMode,
    onProgressModeChange: handleProgressModeChange,
  }), [
    isProgressHub,
    selectedDate,
    searchParams,
    navigate,
    hasDepartments,
    selectedDepartmentId,
    setSelectedDepartmentId,
    departmentSelectOptions,
    selectedClassId,
    setSelectedClassId,
    classSelectOptions,
    hasSectionsForClass,
    selectedSectionId,
    setSelectedSectionId,
    sectionSelectOptions,
    hasGroups,
    selectedGroupId,
    groupSelectOptions,
    allPeriodFilterOptions,
    activePeriodId,
    setActivePeriodId,
    getPeriodTimeForSlot,
    progressMode,
    handleProgressModeChange,
  ]);

  // ── Separate Independent Filter State for Progress Reports (Point 4) ─────────
  const [reportsDeptId, setReportsDeptId] = useState('');
  const [reportsClassId, setReportsClassId] = useState('');
  const [reportsSectionId, setReportsSectionId] = useState('');

  const reportsClassOptions = useMemo(() => {
    const raw = (classes || []).map((c: any) => ({
      value: String(c.id),
      label: c.name || c.class_name,
      departmentId: c.department || c.department_id,
    }));
    let filtered = raw;
    if (reportsDeptId) {
      const matched = raw.filter((c: any) => !c.departmentId || String(c.departmentId) === String(reportsDeptId));
      if (matched.length > 0) {
        filtered = matched;
      }
    }
    return [{ value: '', label: 'All Classes' }, ...filtered];
  }, [classes, reportsDeptId]);

  const reportsSectionOptions = useMemo(() => {
    const raw = (sections || []).map((s: any) => ({
      value: String(s.id),
      label: s.section_name || s.name || `Section ${s.id}`,
      classId: getClassId(s),
    }));
    let filtered = raw;
    if (reportsClassId) {
      const matched = raw.filter((s: any) => !s.classId || String(s.classId) === String(reportsClassId));
      if (matched.length > 0) {
        filtered = matched;
      }
    }
    return [{ value: '', label: 'All Sections' }, ...filtered];
  }, [sections, reportsClassId]);

  const reportsFilterProps = useMemo(() => ({
    hasDepartments,
    selectedDepartmentId: reportsDeptId,
    onDepartmentChange: (val: any) => {
      const v = typeof val === 'object' ? val?.value || val?.id || '' : val || '';
      setReportsDeptId(v);
      setReportsClassId('');
      setReportsSectionId('');
    },
    departmentSelectOptions,
    selectedClassId: reportsClassId,
    onClassChange: (val: any) => {
      const v = typeof val === 'object' ? val?.value || val?.id || '' : val || '';
      setReportsClassId(v);
      setReportsSectionId('');
    },
    classSelectOptions: reportsClassOptions,
    hasSectionsForClass: true,
    selectedSectionId: reportsSectionId,
    onSectionChange: (val: any) => {
      const v = typeof val === 'object' ? val?.value || val?.id || '' : val || '';
      setReportsSectionId(v);
    },
    sectionSelectOptions: reportsSectionOptions,
    onBatchHierarchyChange: ({ departmentId, classId, sectionId }: { departmentId?: string; classId?: string; sectionId?: string }) => {
      if (departmentId !== undefined) setReportsDeptId(departmentId || '');
      if (classId !== undefined) setReportsClassId(classId || '');
      if (sectionId !== undefined) setReportsSectionId(sectionId || '');
    },
  }), [
    hasDepartments,
    reportsDeptId,
    departmentSelectOptions,
    reportsClassId,
    reportsClassOptions,
    reportsSectionOptions,
    reportsSectionId,
  ]);

  return (
    <PageContainer
      isEmbedded={isEmbedded}
      size={isProgressHub && activeTab === 'PROGRESS' ? 'medium' : 'wide'}
      className="space-y-4"
    >
      {/* 1. Unified Compact Tab Switcher (Zero Big Header & Zero Collapse Button across Lesson & Progress Management) */}
      {!hideHeader && (
        isProgressHub ? (
          <TabSwitcher
            tabs={activeTabs}
            activeTab={activeTab}
            onChange={handleTabChange}
            keepRightContentInline={activeTab === 'PROGRESS'}
            rightContent={
              activeTab === 'PROGRESS' && isQuranAllowed && isBookAllowed ? (
                <SegmentedSwitch<'QURAN' | 'BOOK'>
                  value={progressMode}
                  onChange={handleProgressModeChange}
                  hideIconsOnMobile={true}
                  options={[
                    { value: 'QURAN', label: tProgress('quranTab', 'Quran'), icon: BookOpenIcon, hideIconOnMobile: true },
                    { value: 'BOOK', label: tProgress('bookTab', 'Book'), icon: LayersIcon, hideIconOnMobile: true },
                  ]}
                  size="sm"
                />
              ) : null
            }
          />
        ) : (
          <TabSwitcher
            tabs={activeTabs}
            activeTab={activeTab}
            onChange={handleTabChange}
            keepRightContentInline={activeTab === 'LESSON' || activeTab === 'LESSON_ASSESSMENT' || activeTab === 'ASSESSMENT'}
            rightContent={
              activeTab === 'LESSON' ? (
                <CustomButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={PlusIcon}
                  onClick={handleOpenAddLesson}
                >
                  Add Lesson
                </CustomButton>
              ) : (activeTab === 'LESSON_ASSESSMENT' || activeTab === 'ASSESSMENT') ? (
                <CustomButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={PlusIcon}
                  onClick={() => handleOpenAssessmentDrawer('')}
                >
                  Evaluate Student
                </CustomButton>
              ) : null
            }
          />
        )
      )}

      {/* 1b. Single Shared Top Filter Box for the Entire Lesson Management Module (Auto-synced across Daily Lessons, Assessments & Analytics) */}
      {!isProgressHub && (
        <DailyClassroomFilterControls
          layoutMode="unified_top"
          showCardWrapper={true}
          dateLabel="Delivery Date"
          filterProps={sharedFilterProps}
          hasTeachers={false}
          getSlotCount={
            activeTab === 'LESSON_ASSESSMENT' || activeTab === 'ASSESSMENT'
              ? getSlotAssessmentCount
              : getSlotLessonsCount
          }
          hasActiveFilters={Boolean(
            selectedDepartmentId || selectedClassId || selectedSectionId || selectedGroupId
          )}
          activeFilterCount={
            [selectedDepartmentId, selectedClassId, selectedSectionId, selectedGroupId].filter(Boolean)
              .length
          }
          onResetFilters={() => {
            setSelectedDepartmentId('');
            setSelectedClassId('');
            setSelectedSectionId('');
            setSelectedGroupId('');
          }}
          footerActions={
            activeTab === 'LESSON' ||
            activeTab === 'LESSON_ASSESSMENT' ||
            activeTab === 'ASSESSMENT' ? (
              <ViewModeToggle
                viewMode={lessonViewMode}
                onChange={handleLessonViewModeChange}
              />
            ) : undefined
          }
        />
      )}

      {/* ── Lesson Management Tabs (with Keep-Alive Memory Retention) ── */}
      {!isProgressHub && visitedTabs.has('LESSON') && (
        <div
          className={activeTab === 'LESSON' ? 'w-full' : 'hidden'}
          aria-hidden={activeTab !== 'LESSON'}
        >
          <Suspense fallback={<HubTabSkeletonLoader />}>
            <LessonDeliveryManagementView
              hideFilters={true}
              viewMode={lessonViewMode}
              onViewModeChange={handleLessonViewModeChange}
              filterProps={sharedFilterProps}
              filteredLessons={filteredLessons}
              lessonMetrics={lessonMetrics}
              getSlotLessonsCount={getSlotLessonsCount}
              getBookNamesForPeriod={getBookNamesForPeriod}
              selectedClassObj={selectedClassObj}
              classes={classes}
              tenantId={tenantId}
              loadData={loadData}
              onOpenAddLesson={handleOpenAddLesson}
              onEditLesson={handleEditLesson}
              onDuplicateLesson={handleDuplicateLesson}
            />
          </Suspense>
        </div>
      )}

      {!isProgressHub && (visitedTabs.has('LESSON_ASSESSMENT') || visitedTabs.has('ASSESSMENT')) && (
        <div
          className={(activeTab === 'LESSON_ASSESSMENT' || activeTab === 'ASSESSMENT') ? 'w-full' : 'hidden'}
          aria-hidden={activeTab !== 'LESSON_ASSESSMENT' && activeTab !== 'ASSESSMENT'}
        >
          <Suspense fallback={<HubTabSkeletonLoader />}>
            <StudentAssessmentManagementView
              hideFilters={true}
              viewMode={lessonViewMode}
              onViewModeChange={handleLessonViewModeChange}
              filterProps={sharedFilterProps}
              assessmentRows={assessmentRows}
              assessmentMetrics={assessmentMetrics}
              getSlotAssessmentCount={getSlotAssessmentCount}
              onOpenAssessmentDrawer={handleOpenAssessmentDrawer}
              tenantId={tenantId}
              loadData={loadData}
            />
          </Suspense>
        </div>
      )}

      {!isProgressHub && visitedTabs.has('LESSON_ANALYTICS') && (
        <div
          className={activeTab === 'LESSON_ANALYTICS' ? 'w-full' : 'hidden'}
          aria-hidden={activeTab !== 'LESSON_ANALYTICS'}
        >
          <Suspense fallback={<HubTabSkeletonLoader />}>
            <LessonAnalyticsView
              hideFilters={true}
              filterProps={sharedFilterProps}
              filteredLessons={filteredLessons}
              baseFilteredLessons={baseFilteredLessons}
              lessons={lessons}
              evaluations={evaluations}
              assessmentRows={assessmentRows}
              assessmentMetrics={assessmentMetrics}
              enrolledStudents={enrolledStudents}
              periodSlots={periodSlots}
              getSlotLessonsCount={getSlotLessonsCount}
              classes={classes}
              tenantId={tenantId}
              loadData={loadData}
            />
          </Suspense>
        </div>
      )}

      {/* ── Progress Management Tabs (with Keep-Alive Memory Retention) ── */}
      {isProgressHub && visitedTabs.has('PROGRESS') && (
        <div
          className={activeTab === 'PROGRESS' ? 'w-full pt-1' : 'hidden'}
          aria-hidden={activeTab !== 'PROGRESS'}
        >
          <Suspense fallback={<HubTabSkeletonLoader isProgress={true} />}>
            <HifzReportBuilderModule filterProps={sharedFilterProps} isEmbedded={true} />
          </Suspense>
        </div>
      )}

      {isProgressHub && (visitedTabs.has('PROGRESS_ASSESSMENT') || visitedTabs.has('PROGRESS_ASSESSMENTS')) && (
        <div
          className={(activeTab === 'PROGRESS_ASSESSMENT' || activeTab === 'PROGRESS_ASSESSMENTS') ? 'w-full pt-1' : 'hidden'}
          aria-hidden={activeTab !== 'PROGRESS_ASSESSMENT' && activeTab !== 'PROGRESS_ASSESSMENTS'}
        >
          <Suspense fallback={<HubTabSkeletonLoader isReports={true} />}>
            <StudentReportsView
              isEmbedded={true}
              filterProps={reportsFilterProps}
              defaultReportView={defaultReportView}
            />
          </Suspense>
        </div>
      )}
    </PageContainer>
  );
}

export { DailyClassroomHubView as LearningHubView };
