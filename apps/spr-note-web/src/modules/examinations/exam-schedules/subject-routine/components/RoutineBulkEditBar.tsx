import React, { useState } from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import CustomButton from '../../../../../components/ui/CustomButton';
import { CheckIcon, TrashIcon } from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';

export interface RoutineBulkEditBarProps {
  selectedCount: number;
  shiftOptions: Array<{ value: string; label: string }>;
  onApplyBulkRoom: (roomNo: string) => void;
  onApplyBulkShift: (shiftId: string) => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

/**
 * RoutineBulkEditBar
 * Borderless soft-surface batch toolbar for bulk-updating room or shift across selected routine rows.
 */
export default function RoutineBulkEditBar({
  selectedCount,
  shiftOptions,
  onApplyBulkRoom,
  onApplyBulkShift,
  onBulkDelete,
  onClearSelection,
}: RoutineBulkEditBarProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();
  const [roomInput, setRoomInput] = useState('');
  const [selectedShiftId, setSelectedShiftId] = useState('');

  if (selectedCount <= 0) return null;

  return (
    <div className="@container p-3.5 rounded-2xl bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 border-0 flex flex-col @[720px]:flex-row @[720px]:items-center justify-between gap-3 animate-fade-in">
      <div className="flex items-center gap-2.5 shrink-0">
        <span className="px-2.5 py-1 rounded-xl theme-bg-accent theme-accent-text text-xs font-bold font-mono">
          {t('routineBulkEditTitle', '{count} selected', {
            count: formatNumber(selectedCount, { useGrouping: false }),
          })}
        </span>
        <CustomButton type="button" variant="ghost" size="xs" onClick={onClearSelection}>
          {t('routineBulkClear', 'Clear')}
        </CustomButton>
      </div>

      <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
        <div className="flex items-center gap-1.5 min-w-[180px]">
          <CustomInput
            size="sm"
            value={roomInput}
            onChange={(val: string) => setRoomInput(val)}
            placeholder={t('routineBulkRoomPlaceholder', 'e.g. Hall 101')}
          />
          <CustomButton
            type="button"
            variant="card"
            size="xs"
            icon={CheckIcon}
            disabled={!roomInput.trim()}
            onClick={() => {
              if (roomInput.trim()) {
                onApplyBulkRoom(roomInput.trim());
                setRoomInput('');
              }
            }}
            className="h-8 shrink-0"
          >
            {t('routineBulkAssignRoom', 'Assign Room')}
          </CustomButton>
        </div>

        <div className="flex items-center gap-1.5 min-w-[200px]">
          <div className="min-w-[130px]">
            <CustomSelect
              size="sm"
              options={shiftOptions}
              value={selectedShiftId}
              onChange={(val: string) => setSelectedShiftId(val || '')}
              placeholder={t('routineBulkAssignShift', 'Change Shift')}
            />
          </div>
          <CustomButton
            type="button"
            variant="card"
            size="xs"
            disabled={!selectedShiftId}
            onClick={() => {
              if (selectedShiftId) {
                onApplyBulkShift(selectedShiftId);
                setSelectedShiftId('');
              }
            }}
            className="h-8 shrink-0"
          >
            {t('routineBulkApply', 'Apply')}
          </CustomButton>
        </div>

        <CustomButton
          type="button"
          variant="danger-soft"
          size="xs"
          icon={TrashIcon}
          onClick={onBulkDelete}
          className="h-8 shrink-0"
        >
          {t('routineBulkDelete', 'Delete')}
        </CustomButton>
      </div>
    </div>
  );
}
