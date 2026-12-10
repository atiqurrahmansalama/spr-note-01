import React, { useState } from 'react';
import { CustomTimePicker } from '@repo/ui';
import TemplateTextarea from '@/components/ui/TemplateTextarea';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import { FilledCheckCircleIcon, TimerIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import './residential/locales';
import type { ResidentialCheckpoint } from './residential/types';

export interface CheckpointFormProps {
  editingCheckpoint?: ResidentialCheckpoint | null;
  onSaved?: (checkpointData: ResidentialCheckpoint) => void | Promise<void>;
  onCancel?: () => void;
}

/**
 * Residential Checkpoint Drawer Form
 * Reuses DrawerContainer, DrawerSection, DrawerFooter, TemplateTextarea,
 * the unified CustomTimePicker (@repo/ui), and ReusableCalendar.
 */
export default function CheckpointForm({
  editingCheckpoint,
  onSaved,
  onCancel,
}: CheckpointFormProps): React.JSX.Element {
  const { showToast } = useToast();
  const { t } = useTranslation('residentialAttendance');
  const todayStr = new Date().toISOString().split('T')[0];

  const [formData, setFormData] = useState({
    name: editingCheckpoint ? editingCheckpoint.name : '',
    time: editingCheckpoint ? editingCheckpoint.time || '22:00' : '22:00',
    effective_from: editingCheckpoint
      ? editingCheckpoint.effective_from || todayStr
      : todayStr,
  });
  const [titleError, setTitleError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanName = formData.name.trim();
    if (!cleanName) {
      const msg = t('checkpointTitleRequired', 'Please enter a checkpoint title.');
      setTitleError(msg);
      showToast(msg, 'warning');
      return;
    }

    let history = editingCheckpoint?.history_log ? [...editingCheckpoint.history_log] : [];

    if (editingCheckpoint) {
      const diffs: string[] = [];
      if (editingCheckpoint.name !== cleanName) {
        diffs.push(`Name changed: "${editingCheckpoint.name}" -> "${cleanName}"`);
      }
      if (editingCheckpoint.time !== formData.time) {
        diffs.push(`Time adjusted: ${editingCheckpoint.time} -> ${formData.time}`);
      }
      if (diffs.length > 0) {
        history.push({
          timestamp: new Date().toISOString(),
          action: 'MODIFIED',
          effective_date: formData.effective_from || todayStr,
          details: diffs.join('; '),
          diffs,
        });
      }
    } else {
      history = [
        {
          timestamp: new Date().toISOString(),
          action: 'CREATED',
          effective_date: formData.effective_from || todayStr,
          details: `Residential checkpoint "${cleanName}" created at ${formData.time}.`,
        },
      ];
    }

    const checkpointData: ResidentialCheckpoint = editingCheckpoint
      ? {
          ...editingCheckpoint,
          name: cleanName,
          time: formData.time,
          effective_from: formData.effective_from || todayStr,
          history_log: history,
        }
      : {
          id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          time: formData.time,
          effective_from: formData.effective_from || todayStr,
          history_log: history,
        };

    setIsSubmitting(true);
    try {
      await onSaved?.(checkpointData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <DrawerContainer
        padding="none"
        className="@container"
        footer={
          <DrawerFooter
            onCancel={onCancel}
            onSubmit={true}
            cancelLabel={t('cancel', 'Cancel')}
            saveLabel={
              editingCheckpoint
                ? t('saveChanges', 'Save Changes')
                : t('addCheckpointRow', 'Add Checkpoint Row')
            }
            saveIcon={FilledCheckCircleIcon}
            isSubmitting={isSubmitting}
          />
        }
      >
        <DrawerSection
          title={t('checkpointDetailsHeading', 'Checkpoint Details')}
          icon={TimerIcon}
          variant="streamlined"
          bodyClassName="space-y-4"
        >
          {/* Reusable TemplateTextarea directly for Checkpoint Title */}
          <TemplateTextarea
            label={t('checkpointTitleLabel', 'Checkpoint Title')}
            value={formData.name}
            onChange={(val) => {
              if (titleError) setTitleError('');
              setFormData((prev) => ({ ...prev, name: val }));
            }}
            placeholder={t(
              'checkpointTitlePlaceholder',
              'Enter residential checkpoint'
            )}
            rows={2}
            mode="replace"
            moduleKey="attendance"
            userScoped={false}
            category="residential_checkpoint"
            namespace="residential_checkpoints"
            initialTemplates={[]}
            required={true}
            error={titleError}
          />

          {/* Container-Responsive Row: Roll Call Scheduled Time & Effective From Date */}
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-start">
            <CustomTimePicker
              label={t('rollCallTimeLabel', 'Roll Call Scheduled Time')}
              required
              value={formData.time}
              onChange={(val) => setFormData((prev) => ({ ...prev, time: val }))}
            />

            <ReusableCalendar
              label={t('effectiveFromLabel', 'Effective From Date')}
              selectedDate={formData.effective_from}
              onSelectDate={(val) =>
                setFormData((prev) => ({ ...prev, effective_from: val || todayStr }))
              }
              helperText={t(
                'effectiveFromHelper',
                'Date from which this checkpoint is active in the hostel routine'
              )}
            />
          </div>
        </DrawerSection>
      </DrawerContainer>
    </form>
  );
}
