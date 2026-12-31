import React, { useMemo, useState } from 'react';
import CustomButton from '../../../../components/ui/CustomButton';
import CustomSelect from '../../../../components/ui/CustomSelect';
import CustomInput from '../../../../components/ui/custom-input';
import FilterBox, { FILTER_GRID_4COL_CLASS } from '../../../../components/ui/FilterBox';
import Modal from '../../../../components/ui/Modal';
import DeleteImpactModal from '../../../../components/common/DeleteImpactModal';
import {
  CalendarIcon,
  PlusIcon,
  PrinterIcon,
  RefreshIcon,
  SparklesIcon,
  Squares2X2Icon,
  UserCheckIcon,
  UsersIcon,
} from '../../../../components/ui/Icons';
import { useRightSidebar, useDrawerRegistration } from '../../../../context/RightSidebarContext';
import { useExamSchedulesTranslation } from '../../locales';
import { formatShortDateLabel } from '../utils/examScheduleUtils';
import RoutineLockBanner from '../subject-routine/components/RoutineLockBanner';
import useInvigilationState from './hooks/useInvigilationState';
import {
  AutoRosterModal,
  InvigilationAssignmentDrawer,
  InvigilationPrintModal,
  ShiftHallGridView,
  SubstituteOpsView,
  TeacherLoadMatrixView,
} from './components';
import {
  InvigilationAssignment,
  InvigilationScheduleViewProps,
  InvigilationViewMode,
} from './types';

/**
 * InvigilationScheduleView (TypeScript Enterprise Overhaul)
 * Unifies:
 * - Lifecycle Lock Guard (shared with Tab 2)
 * - Live KPI Strip (Total Halls, Assigned, Unassigned, Conflicts, Reserve Pool)
 * - 3 Views: Shift & Halls Grid / Teacher Load Matrix / Substitute & Attendance Ops
 * - Anti-Bias Fair Auto-Roster Generator
 * - Room-based Multi-Invigilator Right Sidebar Drawer
 * - Printable Notice Board Chart & Individual Teacher Duty Slips
 */
export default function InvigilationScheduleView({
  initialExamId = null,
}: InvigilationScheduleViewProps) {
  const { t } = useExamSchedulesTranslation();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const state = useInvigilationState(initialExamId);

  const [viewMode, setViewMode] = useState<InvigilationViewMode>('halls');
  const [filterDate, setFilterDate] = useState('ALL');
  const [filterTeacherId, setFilterTeacherId] = useState('ALL');
  const [isAutoModalOpen, setIsAutoModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<InvigilationAssignment | null>(null);

  // Quick Replace Modal state
  const [replaceTarget, setReplaceTarget] = useState<InvigilationAssignment | null>(null);
  const [replaceTeacherId, setReplaceTeacherId] = useState('');
  const [replaceReason, setReplaceReason] = useState('');

  // Right Sidebar Drawer Registration for room-based hall duty assignment
  useDrawerRegistration(
    'invigilation_assignment',
    (params: URLSearchParams) => {
      const id = params.get('id');
      const found = id
        ? state.assignments.find((a) => String(a.id) === String(id)) || null
        : null;

      return {
        title: found
          ? t('invigDrawerEditTitle', 'Manage Hall Duty Assignment')
          : t('invigDrawerAddTitle', 'Add Hall Duty Assignment'),
        subtitle: found ? `${found.roomNo} · ${found.examDate}` : undefined,
        category: t('examFormCategory', 'Examination & Results'),
        size: 'lg',
        width: 'lg',
        content: (
          <InvigilationAssignmentDrawer
            key={`invig-drawer-${found?.id || 'new'}-${state.selectedExamId}`}
            assignment={found}
            examId={state.selectedExamId}
            examShifts={state.examShifts}
            teacherPool={state.teacherPool}
            existingAssignments={state.assignments}
            onSave={(item) => {
              state.upsertAssignment(item);
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [state.assignments, state.selectedExamId, state.examShifts, state.teacherPool, closeDrawer, t]
  );

  const dateFilterOptions = useMemo(() => {
    const dates = Array.from(new Set(state.assignments.map((a) => a.examDate))).sort();
    return [
      { value: 'ALL', label: t('allExamDates', 'All Exam Dates') },
      ...dates.map((d) => ({ value: d, label: `${formatShortDateLabel(d)} (${d})` })),
    ];
  }, [state.assignments, t]);

  const teacherFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: t('allInvigilators', 'All Invigilators') },
      ...state.teacherPool.map((tr) => ({ value: tr.id, label: tr.name })),
    ],
    [state.teacherPool, t]
  );

  const filteredAssignments = useMemo(() => {
    return state.assignments.filter((a) => {
      if (filterDate !== 'ALL' && a.examDate !== filterDate) return false;
      if (filterTeacherId !== 'ALL') {
        const matchesLead = String(a.leadInvigilatorId) === String(filterTeacherId);
        const matchesCo = a.coInvigilators?.some(
          (c) => String(c.teacherId) === String(filterTeacherId)
        );
        if (!matchesLead && !matchesCo) return false;
      }
      return true;
    });
  }, [state.assignments, filterDate, filterTeacherId]);

  const activeExamTitle = useMemo(() => {
    const found = state.examOptions.find((e) => e.value === state.selectedExamId);
    return found?.label || 'Examination';
  }, [state.examOptions, state.selectedExamId]);

  const replacementOptions = useMemo(() => {
    if (!replaceTarget) return [];
    const reserveIds = new Set(state.reservePool.map((r) => r.teacherId));
    const ordered = [
      ...state.reservePool.map((r) => ({
        value: r.teacherId,
        label: `${r.teacherName} (${t('invigKpiReserve', 'Reserve Pool')})`,
      })),
      ...state.teacherPool
        .filter((tr) => !reserveIds.has(tr.id))
        .map((tr) => ({ value: tr.id, label: tr.name })),
    ];
    return ordered.filter((opt) => opt.value !== replaceTarget.leadInvigilatorId);
  }, [replaceTarget, state.reservePool, state.teacherPool, t]);

  const handleConfirmReplace = () => {
    if (!replaceTarget || !replaceTeacherId) return;
    const found = state.teacherPool.find((tr) => tr.id === replaceTeacherId);
    if (!found) return;
    state.swapInvigilator(replaceTarget.id, found.id, found.name, replaceReason.trim());
    setReplaceTarget(null);
    setReplaceTeacherId('');
    setReplaceReason('');
  };

  const hasActiveFilters = Boolean(filterDate !== 'ALL' || filterTeacherId !== 'ALL');
  const activeFilterCount = [filterDate !== 'ALL', filterTeacherId !== 'ALL'].filter(Boolean).length;

  const handleResetFilters = () => {
    setFilterDate('ALL');
    setFilterTeacherId('ALL');
  };

  return (
    <div className="@container space-y-4 text-start animate-fade-in">
      {/* 1. Shared Lifecycle Lock Guard */}
      <RoutineLockBanner
        lockState={state.lockState}
        overrideUnlocked={state.overrideUnlocked}
        onToggleOverride={() => state.setOverrideUnlocked((prev) => !prev)}
      />

      {/* 2. Unified Reusable FilterBox (matches Exam Details & Subject Routine) */}
      <FilterBox
        inlineActions={false}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        resetLabel={t('reset', 'Reset')}
        primaryRow={
          <div className={FILTER_GRID_4COL_CLASS}>
            <div className="@[760px]:col-span-2">
              <CustomSelect
                label={t('activeExamSession', 'Active Examination Session')}
                options={state.examOptions}
                value={state.selectedExamId}
                onChange={(val: string) => {
                  state.setSelectedExamId(val || '');
                  setFilterDate('ALL');
                  setFilterTeacherId('ALL');
                }}
                size="md"
              />
            </div>
            <CustomSelect
              label={t('examDate', 'Exam Date')}
              options={dateFilterOptions}
              value={filterDate}
              onChange={(val: string) => setFilterDate(val || 'ALL')}
              icon={CalendarIcon}
              size="md"
            />
            <CustomSelect
              label={t('invigilator', 'Invigilator')}
              options={teacherFilterOptions}
              value={filterTeacherId}
              onChange={(val: string) => setFilterTeacherId(val || 'ALL')}
              icon={UserCheckIcon}
              size="md"
            />
          </div>
        }
        footerActions={
          <div className="flex flex-wrap items-center justify-between gap-2.5 w-full">
            {/* 3-Mode Switcher */}
            <div className="inline-flex items-center p-0.5 rounded-xl theme-bg-app border-0 gap-0.5">
              {(
                [
                  { id: 'halls', label: t('invigViewHalls', 'Shift & Halls'), icon: Squares2X2Icon },
                  { id: 'load', label: t('invigViewLoad', 'Teacher Load'), icon: UsersIcon },
                  { id: 'ops', label: t('invigViewOps', 'Substitute Ops'), icon: RefreshIcon },
                ] as Array<{ id: InvigilationViewMode; label: string; icon: any }>
              ).map((mode) => {
                const Icon = mode.icon;
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border-0 transition-all cursor-pointer ${
                      active
                        ? 'theme-bg-surface theme-accent shadow-2xs'
                        : 'bg-transparent theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Action Toolbar */}
            <div className="flex items-center gap-2 flex-wrap">
              {!state.isEditingLocked && (
                <>
                  <CustomButton
                    type="button"
                    variant="app"
                    size="sm"
                    icon={SparklesIcon}
                    onClick={() => setIsAutoModalOpen(true)}
                  >
                    {t('invigAutoRosterBtn', 'Auto-Assign Roster')}
                  </CustomButton>
                  <CustomButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={PlusIcon}
                    onClick={() => openDrawer('invigilation_assignment', {})}
                  >
                    {t('invigAddHallBtn', 'Add Hall Duty')}
                  </CustomButton>
                </>
              )}
              <CustomButton
                type="button"
                variant="app"
                size="sm"
                icon={PrinterIcon}
                onClick={() => setIsPrintModalOpen(true)}
              >
                {t('invigPrintSlipsBtn', 'Print Duty Slips')}
              </CustomButton>
            </div>
          </div>
        }
      />

      {/* 4. Active Workspace View */}
      {viewMode === 'halls' && (
        <ShiftHallGridView
          assignments={filteredAssignments}
          conflictMap={state.conflictMap}
          disabled={state.isEditingLocked}
          onEdit={(hall) => openDrawer('invigilation_assignment', { id: hall.id })}
          onDelete={(hall) => setItemToDelete(hall)}
          onQuickReplace={(hall) => {
            setReplaceTarget(hall);
            setReplaceTeacherId(state.reservePool[0]?.teacherId || '');
          }}
        />
      )}

      {viewMode === 'load' && (
        <TeacherLoadMatrixView
          assignments={state.assignments}
          summaries={state.loadAnalytics.summaries}
          fairnessScorePct={state.loadAnalytics.fairnessScorePct}
        />
      )}

      {viewMode === 'ops' && (
        <SubstituteOpsView
          assignments={filteredAssignments}
          reservePool={state.reservePool}
          teacherPool={state.teacherPool}
          disabled={state.isEditingLocked}
          onUpdateStatus={state.updateDutyStatus}
          onSaveReservePool={state.saveReserveList}
          onOpenReplace={(hall) => {
            setReplaceTarget(hall);
            setReplaceTeacherId(state.reservePool[0]?.teacherId || '');
          }}
        />
      )}

      {/* 5. Auto-Roster Generator Modal */}
      <AutoRosterModal
        isOpen={isAutoModalOpen}
        onClose={() => setIsAutoModalOpen(false)}
        onGenerate={state.runAutoRoster}
      />

      {/* 6. Printable Notice Board & Duty Slips Modal */}
      <InvigilationPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        examTitle={activeExamTitle}
        assignments={state.assignments}
        reservePool={state.reservePool}
      />

      {/* 7. Quick Replace Absent Invigilator Modal */}
      <Modal
        isOpen={Boolean(replaceTarget)}
        onClose={() => {
          setReplaceTarget(null);
          setReplaceTeacherId('');
          setReplaceReason('');
        }}
        title={t('invigReplaceModalTitle', 'Replace Absent Invigilator')}
        subtitle={
          replaceTarget
            ? `${replaceTarget.roomNo} · ${replaceTarget.examDate} (${replaceTarget.leadInvigilatorName})`
            : undefined
        }
        icon={RefreshIcon}
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <CustomButton
              type="button"
              variant="card"
              size="sm"
              onClick={() => setReplaceTarget(null)}
            >
              {t('examFormCancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              disabled={!replaceTeacherId}
              onClick={handleConfirmReplace}
            >
              {t('invigReplaceConfirm', 'Confirm Swap')}
            </CustomButton>
          </div>
        }
      >
        <div className="space-y-3 text-start">
          {state.reservePool.length === 0 && (
            <div className="p-2.5 rounded-xl theme-bg-app text-[11px] theme-text-secondary">
              {t(
                'invigReplaceEmptyReserve',
                'Add reserve teachers first or pick from all teachers below.'
              )}
            </div>
          )}
          <CustomSelect
            label={t('invigReplaceSelectReserve', 'Select Replacement Teacher')}
            options={replacementOptions}
            value={replaceTeacherId}
            onChange={(val: string) => setReplaceTeacherId(val || '')}
            placeholder={t('invigUnassignedOption', 'Select teacher...')}
          />
          <CustomInput
            label={t('invigReplaceReason', 'Reason / Note')}
            value={replaceReason}
            onChange={(val: string) => setReplaceReason(val)}
            placeholder={t('invigDrawerNotesPlaceholder', 'Optional reporting time or room instructions...')}
          />
        </div>
      </Modal>

      {/* 8. Delete Assignment Confirmation Modal */}
      <DeleteImpactModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={() => {
          if (itemToDelete) {
            state.deleteAssignment(itemToDelete.id);
          }
          setItemToDelete(null);
        }}
        title={t('invigDeleteConfirmTitle', 'Remove Hall Duty Assignment?')}
        entityName={itemToDelete ? `${itemToDelete.roomNo} (${itemToDelete.examDate})` : ''}
        entityType={t('tabInvigilation', 'Invigilation Schedule')}
        requireAck={false}
        requireNameMatch={false}
        confirmButtonText={t('routineBulkDelete', 'Delete')}
        warningMessage={t(
          'invigDeleteConfirmWarning',
          'Removing this assignment will clear the assigned invigilators for this hall slot.'
        )}
      />
    </div>
  );
}
