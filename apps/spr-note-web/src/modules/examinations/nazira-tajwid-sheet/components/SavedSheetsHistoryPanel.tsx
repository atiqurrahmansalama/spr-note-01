import React, { useMemo, useState } from 'react';
import DataTable, { Column } from '@/components/ui/DataTable';
import CustomInput from '@/components/ui/custom-input';
import ActionMenu, { ActionMenuItem } from '@/components/ui/ActionMenu';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  CheckIcon,
  CopyIcon,
  DocumentIcon,
  EditIcon,
  PrinterIcon,
  SearchIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { calculateSheetScoreSummary, TAHFIZ_NAZIRA_TAJWID_RUBRIC } from '../rubric/naziraTajwidRubric';
import { useNaziraTajwidTranslation } from '../locales';
import { NaziraTajwidSheetRecord } from '../types';

export interface SavedSheetsHistoryPanelProps {
  records: NaziraTajwidSheetRecord[];
  gradingRules?: Array<any>;
  onLoadRecord: (record: NaziraTajwidSheetRecord) => void;
  onPrintRecord: (record: NaziraTajwidSheetRecord) => void;
  onDuplicateRecord: (record: NaziraTajwidSheetRecord) => void;
  onDeleteRecord: (recordId: string) => void;
}

/**
 * SavedSheetsHistoryPanel
 * Tenant-isolated archive DataTable of evaluated Nazira & Tajwid exam sheets.
 */
export default function SavedSheetsHistoryPanel({
  records,
  gradingRules = [],
  onLoadRecord,
  onPrintRecord,
  onDuplicateRecord,
  onDeleteRecord,
}: SavedSheetsHistoryPanelProps) {
  const { t, formatNumber, formatDate } = useNaziraTajwidTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<NaziraTajwidSheetRecord | null>(null);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return records;
    return records.filter((rec) => {
      const m = rec.metadata;
      return [
        m.studentFullName,
        m.juzGroupName,
        m.teacherName,
        m.evaluatorName,
        m.examName,
        rec.id,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(query));
    });
  }, [records, searchQuery]);

  const enrichedRows = useMemo(() => {
    return filteredRecords.map((rec) => ({
      record: rec,
      summary: calculateSheetScoreSummary(
        rec.scores,
        gradingRules,
        TAHFIZ_NAZIRA_TAJWID_RUBRIC
      ),
    }));
  }, [filteredRecords, gradingRules]);

  type EnrichedRow = (typeof enrichedRows)[number];

  const getRowActions = (row: EnrichedRow): ActionMenuItem[] => [
    {
      label: t('actionEdit', 'Open in Editor'),
      icon: EditIcon,
      onClick: () => onLoadRecord(row.record),
    },
    {
      label: t('actionPrint', 'Print Sheet'),
      icon: PrinterIcon,
      onClick: () => onPrintRecord(row.record),
    },
    {
      label: t('actionDuplicate', 'Duplicate'),
      icon: CopyIcon,
      onClick: () => onDuplicateRecord(row.record),
    },
    { divider: true },
    {
      label: t('actionDelete', 'Delete'),
      icon: TrashIcon,
      danger: true,
      onClick: () => setDeleteTarget(row.record),
    },
  ];

  const columns: Column<EnrichedRow>[] = useMemo(
    () => [
      {
        key: 'student',
        header: t('colStudent', 'Student'),
        sortable: true,
        sortValue: (row) => row.record.metadata.studentFullName,
        render: (row) => (
          <div className="min-w-0">
            <div className="font-bold text-xs theme-text-primary truncate">
              {row.record.metadata.studentFullName || '-'}
            </div>
            {row.record.metadata.recitedPageRef && (
              <div className="text-[11px] theme-text-secondary truncate">
                {row.record.metadata.recitedPageRef}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'juzGroup',
        header: t('colJuzGroup', 'Juz Group'),
        sortable: true,
        sortValue: (row) => row.record.metadata.juzGroupName,
        render: (row) => (
          <span className="text-xs font-medium theme-text-primary">
            {row.record.metadata.juzGroupName || '-'}
          </span>
        ),
      },
      {
        key: 'staff',
        header: t('colTeacherEvaluator', 'Teacher / Evaluator'),
        sortable: false,
        render: (row) => (
          <div className="text-xs space-y-0.5">
            <div className="theme-text-primary font-medium">
              {row.record.metadata.teacherName || '-'}
            </div>
            <div className="text-[11px] theme-text-secondary">
              {row.record.metadata.evaluatorName || '-'}
            </div>
          </div>
        ),
      },
      {
        key: 'part1',
        header: t('colPart1', 'Nazirah (/60)'),
        align: 'center',
        sortable: true,
        sortValue: (row) => row.summary.part1Obtained,
        render: (row) => (
          <span className="font-mono font-bold text-xs theme-text-primary">
            {formatNumber(row.summary.part1Obtained)} / {formatNumber(row.summary.part1Max)}
          </span>
        ),
      },
      {
        key: 'part2',
        header: t('colPart2', 'Tajwid (/40)'),
        align: 'center',
        sortable: true,
        sortValue: (row) => row.summary.part2Obtained,
        render: (row) => (
          <span className="font-mono font-bold text-xs theme-text-primary">
            {formatNumber(row.summary.part2Obtained)} / {formatNumber(row.summary.part2Max)}
          </span>
        ),
      },
      {
        key: 'total',
        header: t('colTotal', 'Total (/100)'),
        align: 'center',
        sortable: true,
        sortValue: (row) => row.summary.totalObtained,
        render: (row) => (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-mono font-extrabold text-xs">
            {formatNumber(row.summary.totalObtained)} / {formatNumber(row.summary.totalMax)}
          </div>
        ),
      },
      {
        key: 'status',
        header: t('colStatus', 'Status'),
        align: 'center',
        sortable: true,
        sortValue: (row) => row.record.status,
        render: (row) =>
          row.record.status === 'FINALIZED' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent">
              <CheckIcon className="w-3 h-3" />
              {t('statusFinalized', 'Finalized')}
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold theme-bg-app theme-text-secondary">
              {t('statusDraft', 'Draft')}
            </span>
          ),
      },
      {
        key: 'date',
        header: t('colDate', 'Date'),
        sortable: true,
        sortValue: (row) => row.record.metadata.evaluationDate || row.record.updatedAt,
        render: (row) => (
          <span className="text-xs font-mono theme-text-secondary">
            {row.record.metadata.evaluationDate
              ? formatDate(row.record.metadata.evaluationDate)
              : formatDate(row.record.updatedAt)}
          </span>
        ),
      },
      {
        key: 'actions',
        header: t('colActions', 'Actions'),
        align: 'right',
        sortable: false,
        render: (row) => <ActionMenu items={getRowActions(row)} align="right" />,
      },
    ],
    [t, formatNumber, formatDate, onLoadRecord, onPrintRecord, onDuplicateRecord]
  );

  return (
    <div className="@container space-y-4">
      <div className="theme-bg-surface rounded-3xl shadow-xs border-0 p-4 @[640px]:p-5">
        <CustomInput
          type="text"
          icon={SearchIcon}
          value={searchQuery}
          onChange={(val: unknown) => setSearchQuery(String(val || ''))}
          placeholder={t(
            'searchSavedPlaceholder',
            'Search by student, Juz group, teacher, or evaluator...'
          )}
          clearable
          fullWidth
        />
      </div>

      <DataTable
        tableTitle={`${t('savedRecordsTitle', 'Saved Nazira & Tajwid Sheets')} (${formatNumber(
          enrichedRows.length
        )})`}
        tableTitleIcon={DocumentIcon}
        columns={columns}
        data={enrichedRows}
        keyExtractor={(row) => row.record.id}
        showSerial={true}
        sortable={true}
        emptyTitle={t('savedRecordsEmptyTitle', 'No Saved Evaluations Yet')}
        emptySubMessage={t(
          'savedRecordsEmptySubtitle',
          'Complete the interactive rubric and save an evaluation to build your archive.'
        )}
        emptyIcon={DocumentIcon}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteRecord(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        title={t('deleteConfirmTitle', 'Delete Evaluation Sheet')}
        message={t(
          'deleteConfirmMessage',
          'Are you sure you want to delete the evaluation sheet for {{name}}? This action cannot be undone.',
          { name: deleteTarget?.metadata.studentFullName || '-' }
        )}
        confirmText={t('confirmDeleteBtn', 'Delete Sheet')}
        cancelText={t('cancelBtn', 'Cancel')}
        variant="danger"
      />
    </div>
  );
}
