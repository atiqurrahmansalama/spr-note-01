import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { AlertCircleIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import {
  BUG_SEVERITIES,
  captureClientDiagnostics,
  type BugReportFormPayload,
  type BugReportItem,
  type BugReportSeverity,
} from '../types';
import { useBugReportingTranslation } from '../locales';

export interface BugReportFormDrawerProps {
  initialReport?: BugReportItem | null;
  onSave: (payload: BugReportFormPayload, existingId?: string) => Promise<void>;
  onClose: () => void;
}

export const BugReportFormDrawer: React.FC<BugReportFormDrawerProps> = ({
  initialReport,
  onSave,
  onClose,
}) => {
  const { t } = useBugReportingTranslation();
  const { showToast } = useToast();

  const [title, setTitle] = useState(initialReport?.title || '');
  const [description, setDescription] = useState(initialReport?.description || '');
  const [steps, setSteps] = useState(initialReport?.steps_to_reproduce || '');
  const [severity, setSeverity] = useState<BugReportSeverity>(
    initialReport?.severity || 'MEDIUM'
  );
  const [screenshotUrl, setScreenshotUrl] = useState(initialReport?.screenshot_url || '');
  const [submitting, setSubmitting] = useState(false);

  const severityOptions = useMemo(
    () =>
      Object.values(BUG_SEVERITIES).map((s) => ({
        value: s.value,
        label: t(s.i18nKey, s.defaultLabel),
      })),
    [t]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      showToast(t('requiredError', 'Please provide both title and description.'), 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          steps_to_reproduce: steps.trim(),
          severity,
          screenshot_url: screenshotUrl.trim(),
          client_metadata: initialReport?.client_metadata || captureClientDiagnostics(),
        },
        initialReport?.id
      );
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save bug report', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none">
      <form onSubmit={handleSubmit} className="@container space-y-5 pt-2 text-start">
        <div className="space-y-4">
          <CustomInput
            label={t('titleLabel', 'Issue Title')}
            value={title}
            onChange={(val: string) => setTitle(String(val ?? ''))}
            placeholder={t('titlePlaceholder', 'Short summary of the bug or unexpected behavior')}
            required
          />

          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-3">
            <CustomSelect
              label={t('severityLabel', 'Severity')}
              value={severity}
              onChange={(val: string) => setSeverity((val as BugReportSeverity) || 'MEDIUM')}
              options={severityOptions}
              searchable={false}
            />
            <CustomInput
              label={t('screenshotLabel', 'Screenshot URL (Optional)')}
              type="url"
              value={screenshotUrl}
              onChange={(val: string) => setScreenshotUrl(String(val ?? ''))}
              placeholder={t('screenshotPlaceholder', 'https://...')}
            />
          </div>

          <CustomInput
            label={t('descriptionLabel', 'Description')}
            type="textarea"
            rows={4}
            value={description}
            onChange={(val: string) => setDescription(String(val ?? ''))}
            placeholder={t('descriptionPlaceholder', 'Describe what happened and what you expected...')}
            required
          />

          <CustomInput
            label={t('stepsLabel', 'Steps to Reproduce')}
            type="textarea"
            rows={3}
            value={steps}
            onChange={(val: string) => setSteps(String(val ?? ''))}
            placeholder={t('stepsPlaceholder', '1. Go to...\n2. Click on...\n3. Observe error...')}
          />
        </div>

        <div className="p-3.5 rounded-2xl theme-bg-surface text-xs theme-text-secondary flex items-start gap-2.5 leading-relaxed">
          <AlertCircleIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
          <span>
            {t(
              'diagnosticsNote',
              'Browser, OS, current URL, and viewport diagnostics are attached automatically.'
            )}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('cancelBtn', 'Cancel')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" size="sm" loading={submitting}>
            {initialReport ? t('saveBtn', 'Save Changes') : t('createBtn', 'Submit Report')}
          </CustomButton>
        </div>
      </form>
    </DrawerContainer>
  );
};
