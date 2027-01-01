import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useSubjectMatrixState from './hooks/useSubjectMatrixState';
import SubjectMatrixHeader from './components/SubjectMatrixHeader';
import SubjectMatrixTable from './components/SubjectMatrixTable';
import RoutineLockBanner from './components/RoutineLockBanner';
import UnscheduledSubjectsTray, { UnscheduledBookItem } from './components/UnscheduledSubjectsTray';
import RoutineBulkEditBar from './components/RoutineBulkEditBar';
import RoutineTimelineView from './components/RoutineTimelineView';
import SubjectRoutineDrawerForm from './SubjectRoutineDrawerForm';
import SubjectRoutineStudioView from './SubjectRoutineStudioView';
import CustomButton from '../../../../components/ui/CustomButton';
import { BookOpenIcon } from '../../../../components/ui/Icons';
import { UniversalAutoPopulateDrawer } from '../../../../components/ui/auto-populate';
import DeleteImpactModal from '../../../../components/common/DeleteImpactModal';
import { useRightSidebar, useDrawerRegistration } from '../../../../context/RightSidebarContext';
import { useToast } from '../../../../context/ToastContext';
import { examStore } from '@/stores/examStore';
import { getSavedTemplatesForScope } from '../../../../components/print/scopeTemplateStore';
import { SUBJECT_ROUTINE_SCOPE_ID, buildSubjectRoutineReportData } from './subjectRoutineDocLabKeys';
import SubjectRoutinePrintModal from './SubjectRoutinePrintModal';
import {
  detectSharedRoutineConflicts,
  getExamScheduleLockState,
} from '../utils/scheduleConflictEngine';
import { useExamSchedulesTranslation } from '../../locales';
import { SubjectRoutineItem, SubjectRoutineMatrixViewProps } from './types';

/**
 * SubjectRoutineMatrixView
 * Enterprise-grade Subject Routine Matrix workspace.
 * Manages class exam dates, shifts, invigilators, and mark breakdown distributions.
 * Seamlessly toggles between Tabular Matrix View and 2D Routine Studio generator.
 */
export default function SubjectRoutineMatrixView({
  initialExamId = null,
  initialViewMode = 'table',
  onNavigateToExamSessions = null,
  onNavigateToInvigilation = null,
  onPrint = null,
  isPrintOpen = false,
  onClosePrint = undefined,
  actionMenuItems = undefined,
}: SubjectRoutineMatrixViewProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const [viewMode, setViewMode] = useState<string>(initialViewMode || 'table');
  const [overrideUnlocked, setOverrideUnlocked] = useState<boolean>(false);
  const [showUnscheduledTray, setShowUnscheduledTray] = useState<boolean>(false);
  const [prefillRoutineData, setPrefillRoutineData] = useState<Partial<SubjectRoutineItem> | null>(null);

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);

  const matrixState = useSubjectMatrixState({ initialExamId, onNavigateToExamSessions });
  const {
    tenantId,
    selectedExamId,
    setSelectedExamId,
    activeExam,
    examShifts,
    designatedExamDays,
    rows,
    filteredRows,
    participatingClasses,
    allAvailableClasses,
    availableCurriculumBooks,
    periodSlots,
    teachers,
    examOptions,
    searchQuery,
    setSearchQuery,
    filterDepartmentId,
    setFilterDepartmentId,
    filterClassId,
    setFilterClassId,
    filterExamDate,
    setFilterExamDate,
    filterTeacherId,
    setFilterTeacherId,
    dateFilterOptions,
    selectedRowIds,
    setSelectedRowIds,
    loadStoredRows,
    handleUpsertRow,
    handleBulkUpsertRows,
    handleDeleteRow,
    handleDuplicateRow,
    executeBulkDelete,
  } = matrixState;

  // Shared Lifecycle Lock State & Conflict / Readiness Analytics
  const lockState = useMemo(() => getExamScheduleLockState(activeExam), [activeExam]);
  const isEditingLocked = lockState.isLocked && !overrideUnlocked;

  useEffect(() => {
    setOverrideUnlocked(false);
    setShowUnscheduledTray(false);
  }, [selectedExamId]);

  const conflictSummary = useMemo(
    () => detectSharedRoutineConflicts(rows, activeExam),
    [rows, activeExam]
  );

  // Unscheduled curriculum subjects for participating classes
  const unscheduledItems = useMemo<UnscheduledBookItem[]>(() => {
    if (!Array.isArray(availableCurriculumBooks) || availableCurriculumBooks.length === 0) {
      return [];
    }
    const scheduledKeys = new Set<string>();
    rows.forEach((r) => {
      if (r.curriculumBookId) {
        scheduledKeys.add(`${String(r.classId)}___book___${String(r.curriculumBookId)}`);
      }
      if (r.subjectName) {
        scheduledKeys.add(`${String(r.classId)}___subj___${String(r.subjectName).toLowerCase().trim()}`);
      }
    });

    const classMap = new Map<string, any>();
    const scopedClasses =
      participatingClasses && participatingClasses.length > 0
        ? participatingClasses
        : allAvailableClasses;
    (scopedClasses || []).forEach((c: any) => classMap.set(String(c.id), c));

    const result: UnscheduledBookItem[] = [];
    availableCurriculumBooks.forEach((book: any) => {
      const bClassId = String(
        book.classId ||
          book.class_id ||
          (typeof book.class === 'object' ? book.class?.id : book.class) ||
          ''
      ).trim();
      if (!bClassId || !classMap.has(bClassId)) return;
      const cls = classMap.get(bClassId);
      const bookId = String(book.id || '');
      const subjectName = String(book.subject || book.name || book.title || '').trim();
      const isAlreadyScheduled =
        (bookId && scheduledKeys.has(`${bClassId}___book___${bookId}`)) ||
        (subjectName && scheduledKeys.has(`${bClassId}___subj___${subjectName.toLowerCase()}`));
      if (!isAlreadyScheduled) {
        result.push({
          key: `${bClassId}___${bookId || subjectName}`,
          bookId,
          bookName: book.name || book.title || subjectName,
          subjectName,
          subjectCode: book.code || book.subject_code || '',
          classId: bClassId,
          className: cls?.name || cls?.class_name || cls?.label || 'Class',
          departmentId: cls?.departmentId || cls?.department_id || '',
          departmentName: cls?.departmentName || cls?.department_name || '',
          teacherId: book.teacherId || book.teacher_id || '',
          teacherName: book.teacherName || book.teacher_name || book.teacher || '',
          fullMarks: Number(book.fullMarks || book.full_marks || activeExam?.defaultFullMarks || 100),
        });
      }
    });
    return result;
  }, [availableCurriculumBooks, participatingClasses, allAvailableClasses, rows, activeExam]);

  const shiftSelectOptions = useMemo(
    () =>
      (examShifts || []).map((s: any) => ({
        value: String(s.id),
        label: s.name || s.id,
      })),
    [examShifts]
  );

  const handleApplyBulkRoom = (roomNo: string) => {
    if (isEditingLocked || selectedRowIds.size === 0) return;
    const updatedRows = rows
      .filter((r) => selectedRowIds.has(String(r.id)))
      .map((r) => ({ ...r, roomNo }));
    handleBulkUpsertRows(updatedRows);
    setSelectedRowIds(new Set());
    showToast(
      t('routineBulkUpdatedToast', 'Updated {count} routine entries.', {
        count: formatNumber(updatedRows.length, { useGrouping: false }),
      }),
      'success'
    );
  };

  const handleApplyBulkShift = (shiftId: string) => {
    if (isEditingLocked || selectedRowIds.size === 0) return;
    const matchedShift = (examShifts || []).find((s: any) => String(s.id) === String(shiftId));
    if (!matchedShift) return;
    const updatedRows = rows
      .filter((r) => selectedRowIds.has(String(r.id)))
      .map((r) => ({
        ...r,
        shiftId: matchedShift.id,
        shiftName: matchedShift.name,
        startTime: matchedShift.startTime,
        endTime: matchedShift.endTime,
      }));
    handleBulkUpsertRows(updatedRows);
    setSelectedRowIds(new Set());
    showToast(
      t('routineBulkUpdatedToast', 'Updated {count} routine entries.', {
        count: formatNumber(updatedRows.length, { useGrouping: false }),
      }),
      'success'
    );
  };

  const handleScheduleUnscheduledItem = (item: UnscheduledBookItem) => {
    if (isEditingLocked) return;
    setPrefillRoutineData({
      classId: item.classId,
      className: item.className,
      departmentId: item.departmentId,
      departmentName: item.departmentName,
      curriculumBookId: item.bookId,
      curriculumBookName: item.bookName,
      subjectName: item.subjectName,
      subjectCode: item.subjectCode,
      teacherId: item.teacherId,
      teacherName: item.teacherName,
      fullMarks: item.fullMarks,
    });
    openDrawer('subject_routine', { mode: 'add', prefill: item.bookId || '1' });
  };

  // Delete Impact Modal States
  const [rowToDelete, setRowToDelete] = useState<SubjectRoutineItem | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState<boolean>(false);
  const [internalPrintOpen, setInternalPrintOpen] = useState<boolean>(false);

  const isPrintModalOpen = Boolean(isPrintOpen || internalPrintOpen);

  const handleClosePrintModal = () => {
    setInternalPrintOpen(false);
    onClosePrint?.();
  };

  const navigate = useNavigate();

  const handleTriggerPrint = () => {
    const reportDataRecord = buildSubjectRoutineReportData(rows, activeExam, {
      departmentName: filterDepartmentId !== 'ALL' ? (matrixState.departments || []).find((d: any) => String(d.id) === String(filterDepartmentId))?.name : undefined,
      className: filterClassId !== 'ALL' ? (allAvailableClasses || []).find((c: any) => String(c.id) === String(filterClassId))?.name : undefined,
      allAvailableClasses,
      participatingClasses,
      examShifts,
      designatedExamDays,
    });

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(`spr_doclab_scope_data_${SUBJECT_ROUTINE_SCOPE_ID}`, JSON.stringify([reportDataRecord]));
      } catch (e) {
        // ignore
      }
    }

    const saved = getSavedTemplatesForScope(SUBJECT_ROUTINE_SCOPE_ID);
    if (!saved || saved.length === 0) {
      navigate(`/print-studio?scope=${SUBJECT_ROUTINE_SCOPE_ID}&returnUrl=/examinations/routine-matrix`);
      return;
    }
    if (onPrint) {
      onPrint();
    } else {
      setInternalPrintOpen(true);
    }
  };

  // ─── Right Sidebar Drawer Registration for Single Subject Routine Form ────────
  useDrawerRegistration(
    'subject_routine',
    (params: URLSearchParams) => {
      const mode = (params.get('mode') || 'add') as 'add' | 'edit';
      const rowId = params.get('id');
      const foundRow =
        mode === 'edit' && rowId
          ? rows.find((r: SubjectRoutineItem) => String(r.id) === String(rowId)) ||
            (examStore.getExamSubjects(tenantId, selectedExamId) || []).find((r: SubjectRoutineItem) => String(r.id) === String(rowId)) ||
            null
          : prefillRoutineData;

      return {
        title: mode === 'edit' ? 'Edit Routine' : 'Add Routine',
        subtitle:
          mode === 'edit'
            ? `Update routine schedule and marks for ${foundRow?.subjectName || 'Subject'}`
            : `Configure exam routine for ${activeExam?.name || 'Active Session'}`,
        category: 'Routine Matrix',
        size: 'lg',
        width: 'lg',
        content: (
          <SubjectRoutineDrawerForm
            key={`subject-routine-drawer-${mode}-${rowId || prefillRoutineData?.curriculumBookId || 'new'}`}
            mode={mode}
            initialData={foundRow}
            activeExam={activeExam}
            allAvailableClasses={allAvailableClasses}
            availableCurriculumBooks={availableCurriculumBooks}
            examShifts={examShifts}
            designatedExamDays={designatedExamDays}
            onSave={(savedRow: SubjectRoutineItem) => {
              handleUpsertRow(savedRow);
              setPrefillRoutineData(null);
              closeDrawer();
            }}
            onCancel={() => {
              setPrefillRoutineData(null);
              closeDrawer();
            }}
          />
        ),
      };
    },
    [
      rows,
      filteredRows,
      tenantId,
      selectedExamId,
      activeExam,
      allAvailableClasses,
      availableCurriculumBooks,
      examShifts,
      designatedExamDays,
      prefillRoutineData,
      handleUpsertRow,
      closeDrawer,
    ]
  );

  // ─── Right Sidebar Drawer Registration for Universal Auto-Populate Routine ──────────────
  useDrawerRegistration(
    'auto_populate_routine',
    () => {
      return {
        title: 'Auto-Populate Exam Routine',
        subtitle: `Configure curriculum mapping and examiner rules for ${activeExam?.name || 'Active Session'}`,
        category: 'Routine Matrix',
        size: 'lg',
        width: 'lg',
        content: (
          <UniversalAutoPopulateDrawer
            key={`auto-populate-drawer-${selectedExamId}`}
            domainKey="exam_routine_matrix"
            context={{
              tenantId,
              activeExam,
              participatingClasses,
              allAvailableClasses,
              availableCurriculumBooks,
              periodSlots,
              teachers,
              examShifts,
              existingRowsCount: rows.length,
            }}
            onSuccess={(data: any) => {
              if (Array.isArray(data) && data.length > 0) {
                handleBulkUpsertRows(data);
              }
              loadStoredRows();
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [
      tenantId,
      activeExam,
      participatingClasses,
      allAvailableClasses,
      availableCurriculumBooks,
      periodSlots,
      teachers,
      examShifts,
      rows.length,
      selectedExamId,
      handleBulkUpsertRows,
      loadStoredRows,
      closeDrawer,
    ]
  );

  const handleOpenAddDrawer = () => {
    openDrawer('subject_routine', { mode: 'add' });
  };

  const handleOpenEditDrawer = (row: SubjectRoutineItem) => {
    if (!row) return;
    openDrawer('subject_routine', { mode: 'edit', id: row.id });
  };

  const handleConfirmSingleDelete = () => {
    if (!rowToDelete) return;
    handleDeleteRow(rowToDelete.id);
    setRowToDelete(null);
  };

  const handleConfirmBulkDelete = () => {
    executeBulkDelete();
    setShowBulkDeleteConfirm(false);
  };

  if (viewMode === 'studio') {
    return (
      <div className="space-y-4 animate-fade-in text-left">
        <RoutineLockBanner
          lockState={lockState}
          overrideUnlocked={overrideUnlocked}
          onToggleOverride={() => setOverrideUnlocked((prev) => !prev)}
        />
        <SubjectRoutineStudioView
          matrixState={matrixState}
          onToggleViewMode={() => {
            closeDrawer();
            setViewMode('table');
          }}
          onViewModeChange={(nextMode) => {
            closeDrawer();
            setViewMode(nextMode);
          }}
          onNavigateToExamSessions={onNavigateToExamSessions}
          onPrint={handleTriggerPrint}
          actionMenuItems={actionMenuItems}
        />

        {/* Dedicated Subject Routine Print Studio & DocLab Modal */}
        <SubjectRoutinePrintModal
          isOpen={isPrintModalOpen}
          onClose={handleClosePrintModal}
          activeExam={activeExam}
          routineRows={rows}
          academicContext={{
            departmentName: filterDepartmentId !== 'ALL' ? (matrixState.departments || []).find((d: any) => String(d.id) === String(filterDepartmentId))?.name : undefined,
            className: filterClassId !== 'ALL' ? (allAvailableClasses || []).find((c: any) => String(c.id) === String(filterClassId))?.name : undefined,
            allAvailableClasses,
            participatingClasses,
            examShifts,
            designatedExamDays,
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in text-left">
      {/* ── Lifecycle Read-Only Lock Guard ── */}
      <RoutineLockBanner
        lockState={lockState}
        overrideUnlocked={overrideUnlocked}
        onToggleOverride={() => setOverrideUnlocked((prev) => !prev)}
      />

      {/* ── 1. Unified Control Header (FilterBox): Session Selector, 3-View Switcher, Filters ── */}
      <SubjectMatrixHeader
        examOptions={examOptions}
        selectedExamId={selectedExamId}
        setSelectedExamId={(val: string) => {
          setSelectedExamId(val);
          setSelectedRowIds(new Set());
        }}
        viewMode={viewMode}
        inlineSessionSelector={true}
        onViewModeChange={(nextMode) => {
          closeDrawer();
          setViewMode(nextMode);
        }}
        onAddRow={isEditingLocked ? undefined : handleOpenAddDrawer}
        onPrint={handleTriggerPrint}
        actionMenuItems={actionMenuItems}
        rightActions={
          unscheduledItems.length > 0 ? (
            <CustomButton
              type="button"
              variant={showUnscheduledTray ? 'card' : 'app'}
              size="sm"
              icon={BookOpenIcon}
              onClick={() => setShowUnscheduledTray((prev) => !prev)}
              className="border-0 ring-0"
            >
              {`${t('routineUnscheduledTitle', 'Unscheduled')} (${formatNumber(
                unscheduledItems.length,
                { useGrouping: false }
              )})`}
            </CustomButton>
          ) : undefined
        }
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        filterDepartmentId={filterDepartmentId}
        setFilterDepartmentId={setFilterDepartmentId}
        filterClassId={filterClassId}
        setFilterClassId={setFilterClassId}
        filterExamDate={filterExamDate}
        setFilterExamDate={setFilterExamDate}
        filterTeacherId={filterTeacherId}
        setFilterTeacherId={setFilterTeacherId}
        dateFilterOptions={dateFilterOptions}
        allAvailableClasses={allAvailableClasses}
        totalCount={rows.length}
        filteredCount={filteredRows.length}
        selectedCount={selectedRowIds.size}
        onBulkDelete={() => setShowBulkDeleteConfirm(true)}
      />

      {/* ── Unscheduled Curriculum Subjects Panel (only shown when toggled from FilterBox footer) ── */}
      <UnscheduledSubjectsTray
        items={unscheduledItems}
        isOpen={showUnscheduledTray}
        disabled={isEditingLocked}
        onScheduleItem={handleScheduleUnscheduledItem}
      />

      {/* ── Bulk Edit Bar (shown when table rows are selected) ── */}
      {viewMode === 'table' && !isEditingLocked && selectedRowIds.size > 0 && (
        <RoutineBulkEditBar
          selectedCount={selectedRowIds.size}
          shiftOptions={shiftSelectOptions}
          onApplyBulkRoom={handleApplyBulkRoom}
          onApplyBulkShift={handleApplyBulkShift}
          onBulkDelete={() => setShowBulkDeleteConfirm(true)}
          onClearSelection={() => setSelectedRowIds(new Set())}
        />
      )}

      {/* ── 2. Active View: Daily Timeline or Subject Routine Table ── */}
      {viewMode === 'timeline' ? (
        <RoutineTimelineView
          activeExam={activeExam}
          examShifts={examShifts}
          rows={filteredRows}
          onOpenInvigilation={
            onNavigateToInvigilation
              ? () => onNavigateToInvigilation(selectedExamId)
              : undefined
          }
          onEditRow={isEditingLocked ? undefined : handleOpenEditDrawer}
        />
      ) : (
        <SubjectMatrixTable
          activeExam={activeExam}
          filteredRows={filteredRows}
          showActions={!isEditingLocked}
          selectable={!isEditingLocked}
          selectedIds={selectedRowIds}
          onSelectRow={(id: string, _item?: SubjectRoutineItem, checked?: boolean) => {
            setSelectedRowIds((prev: Set<string>) => {
              const next = new Set(prev);
              const strId = String(id);
              const shouldCheck = checked !== undefined ? checked : !next.has(strId);
              if (shouldCheck) next.add(strId);
              else next.delete(strId);
              return next;
            });
          }}
          onSelectAll={(ids: string[], checked: boolean) => {
            setSelectedRowIds((prev: Set<string>) => {
              const next = new Set(prev);
              ids.forEach((id) => {
                const strId = String(id);
                if (checked) next.add(strId);
                else next.delete(strId);
              });
              return next;
            });
          }}
          conflictMap={conflictSummary.conflictMap}
          onEditRow={handleOpenEditDrawer}
          onOpenComponentModal={handleOpenEditDrawer}
          onDuplicateRow={handleDuplicateRow}
          onDeleteRow={(rowId: string) => {
            const found = rows.find((r) => String(r.id) === String(rowId));
            setRowToDelete(found || ({ id: rowId, subjectName: 'Subject' } as SubjectRoutineItem));
          }}
        />
      )}

      {/* ── 4. Single Row Delete Confirmation Modal ── */}
      <DeleteImpactModal
        isOpen={Boolean(rowToDelete)}
        onClose={() => setRowToDelete(null)}
        onConfirm={handleConfirmSingleDelete}
        title="Delete Subject Routine Row?"
        subtitle={`You are about to delete the routine schedule for "${rowToDelete?.subjectName || 'Subject'}".`}
        entityName={rowToDelete?.subjectName || 'Subject Routine'}
        entityType="Subject Routine"
        requireAck={false}
        requireNameMatch={false}
        confirmButtonText="Delete Row"
        warningMessage="Deleting this subject routine row will remove its scheduled date, assigned examiner, and component marks distribution for this exam session."
      />

      {/* ── 5. Bulk Delete Confirmation Modal ── */}
      <DeleteImpactModal
        isOpen={showBulkDeleteConfirm}
        onClose={() => setShowBulkDeleteConfirm(false)}
        onConfirm={handleConfirmBulkDelete}
        title="Delete Selected Subject Routines?"
        subtitle={`You are about to delete ${selectedRowIds.size} selected subject routine entries.`}
        entityName={`${selectedRowIds.size} Subject Routines`}
        entityType="Routine Entries"
        requireAck={false}
        requireNameMatch={false}
        confirmButtonText={`Delete ${selectedRowIds.size} Selected`}
        warningMessage="Permanently deleting these selected subject routines will remove their examination schedules and mark breakdown configs from this exam session."
      />

      {/* ── 6. Dedicated Subject Routine Print Studio & DocLab Modal ── */}
      <SubjectRoutinePrintModal
        isOpen={isPrintModalOpen}
        onClose={handleClosePrintModal}
        activeExam={activeExam}
        routineRows={filteredRows}
        academicContext={{
          departmentName: filterDepartmentId !== 'ALL' ? (matrixState.departments || []).find((d: any) => String(d.id) === String(filterDepartmentId))?.name : undefined,
          className: filterClassId !== 'ALL' ? (allAvailableClasses || []).find((c: any) => String(c.id) === String(filterClassId))?.name : undefined,
          allAvailableClasses,
          participatingClasses,
          examShifts,
          designatedExamDays,
        }}
      />
    </div>
  );
}
