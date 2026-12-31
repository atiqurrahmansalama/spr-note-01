import React from 'react';
import Modal from '../../../../../components/ui/Modal';
import CustomButton from '../../../../../components/ui/CustomButton';
import { PrinterIcon, DocumentTextIcon, UserCheckIcon } from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { InvigilationAssignment, ReserveTeacherEntry } from '../types';
import { openInvigilationPrintWindow } from '../utils/invigilationPrintHelper';

export interface InvigilationPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  examTitle: string;
  assignments: InvigilationAssignment[];
  reservePool: ReserveTeacherEntry[];
}

/**
 * InvigilationPrintModal
 * Clean print launcher for Notice Board Duty Chart or Individual Teacher Duty Slips.
 */
export default function InvigilationPrintModal({
  isOpen,
  onClose,
  examTitle,
  assignments,
  reservePool,
}: InvigilationPrintModalProps) {
  const { t } = useExamSchedulesTranslation();

  const trigger = (mode: 'notice' | 'slips') => {
    openInvigilationPrintWindow({ mode, examTitle, assignments, reservePool });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('invigPrintTitle', 'Invigilation Duty Roster & Slips')}
      icon={PrinterIcon}
      size="sm"
      footer={
        <div className="flex justify-end w-full">
          <CustomButton type="button" variant="card" size="sm" onClick={onClose}>
            {t('examFormCancel', 'Cancel')}
          </CustomButton>
        </div>
      }
    >
      <div className="space-y-2.5 text-start">
        <button
          type="button"
          onClick={() => trigger('notice')}
          className="w-full p-4 rounded-2xl theme-bg-app hover:theme-bg-elevated/50 border-0 flex items-center gap-3 cursor-pointer text-start transition-colors"
        >
          <div className="w-10 h-10 rounded-xl theme-bg-surface theme-accent flex items-center justify-center shrink-0">
            <DocumentTextIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold theme-text-primary">
              {t('invigPrintModeNotice', 'Notice Board Chart')}
            </div>
            <div className="text-[11px] theme-text-secondary">
              {examTitle}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => trigger('slips')}
          className="w-full p-4 rounded-2xl theme-bg-app hover:theme-bg-elevated/50 border-0 flex items-center gap-3 cursor-pointer text-start transition-colors"
        >
          <div className="w-10 h-10 rounded-xl theme-bg-surface theme-accent flex items-center justify-center shrink-0">
            <UserCheckIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold theme-text-primary">
              {t('invigPrintModeSlips', 'Individual Duty Slips')}
            </div>
            <div className="text-[11px] theme-text-secondary">
              {examTitle}
            </div>
          </div>
        </button>
      </div>
    </Modal>
  );
}
