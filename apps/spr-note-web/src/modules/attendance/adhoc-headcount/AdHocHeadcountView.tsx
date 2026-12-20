import React, { useState, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import FilterBox from '@/components/ui/FilterBox';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { ClassSelect } from '@/components/selectors';
import { ConfirmModal } from '@/components/ui/Modal';
import { AdHocHeadcountSkeleton } from '@/components/ui/ModuleSkeletons';
import {
  CheckCircleIcon,
  ChecklistIcon,
  ClockIcon,
  PlusIcon,
  QrCodeIcon,
  SearchIcon,
  TimelineIcon,
  TrashIcon,
  UserCheckIcon,
} from '@/components/ui/Icons';
import { useAdHocHeadcountTranslation } from './locales';
import { useAdHocHeadcount } from './hooks/useAdHocHeadcount';
import {
  NewInspectionDrawer,
  HeadcountChecklistPanel,
  HeadcountHistoryPanel,
} from './components';
import type { AdHocHeadcountSession, HistorySessionStatusFilter } from './types';

const QrQuickScanDrawer = lazy(() =>
  import('../qr-scanner').then((m) => ({
    default: m.QrQuickScanDrawer,
  }))
);

function AdHocHeadcountContent(): React.JSX.Element {
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { activeYear, activeSemester } = useAcademicSession() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { t, language, formatNumber, formatDate } = useAdHocHeadcountTranslation();

  const {
    sessions,
    filteredSessions,
    classes,
    groups,
    loading,
    loadingStudents,
    creating,
    updatingSession,
    deletingSession,
    activeSession,
    sessionStudents,
    filteredStudents,
    verifiedIds,
    hasUnsavedChanges,
    sessionSearch,
    setSessionSearch,
    studentStatusFilter,
    setStudentStatusFilter,
    historySearch,
    setHistorySearch,
    historyClassFilter,
    setHistoryClassFilter,
    historyStatusFilter,
    setHistoryStatusFilter,
    savingSession,
    kpiStats,
    fetchSessions,
    openSession,
    createSession,
    updateSession,
    deleteSession,
    toggleStudentVerification,
    handleVerifyAll,
    handleClearSelection,
    handleSaveActiveSession,
    handleExportActiveCsv,
    handleQrStudentScanned,
  } = useAdHocHeadcount({
    activeTenantId,
    activeYear,
    activeSemester,
    language,
    showToast,
    t,
  });

  const [editingSessionTarget, setEditingSessionTarget] =
    useState<AdHocHeadcountSession | null>(null);
  const [deleteTargetSession, setDeleteTargetSession] =
    useState<AdHocHeadcountSession | null>(null);

  const classesRef = useRef(classes);
  classesRef.current = classes;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const creatingRef = useRef(creating || updatingSession);
  creatingRef.current = creating || updatingSession;
  const editingTargetRef = useRef(editingSessionTarget);
  editingTargetRef.current = editingSessionTarget;
  const createSessionRef = useRef(createSession);
  createSessionRef.current = createSession;
  const updateSessionRef = useRef(updateSession);
  updateSessionRef.current = updateSession;
  const closeDrawerRef = useRef(closeDrawer);
  closeDrawerRef.current = closeDrawer;

  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;
  const sessionStudentsRef = useRef(sessionStudents);
  sessionStudentsRef.current = sessionStudents;
  const verifiedIdsRef = useRef(verifiedIds);
  verifiedIdsRef.current = verifiedIds;
  const qrScannedRef = useRef(handleQrStudentScanned);
  qrScannedRef.current = handleQrStudentScanned;

  useDrawerRegistration(
    'adhoc-new-inspection',
    useCallback(() => {
      const target = editingTargetRef.current;
      return {
        title: target
          ? t('editDrawerTitle', 'Edit Inspection Details')
          : t('newDrawerTitle', 'Start Headcount Inspection'),
        category: t('newDrawerCategory', 'Ad-hoc Headcount'),
        icon: ChecklistIcon,
        width: 500,
        content: (
          <NewInspectionDrawer
            key={target ? `edit-headcount-${target.id}` : `new-headcount-${classesRef.current.length}`}
            editingSession={target}
            classes={classesRef.current}
            groups={groupsRef.current}
            creating={creatingRef.current}
            t={t}
            onCreate={(payload) => createSessionRef.current(payload)}
            onUpdate={(payload) => updateSessionRef.current(payload)}
            onClose={() => closeDrawerRef.current()}
          />
        ),
      };
    }, [t]),
    [classes.length, creating, updatingSession, editingSessionTarget?.id]
  );

  useDrawerRegistration(
    'adhoc-qr-scanner',
    useCallback(() => {
      const currentSess = activeSessionRef.current;
      if (!currentSess) return null;
      return {
        title: t('qrDrawerTitle', 'QR Headcount Scanner'),
        subtitle: currentSess.title,
        category: t('newDrawerCategory', 'Ad-hoc Headcount'),
        icon: QrCodeIcon,
        width: 520,
        content: (
          <Suspense fallback={null}>
            <QrQuickScanDrawer
              key={`adhoc-qr-${currentSess.id}`}
              mode="HEADCOUNT"
              headcountSessionId={String(currentSess.id)}
              entityScope="STUDENT"
              allowedEntityIds={(sessionStudentsRef.current || []).map((s) => String(s.id))}
              attendedEntityIds={Array.from(verifiedIdsRef.current || [])}
              totalEligibleCount={(sessionStudentsRef.current || []).length}
              onScanProcessed={(outcome) => {
                if (outcome?.success && outcome?.person?.id) {
                  qrScannedRef.current(outcome.person.id);
                }
              }}
            />
          </Suspense>
        ),
      };
    }, [t]),
    [activeSession?.id, sessionStudents.length, verifiedIds.size]
  );

  const handleOpenNewInspectionDrawer = useCallback(() => {
    setEditingSessionTarget(null);
    editingTargetRef.current = null;
    openDrawer('adhoc-new-inspection');
  }, [openDrawer]);

  const handleEditSession = useCallback(
    (sess: AdHocHeadcountSession) => {
      setEditingSessionTarget(sess);
      editingTargetRef.current = sess;
      openDrawer('adhoc-new-inspection');
    },
    [openDrawer]
  );

  const handleOpenQrScanner = useCallback(() => {
    openDrawer('adhoc-qr-scanner');
  }, [openDrawer]);

  const handleConfirmDeleteSession = useCallback(async () => {
    if (!deleteTargetSession) return;
    const ok = await deleteSession(deleteTargetSession);
    if (ok) {
      setDeleteTargetSession(null);
    }
  }, [deleteTargetSession, deleteSession]);

  const historyStatusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('statusAll', 'All Sessions') },
      { value: 'IN_PROGRESS', label: t('statusInProgress', 'In Progress') },
      { value: 'COMPLETED', label: t('statusCompleted', 'Completed (100%)') },
    ],
    [t]
  );

  const hasHistoryFilters = Boolean(
    historySearch.trim() || historyClassFilter !== 'ALL' || historyStatusFilter !== 'ALL'
  );
  const historyFilterCount = [
    Boolean(historySearch.trim()),
    historyClassFilter !== 'ALL',
    historyStatusFilter !== 'ALL',
  ].filter(Boolean).length;

  const handleResetHistoryFilters = useCallback(() => {
    setHistorySearch('');
    setHistoryClassFilter('ALL');
    setHistoryStatusFilter('ALL');
  }, [setHistorySearch, setHistoryClassFilter, setHistoryStatusFilter]);

  const kpiItems: MetricItem[] = useMemo(
    () => [
      {
        label: t('metricTotalInspections', 'Total Inspections'),
        value: formatNumber(kpiStats.totalInspections),
        icon: TimelineIcon,
        color: 'accent',
      },
      {
        label: t('metricVerifiedStudents', 'Verified Present'),
        value: formatNumber(kpiStats.verifiedCount),
        icon: UserCheckIcon,
        color: 'emerald',
      },
      {
        label: t('metricPendingStudents', 'Pending Verification'),
        value: formatNumber(kpiStats.pendingCount),
        icon: ClockIcon,
        color: kpiStats.pendingCount > 0 ? 'amber' : 'default',
      },
      {
        label: t('metricActiveProgress', 'Active Completion'),
        value: `${formatNumber(kpiStats.percent)}%`,
        icon: CheckCircleIcon,
        color: 'indigo',
      },
    ],
    [kpiStats, formatNumber, t]
  );

  const toolbarPrimaryRow = (
    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[960px]:grid-cols-3 gap-3 items-end">
      <CustomInput
        type="text"
        label={t('historyTitle', 'Inspection History')}
        value={historySearch}
        onChange={(val) => setHistorySearch(String(val ?? ''))}
        placeholder={t('historySearchPlaceholder', 'Search inspections...')}
        icon={SearchIcon}
        size="md"
        fullWidth
      />

      <ClassSelect
        label={t('historyClassFilter', 'Class Filter')}
        classes={classes}
        value={historyClassFilter}
        onChange={(val: string) => setHistoryClassFilter(String(val || 'ALL'))}
        multiple={false}
        allowAll={true}
        allLabel={t('allClassesLabel', 'All Classes')}
        allValue="ALL"
      />

      <CustomSelect
        label={t('historyStatusFilter', 'Inspection Status')}
        options={historyStatusOptions}
        value={historyStatusFilter}
        onChange={(val: string) =>
          setHistoryStatusFilter((val as HistorySessionStatusFilter) || 'ALL')
        }
        searchable={false}
      />
    </div>
  );

  const toolbarFooterActions = (
    <CustomButton
      type="button"
      variant="primary"
      size="sm"
      icon={PlusIcon}
      onClick={handleOpenNewInspectionDrawer}
    >
      {t('startNewInspection', 'Start New Inspection')}
    </CustomButton>
  );

  return (
    <PageContainer className="@container space-y-4">
      {/* Unified Filter & Action Toolbar */}
      <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-4 @[640px]:p-5 space-y-4 print:hidden">
        <div className="flex flex-col @[720px]:flex-row items-start @[720px]:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
              <ChecklistIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h1 className="text-base @[640px]:text-lg font-bold tracking-tight theme-text-primary break-words">
                {t('title', "Surprise Roll Call & Night Mutala'a Headcount")}
              </h1>
              <div className="flex items-center gap-2 flex-wrap text-xs theme-text-secondary">
                <span>
                  {t(
                    'subtitle',
                    'Instant physical presence verification for study hours, dormitories, and surprise inspections.'
                  )}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold theme-bg-app border-0 theme-text-primary">
                  {t('activeYearBadge', 'Active Year: {{year}}', {
                    year: activeYear?.name || t('sessionFallbackYear', 'Active Session'),
                  })}
                </span>
              </div>
            </div>
          </div>
        </div>

        <FilterBox
          variant="card"
          showCardWrapper={false}
          primaryRow={toolbarPrimaryRow}
          hasActiveFilters={hasHistoryFilters}
          activeCount={historyFilterCount}
          onReset={handleResetHistoryFilters}
          resetLabel={t('resetFilters', 'Reset')}
          onRefresh={fetchSessions}
          isRefreshing={loading}
          refreshLabel={t('refreshTooltip', 'Refresh inspections')}
          footerActions={toolbarFooterActions}
        />
      </div>

      {loading && sessions.length === 0 ? (
        <AdHocHeadcountSkeleton variant="full" />
      ) : (
        <>
          <MetricsGrid items={kpiItems} variant="kpi" cols={4} />

          {/* Responsive Container Grid: Active Verification + Session History */}
          <div className="grid grid-cols-1 @[920px]:grid-cols-3 gap-4 items-start">
            <div className="@[920px]:col-span-2 min-w-0">
              <HeadcountChecklistPanel
                activeSession={activeSession}
                sessionStudents={sessionStudents}
                filteredStudents={filteredStudents}
                verifiedIds={verifiedIds}
                hasUnsavedChanges={hasUnsavedChanges}
                loadingStudents={loadingStudents}
                sessionSearch={sessionSearch}
                onSearchChange={setSessionSearch}
                studentStatusFilter={studentStatusFilter}
                onStudentStatusFilterChange={setStudentStatusFilter}
                savingSession={savingSession}
                language={language}
                t={t}
                formatNumber={formatNumber}
                formatDate={formatDate}
                onOpenQrDrawer={handleOpenQrScanner}
                onVerifyAll={handleVerifyAll}
                onClearSelection={handleClearSelection}
                onToggleStudent={toggleStudentVerification}
                onSaveSession={handleSaveActiveSession}
                onExportCsv={handleExportActiveCsv}
                onEditSession={handleEditSession}
                onRequestDeleteSession={setDeleteTargetSession}
                onStartNewInspection={handleOpenNewInspectionDrawer}
              />
            </div>

            <div className="@[920px]:col-span-1 min-w-0 print:hidden">
              <HeadcountHistoryPanel
                sessions={filteredSessions}
                activeSession={activeSession}
                loading={loading}
                t={t}
                formatNumber={formatNumber}
                formatDate={formatDate}
                onSelectSession={openSession}
                onEditSession={handleEditSession}
                onRequestDeleteSession={setDeleteTargetSession}
              />
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTargetSession)}
        onClose={() => setDeleteTargetSession(null)}
        onConfirm={handleConfirmDeleteSession}
        title={t('deleteSessionTitle', 'Delete Inspection Session')}
        subtitle={deleteTargetSession?.title || ''}
        icon={TrashIcon}
        confirmText={t('confirmDeleteBtn', 'Delete')}
        cancelText={t('cancelBtn', 'Cancel')}
        confirmVariant="danger-solid"
        isLoading={deletingSession}
        size="sm"
      >
        <p className="text-xs theme-text-secondary leading-relaxed">
          {t(
            'deleteSessionDesc',
            'Are you sure you want to permanently remove "{{title}}"? Verified count records for this session will be deleted.',
            { title: deleteTargetSession?.title || '' }
          )}
        </p>
      </ConfirmModal>
    </PageContainer>
  );
}

export default function AdHocHeadcountView(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <AdHocHeadcountContent />
    </ErrorBoundary>
  );
}
