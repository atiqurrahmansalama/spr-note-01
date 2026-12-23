import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  TimerIcon,
  PlusIcon,
  BookOpenIcon,
  CalendarIcon,
  EditIcon,
  CheckIcon,
} from '@/components/ui/Icons';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import MetricsGrid from '@/components/ui/MetricsGrid';
import TabSwitcher from '@/components/ui/TabSwitcher';
import { PageContainer } from '@/components/layout';
import { getPeriodSlots, deletePeriodSlot } from '@/api/academy';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import {
  curriculumStore,
  periodCategoriesStore,
  periodSequencesStore,
} from '@/utils/localStore';
import { weeklyHolidaysStore } from '@/stores/calendar';
import { PeriodSlotsManagementView, PeriodSlotForm } from './periods';
import { CurriculumTrackerView, SyllabusDrawerForm } from './curriculum';
import { ClassRoutinesView } from './routines';
import {
  buildRoutineCurriculumKpiCards,
  computeCurriculumMetrics,
  computePeriodMetrics,
  computeRoutineMetrics,
} from './hooks';
import { useRoutineCurriculumTranslation } from './locales';
import type {
  ClassRoutineEntry,
  PeriodCategory,
  PeriodSequence,
  PeriodSlot,
  RoutineCurriculumHubProps,
  RoutineCurriculumTabKey,
  SyllabusItem,
} from './types';

function readStoredRoutines(tenantId: string): ClassRoutineEntry[] {
  try {
    const raw = localStorage.getItem(`spr_class_routines_${tenantId || 'default'}_v1`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function RoutineCurriculumHubView({
  isEmbedded = false,
}: RoutineCurriculumHubProps) {
  const { showToast } = useToast();
  const { isSectionEnabled } = useFeatureControl();
  const { activeTenantId, activeTenant, currentInstitution } = useTenant();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { t, formatNumber, language } = useRoutineCurriculumTranslation();

  const effectiveTenantId =
    (activeTenantId && activeTenantId !== 'ALL' ? String(activeTenantId) : '') ||
    (activeTenant?.id ? String(activeTenant.id) : '') ||
    (currentInstitution?.id ? String(currentInstitution.id) : 'default');

  const [searchParams, setSearchParams] = useSearchParams();
  const isCurriculumEnabled = isSectionEnabled('period_tab_curriculum') !== false;
  const isPeriodsEnabled = isSectionEnabled('period_tab_slots') !== false;
  const isRoutinesEnabled = isSectionEnabled('period_tab_routines') !== false;

  const visibleTabs = useMemo(() => {
    const list: Array<{ id: RoutineCurriculumTabKey; label: string; icon: any }> = [];
    if (isCurriculumEnabled) {
      list.push({
        id: 'curriculum',
        label: t('curriculumSubjects', 'Curriculum & Subjects'),
        icon: BookOpenIcon,
      });
    }
    if (isPeriodsEnabled) {
      list.push({
        id: 'periods',
        label: t('periodSlots', 'Period Slots'),
        icon: TimerIcon,
      });
    }
    if (isRoutinesEnabled) {
      list.push({
        id: 'routines',
        label: t('classRoutines', 'Class Routines'),
        icon: CalendarIcon,
      });
    }
    return list.length > 0
      ? list
      : [
          {
            id: 'curriculum' as RoutineCurriculumTabKey,
            label: t('curriculumSubjects', 'Curriculum & Subjects'),
            icon: BookOpenIcon,
          },
        ];
  }, [isCurriculumEnabled, isPeriodsEnabled, isRoutinesEnabled, t]);

  const urlTab = searchParams.get('tab') as RoutineCurriculumTabKey | null;
  const drawerParam = searchParams.get('drawer');
  const rawTab: RoutineCurriculumTabKey =
    urlTab ||
    (drawerParam === 'period_slot'
      ? 'periods'
      : drawerParam === 'syllabus_form'
        ? 'curriculum'
        : visibleTabs[0]?.id || 'curriculum');

  const effectiveActiveTab: RoutineCurriculumTabKey = useMemo(() => {
    const matched = visibleTabs.find((tab) => tab.id === rawTab);
    return matched ? matched.id : visibleTabs[0]?.id || 'curriculum';
  }, [rawTab, visibleTabs]);

  const [visitedTabs, setVisitedTabs] = useState<Record<string, boolean>>(() => ({
    [effectiveActiveTab]: true,
  }));

  useEffect(() => {
    setVisitedTabs((prev) =>
      prev[effectiveActiveTab] ? prev : { ...prev, [effectiveActiveTab]: true }
    );
  }, [effectiveActiveTab]);

  const handleTabChange = (nextTab: string) => {
    if (nextTab === effectiveActiveTab) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
  };

  // Core Shared Datasets & KPI Sync State
  const [periodSlots, setPeriodSlots] = useState<PeriodSlot[]>([]);
  const [curriculumItems, setCurriculumItems] = useState<SyllabusItem[]>(() =>
    curriculumStore.getItems(effectiveTenantId) || []
  );
  const [routineEntries, setRoutineEntries] = useState<ClassRoutineEntry[]>(() =>
    readStoredRoutines(effectiveTenantId)
  );
  const [isRoutineEditMode, setIsRoutineEditMode] = useState<boolean>(false);

  const [periodCategories, setPeriodCategories] = useState<PeriodCategory[]>(() =>
    periodCategoriesStore.getCategories(effectiveTenantId)
  );
  const [periodSequences, setPeriodSequences] = useState<PeriodSequence[]>(() =>
    periodSequencesStore.getSequences(effectiveTenantId)
  );

  const [departments, setDepartments] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [deletingSlot, setDeletingSlot] = useState<PeriodSlot | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  useEffect(() => {
    setPeriodCategories(periodCategoriesStore.getCategories(effectiveTenantId));
    setPeriodSequences(periodSequencesStore.getSequences(effectiveTenantId));
    setCurriculumItems(curriculumStore.getItems(effectiveTenantId) || []);
    setRoutineEntries(readStoredRoutines(effectiveTenantId));
    setIsRoutineEditMode(false);

    const handleCategoriesUpdated = () => {
      setPeriodCategories(periodCategoriesStore.getCategories(effectiveTenantId));
    };
    const handleSequencesUpdated = () => {
      setPeriodSequences(periodSequencesStore.getSequences(effectiveTenantId));
    };
    const handleCurriculumUpdated = () => {
      setCurriculumItems(curriculumStore.getItems(effectiveTenantId) || []);
    };
    const handleRoutinesUpdated = () => {
      setRoutineEntries(readStoredRoutines(effectiveTenantId));
    };

    window.addEventListener('spr_period_categories_updated', handleCategoriesUpdated);
    window.addEventListener('spr_period_sequences_updated', handleSequencesUpdated);
    window.addEventListener('spr_curriculum_updated', handleCurriculumUpdated);
    window.addEventListener('spr_class_routines_updated', handleRoutinesUpdated);
    return () => {
      window.removeEventListener('spr_period_categories_updated', handleCategoriesUpdated);
      window.removeEventListener('spr_period_sequences_updated', handleSequencesUpdated);
      window.removeEventListener('spr_curriculum_updated', handleCurriculumUpdated);
      window.removeEventListener('spr_class_routines_updated', handleRoutinesUpdated);
    };
  }, [effectiveTenantId]);

  const getCategoryLabel = useCallback(
    (typeCode?: string) => {
      if (!typeCode) return '';
      const found = periodCategories.find((c) => c.code === typeCode || c.id === typeCode);
      if (found) {
        return getLocalizedValue(found.name_i18n, language) || found.badge || found.name;
      }
      return typeCode.replace(/_/g, ' ');
    },
    [periodCategories, language]
  );

  const getSequenceLabel = useCallback(
    (orderNum: number) => {
      const match = periodSequences.find(
        (s) => String(s.order) === String(orderNum)
      );
      if (match) {
        return getLocalizedValue(match.name_i18n, language) || match.name || match.badge;
      }
      return periodSequencesStore.getLabelForOrder(effectiveTenantId, orderNum);
    },
    [effectiveTenantId, periodSequences, language]
  );

  const loadLookups = useCallback(async () => {
    try {
      const tenantParam =
        activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';

      const [deptRes, classRes, sectionRes, staffRes] = await Promise.allSettled([
        fetchWithAuth(`/api/v1/departments/?page_size=500&all=true${tenantParam}`),
        fetchWithAuth(`/api/v1/classes/?page_size=500&all=true${tenantParam}`),
        fetchWithAuth(`/api/v1/academy/sections/?page_size=500&all=true${tenantParam}`),
        fetchWithAuth(`/api/v1/staff/?page_size=500${tenantParam}`),
      ]);

      if (deptRes.status === 'fulfilled' && deptRes.value.ok) {
        const d = await deptRes.value.json();
        setDepartments((Array.isArray(d) ? d : d.results || []).filter((x: any) => !x.is_deleted));
      }
      if (classRes.status === 'fulfilled' && classRes.value.ok) {
        const d = await classRes.value.json();
        setClasses((Array.isArray(d) ? d : d.results || []).filter((x: any) => !x.is_deleted));
      }
      if (sectionRes.status === 'fulfilled' && sectionRes.value.ok) {
        const s = await sectionRes.value.json();
        setSections((Array.isArray(s) ? s : s.results || []).filter((x: any) => !x.is_deleted));
      }
      if (staffRes.status === 'fulfilled' && staffRes.value.ok) {
        const d = await staffRes.value.json();
        setTeachers(
          (Array.isArray(d) ? d : d.results || []).filter(
            (u: any) => u.is_active && !u.is_deactivated
          )
        );
      }
    } catch {}
  }, [activeTenantId]);

  const loadSlots = useCallback(
    async (isManualRefresh = false) => {
      const cacheKey = `spr_period_slots_cache_${effectiveTenantId}`;
      if (!isManualRefresh) {
        setLoading(true);
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setPeriodSlots(parsed.filter((s: PeriodSlot) => !s?.is_deleted));
            }
          }
        } catch {}
      }
      try {
        const isValidTenantUuid =
          Boolean(effectiveTenantId) &&
          effectiveTenantId !== 'ALL' &&
          effectiveTenantId !== 'default' &&
          /^[0-9a-f-]{36}$/i.test(effectiveTenantId);
        const data = await getPeriodSlots({
          page_size: 500,
          all: true,
          ...(isValidTenantUuid ? { institution: effectiveTenantId } : {}),
        });
        const list = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [];
        const cleanList = list.filter((s: PeriodSlot) => !s?.is_deleted);
        setPeriodSlots(cleanList);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(cleanList));
        } catch {}
      } catch (err: any) {
        const msg = String(err?.message || '');
        const isNotFound = msg.includes('404') || msg.includes('Status: 404');
        if (isNotFound) {
          setPeriodSlots([]);
        } else if (isManualRefresh) {
          showToast(t('loadPeriodsFailed', 'Failed to load period schedule slots.'), 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [effectiveTenantId, showToast, t]
  );

  // Immediately clear stale tenant data when active institution changes
  useEffect(() => {
    setPeriodSlots([]);
    setDepartments([]);
    setClasses([]);
    setSections([]);
    setTeachers([]);
    loadLookups();
    loadSlots(false);

    const handleSlotUpdate = () => loadSlots(true);
    const handleTenantOrEntityChange = () => {
      setPeriodSlots([]);
      setDepartments([]);
      setClasses([]);
      setSections([]);
      setTeachers([]);
      loadLookups();
      loadSlots(false);
    };

    window.addEventListener('spr_period_slots_updated', handleSlotUpdate);
    window.addEventListener('spr_tenant_changed', handleTenantOrEntityChange);
    window.addEventListener('spr_departments_updated', loadLookups);
    window.addEventListener('spr_class_updated', loadLookups);
    window.addEventListener('spr_section_updated', loadLookups);

    return () => {
      window.removeEventListener('spr_period_slots_updated', handleSlotUpdate);
      window.removeEventListener('spr_tenant_changed', handleTenantOrEntityChange);
      window.removeEventListener('spr_departments_updated', loadLookups);
      window.removeEventListener('spr_class_updated', loadLookups);
      window.removeEventListener('spr_section_updated', loadLookups);
    };
  }, [loadLookups, loadSlots]);

  useDrawerRegistration(
    'period_slot',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const slotId = params.get('id');
      const foundSlot = slotId ? periodSlots.find((s) => String(s.id) === String(slotId)) : null;

      return {
        title:
          mode === 'edit'
            ? t('editPeriodSlotTitle', 'Edit Period Slot')
            : t('createPeriodSlotTitle', 'Create Routine Period Slot'),
        subtitle:
          mode === 'edit'
            ? t('editPeriodSlotSubtitle', 'Update settings for {{name}}', {
                name: foundSlot?.period_name || t('periodSlotEntityType', 'Period Slot'),
              })
            : t(
                'createPeriodSlotSubtitle',
                'Configure daily lesson timings, duration, and class scope'
              ),
        category: t('routineTimetableCategory', 'Routine & Timetable'),
        size: 'md',
        content: (
          <PeriodSlotForm
            key={`period-slot-form-${effectiveTenantId}-${mode}-${slotId || 'new'}`}
            editingSlot={foundSlot}
            existingSlots={periodSlots}
            departments={departments}
            classes={classes}
            sections={sections}
            nextOrder={periodSlots.length + 1}
            onSaved={() => {
              loadSlots(true);
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [periodSlots, departments, classes, sections, effectiveTenantId, loadSlots, closeDrawer]
  );

  useDrawerRegistration(
    'syllabus_form',
    (params: URLSearchParams) => {
      const editId = params?.get?.('id');
      const foundItem = editId
        ? curriculumItems.find((c) => String(c.id) === String(editId)) || null
        : null;

      return {
        title: foundItem
          ? t('editSyllabusTitle', 'Edit Course Syllabus')
          : t('configureSyllabusTitle', 'Configure Course Syllabus'),
        subtitle: t(
          'configureSyllabusSubtitle',
          'Setup textbook target pages, assigned teachers, and academic terms'
        ),
        category: t('curriculumSyllabiCategory', 'Curriculum & Syllabi'),
        size: 'lg',
        content: (
          <SyllabusDrawerForm
            key={`syllabus-hub-form-${effectiveTenantId}-${foundItem?.id || 'new'}`}
            item={foundItem}
            activeTenantId={effectiveTenantId}
            departments={departments}
            classes={classes}
            sections={sections}
            teachers={teachers}
            periodSlots={periodSlots}
            onCancel={closeDrawer}
            onSaved={() => {
              closeDrawer();
              window.dispatchEvent(new CustomEvent('spr_curriculum_updated'));
            }}
          />
        ),
      };
    },
    [closeDrawer, effectiveTenantId, curriculumItems, departments, classes, sections, teachers, periodSlots, t]
  );

  const handleOpenAddSlot = () => openDrawer('period_slot', { mode: 'add' });
  const handleOpenAddSyllabus = () => openDrawer('syllabus_form');
  const handleEditSlot = (slot: PeriodSlot) => openDrawer('period_slot', { mode: 'edit', id: slot.id });
  const handleDeleteSlot = (slot: PeriodSlot) => setDeletingSlot(slot);

  const handleConfirmDelete = async () => {
    if (!deletingSlot?.id) return;
    setIsDeleting(true);
    try {
      await deletePeriodSlot(deletingSlot.id);
      showToast(
        t('periodDeletedSuccess', 'Period "{{name}}" deleted successfully.', {
          name: deletingSlot.period_name,
        }),
        'success'
      );
      setDeletingSlot(null);
      window.dispatchEvent(new CustomEvent('spr_period_slots_updated'));
      loadSlots(true);
    } catch {
      showToast(t('periodDeleteFailed', 'Failed to delete period slot.'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Unified Live KPI Computation Across All 3 Tabs
  const kpiCards = useMemo(() => {
    const curriculumMetrics = computeCurriculumMetrics(curriculumItems);
    const periodMetrics = computePeriodMetrics(periodSlots, effectiveTenantId);
    const workingDayCount =
      weeklyHolidaysStore.getWorkingDayCodes(effectiveTenantId, true)?.length || 6;
    const teachingCount = Math.max(periodMetrics.teachingPeriods, periodSlots.length);
    const routineMetrics = computeRoutineMetrics(
      routineEntries,
      teachingCount,
      workingDayCount
    );

    return buildRoutineCurriculumKpiCards(
      effectiveActiveTab,
      { curriculumMetrics, periodMetrics, routineMetrics },
      t,
      formatNumber
    );
  }, [
    effectiveActiveTab,
    curriculumItems,
    periodSlots,
    routineEntries,
    effectiveTenantId,
    t,
    formatNumber,
  ]);

  const inlineAction = useMemo(() => {
    if (effectiveActiveTab === 'periods') {
      return {
        label: t('addPeriod', 'Add Period'),
        icon: PlusIcon,
        onClick: handleOpenAddSlot,
      };
    }
    if (effectiveActiveTab === 'routines') {
      return {
        label: isRoutineEditMode
          ? t('doneEditing', 'Done')
          : t('editRoutine', 'Edit Routine'),
        icon: isRoutineEditMode ? CheckIcon : EditIcon,
        onClick: () => setIsRoutineEditMode((prev) => !prev),
      };
    }
    return {
      label: t('addBook', 'Add Book'),
      icon: PlusIcon,
      onClick: handleOpenAddSyllabus,
    };
  }, [effectiveActiveTab, isRoutineEditMode, t]);

  return (
    <PageContainer isEmbedded={isEmbedded} className="@container space-y-5 animate-fade-in">
      {/* Clean Tab Switcher Bar (Zero Big Page Header) */}
      <TabSwitcher
        tabs={visibleTabs}
        activeTab={effectiveActiveTab}
        onChange={handleTabChange}
        inlineAction={inlineAction}
      />

      {/* Live 4-Card KPI Row per Active Tab */}
      <MetricsGrid items={kpiCards} variant="kpi" cols={4} />

      {/* Tab Content Areas with Error Boundaries */}
      <div className="w-full min-h-[460px]">
        {visitedTabs.curriculum && (
          <div className={effectiveActiveTab === 'curriculum' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Curriculum & Subjects">
              <CurriculumTrackerView
                activeTenantId={effectiveTenantId}
                classes={classes}
                sections={sections}
                teachers={teachers}
                periodSlots={periodSlots}
                onOpenAddDrawer={handleOpenAddSyllabus}
                hideHeader
                hideMetrics
                isEmbedded
              />
            </ErrorBoundary>
          </div>
        )}

        {visitedTabs.periods && (
          <div className={effectiveActiveTab === 'periods' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Period Slots Management">
              <PeriodSlotsManagementView
                periodSlots={periodSlots}
                departments={departments}
                classes={classes}
                sections={sections}
                periodCategories={periodCategories}
                activeTenantId={effectiveTenantId}
                loading={loading}
                onRefresh={() => loadSlots(true)}
                onOpenAddSlot={handleOpenAddSlot}
                onEditSlot={handleEditSlot}
                onDeleteSlot={handleDeleteSlot}
                deletingSlot={deletingSlot}
                isDeleting={isDeleting}
                onConfirmDelete={handleConfirmDelete}
                onCloseDeleteModal={() => !isDeleting && setDeletingSlot(null)}
                getSequenceLabel={getSequenceLabel}
                getCategoryLabel={getCategoryLabel}
                hideHeader
                hideMetrics
                isEmbedded
              />
            </ErrorBoundary>
          </div>
        )}

        {visitedTabs.routines && (
          <div className={effectiveActiveTab === 'routines' ? 'block' : 'hidden'}>
            <ErrorBoundary componentName="Class Routines">
              <ClassRoutinesView
                activeTenantId={effectiveTenantId}
                classes={classes}
                sections={sections}
                teachers={teachers}
                periodSlots={periodSlots}
                isEditMode={isRoutineEditMode}
                onEditModeChange={setIsRoutineEditMode}
                hideToolbarEditToggle={true}
                hideMetrics
                isEmbedded
              />
            </ErrorBoundary>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
