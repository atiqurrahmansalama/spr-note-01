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
  BuildingIcon,
  EyeIcon,
  AlertCircleIcon,
} from '../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../locales';
import type {
  DeskSlipItem,
  RoomCapacitySummary,
  SeatAllocationStrategy,
} from '../types';
import DeskSlipCard from './DeskSlipCard';
import DeskSlipsPrintModal from './DeskSlipsPrintModal';

export interface DeskSlipsGeneratorViewProps {
  exams: any[];
  classes: any[];
  sections: any[];
  availableRooms: string[];
  selectedExamId: string;
  setSelectedExamId: (id: string) => void;
  selectedClassId: string;
  setSelectedClassId: (id: string) => void;
  selectedSectionId: string;
  setSelectedSectionId: (id: string) => void;
  selectedRoomName: string;
  setSelectedRoomName: (room: string) => void;
  allocationStrategy: SeatAllocationStrategy;
  setAllocationStrategy: (strategy: SeatAllocationStrategy) => void;
  seatsPerBench: 1 | 2 | 3;
  setSeatsPerBench: (count: 1 | 2 | 3) => void;
  roomSummaries: RoomCapacitySummary[];
  overflowCount: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  deskSlipsList: DeskSlipItem[];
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
 * Smart Seat Plan & Desk Slips Center (Phase 2 Enterprise)
 * Borderless soft-surface UI, Anti-Cheating Seat Allocation Strategy,
 * Bench Density Control, and live Room Capacity Occupancy Bars.
 */
export default function DeskSlipsGeneratorView({
  exams,
  classes,
  sections,
  availableRooms,
  selectedExamId,
  setSelectedExamId,
  selectedClassId,
  setSelectedClassId,
  selectedSectionId,
  setSelectedSectionId,
  selectedRoomName,
  setSelectedRoomName,
  allocationStrategy,
  setAllocationStrategy,
  seatsPerBench,
  setSeatsPerBench,
  roomSummaries,
  overflowCount,
  deskSlipsList,
  selectedStudentIds,
  handleToggleSelectStudent,
  handleSelectAll,
  institutionDetails,
}: DeskSlipsGeneratorViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const [searchParams] = useSearchParams();
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('print') === 'desk_slips';
    }
    return false;
  });
  const [previewSlip, setPreviewSlip] = useState<DeskSlipItem | null>(null);

  useEffect(() => {
    if (searchParams.get('print') === 'desk_slips') {
      setIsPrintModalOpen(true);
    }
  }, [searchParams]);

  const printableSlips = useMemo(() => {
    if (selectedStudentIds.size === 0) return deskSlipsList;
    return deskSlipsList.filter((s) => selectedStudentIds.has(s.studentId));
  }, [deskSlipsList, selectedStudentIds]);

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

  const roomOptions = useMemo(
    () => [
      { value: 'ALL', label: t('hlAllRooms', 'All Examination Halls') },
      ...availableRooms.map((r) => ({ value: r, label: r })),
    ],
    [availableRooms, t]
  );

  const strategyOptions = useMemo(
    () => [
      {
        value: 'INTERLEAVED',
        label: t('hlStrategyInterleaved', 'Interleaved (Anti-Cheating)'),
      },
      { value: 'SEQUENTIAL', label: t('hlStrategySequential', 'Sequential by Roll') },
      { value: 'SHUFFLED', label: t('hlStrategyShuffled', 'Seeded Random Shuffle') },
    ],
    [t]
  );

  const benchOptions = useMemo(
    () => [
      { value: '1', label: t('hlSeatSingle', '1 / Bench') },
      { value: '2', label: t('hlSeatDouble', '2 / Bench') },
      { value: '3', label: t('hlSeatTriple', '3 / Bench') },
    ],
    [t]
  );

  const hasActiveFilters =
    selectedClassId !== 'ALL' || selectedSectionId !== 'ALL' || selectedRoomName !== 'ALL';

  return (
    <div className="@container space-y-4 sm:space-y-5">
      {/* 1. Searchbar-Free Borderless FilterBox with Smart Allocation Controls */}
      <FilterBox
        collapsible={true}
        defaultExpanded={true}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSelectedClassId('ALL');
          setSelectedSectionId('ALL');
          setSelectedRoomName('ALL');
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
              label={t('hlRoomScope', 'Hall / Room')}
              value={selectedRoomName}
              options={roomOptions}
              onChange={(val: any) => setSelectedRoomName(String(val))}
            />
          </div>
        }
        secondaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3 items-end">
            <CustomSelect
              label={t('hlAllocationStrategy', 'Allocation Strategy')}
              value={allocationStrategy}
              options={strategyOptions}
              onChange={(val: any) => setAllocationStrategy(val as SeatAllocationStrategy)}
            />
            <CustomSelect
              label={t('hlSeatsPerBench', 'Seats per Bench')}
              value={String(seatsPerBench)}
              options={benchOptions}
              onChange={(val: any) => setSeatsPerBench(Number(val) as 1 | 2 | 3)}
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
                {selectedStudentIds.size === deskSlipsList.length && deskSlipsList.length > 0
                  ? t('hlDeselectAll', 'Deselect All')
                  : t('hlSelectAllDesks', 'Select All Desks')}
              </CustomButton>
              <span className="text-xs theme-text-secondary">
                {t('hlSelectedSummary', 'Selected: {selected} of {total}', {
                  selected: formatNumber(selectedStudentIds.size),
                  total: formatNumber(deskSlipsList.length),
                })}
              </span>
            </div>

            <CustomButton
              variant="primary"
              size="sm"
              onClick={() => setIsPrintModalOpen(true)}
              disabled={deskSlipsList.length === 0}
              icon={PrinterIcon}
              className="border-0 ring-0 shadow-xs"
            >
              {selectedStudentIds.size > 0
                ? t('hlPrintSelectedSlips', 'Print Selected Slips ({count})', {
                    count: formatNumber(selectedStudentIds.size),
                  })
                : t('hlPrintAllSlips', 'Print All Slips ({count})', {
                    count: formatNumber(deskSlipsList.length),
                  })}
            </CustomButton>
          </div>
        }
      />

      {/* 2. Live Room Capacity & Occupancy Summary Strip */}
      {roomSummaries.length > 0 && (
        <div className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('hlRoomOccupancy', 'Room Capacity & Occupancy')}
            </h3>
            {overflowCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t(
                    'hlOverflowWarning',
                    '{count} candidate(s) exceed selected hall capacity. Add or widen room selection.',
                    { count: formatNumber(overflowCount) }
                  )}
                </span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[880px]:grid-cols-3 @[1180px]:grid-cols-5 gap-2.5">
            {roomSummaries.map((room) => (
              <div
                key={room.roomName}
                className="p-3 rounded-2xl theme-bg-app border-0 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold theme-text-primary truncate">
                    {room.roomName}
                  </span>
                  <span className="text-[10px] font-bold theme-accent shrink-0">
                    {formatNumber(room.occupancyPercent)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      room.occupancyPercent >= 100
                        ? 'bg-amber-500'
                        : 'theme-bg-accent'
                    }`}
                    style={{ width: `${room.occupancyPercent}%` }}
                  />
                </div>
                <span className="text-[10px] theme-text-secondary block">
                  {t('hlAssignedOfCap', '{assigned} / {capacity} seats', {
                    assigned: formatNumber(room.assigned),
                    capacity: formatNumber(room.capacity),
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Desk Slips Grid */}
      {deskSlipsList.length === 0 ? (
        <div className="text-center py-14 px-4 theme-bg-surface border-0 rounded-3xl shadow-xs">
          <BuildingIcon className="w-12 h-12 mx-auto theme-text-secondary opacity-40 mb-3" />
          <h3 className="text-base font-semibold theme-text-primary">
            {t('hlNoSlipsTitle', 'No Desk Slips Available')}
          </h3>
          <p className="text-sm theme-text-secondary mt-1">
            {t(
              'hlNoSlipsDesc',
              'Adjust your room, class, or section filters to generate seat plans.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[880px]:grid-cols-3 @[1180px]:grid-cols-4 gap-4">
          {deskSlipsList.map((slip) => {
            const isSelected = selectedStudentIds.has(slip.studentId);

            return (
              <div
                key={slip.id}
                className={`relative group rounded-3xl p-3.5 border-0 ring-0 transition-all duration-200 shadow-xs ${
                  isSelected
                    ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
                    : 'theme-bg-surface hover:shadow-md'
                }`}
              >
                <div className="flex items-center justify-between pb-2 mb-2">
                  <div className="flex items-center gap-2">
                    <CustomCheckbox
                      checked={isSelected}
                      onChange={() => handleToggleSelectStudent(slip.studentId)}
                      label={
                        <span className="text-xs font-semibold theme-text-secondary">
                          {t('hlSelectSlip', 'Select Slip')}
                        </span>
                      }
                    />
                  </div>

                  <CustomButton
                    variant="ghost"
                    size="xs"
                    icon={EyeIcon}
                    onClick={() => setPreviewSlip(slip)}
                    className="border-0 ring-0 theme-accent"
                  >
                    {t('hlPreview', 'Preview')}
                  </CustomButton>
                </div>

                <DeskSlipCard
                  slip={slip}
                  institutionName={institutionDetails.name}
                  showDottedBorder={true}
                  className="w-full shadow-2xs"
                />
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Desk Slips Print Modal */}
      {isPrintModalOpen && (
        <DeskSlipsPrintModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          slips={printableSlips}
          institutionName={institutionDetails.name}
        />
      )}

      {/* 5. Single Slip Preview Modal */}
      <Modal
        isOpen={Boolean(previewSlip)}
        onClose={() => setPreviewSlip(null)}
        title={
          previewSlip
            ? `${t('hlDeskSlipPreview', 'Desk Slip Preview')} — ${t('hlRoll', 'Roll')} ${formatNumber(previewSlip.rollNumber)}`
            : t('hlDeskSlipPreview', 'Desk Slip Preview')
        }
        size="md"
      >
        {previewSlip && (
          <div className="p-4 theme-bg-app rounded-2xl flex justify-center">
            <DeskSlipCard
              slip={previewSlip}
              institutionName={institutionDetails.name}
              showDottedBorder={true}
              className="w-full shadow-md"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
