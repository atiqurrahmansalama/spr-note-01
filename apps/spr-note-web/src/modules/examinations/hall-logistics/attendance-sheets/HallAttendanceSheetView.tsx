import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CustomButton,
  CustomSelect,
  CustomInput,
  FilterBox,
} from '../../../../components/ui';
import ReusableCalendar from '../../../../components/common/ReusableCalendar';
import { PrinterIcon } from '../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../locales';
import type { HallAttendanceSheetData } from '../types';
import HallAttendanceSheetCanvas from './HallAttendanceSheetCanvas';
import HallAttendancePrintModal from './HallAttendancePrintModal';

export interface HallAttendanceSheetViewProps {
  exams: any[];
  classes: any[];
  sections: any[];
  examSubjects?: any[];
  availableRooms: string[];
  selectedExamId: string;
  setSelectedExamId: (id: string) => void;
  selectedClassId: string;
  setSelectedClassId: (id: string) => void;
  selectedSectionId: string;
  setSelectedSectionId: (id: string) => void;
  selectedRoomName: string;
  setSelectedRoomName: (room: string) => void;
  selectedSubjectId: string;
  setSelectedSubjectId: (sub: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  hallAttendanceData: HallAttendanceSheetData;
}

/**
 * Examination Hall Attendance & Script Tracking View (Phase 2 Enterprise)
 * Borderless soft-surface FilterBox and responsive preview canvas.
 */
export default function HallAttendanceSheetView({
  exams,
  classes,
  examSubjects = [],
  availableRooms,
  selectedExamId,
  setSelectedExamId,
  selectedClassId,
  setSelectedClassId,
  selectedRoomName,
  setSelectedRoomName,
  selectedSubjectId,
  setSelectedSubjectId,
  hallAttendanceData,
}: HallAttendanceSheetViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const [searchParams] = useSearchParams();
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('print') === 'hall_attendance';
    }
    return false;
  });
  const [invigilatorName, setInvigilatorName] = useState('Dr. Maulana Abdul Karim');
  const [examDate, setExamDate] = useState(hallAttendanceData.examDate || '2026-10-10');
  const [timeSlot, setTimeSlot] = useState('09:00 AM - 12:00 PM');

  useEffect(() => {
    if (searchParams.get('print') === 'hall_attendance') {
      setIsPrintModalOpen(true);
    }
  }, [searchParams]);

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

  const roomOptions = useMemo(
    () => [
      { value: 'ALL', label: t('hlAllRooms', 'All Examination Halls') },
      ...availableRooms.map((r) => ({ value: r, label: r })),
    ],
    [availableRooms, t]
  );

  const subjectOptions = useMemo(
    () => [
      { value: 'ALL', label: t('hlAllSubjects', 'All Subjects (Composite)') },
      ...(examSubjects && examSubjects.length > 0
        ? examSubjects.map((s: any) => ({
            value: s.name || s.subject_name || `Subject ${s.id}`,
            label: `${s.name || s.subject_name}${s.code ? ` (${s.code})` : ''}`,
          }))
        : [
            { value: 'Quran & Tajweed (ISL-101)', label: 'Quran & Tajweed (ISL-101)' },
            { value: 'Hadith & Usul al-Hadith (ISL-102)', label: 'Hadith & Usul al-Hadith (ISL-102)' },
            { value: 'Arabic Language (ARB-201)', label: 'Arabic Language (ARB-201)' },
            { value: 'Islamic Jurisprudence (ISL-202)', label: 'Islamic Jurisprudence (ISL-202)' },
          ]),
    ],
    [examSubjects, t]
  );

  const enrichedSheetData: HallAttendanceSheetData = useMemo(() => {
    return {
      ...hallAttendanceData,
      invigilatorName,
      examDate,
      startTime: timeSlot.split('-')[0]?.trim() || '09:00 AM',
      endTime: timeSlot.split('-')[1]?.trim() || '12:00 PM',
    };
  }, [hallAttendanceData, invigilatorName, examDate, timeSlot]);

  const hasActiveFilters =
    selectedClassId !== 'ALL' || selectedRoomName !== 'ALL' || selectedSubjectId !== 'ALL';

  return (
    <div className="@container space-y-4 sm:space-y-5">
      {/* 1. Searchbar-Free Borderless FilterBox */}
      <FilterBox
        collapsible={true}
        defaultExpanded={true}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSelectedClassId('ALL');
          setSelectedRoomName('ALL');
          setSelectedSubjectId('ALL');
        }}
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-4 gap-3 items-end">
            <CustomSelect
              label={t('hlExamScope', 'Examination')}
              value={selectedExamId}
              options={examOptions}
              onChange={(val: any) => setSelectedExamId(String(val))}
            />
            <CustomSelect
              label={t('hlSubjectPaper', 'Subject & Paper')}
              value={selectedSubjectId}
              options={subjectOptions}
              onChange={(val: any) => setSelectedSubjectId(String(val))}
            />
            <CustomSelect
              label={t('hlClassScope', 'Class Scope')}
              value={selectedClassId}
              options={classOptions}
              onChange={(val: any) => setSelectedClassId(String(val))}
            />
            <CustomSelect
              label={t('hlRoomScope', 'Hall / Room')}
              value={selectedRoomName}
              options={roomOptions}
              onChange={(val: any) => setSelectedRoomName(String(val))}
            />
          </div>
        }
        secondaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-3 items-end">
            <CustomInput
              label={t('hlInvigilatorName', 'Assigned Invigilator Name')}
              value={invigilatorName}
              onChange={(val: any) => setInvigilatorName(typeof val === 'string' ? val : val?.target?.value ?? '')}
              placeholder="e.g. Dr. Maulana Abdul Karim"
            />
            <ReusableCalendar
              label={t('examDate', 'Exam Date')}
              selectedDate={examDate}
              onSelectDate={setExamDate}
            />
            <CustomInput
              label={t('hlTimeSlot', 'Time Slot')}
              value={timeSlot}
              onChange={(val: any) => setTimeSlot(typeof val === 'string' ? val : val?.target?.value ?? '')}
              placeholder="09:00 AM - 12:00 PM"
            />
          </div>
        }
        footerActions={
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-2 text-xs theme-text-secondary">
              <span>{t('hlTotalInSheet', 'Total Examinees in Sheet')}:</span>
              <strong className="theme-text-primary text-sm">
                {formatNumber(enrichedSheetData.students.length)}
              </strong>
            </div>

            <CustomButton
              variant="primary"
              size="sm"
              onClick={() => setIsPrintModalOpen(true)}
              disabled={enrichedSheetData.students.length === 0}
              icon={PrinterIcon}
              className="border-0 ring-0 shadow-xs"
            >
              {t('hlPrintSheet', 'Print Hall Attendance Sheet')}
            </CustomButton>
          </div>
        }
      />

      {/* 2. Live Preview Surface (Borderless Soft Surface) */}
      <div className="p-4 @[640px]:p-6 theme-bg-surface rounded-3xl border-0 overflow-x-auto shadow-xs">
        <div className="max-w-[1020px] mx-auto">
          <HallAttendanceSheetCanvas
            sheetData={enrichedSheetData}
            className="w-full shadow-md"
          />
        </div>
      </div>

      {/* 3. Print Modal */}
      {isPrintModalOpen && (
        <HallAttendancePrintModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          sheetData={enrichedSheetData}
        />
      )}
    </div>
  );
}
