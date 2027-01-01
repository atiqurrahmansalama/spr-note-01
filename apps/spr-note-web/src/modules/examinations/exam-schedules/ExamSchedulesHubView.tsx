import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageContainer } from '../../../components/layout';
import PageHeader from '../../../components/ui/PageHeader';
import ActionMenu from '../../../components/ui/ActionMenu';
import TabSwitcher from '../../../components/ui/TabSwitcher';
import CustomButton from '../../../components/ui/CustomButton';
import ExamDetailsView from './exam-details/ExamDetailsView';
import SubjectRoutineMatrixView from './subject-routine/SubjectRoutineMatrixView';
import InvigilationScheduleView from './invigilation/InvigilationScheduleView';
import {
  CalendarIcon,
  BookOpenIcon,
  AcademicCapIcon,
  PlusIcon,
  UserCheckIcon,
  PrinterIcon,
} from '../../../components/ui/Icons';
import { useRightSidebar } from '../../../context/RightSidebarContext';
import { useFeatureControl } from '../../../context/FeatureControlContext';
import { getSavedTemplatesForScope } from '../../../components/print/scopeTemplateStore';
import { SUBJECT_ROUTINE_SCOPE_ID } from './subject-routine/subjectRoutineDocLabKeys';
import { useExamSchedulesTranslation } from '../locales';

export type ExamSchedulesTabKey =
  | 'SCHEDULES'
  | 'SUBJECT_MATRIX'
  | 'INVIGILATION_SCHEDULE';

export interface ExamSchedulesHubViewProps {
  defaultTab?: ExamSchedulesTabKey | string;
  hideHeader?: boolean;
  isEmbedded?: boolean;
  onNavigateToMarkEntry?: ((examId?: string) => void) | null;
  onNavigateToTabulation?: ((examId?: string) => void) | null;
  onNavigateToTranscripts?: ((examId?: string) => void) | null;
}

interface HubTabDefinition {
  id: ExamSchedulesTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  featureKey: string;
}

/**
 * ExamSchedulesHubView
 * Enterprise Parent Hub for Examination Schedules & Routine Workspace:
 * 1. Exam Details (`ExamDetailsView`)
 * 2. Subject Routine (`SubjectRoutineMatrixView`)
 * 3. Invigilation Schedule (`InvigilationScheduleView`)
 */
export default function ExamSchedulesHubView({
  defaultTab = 'SCHEDULES',
  hideHeader = false,
  isEmbedded = false,
  onNavigateToMarkEntry = null,
  onNavigateToTabulation = null,
}: ExamSchedulesHubViewProps): React.ReactElement {
  const { t } = useExamSchedulesTranslation();
  const { openDrawer } = useRightSidebar();
  const { isSectionEnabled } = useFeatureControl();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const resolveActiveTab = (): ExamSchedulesTabKey => {
    const path = location.pathname.toLowerCase();
    const tabParam = searchParams.get('tab')?.toLowerCase();

    if (
      path.includes('invigilation') ||
      tabParam === 'invigilation' ||
      tabParam === 'invigilation-schedule'
    ) {
      return 'INVIGILATION_SCHEDULE';
    }
    if (
      path.includes('routine-matrix') ||
      path.includes('matrix') ||
      path.includes('routine-board') ||
      path.includes('2d-board') ||
      path.includes('visual-timetable') ||
      tabParam === 'routine-matrix' ||
      tabParam === 'matrix' ||
      tabParam === 'subject_matrix' ||
      tabParam === 'routine-board' ||
      tabParam === 'visual-timetable' ||
      tabParam === 'timetable'
    ) {
      return 'SUBJECT_MATRIX';
    }
    if (path.includes('schedules') || path.includes('exams') || tabParam === 'schedules') {
      return 'SCHEDULES';
    }
    return (defaultTab as ExamSchedulesTabKey) || 'SCHEDULES';
  };

  const [activeTab, setActiveTab] = useState<ExamSchedulesTabKey>(resolveActiveTab);
  const [selectedExamContext, setSelectedExamContext] = useState<string | null>(null);
  const [isRoutinePrintOpen, setIsRoutinePrintOpen] = useState<boolean>(false);

  useEffect(() => {
    setActiveTab(resolveActiveTab());
  }, [location.pathname, searchParams, defaultTab]);

  const allTabs = useMemo<HubTabDefinition[]>(
    () => [
      {
        id: 'SCHEDULES',
        label: t('tabDetails', 'Exam Details'),
        icon: CalendarIcon,
        featureKey: 'exam_tab_details',
      },
      {
        id: 'SUBJECT_MATRIX',
        label: t('tabRoutine', 'Subject Routine'),
        icon: BookOpenIcon,
        featureKey: 'exam_tab_routine',
      },
      {
        id: 'INVIGILATION_SCHEDULE',
        label: t('tabInvigilation', 'Invigilation Schedule'),
        icon: UserCheckIcon,
        featureKey: 'exam_tab_invigilation',
      },
    ],
    [t]
  );

  const tabs = useMemo(
    () => allTabs.filter((tab) => !tab.featureKey || isSectionEnabled(tab.featureKey)),
    [allTabs, isSectionEnabled]
  );

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((tb) => tb.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  const handleTabChange = (newTab: string) => {
    const next = newTab as ExamSchedulesTabKey;
    setActiveTab(next);
    if (next === 'SCHEDULES') {
      navigate('/examinations/schedules');
    } else if (next === 'SUBJECT_MATRIX') {
      navigate('/examinations/routine-matrix');
    } else if (next === 'INVIGILATION_SCHEDULE') {
      navigate('/examinations/invigilation');
    }
  };

  const handleNavigateToMatrix = (examId: string) => {
    setSelectedExamContext(examId);
    setActiveTab('SUBJECT_MATRIX');
    navigate('/examinations/routine-matrix');
  };

  const handleNavigateToInvigilation = (examId?: string | null) => {
    if (examId) setSelectedExamContext(examId);
    setActiveTab('INVIGILATION_SCHEDULE');
    navigate('/examinations/invigilation');
  };

  const renderTabAction = () => {
    if (activeTab === 'SCHEDULES') {
      return (
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={PlusIcon}
          onClick={() => openDrawer('exam_session', { mode: 'add' })}
          className="w-full sm:w-auto border-0 ring-0"
        >
          {t('createExamination', 'Create Examination')}
        </CustomButton>
      );
    }
    if (activeTab === 'SUBJECT_MATRIX') {
      return (
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={PlusIcon}
          onClick={() => openDrawer('subject_routine', { mode: 'add' })}
          className="w-full sm:w-auto border-0 ring-0"
        >
          {t('addSubjectRoutine', 'Add Subject Routine')}
        </CustomButton>
      );
    }
    return null;
  };

  const headerActionItems = useMemo(() => {
    if (activeTab === 'SUBJECT_MATRIX') {
      return [
        {
          label: t('printRoutine', 'Print Routine'),
          icon: PrinterIcon,
          onClick: () => {
            const saved = getSavedTemplatesForScope(SUBJECT_ROUTINE_SCOPE_ID);
            if (!saved || saved.length === 0) {
              navigate(
                `/print-studio?scope=${SUBJECT_ROUTINE_SCOPE_ID}&returnUrl=/examinations/routine-matrix`
              );
            } else {
              setIsRoutinePrintOpen(true);
            }
          },
        },
      ];
    }
    if (activeTab === 'INVIGILATION_SCHEDULE') {
      return [
        {
          label: t('printInvigilation', 'Print Invigilation Schedule'),
          icon: PrinterIcon,
          onClick: () => window.print(),
        },
      ];
    }
    return [
      {
        label: t('printExamDetails', 'Print Exam Details'),
        icon: PrinterIcon,
        onClick: () => window.print(),
      },
    ];
  }, [activeTab, navigate, t]);

  const content = (
    <div className="@container space-y-4 text-start animate-fade-in">
      {!hideHeader && (
        <PageHeader
          title={t('hubTitle', 'Examination Schedules & Routine')}
          subtitle={t(
            'hubSubtitle',
            'Configure institutional exam sessions, subject routines, 2D visual timetable board, and daily hall invigilation rosters.'
          )}
          icon={AcademicCapIcon}
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <ActionMenu
                size="sm"
                variant="ghost"
                align="right"
                ariaLabel={t('moreOptions', 'More Options')}
                items={headerActionItems}
                menuClassName="w-56"
              />
            </div>
          }
        />
      )}

      <TabSwitcher
        tabs={tabs}
        activeTab={activeTab}
        onChange={handleTabChange}
        rightContent={renderTabAction()}
      />

      <div className="w-full min-h-[480px]">
        {activeTab === 'SCHEDULES' && (
          <ExamDetailsView
            isEmbedded={true}
            hideHeader={true}
            onNavigateToMatrix={handleNavigateToMatrix}
            onNavigateToMarkEntry={onNavigateToMarkEntry || undefined}
            onNavigateToTabulation={onNavigateToTabulation || undefined}
          />
        )}

        {activeTab === 'SUBJECT_MATRIX' && (
          <SubjectRoutineMatrixView
            initialExamId={selectedExamContext}
            onNavigateToExamSessions={() => handleTabChange('SCHEDULES')}
            onNavigateToInvigilation={handleNavigateToInvigilation}
            isPrintOpen={isRoutinePrintOpen}
            onClosePrint={() => setIsRoutinePrintOpen(false)}
          />
        )}

        {activeTab === 'INVIGILATION_SCHEDULE' && (
          <InvigilationScheduleView initialExamId={selectedExamContext} />
        )}
      </div>
    </div>
  );

  if (isEmbedded) {
    return content;
  }

  return <PageContainer maxWidth="7xl">{content}</PageContainer>;
}
