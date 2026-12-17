import React, { useMemo } from 'react';
import UniversalPrintStudio from '@/components/print/UniversalPrintStudio';
import { useNaziraTajwidTranslation } from '../locales';
import {
  CriterionScoreMap,
  NaziraTajwidSheetMetadata,
  OfficialPrintMode,
} from '../types';
import OfficialPrintableSheet from './OfficialPrintableSheet';

export interface NaziraTajwidPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  metadata: NaziraTajwidSheetMetadata;
  scores: CriterionScoreMap;
  gradingRules?: Array<any>;
  institutionLogo?: string;
  institutionName?: string;
  mode: OfficialPrintMode;
  useLocalizedLabels: boolean;
}

/**
 * NaziraTajwidPrintModal
 * Integrates the official Tahfiz Nazira/Tajwid Exam Sheet with UniversalPrintStudio
 * for high-precision A4 Landscape printing, PDF export, and PNG/JPG download.
 */
export default function NaziraTajwidPrintModal({
  isOpen,
  onClose,
  metadata,
  scores,
  gradingRules = [],
  institutionLogo,
  institutionName,
  mode,
  useLocalizedLabels,
}: NaziraTajwidPrintModalProps) {
  const { t } = useNaziraTajwidTranslation();

  const defaultPrintOptions = useMemo(
    () => ({
      pageSize: 'A4' as const,
      orientation: 'LANDSCAPE' as const,
      margin: 'NARROW' as const,
      colorMode: 'FULL_COLOR' as const,
      density: 'NORMAL' as const,
      fontSize: 100,
      enablePageBreak: false,
    }),
    []
  );

  if (!isOpen) return null;

  return (
    <UniversalPrintStudio
      isOpen={isOpen}
      onClose={onClose}
      title={t('examTitle', 'Tahfiz Program Nazira/Tajwid Exam')}
      subtitle={
        mode === 'blank'
          ? t('blankPreviewMode', 'Blank Form')
          : metadata.studentFullName || t('officialUseOnly', 'Official Use Only')
      }
      customSheets={true}
      data={[metadata]}
      scopeId="nazira_tajwid_exam_sheet"
      scopeName={t('pageTitle', 'Nazira & Tajwid Exam Sheet')}
      scopeDescription={t(
        'pageSubtitle',
        'Official Tahfiz Program oral recitation and Tajwid rules evaluation rubric (60 + 40 = 100 marks)'
      )}
      defaultOptions={defaultPrintOptions}
      enabledFormats={['pdf', 'png', 'jpg', 'print']}
      showColumns={false}
      showDataDisplay={false}
      showHeaderSection={false}
      showWatermarkSection={false}
      showSignaturesSection={false}
    >
      <div className="flex flex-col items-center print:block">
        <div className="paper-sheet-wrapper relative">
          <div
            className="paper-sheet bg-white rounded-xs print:border-none print:shadow-none print:rounded-none print:w-full print:max-w-none print:m-0 print:p-0"
            data-size="A4"
            data-orientation="LANDSCAPE"
            data-margin="NARROW"
            data-density="NORMAL"
            data-color-mode="FULL_COLOR"
          >
            <OfficialPrintableSheet
              metadata={metadata}
              scores={scores}
              gradingRules={gradingRules}
              institutionLogo={institutionLogo}
              institutionName={institutionName}
              mode={mode}
              useLocalizedLabels={useLocalizedLabels}
              interactive={false}
            />
          </div>
        </div>
      </div>
    </UniversalPrintStudio>
  );
}
