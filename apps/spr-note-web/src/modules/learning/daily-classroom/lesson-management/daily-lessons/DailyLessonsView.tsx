import React, { useState, useEffect, useMemo } from 'react';
import UniversalManagementView from '@/components/common/UniversalManagementView';
import Pagination from '@/components/ui/Pagination';
import ActionMenu from '@/components/ui/ActionMenu';
import DailyClassroomFilterControls from '../../components/DailyClassroomFilterControls';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import {
  renderCurriculumBookCell,
  renderLessonRangeCell,
  formatRangeText,
} from '../../utils/dailyClassroomTableHelpers';
import {
  BookOpenIcon,
  TimerIcon,
  CopyIcon,
  EditIcon,
  DeleteIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import { learningStore } from '@/stores/learningStore';
import { deleteDailyLesson as deleteDailyLessonAPI } from '@/api/learning';
import { lessonsRepository, enqueueMutation } from '@/offline';
import { useToast } from '@/context/ToastContext';
import { useLessonManagementTranslation } from '../locales';
import { DailyLessonsViewProps, DailyLessonItem } from './types';

export default function DailyLessonsView({
  hideFilters = false,
  viewMode: controlledViewMode,
  onViewModeChange: controlledOnViewModeChange,
  filterProps = null,
  filteredLessons = [],
  lessonMetrics = [],
  getSlotLessonsCount,
  selectedClassObj,
  classes = [],
  tenantId = 'default',
  loadData,
  onOpenAddLesson,
  onEditLesson,
  onDuplicateLesson,
  ...restFilterProps
}: DailyLessonsViewProps) {
  const { showToast } = useToast();
  const { t } = useLessonManagementTranslation();
  const [deletingLesson, setDeletingLesson] = useState<DailyLessonItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);

  useEffect(() => {
    setCurrentPage(1);
  }, [filteredLessons.length]);

  const paginatedLessons = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLessons.slice(start, start + pageSize);
  }, [filteredLessons, currentPage, pageSize]);

  const handleConfirmDelete = async () => {
    if (!deletingLesson) return;
    setIsDeleting(true);
    try {
      // 1. Delete from local store across all tenant buckets
      learningStore.deleteDailyLesson(tenantId, deletingLesson.id);
      lessonsRepository.deleteOptimistic(
        deletingLesson.id,
        `/api/v1/learning/daily-lessons/${deletingLesson.id}/`,
        { skipOutbox: true }
      ).catch(() => {});

      // 2. Delete from backend API if it's a UUID record, or queue to Universal Outbox
      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(deletingLesson.id));
      if (isUUID) {
        try {
          if (navigator.onLine) {
            await deleteDailyLessonAPI(deletingLesson.id);
          } else {
            throw new Error('Offline');
          }
        } catch {
          await enqueueMutation({
            module: 'daily-lessons',
            action: 'DELETE',
            endpoint: `/api/v1/learning/daily-lessons/${deletingLesson.id}/`,
            payload: { id: deletingLesson.id },
            metadata: { title: deletingLesson.lesson_title },
          });
        }
      }

      showToast(t('dailyLessons.deleteSuccess', 'Daily lesson plan deleted successfully.'), 'success');
      setDeletingLesson(null);
      loadData?.();
    } catch {
      showToast(t('dailyLessons.deleteError', 'Failed to delete lesson.'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Columns for Lessons
  const lessonColumns = [
    {
      header: t('dailyLessons.columns.curriculumBook', 'Curriculum Book'),
      headerClassName: 'w-[28%] min-w-[200px]',
      cellClassName: 'w-[28%] min-w-[200px]',
      render: renderCurriculumBookCell,
    },
    {
      header: t('dailyLessons.columns.lessonRange', 'Lesson & Assigned Range'),
      headerClassName: 'w-[32%] min-w-[220px]',
      cellClassName: 'w-[32%] min-w-[220px]',
      render: renderLessonRangeCell,
    },
    {
      header: t('dailyLessons.columns.homeworkTask', 'Homework Task'),
      headerClassName: 'min-w-[180px]',
      cellClassName: 'min-w-[180px]',
      render: (row: DailyLessonItem) => (
        <span
          className="text-xs theme-text-secondary line-clamp-2 block text-left rtl:text-right"
          title={row.homework_task || ''}
        >
          {row.homework_task ? row.homework_task : <span className="opacity-40">—</span>}
        </span>
      ),
    },
    {
      header: t('dailyLessons.columns.instructor', 'Instructor'),
      headerClassName: 'w-[18%] min-w-[140px]',
      cellClassName: 'w-[18%] min-w-[140px]',
      render: (row: DailyLessonItem) => {
        const teacher = row.teacher_name;
        const hasTeacher = Boolean(teacher && teacher !== 'Assigned Instructor' && teacher !== 'Unassigned Instructor' && teacher !== 'Unassigned');
        return (
          <span
            className={`text-xs block truncate text-left rtl:text-right ${hasTeacher ? 'font-medium theme-text-primary' : 'font-medium theme-text-secondary/70 italic'}`}
            title={hasTeacher ? teacher : t('dailyLessons.unassignedInstructor', 'Unassigned Instructor')}
          >
            {hasTeacher ? teacher : t('dailyLessons.unassignedInstructor', 'Unassigned Instructor')}
          </span>
        );
      },
    },
    {
      header: t('dailyLessons.columns.actions', 'Actions'),
      align: 'right',
      headerClassName: 'w-[80px] min-w-[80px] text-right',
      cellClassName: 'w-[80px] min-w-[80px] text-right',
      render: (row: DailyLessonItem) => {
        if (!row.is_assigned) {
          const actionItems = [
            {
              label: t('dailyLessons.assignLesson', 'Assign Lesson'),
              icon: PlusIcon,
              onClick: () => onOpenAddLesson?.(row),
            },
          ];
          return <ActionMenu items={actionItems} align="right" />;
        }

        const actionItems = [
          {
            label: t('dailyLessons.duplicate', 'Carry Forward / Duplicate'),
            icon: CopyIcon,
            onClick: () => onDuplicateLesson?.(row),
          },
          {
            label: t('dailyLessons.editLesson', 'Edit Lesson'),
            icon: EditIcon,
            onClick: () => onEditLesson?.(row),
          },
          {
            label: t('dailyLessons.deleteLesson', 'Delete Lesson'),
            icon: DeleteIcon,
            variant: 'danger' as const,
            onClick: () => setDeletingLesson(row),
          },
        ];
        return <ActionMenu items={actionItems} align="right" />;
      },
    },
  ];

  // Render Lesson Card for Grid View
  const renderLessonCard = (row: DailyLessonItem) => {
    if (!row.is_assigned) {
      const actionItems = [
        {
          label: 'Assign Daily Sabaq',
          icon: PlusIcon,
          onClick: () => onOpenAddLesson?.(row),
        },
      ];

      return (
        <div
          key={row.id}
          onClick={() => onOpenAddLesson?.(row)}
          className="theme-radius-card border-0 ring-0 theme-bg-surface/80 hover:theme-bg-surface p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-xs hover:shadow-md transition-all text-left cursor-pointer group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border-0 ${row.curriculum_book_name ? 'theme-bg-app theme-text-secondary' : 'theme-bg-app/70 theme-text-secondary/75 italic'}`}>
                  {row.curriculum_book_name || 'No book assigned'}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md theme-bg-app theme-text-secondary border-0 inline-flex items-center gap-1">
                  <TimerIcon className="w-3 h-3 theme-accent shrink-0" />
                  {row.period_name || 'Scheduled Slot'}
                </span>
              </div>
              <h4 className="text-sm font-semibold theme-text-secondary/75 italic pt-1">
                No lesson assigned
              </h4>
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              <ActionMenu items={actionItems} align="right" />
            </div>
          </div>

          <div className="pt-2.5 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider theme-text-secondary block">Instructor</span>
              <span className={`truncate block ${row.teacher_name ? 'font-medium theme-text-primary' : 'font-medium theme-text-secondary/75 italic'}`}>
                {row.teacher_name || 'Unassigned'}
              </span>
            </div>
            <span className="font-semibold theme-accent shrink-0 px-2.5 py-1 rounded-xl bg-[var(--accent-main)]/12">
              Assign Sabaq
            </span>
          </div>
        </div>
      );
    }

    const actionItems = [
      {
        label: 'Carry Forward / Duplicate',
        icon: CopyIcon,
        onClick: () => onDuplicateLesson?.(row),
      },
      {
        label: 'Edit Lesson',
        icon: EditIcon,
        onClick: () => onEditLesson?.(row),
      },
      {
        label: 'Delete Lesson',
        icon: DeleteIcon,
        variant: 'danger' as const,
        onClick: () => setDeletingLesson(row),
      },
    ];

    return (
      <div
        key={row.id}
        onClick={() => onEditLesson?.(row)}
        className="theme-radius-card border-0 ring-0 theme-bg-surface p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-xs hover:shadow-md transition-all text-left cursor-pointer group"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--accent-main)]/12 theme-accent border-0">
                {row.curriculum_book_name || 'No book assigned'}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md theme-bg-app theme-text-secondary border-0 inline-flex items-center gap-1">
                <TimerIcon className="w-3 h-3 theme-accent shrink-0" />
                {row.period_name || 'Assigned Slot'}
              </span>
            </div>
            <h4 className="text-sm font-bold theme-text-primary group-hover:theme-accent transition-colors pt-1">
              {row.lesson_title || 'Untitled Sabaq Plan'}
            </h4>
          </div>
          <div onClick={(e) => e.stopPropagation()}>
            <ActionMenu items={actionItems} align="right" />
          </div>
        </div>

        <div className="pt-2.5 grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-xl theme-bg-app border-0">
            <span className="text-[10px] uppercase font-bold tracking-wider theme-text-secondary block">Page Bounds</span>
            <span className="font-semibold theme-text-primary">{formatRangeText(row.start_unit, row.end_unit)}</span>
          </div>
          <div className="p-2.5 rounded-xl theme-bg-app border-0">
            <span className="text-[10px] uppercase font-bold tracking-wider theme-text-secondary block">Instructor</span>
            <span className="font-medium theme-text-primary truncate block">{row.teacher_name || 'Unassigned'}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fade-in space-y-4">
      <UniversalManagementView
        title={t('dailyLessons.title', 'Daily Lesson Plans')}
        subtitle={t('dailyLessons.subtitle', 'Manage and track daily curriculum lesson deliveries')}
        icon={BookOpenIcon}
        hideHeader={true}
        hideMetrics={true}
        hideToolbar={hideFilters}
        isEmbedded={true}
        storageKey="spr_daily_lesson_view"
        defaultViewMode="table"
        viewMode={controlledViewMode ?? null}
        onViewModeChange={controlledOnViewModeChange ?? null}
        stackedSwitcher={true}
        metrics={[]}
        filterGridClassName="grid-cols-1"
        filters={
          hideFilters ? null : (
            <DailyClassroomFilterControls
              showCardWrapper={false}
              layoutMode="unified_top"
              dateLabel="Delivery Date"
              filterProps={filterProps}
              hasTeachers={false}
              getSlotCount={getSlotLessonsCount || filterProps?.getSlotCount}
              {...restFilterProps}
            />
          )
        }
        data={paginatedLessons}
        columns={lessonColumns}
        renderCard={renderLessonCard}
        showSerial={true}
        startIndex={(currentPage - 1) * pageSize + 1}
        hideFooter={true}
        onRowClick={(row: DailyLessonItem) => {
          if (row.is_assigned) {
            onEditLesson?.(row);
          } else {
            onOpenAddLesson?.(row);
          }
        }}
        totalCount={filteredLessons.length}
        emptyIcon={BookOpenIcon}
        emptyTitle={t('dailyLessons.emptyTitle', 'No routine period slots found')}
        emptySubMessage={t('dailyLessons.emptySubtitle', 'Configure class period slots in Routine & Curriculum to manage daily lesson deliveries.')}
      />

      {filteredLessons.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredLessons.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[12, 24, 48, 100]}
          itemLabel={t('dailyLessons.itemLabel', 'lessons')}
        />
      )}

      {/* Delete Impact Confirmation Modal */}
      {deletingLesson && (
        <DeleteImpactModal
          isOpen={Boolean(deletingLesson)}
          onClose={() => setDeletingLesson(null)}
          onConfirm={handleConfirmDelete}
          title={t('dailyLessons.deleteTitle', 'Delete Daily Lesson Plan')}
          subtitle={t('dailyLessons.deleteSubtitle', 'You are about to delete lesson assignment "{{title}}".', { title: deletingLesson?.lesson_title || '' })}
          entityName={deletingLesson?.lesson_title || ''}
          entityType="Daily Lesson Plan"
          requireAck={false}
          requireNameMatch={false}
          isDeleting={isDeleting}
          confirmButtonText={t('dailyLessons.deleteLesson', 'Delete Lesson')}
          warningMessage={t('dailyLessons.deleteWarning', 'Deleting this lesson assignment will remove it from the classroom schedule and disconnect associated student evaluation records.')}
        />
      )}
    </div>
  );
}
