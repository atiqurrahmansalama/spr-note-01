import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CustomButton,
  CustomSelect,
  CustomCheckbox,
  FilterBox,
  Modal,
} from '../../../../components/ui';
import {
  PrinterIcon,
  AcademicCapIcon,
  EyeIcon,
  CheckIcon,
  AlertCircleIcon,
  ShieldCheckIcon,
} from '../../../../components/ui/Icons';
import { useToast } from '../../../../context/ToastContext';
import { useExamSchedulesTranslation } from '../../locales';
import type { AdmitCardStudent, EligibilityStatus } from '../types';
import AdmitCardCanvas from './AdmitCardCanvas';
import AdmitCardPrintModal from './AdmitCardPrintModal';

export interface AdmitCardGeneratorViewProps {
  exams: any[];
  classes: any[];
  sections: any[];
  selectedExamId: string;
  setSelectedExamId: (id: string) => void;
  selectedClassId: string;
  setSelectedClassId: (id: string) => void;
  selectedSectionId: string;
  setSelectedSectionId: (id: string) => void;
  eligibilityFilter: 'ALL' | EligibilityStatus;
  setEligibilityFilter: (val: 'ALL' | EligibilityStatus) => void;
  onToggleOverride: (studentId: string | number) => void;
  onRecordPrint: (count: number, mode?: 'ORIGINAL' | 'DUPLICATE' | 'REISSUE') => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  admitCardList: AdmitCardStudent[];
  selectedStudentIds: Set<string | number>;
  handleToggleSelectStudent: (id: string | number) => void;
  handleSelectAll: () => void;
  institutionDetails: {
    name: string;
    address: string;
    logo?: string;
    sessionYear: string;
  };
}

/**
 * Admit Card Generator & Eligibility Gate Control Center (Phase 2 Enterprise)
 * Borderless soft-surface design, searchbar-free FilterBox, QR verification tokens,
 * and admin override controls.
 */
export default function AdmitCardGeneratorView({
  exams,
  classes,
  sections,
  selectedExamId,
  setSelectedExamId,
  selectedClassId,
  setSelectedClassId,
  selectedSectionId,
  setSelectedSectionId,
  eligibilityFilter,
  setEligibilityFilter,
  onToggleOverride,
  onRecordPrint,
  admitCardList,
  selectedStudentIds,
  handleToggleSelectStudent,
  handleSelectAll,
  institutionDetails,
}: AdmitCardGeneratorViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('print') === 'admit_cards';
    }
    return false;
  });
  const [previewCard, setPreviewCard] = useState<AdmitCardStudent | null>(null);
  const [singleCardToPrint, setSingleCardToPrint] = useState<AdmitCardStudent | null>(null);

  useEffect(() => {
    if (searchParams.get('print') === 'admit_cards') {
      setIsPrintModalOpen(true);
    }
  }, [searchParams]);

  const printableCards = useMemo(() => {
    if (singleCardToPrint) return [singleCardToPrint];
    if (selectedStudentIds.size === 0) return admitCardList;
    return admitCardList.filter((c) => selectedStudentIds.has(c.id));
  }, [admitCardList, selectedStudentIds, singleCardToPrint]);

  const examOptions = useMemo(
    () =>
      exams.map((e: any) => ({
        value: String(e.id),
        label: `${e.title || e.name || 'Exam'} (${e.academic_year || '2026'})`,
      })),
    [exams]
  );

  const classOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allClasses', 'All Classes') },
      ...classes.map((c: any) => ({
        value: String(c.id),
        label: c.name || c.class_name || `Class ${c.id}`,
      })),
    ],
    [classes, t]
  );

  const sectionOptions = useMemo(
    () => [
      { value: 'ALL', label: t('hlAllSections', 'All Sections') },
      ...sections.map((s: any) => ({
        value: String(s.id),
        label: s.name || s.section_name || `Section ${s.id}`,
      })),
    ],
    [sections, t]
  );

  const eligibilityOptions = useMemo(
    () => [
      { value: 'ALL', label: t('hlAllEligibility', 'All Candidates') },
      { value: 'ELIGIBLE', label: t('hlEligibleOnly', 'Eligible Only') },
      { value: 'WITHHELD', label: t('hlWithheldOnly', 'Withheld Only') },
      { value: 'OVERRIDE', label: t('hlOverrideOnly', 'Admin Cleared') },
    ],
    [t]
  );

  const handleOpenPrint = (card?: AdmitCardStudent) => {
    if (card) {
      setSingleCardToPrint(card);
      onRecordPrint(1, 'ORIGINAL');
    } else {
      onRecordPrint(printableCards.length, 'ORIGINAL');
    }
    setIsPrintModalOpen(true);
  };

  const getReasonLabel = (code: string) => {
    if (code === 'FEE_DUE') return t('hlReasonFeeDue', 'Fee Due');
    if (code === 'LOW_ATTENDANCE') return t('hlReasonLowAttendance', 'Low Attendance');
    if (code === 'NO_ROLL') return t('hlReasonNoRoll', 'Roll Missing');
    return code;
  };

  const hasActiveFilters =
    selectedClassId !== 'ALL' || selectedSectionId !== 'ALL' || eligibilityFilter !== 'ALL';

  const handleResetFilters = () => {
    setSelectedClassId('ALL');
    setSelectedSectionId('ALL');
    setEligibilityFilter('ALL');
  };

  return (
    <div className="@container space-y-4 sm:space-y-5">
      {/* 1. Searchbar-Free Borderless FilterBox */}
      <FilterBox
        collapsible={false}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-4 gap-3 items-end">
            <CustomSelect
              label={t('hlExamScope', 'Examination')}
              value={selectedExamId}
              options={examOptions}
              onChange={(val: any) => setSelectedExamId(String(val))}
            />
            <CustomSelect
              label={t('hlClassScope', 'Class Scope')}
              value={selectedClassId}
              options={classOptions}
              onChange={(val: any) => setSelectedClassId(String(val))}
            />
            <CustomSelect
              label={t('hlSectionScope', 'Section')}
              value={selectedSectionId}
              options={sectionOptions}
              onChange={(val: any) => setSelectedSectionId(String(val))}
            />
            <CustomSelect
              label={t('hlEligibilityFilter', 'Eligibility Gate')}
              value={eligibilityFilter}
              options={eligibilityOptions}
              onChange={(val: any) => setEligibilityFilter(val as 'ALL' | EligibilityStatus)}
            />
          </div>
        }
        footerActions={
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-3 flex-wrap">
              <CustomButton
                variant="app"
                size="sm"
                onClick={handleSelectAll}
                className="border-0 ring-0"
              >
                {selectedStudentIds.size === admitCardList.length && admitCardList.length > 0
                  ? t('hlDeselectAll', 'Deselect All')
                  : t('hlSelectAll', 'Select All Candidates')}
              </CustomButton>
              <span className="text-xs theme-text-secondary">
                {t('hlSelectedSummary', 'Selected: {selected} of {total}', {
                  selected: formatNumber(selectedStudentIds.size),
                  total: formatNumber(admitCardList.length),
                })}
              </span>
            </div>

            <CustomButton
              variant="primary"
              size="sm"
              onClick={() => handleOpenPrint()}
              disabled={admitCardList.length === 0}
              icon={PrinterIcon}
              className="border-0 ring-0 shadow-xs"
            >
              {selectedStudentIds.size > 0
                ? t('hlBulkPrintSelected', 'Bulk Print Selected ({count})', {
                    count: formatNumber(selectedStudentIds.size),
                  })
                : t('hlBulkPrintAll', 'Bulk Print All ({count})', {
                    count: formatNumber(admitCardList.length),
                  })}
            </CustomButton>
          </div>
        }
      />

      {/* 2. Admit Card Candidates Grid (Container-Responsive, Borderless) */}
      {admitCardList.length === 0 ? (
        <div className="text-center py-14 px-4 theme-bg-surface border-0 rounded-3xl shadow-xs">
          <AcademicCapIcon className="w-12 h-12 mx-auto theme-text-secondary opacity-40 mb-3" />
          <h3 className="text-base font-semibold theme-text-primary">
            {t('hlNoExamineesTitle', 'No Examinees Found')}
          </h3>
          <p className="text-sm theme-text-secondary mt-1">
            {t(
              'hlNoExamineesDesc',
              'Adjust your exam, class, section, or eligibility filters to display candidates.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1080px]:grid-cols-3 gap-4">
          {admitCardList.map((card) => {
            const isSelected = selectedStudentIds.has(card.id);
            const eligibility = card.eligibility;
            const status = eligibility?.status || 'ELIGIBLE';

            return (
              <div
                key={card.id}
                className={`relative group rounded-3xl p-4 border-0 ring-0 transition-all duration-200 shadow-xs ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
                    : 'theme-bg-surface hover:shadow-md'
                }`}
              >
                {/* Header: Checkbox, Name, Roll */}
                <div className="flex items-start justify-between gap-2.5 mb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CustomCheckbox
                      checked={isSelected}
                      onChange={() => handleToggleSelectStudent(card.id)}
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold theme-text-primary leading-tight truncate">
                        {card.name}
                      </h4>
                      <p className="text-[11px] theme-text-secondary mt-0.5 truncate">
                        {t('hlId', 'ID')}: {card.uniqId}
                      </p>
                    </div>
                  </div>

                  <span className="px-2.5 py-0.5 theme-bg-accent-soft theme-accent font-bold text-xs rounded-full border-0 shrink-0">
                    {t('hlRoll', 'Roll')}: {formatNumber(card.rollNumber)}
                  </span>
                </div>

                {/* Eligibility & QR Verification Strip */}
                <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border-0 ${
                      status === 'WITHHELD'
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : status === 'OVERRIDE'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {status === 'WITHHELD' ? (
                      <AlertCircleIcon className="w-3 h-3 shrink-0" />
                    ) : status === 'OVERRIDE' ? (
                      <ShieldCheckIcon className="w-3 h-3 shrink-0" />
                    ) : (
                      <CheckIcon className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {status === 'WITHHELD'
                        ? t('hlStatusWithheld', 'Withheld')
                        : status === 'OVERRIDE'
                        ? t('hlStatusOverride', 'Cleared Override')
                        : t('hlStatusEligible', 'Eligible')}
                    </span>
                  </span>

                  {card.verificationToken && (
                    <span
                      className="text-[10px] theme-text-secondary font-mono px-2 py-0.5 rounded-full theme-bg-app"
                      title={t('hlVerifyToken', 'QR Token')}
                    >
                      {card.verificationToken}
                    </span>
                  )}
                </div>

                {/* Reasons if withheld or overridden */}
                {eligibility && eligibility.reasons.length > 0 && (
                  <div className="flex items-center flex-wrap gap-1.5 mb-3">
                    {eligibility.reasons.map((r) => (
                      <span
                        key={r}
                        className="px-2 py-0.5 rounded-md text-[10px] font-semibold theme-bg-app theme-text-secondary"
                      >
                        {getReasonLabel(r)}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        onToggleOverride(card.id);
                        showToast(
                          t('hlOverrideUpdated', 'Eligibility override updated for candidate.'),
                          'success'
                        );
                      }}
                      className="ms-auto text-[10px] font-bold theme-accent hover:underline cursor-pointer border-0 bg-transparent"
                    >
                      {status === 'OVERRIDE'
                        ? t('hlRevokeOverride', 'Revoke Override')
                        : t('hlClearOverride', 'Approve Override')}
                    </button>
                  </div>
                )}

                {/* Summary grid */}
                <div className="grid grid-cols-2 gap-2 text-xs py-2.5 px-3 theme-bg-app rounded-2xl mb-3 border-0">
                  <div className="min-w-0">
                    <span className="theme-text-secondary block text-[10px]">
                      {t('hlClassScope', 'Class Scope')}
                    </span>
                    <span className="font-semibold theme-text-primary truncate block">
                      {card.className} {card.sectionName ? `(${card.sectionName})` : ''}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="theme-text-secondary block text-[10px]">
                      {t('hlHallRoom', 'Hall / Room')}
                    </span>
                    <span className="font-semibold theme-text-primary truncate block">
                      {card.roomNumber || 'Room 101'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="theme-text-secondary block text-[10px]">
                      {t('hlSubjects', 'Subjects')}
                    </span>
                    <span className="font-semibold theme-text-primary truncate block">
                      {t('hlScheduledCount', '{count} Scheduled', {
                        count: formatNumber(card.routine.length),
                      })}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="theme-text-secondary block text-[10px]">
                      {t('hlSession', 'Session')}
                    </span>
                    <span className="font-semibold theme-text-primary truncate block">
                      {card.sessionYear}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <CustomButton
                    variant="ghost"
                    size="xs"
                    icon={EyeIcon}
                    onClick={() => setPreviewCard(card)}
                    className="border-0 ring-0 theme-accent"
                  >
                    {t('hlQuickPreview', 'Quick Preview')}
                  </CustomButton>

                  <CustomButton
                    variant="app"
                    size="xs"
                    icon={PrinterIcon}
                    onClick={() => handleOpenPrint(card)}
                    className="border-0 ring-0"
                  >
                    {t('hlPrintCard', 'Print Card')}
                  </CustomButton>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Bulk / Single Print Modal */}
      {isPrintModalOpen && (
        <AdmitCardPrintModal
          isOpen={isPrintModalOpen}
          onClose={() => {
            setIsPrintModalOpen(false);
            setSingleCardToPrint(null);
          }}
          cards={printableCards}
          institutionDetails={institutionDetails}
        />
      )}

      {/* 4. Single Card Preview Modal */}
      <Modal
        isOpen={Boolean(previewCard)}
        onClose={() => setPreviewCard(null)}
        title={
          previewCard
            ? `${t('hlAdmitCardPreview', 'Admit Card Preview')} — ${previewCard.name}`
            : t('hlAdmitCardPreview', 'Admit Card Preview')
        }
        size="2xl"
        footer={
          previewCard ? (
            <div className="flex items-center justify-end gap-3 w-full">
              <CustomButton
                variant="app"
                size="sm"
                onClick={() => setPreviewCard(null)}
                className="border-0 ring-0"
              >
                {t('hlClose', 'Close')}
              </CustomButton>
              <CustomButton
                variant="primary"
                size="sm"
                onClick={() => {
                  const target = previewCard;
                  setPreviewCard(null);
                  handleOpenPrint(target);
                }}
                icon={PrinterIcon}
                className="border-0 ring-0"
              >
                {t('hlPrintThisCard', 'Print This Card')}
              </CustomButton>
            </div>
          ) : null
        }
      >
        {previewCard && (
          <div className="p-2 sm:p-4 theme-bg-app rounded-2xl flex justify-center">
            <AdmitCardCanvas
              card={previewCard}
              institutionName={institutionDetails.name}
              institutionLogo={institutionDetails.logo}
              institutionAddress={institutionDetails.address}
              showSignature={true}
              showQrCode={true}
              className="w-full max-w-xl shadow-lg"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
