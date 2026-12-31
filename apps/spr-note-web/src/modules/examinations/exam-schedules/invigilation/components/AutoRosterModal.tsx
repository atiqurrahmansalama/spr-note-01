import React, { useState } from 'react';
import Modal from '../../../../../components/ui/Modal';
import CustomButton from '../../../../../components/ui/CustomButton';
import CustomInput from '../../../../../components/ui/custom-input';
import { SparklesIcon } from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { ExamFormToggleCard } from '../../exam-details/components/ExamFormToggleCard';
import { AutoRosterConfig } from '../types';

export interface AutoRosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (config: AutoRosterConfig) => void;
}

/**
 * AutoRosterModal
 * Configuration dialog for the Anti-Bias Fair Invigilation Auto-Roster Generator.
 */
export default function AutoRosterModal({
  isOpen,
  onClose,
  onGenerate,
}: AutoRosterModalProps) {
  const { t } = useExamSchedulesTranslation();

  const [antiBiasEnabled, setAntiBiasEnabled] = useState(true);
  const [fillEmptyOnly, setFillEmptyOnly] = useState(true);
  const [maxDutiesPerTeacher, setMaxDutiesPerTeacher] = useState(6);
  const [coInvigilatorsPerHall, setCoInvigilatorsPerHall] = useState(0);
  const [reserveCount, setReserveCount] = useState(2);

  const handleConfirm = () => {
    onGenerate({
      antiBiasEnabled,
      fillEmptyOnly,
      maxDutiesPerTeacher: Math.max(1, Number(maxDutiesPerTeacher) || 6),
      coInvigilatorsPerHall: Math.max(0, Math.min(4, Number(coInvigilatorsPerHall) || 0)),
      reserveCount: Math.max(0, Math.min(10, Number(reserveCount) || 0)),
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('invigAutoModalTitle', 'Auto-Assign Fair Invigilation Roster')}
      subtitle={t(
        'invigAutoModalSub',
        'Distribute duties evenly while preventing bias and clashes'
      )}
      icon={SparklesIcon}
      size="md"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <CustomButton type="button" variant="card" size="sm" onClick={onClose}>
            {t('examFormCancel', 'Cancel')}
          </CustomButton>
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={SparklesIcon}
            onClick={handleConfirm}
          >
            {t('invigAutoRunBtn', 'Generate Fair Roster')}
          </CustomButton>
        </div>
      }
    >
      <div className="space-y-3.5 text-start">
        <ExamFormToggleCard
          title={t(
            'invigAutoAntiBias',
            'Anti-Bias Rule (Exclude Examiner from Own Subject Hall)'
          )}
          description={t(
            'invigAutoAntiBiasDesc',
            'Automatically skip teachers whose own paper is held in that room.'
          )}
          checked={antiBiasEnabled}
          onChange={setAntiBiasEnabled}
        />

        <ExamFormToggleCard
          title={t('invigAutoFillEmptyOnly', 'Fill Unassigned Halls Only')}
          description={t(
            'invigAutoFillEmptyOnlyDesc',
            'Keep existing manually assigned invigilators untouched.'
          )}
          checked={fillEmptyOnly}
          onChange={setFillEmptyOnly}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <CustomInput
            type="number"
            min={1}
            max={30}
            allowDecimals={false}
            label={t('invigAutoMaxDuties', 'Maximum Duties per Teacher')}
            value={maxDutiesPerTeacher}
            onChange={(val: any) => setMaxDutiesPerTeacher(Math.max(1, parseInt(val, 10) || 1))}
          />
          <CustomInput
            type="number"
            min={0}
            max={4}
            allowDecimals={false}
            label={t('invigAutoCoCount', 'Co-Invigilators per Hall')}
            value={coInvigilatorsPerHall}
            onChange={(val: any) => setCoInvigilatorsPerHall(Math.max(0, parseInt(val, 10) || 0))}
          />
          <CustomInput
            type="number"
            min={0}
            max={10}
            allowDecimals={false}
            label={t('invigAutoReserveCount', 'Reserve Pool Teachers to Assign')}
            value={reserveCount}
            onChange={(val: any) => setReserveCount(Math.max(0, parseInt(val, 10) || 0))}
          />
        </div>
      </div>
    </Modal>
  );
}
