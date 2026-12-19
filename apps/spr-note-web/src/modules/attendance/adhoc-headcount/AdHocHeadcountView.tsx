import React, { useCallback, useRef, Suspense, lazy } from 'react';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import { ChecklistIcon, PlusIcon, QrCodeIcon, RefreshIcon } from '@/components/ui/Icons';
import { useAdHocHeadcountTranslation } from './locales';
import { useAdHocHeadcount } from './hooks/useAdHocHeadcount';
import {
  NewInspectionDrawer,
  HeadcountChecklistPanel,
  HeadcountHistoryPanel,
} from './components';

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
    classes,
    groups,
    loading,
    creating,
    activeSession,
    sessionStudents,
    filteredStudents,
    verifiedIds,
    sessionSearch,
    setSessionSearch,
    savingSession,
    fetchSessions,
    openSession,
    createSession,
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

  const classesRef = useRef(classes);
  classesRef.current = classes;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const creatingRef = useRef(creating);
  creatingRef.current = creating;
  const createSessionRef = useRef(createSession);
  createSessionRef.current = createSession;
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
    useCallback(
      () => ({
        title: t('newDrawerTitle', 'Start Headcount Inspection'),
        category: t('newDrawerCategory', 'Ad-hoc Headcount'),
        icon: ChecklistIcon,
        width: 500,
        content: (
          <NewInspectionDrawer
            key={`new-headcount-${classesRef.current.length}`}
            classes={classesRef.current}
            groups={groupsRef.current}
            creating={creatingRef.current}
            t={t}
            onCreate={(payload) => createSessionRef.current(payload)}
            onClose={() => closeDrawerRef.current()}
          />
        ),
      }),
      [t]
    ),
    [classes.length, creating]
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
    openDrawer('adhoc-new-inspection');
  }, [openDrawer]);

  const handleOpenQrScanner = useCallback(() => {
    openDrawer('adhoc-qr-scanner');
  }, [openDrawer]);

  return (
    <PageContainer className="@container space-y-4">
      {/* Top Borderless Summary Card */}
      <div className="rounded-3xl p-4 @[640px]:p-5 theme-bg-surface border-0 shadow-xs flex flex-col @[720px]:flex-row items-start @[720px]:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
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

        <div className="flex items-center gap-2 shrink-0">
          <IconButton
            icon={(props) => (
              <RefreshIcon {...props} className={`${props.className || ''} ${loading ? 'animate-spin' : ''}`} />
            )}
            onClick={fetchSessions}
            disabled={loading}
            size="md"
            variant="sub"
            shape="rounded"
            title={t('refreshTooltip', 'Refresh sessions')}
            ariaLabel={t('refreshTooltip', 'Refresh sessions')}
          />
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={handleOpenNewInspectionDrawer}
          >
            {t('startNewInspection', 'Start New Inspection')}
          </CustomButton>
        </div>
      </div>

      {/* Responsive Container Grid: Active Verification + Session History */}
      <div className="grid grid-cols-1 @[920px]:grid-cols-3 gap-4 items-start">
        <div className="@[920px]:col-span-2 min-w-0">
          <HeadcountChecklistPanel
            activeSession={activeSession}
            sessionStudents={sessionStudents}
            filteredStudents={filteredStudents}
            verifiedIds={verifiedIds}
            sessionSearch={sessionSearch}
            onSearchChange={setSessionSearch}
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
          />
        </div>

        <div className="@[920px]:col-span-1 min-w-0">
          <HeadcountHistoryPanel
            sessions={sessions}
            activeSession={activeSession}
            loading={loading}
            t={t}
            formatNumber={formatNumber}
            formatDate={formatDate}
            onSelectSession={openSession}
          />
        </div>
      </div>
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
