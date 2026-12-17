import React, { useMemo, useState } from 'react';
import PageContainer from '@/components/layout/PageContainer';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import PageHeader from '@/components/ui/PageHeader';
import TabSwitcher from '@/components/ui/TabSwitcher';
import ActionMenu, { ActionMenuItem } from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import {
  AcademicCapIcon,
  BookOpenIcon,
  CheckIcon,
  DocumentIcon,
  DownloadIcon,
  PlusIcon,
  PrinterIcon,
  RefreshIcon,
  SparklesIcon,
} from '@/components/ui/Icons';
import { TAHFIZ_NAZIRA_TAJWID_RUBRIC } from './rubric/naziraTajwidRubric';
import { useNaziraTajwidTranslation } from './locales';
import { useNaziraTajwidSheet } from './hooks';
import {
  NaziraTajwidPrintModal,
  OfficialPrintableSheet,
  RubricPartPanel,
  SavedSheetsHistoryPanel,
  SheetMetadataPanel,
  SheetScoreSummaryBar,
} from './components';
import {
  NaziraTajwidSheetRecord,
  OfficialPrintMode,
  SheetWorkspaceTab,
} from './types';

export interface NaziraTajwidExamSheetViewProps {
  isEmbedded?: boolean;
}

/**
 * NaziraTajwidExamSheetView
 * Lean high-level orchestrator for the Tahfiz Program Nazira/Tajwid Exam Marking Rules & Sheet.
 * Supports:
 * 1. Interactive 60 + 40 Rubric Evaluation synced with live academy rosters & grading policies
 * 2. Faithful "Official Use Only" Printable Sheet Preview (Filled & Blank Form modes)
 * 3. Tenant-isolated Archive of saved evaluations & Universal Print Studio / CSV export
 */
export default function NaziraTajwidExamSheetView({
  isEmbedded = false,
}: NaziraTajwidExamSheetViewProps) {
  const { t, formatNumber, isRTL } = useNaziraTajwidTranslation();

  const {
    institution,
    currentDraft,
    savedSheets,
    scoreSummary,
    activeGradingSystem,
    studentOptions,
    juzGroupOptions,
    staffOptions,
    examOptions,
    updateMetadata,
    handleSelectStudent,
    handleSelectJuzGroup,
    handleSelectTeacher,
    handleSelectEvaluator,
    handleSelectExam,
    handleSelectTier,
    handleCustomPointsChange,
    handleClearPart,
    handleQuickFill,
    handleResetScores,
    handleStartNewSheet,
    handleSaveSheet,
    handleLoadRecord,
    handleDuplicateRecord,
    handleDeleteRecord,
    handleExportCsv,
  } = useNaziraTajwidSheet();

  const [activeTab, setActiveTab] = useState<SheetWorkspaceTab>('evaluate');
  const [officialMode, setOfficialMode] = useState<OfficialPrintMode>('filled');
  const [useLocalizedSheetLabels, setUseLocalizedSheetLabels] = useState<boolean>(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [printModalMode, setPrintModalMode] = useState<OfficialPrintMode>('filled');

  const openPrintStudio = (mode: OfficialPrintMode) => {
    setPrintModalMode(mode);
    setIsPrintModalOpen(true);
  };

  const tabs = useMemo(
    () => [
      {
        id: 'evaluate' as const,
        label: t('tabEvaluate', 'Interactive Evaluation'),
        icon: BookOpenIcon,
      },
      {
        id: 'official_sheet' as const,
        label: t('tabOfficialSheet', 'Official Sheet & Print'),
        icon: PrinterIcon,
      },
      {
        id: 'saved_records' as const,
        label: t('tabSavedRecords', 'Saved Evaluations'),
        icon: DocumentIcon,
        badge: savedSheets.length > 0 ? formatNumber(savedSheets.length) : undefined,
      },
    ],
    [t, savedSheets.length, formatNumber]
  );

  const headerActionsMenu: ActionMenuItem[] = useMemo(
    () => [
      {
        label: t('printFilledSheet', 'Print Filled Sheet'),
        icon: PrinterIcon,
        onClick: () => openPrintStudio('filled'),
      },
      {
        label: t('printBlankSheet', 'Print Blank Form'),
        icon: DocumentIcon,
        onClick: () => openPrintStudio('blank'),
      },
      {
        label: t('exportCsv', 'Export CSV'),
        icon: DownloadIcon,
        onClick: handleExportCsv,
      },
      { divider: true },
      {
        label: t('quickFillBest', 'Quick Fill Max (100)'),
        icon: SparklesIcon,
        onClick: () => handleQuickFill('best'),
      },
      {
        label: t('quickFillMid', 'Quick Fill Good/Fair'),
        icon: CheckIcon,
        onClick: () => handleQuickFill('mid'),
      },
      {
        label: t('resetScores', 'Reset Scores'),
        icon: RefreshIcon,
        onClick: handleResetScores,
      },
    ],
    [t, handleExportCsv, handleQuickFill, handleResetScores]
  );

  const handleOpenSavedInEditor = (record: NaziraTajwidSheetRecord) => {
    handleLoadRecord(record);
    setActiveTab('evaluate');
  };

  const handlePrintSavedRecord = (record: NaziraTajwidSheetRecord) => {
    handleLoadRecord(record);
    openPrintStudio('filled');
  };

  const handleDuplicateSavedRecord = (record: NaziraTajwidSheetRecord) => {
    handleDuplicateRecord(record);
    setActiveTab('evaluate');
  };

  const part1 = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts[0];
  const part2 = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts[1];

  return (
    <ErrorBoundary>
      <PageContainer maxWidth="7xl" isEmbedded={isEmbedded}>
        <div dir={isRTL ? 'rtl' : 'ltr'} className="space-y-5">
          {/* Page Header */}
          <PageHeader
            icon={AcademicCapIcon}
            title={t('pageTitle', 'Nazira & Tajwid Exam Sheet')}
            badge={
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-mono">
                {t('rubricGuideBadge', '60 + 40 Rubric')}
              </span>
            }
            actions={
              <div className="flex items-center gap-2 flex-wrap">
                <CustomButton
                  variant="sub"
                  size="sm"
                  icon={PlusIcon}
                  onClick={() => {
                    handleStartNewSheet();
                    setActiveTab('evaluate');
                  }}
                >
                  {t('newSheet', 'New Sheet')}
                </CustomButton>

                <CustomButton
                  variant="primary"
                  size="sm"
                  icon={PrinterIcon}
                  onClick={() => openPrintStudio('filled')}
                >
                  {t('printSheet', 'Print Official Sheet')}
                </CustomButton>

                <ActionMenu items={headerActionsMenu} align="right" size="sm" variant="sub" />
              </div>
            }
          />

          {/* Subtitle Description */}
          <p className="text-xs @[640px]:text-sm theme-text-secondary -mt-2">
            {t(
              'pageSubtitle',
              'Official Tahfiz Program oral recitation and Tajwid rules evaluation rubric (60 + 40 = 100 marks)'
            )}
          </p>

          {/* Navigation Tabs */}
          <TabSwitcher
            tabs={tabs}
            activeTab={activeTab}
            onChange={(nextTab: SheetWorkspaceTab) => setActiveTab(nextTab)}
          />

          {/* Tab 1: Interactive Evaluation */}
          {activeTab === 'evaluate' && (
            <div className="@container space-y-5">
              <SheetMetadataPanel
                metadata={currentDraft.metadata}
                studentOptions={studentOptions}
                juzGroupOptions={juzGroupOptions}
                staffOptions={staffOptions}
                examOptions={examOptions}
                onSelectStudent={handleSelectStudent}
                onSelectJuzGroup={handleSelectJuzGroup}
                onSelectTeacher={handleSelectTeacher}
                onSelectEvaluator={handleSelectEvaluator}
                onSelectExam={handleSelectExam}
                onUpdateMetadata={updateMetadata}
              />

              {/* Two-Column Rubric Layout (Matches Official Sheet Side-by-Side Structure) */}
              <div className="grid grid-cols-1 @[920px]:grid-cols-2 gap-5 items-start">
                <RubricPartPanel
                  part={part1}
                  partSummary={scoreSummary.parts.part1_nazirah}
                  scores={currentDraft.scores}
                  onSelectTier={handleSelectTier}
                  onCustomPointsChange={handleCustomPointsChange}
                  onClearPart={handleClearPart}
                />

                <RubricPartPanel
                  part={part2}
                  partSummary={scoreSummary.parts.part2_tajwid}
                  scores={currentDraft.scores}
                  onSelectTier={handleSelectTier}
                  onCustomPointsChange={handleCustomPointsChange}
                  onClearPart={handleClearPart}
                />
              </div>

              <SheetScoreSummaryBar
                scoreSummary={scoreSummary}
                remarks={currentDraft.metadata.remarks}
                onRemarksChange={(remarks) => updateMetadata({ remarks })}
                onSaveDraft={() => handleSaveSheet('DRAFT')}
                onFinalize={() => handleSaveSheet('FINALIZED')}
                onOpenPrintPreview={() => openPrintStudio('filled')}
              />
            </div>
          )}

          {/* Tab 2: Official Sheet & Print Preview */}
          {activeTab === 'official_sheet' && (
            <div className="@container space-y-5">
              <div className="theme-bg-surface rounded-3xl shadow-xs border-0 p-4 @[640px]:p-5 flex flex-col @[760px]:flex-row @[760px]:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <SegmentedSwitch<OfficialPrintMode>
                    value={officialMode}
                    onChange={setOfficialMode}
                    options={[
                      { value: 'filled', label: t('filledPreviewMode', 'Filled Sheet') },
                      { value: 'blank', label: t('blankPreviewMode', 'Blank Form') },
                    ]}
                  />

                  <SegmentedSwitch<'english' | 'localized'>
                    value={useLocalizedSheetLabels ? 'localized' : 'english'}
                    onChange={(val) => setUseLocalizedSheetLabels(val === 'localized')}
                    options={[
                      {
                        value: 'english',
                        label: t('englishOfficialToggle', 'Standard Official English'),
                      },
                      {
                        value: 'localized',
                        label: t('bilingualLabelsToggle', 'Localized Sheet Labels'),
                      },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <CustomButton
                    variant="sub"
                    size="sm"
                    icon={DownloadIcon}
                    onClick={handleExportCsv}
                  >
                    {t('exportCsv', 'Export CSV')}
                  </CustomButton>

                  <CustomButton
                    variant="primary"
                    size="sm"
                    icon={PrinterIcon}
                    onClick={() => openPrintStudio(officialMode)}
                  >
                    {t('printSheet', 'Print Official Sheet')}
                  </CustomButton>
                </div>
              </div>

              {/* Scrollable Official A4 Preview Frame */}
              <div className="theme-bg-surface rounded-3xl shadow-xs border-0 p-4 @[640px]:p-6 overflow-x-auto">
                <div className="min-w-[860px] max-w-[1060px] mx-auto rounded-2xl overflow-hidden shadow-sm">
                  <OfficialPrintableSheet
                    metadata={currentDraft.metadata}
                    scores={currentDraft.scores}
                    gradingRules={activeGradingSystem?.rules || []}
                    institutionLogo={institution?.logo_url}
                    institutionName={institution?.name}
                    mode={officialMode}
                    useLocalizedLabels={useLocalizedSheetLabels}
                    interactive={officialMode === 'filled'}
                    onSelectTier={handleSelectTier}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Saved Evaluations Archive */}
          {activeTab === 'saved_records' && (
            <SavedSheetsHistoryPanel
              records={savedSheets}
              gradingRules={activeGradingSystem?.rules || []}
              onLoadRecord={handleOpenSavedInEditor}
              onPrintRecord={handlePrintSavedRecord}
              onDuplicateRecord={handleDuplicateSavedRecord}
              onDeleteRecord={handleDeleteRecord}
            />
          )}

          {/* Universal Print Studio Modal */}
          <NaziraTajwidPrintModal
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            metadata={currentDraft.metadata}
            scores={currentDraft.scores}
            gradingRules={activeGradingSystem?.rules || []}
            institutionLogo={institution?.logo_url}
            institutionName={institution?.name}
            mode={printModalMode}
            useLocalizedLabels={useLocalizedSheetLabels}
          />
        </div>
      </PageContainer>
    </ErrorBoundary>
  );
}
