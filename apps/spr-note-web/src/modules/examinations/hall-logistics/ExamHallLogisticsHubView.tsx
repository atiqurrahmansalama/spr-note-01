import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageContainer } from '../../../components/layout';
import { TabSwitcher, PageHeader, MetricsGrid } from '../../../components/ui';
import { useFeatureControl } from '../../../context/FeatureControlContext';
import {
  AcademicCapIcon,
  IdentificationIcon,
  BuildingIcon,
  DocumentTextIcon,
  UsersIcon,
  CheckIcon,
  AlertCircleIcon,
} from '../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../locales';
import { HallLogisticsTab } from './types';
import { useExamHallLogistics } from './hooks/useExamHallLogistics';
import AdmitCardGeneratorView from './admit-cards/AdmitCardGeneratorView';
import DeskSlipsGeneratorView from './seat-plan/DeskSlipsGeneratorView';
import HallAttendanceSheetView from './attendance-sheets/HallAttendanceSheetView';

export interface ExamHallLogisticsHubViewProps {
  initialTab?: HallLogisticsTab;
  hideHeader?: boolean;
  isEmbedded?: boolean;
}

/**
 * Examination Hall Logistics & Admit Card Command Center (Phase 2 Enterprise)
 * Borderless soft-surface design, MetricsGrid KPIs, Eligibility Gate,
 * Smart Anti-Cheating Seat Allocation, and 4-language localization.
 */
export default function ExamHallLogisticsHubView({
  initialTab = 'ADMIT_CARDS',
  hideHeader = false,
  isEmbedded = false,
}: ExamHallLogisticsHubViewProps) {
  const { isSectionEnabled } = useFeatureControl();
  const { t, formatNumber } = useExamSchedulesTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const resolveActiveTab = (): HallLogisticsTab => {
    const path = location.pathname.toLowerCase();
    const tabParam = searchParams.get('tab')?.toLowerCase();

    if (
      path.includes('seat-plan') ||
      path.includes('desk-slips') ||
      tabParam === 'seat-plan' ||
      tabParam === 'seat_plan' ||
      tabParam === 'desk-slips' ||
      tabParam === 'desk_slips' ||
      tabParam === 'seatplan'
    ) {
      return 'SEAT_PLAN';
    }

    if (
      path.includes('attendance-sheets') ||
      path.includes('hall-attendance') ||
      tabParam === 'attendance-sheets' ||
      tabParam === 'attendance_sheets' ||
      tabParam === 'hall-attendance' ||
      tabParam === 'attendance'
    ) {
      return 'ATTENDANCE_SHEETS';
    }

    if (
      path.includes('admit-cards') ||
      path.includes('admit') ||
      tabParam === 'admit-cards' ||
      tabParam === 'admit_cards' ||
      tabParam === 'admit'
    ) {
      return 'ADMIT_CARDS';
    }

    return initialTab || 'ADMIT_CARDS';
  };

  const [activeTab, setActiveTab] = useState<HallLogisticsTab>(resolveActiveTab);

  useEffect(() => {
    setActiveTab(resolveActiveTab());
  }, [location.pathname, searchParams, initialTab]);

  const logistics = useExamHallLogistics();
  const {
    exams,
    classes,
    sections,
    examSubjects,
    availableRooms,
    selectedExamId,
    setSelectedExamId,
    selectedClassId,
    setSelectedClassId,
    selectedSectionId,
    setSelectedSectionId,
    selectedRoomName,
    setSelectedRoomName,
    selectedSubjectId,
    setSelectedSubjectId,
    eligibilityFilter,
    setEligibilityFilter,
    handleToggleOverride,
    recordAdmitCardPrint,
    allocationStrategy,
    setAllocationStrategy,
    seatsPerBench,
    setSeatsPerBench,
    roomSummaries,
    overflowCount,
    totalCapacity,
    eligibilityStats,
    searchQuery,
    setSearchQuery,
    selectedStudentIds,
    handleToggleSelectStudent,
    handleSelectAll,
    activeExam,
    institutionDetails,
    filteredStudents,
    admitCardList,
    deskSlipsList,
    hallAttendanceData,
  } = logistics;

  const handleTabChange = (newTabId: string) => {
    const nextTab = newTabId as HallLogisticsTab;
    setActiveTab(nextTab);

    if (nextTab === 'ADMIT_CARDS') {
      navigate('/examinations/admit-cards');
    } else if (nextTab === 'SEAT_PLAN') {
      navigate('/examinations/seat-plan');
    } else if (nextTab === 'ATTENDANCE_SHEETS') {
      navigate('/examinations/attendance-sheets');
    }
  };

  const allTabs = useMemo(
    () => [
      {
        id: 'ADMIT_CARDS' as HallLogisticsTab,
        label: t('hlTabAdmitCards', 'Admit Cards'),
        icon: IdentificationIcon,
        badge: admitCardList.length > 0 ? formatNumber(admitCardList.length) : undefined,
        featureKey: 'hall_tab_admit_cards',
      },
      {
        id: 'SEAT_PLAN' as HallLogisticsTab,
        label: t('hlTabSeatPlan', 'Seat Plan & Desk Slips'),
        icon: BuildingIcon,
        badge: deskSlipsList.length > 0 ? formatNumber(deskSlipsList.length) : undefined,
        featureKey: 'hall_tab_seat_plan',
      },
      {
        id: 'ATTENDANCE_SHEETS' as HallLogisticsTab,
        label: t('hlTabHallAttendance', 'Hall Attendance Sheets'),
        icon: DocumentTextIcon,
        featureKey: 'hall_tab_attendance_sheets',
      },
    ],
    [admitCardList.length, deskSlipsList.length, t, formatNumber]
  );

  const tabs = useMemo(
    () => allTabs.filter((tab) => !tab.featureKey || isSectionEnabled(tab.featureKey)),
    [allTabs, isSectionEnabled]
  );

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  const kpiItems = useMemo(
    () => [
      {
        id: 'examinees',
        label: t('hlKpiExaminees', 'Total Examinees'),
        value: formatNumber(filteredStudents.length),
        icon: UsersIcon,
        color: 'default',
      },
      {
        id: 'eligible',
        label: t('hlKpiEligible', 'Eligible / Ready'),
        value: formatNumber(eligibilityStats.ready),
        icon: CheckIcon,
        color: 'emerald',
      },
      {
        id: 'withheld',
        label: t('hlKpiWithheld', 'Withheld (Hold)'),
        value: formatNumber(eligibilityStats.withheld),
        icon: AlertCircleIcon,
        color: eligibilityStats.withheld > 0 ? 'rose' : 'default',
      },
      {
        id: 'capacity',
        label: t('hlKpiCapacity', 'Total Capacity'),
        value: `${formatNumber(deskSlipsList.length)} / ${formatNumber(totalCapacity)}`,
        icon: BuildingIcon,
        color: overflowCount > 0 ? 'amber' : 'accent',
      },
    ],
    [
      t,
      formatNumber,
      filteredStudents.length,
      eligibilityStats.ready,
      eligibilityStats.withheld,
      deskSlipsList.length,
      totalCapacity,
      overflowCount,
    ]
  );

  const content = (
    <div className="@container space-y-4 sm:space-y-5 text-start animate-fade-in">
      {/* 1. Page Header */}
      {!hideHeader && (
        <PageHeader
          title={t('hlTitle', 'Admit Cards & Hall Planning')}
          subtitle={t(
            'hlSubtitle',
            'Eligibility-gated admit cards with signed QR verification tokens, anti-cheating seat allocation, and official hall attendance sheets.'
          )}
          icon={AcademicCapIcon}
          badge={
            activeExam ? (
              <div className="flex items-center gap-2 px-3 py-1 theme-bg-surface border-0 rounded-full shadow-xs">
                <div className="w-2 h-2 rounded-full theme-bg-accent" />
                <span className="text-[11px] theme-text-secondary font-medium">
                  {t('hlActiveExam', 'Active Exam')}:{' '}
                  <strong className="theme-text-primary">
                    {activeExam.title || activeExam.name}
                  </strong>
                </span>
              </div>
            ) : null
          }
        />
      )}

      {/* 2. Enterprise KPI Metrics Grid (Borderless Soft Surface) */}
      <MetricsGrid items={kpiItems} variant="kpi" cols={4} />

      {/* 3. Main Tab Navigation */}
      <TabSwitcher tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      {/* 4. Active Tab Workspace */}
      <div className="w-full min-h-[480px]">
        {activeTab === 'ADMIT_CARDS' && (
          <AdmitCardGeneratorView
            exams={exams}
            classes={classes}
            sections={sections}
            selectedExamId={selectedExamId}
            setSelectedExamId={setSelectedExamId}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            selectedSectionId={selectedSectionId}
            setSelectedSectionId={setSelectedSectionId}
            eligibilityFilter={eligibilityFilter}
            setEligibilityFilter={setEligibilityFilter}
            onToggleOverride={handleToggleOverride}
            onRecordPrint={recordAdmitCardPrint}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            admitCardList={admitCardList}
            selectedStudentIds={selectedStudentIds}
            handleToggleSelectStudent={handleToggleSelectStudent}
            handleSelectAll={handleSelectAll}
            institutionDetails={institutionDetails}
          />
        )}

        {activeTab === 'SEAT_PLAN' && (
          <DeskSlipsGeneratorView
            exams={exams}
            classes={classes}
            sections={sections}
            availableRooms={availableRooms}
            selectedExamId={selectedExamId}
            setSelectedExamId={setSelectedExamId}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            selectedSectionId={selectedSectionId}
            setSelectedSectionId={setSelectedSectionId}
            selectedRoomName={selectedRoomName}
            setSelectedRoomName={setSelectedRoomName}
            allocationStrategy={allocationStrategy}
            setAllocationStrategy={setAllocationStrategy}
            seatsPerBench={seatsPerBench}
            setSeatsPerBench={setSeatsPerBench}
            roomSummaries={roomSummaries}
            overflowCount={overflowCount}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            deskSlipsList={deskSlipsList}
            selectedStudentIds={selectedStudentIds}
            handleToggleSelectStudent={handleToggleSelectStudent}
            handleSelectAll={handleSelectAll}
            institutionDetails={institutionDetails}
          />
        )}

        {activeTab === 'ATTENDANCE_SHEETS' && (
          <HallAttendanceSheetView
            exams={exams}
            classes={classes}
            sections={sections}
            examSubjects={examSubjects}
            availableRooms={availableRooms}
            selectedExamId={selectedExamId}
            setSelectedExamId={setSelectedExamId}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            selectedSectionId={selectedSectionId}
            setSelectedSectionId={setSelectedSectionId}
            selectedRoomName={selectedRoomName}
            setSelectedRoomName={setSelectedRoomName}
            selectedSubjectId={selectedSubjectId}
            setSelectedSubjectId={setSelectedSubjectId}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            hallAttendanceData={hallAttendanceData}
          />
        )}
      </div>
    </div>
  );

  if (isEmbedded) {
    return content;
  }

  return <PageContainer maxWidth="7xl">{content}</PageContainer>;
}
