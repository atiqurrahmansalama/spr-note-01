import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { CheckIcon, ShieldCheckIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type HelpdeskAssignee,
  type HelpdeskTicket,
  type HelpdeskTicketCategory,
  type HelpdeskTicketFormPayload,
  type HelpdeskTicketPriority,
} from '../types';
import { useHelpdeskTranslation } from '../locales';

export interface TicketFormDrawerProps {
  initialTicket?: HelpdeskTicket | null;
  assignees: HelpdeskAssignee[];
  onSave: (payload: HelpdeskTicketFormPayload, existingId?: string) => Promise<void>;
  onClose: () => void;
}

export const TicketFormDrawer: React.FC<TicketFormDrawerProps> = ({
  initialTicket,
  assignees,
  onSave,
  onClose,
}) => {
  const { t } = useHelpdeskTranslation();
  const { showToast } = useToast();

  const [subject, setSubject] = useState(initialTicket?.subject || '');
  const [description, setDescription] = useState(initialTicket?.description || '');
  const [category, setCategory] = useState<HelpdeskTicketCategory>(
    initialTicket?.category || 'FACILITY'
  );
  const [priority, setPriority] = useState<HelpdeskTicketPriority>(
    initialTicket?.priority || 'MEDIUM'
  );
  const [assignedTo, setAssignedTo] = useState<string>(
    initialTicket?.assigned_to ? String(initialTicket.assigned_to) : ''
  );
  const [isConfidential, setIsConfidential] = useState<boolean>(
    Boolean(initialTicket?.is_confidential)
  );
  const [submitting, setSubmitting] = useState(false);

  const categoryOptions = useMemo(
    () =>
      Object.values(TICKET_CATEGORIES).map((c) => ({
        value: c.value,
        label: t(c.i18nKey, c.defaultLabel),
      })),
    [t]
  );

  const priorityOptions = useMemo(
    () =>
      Object.values(TICKET_PRIORITIES).map((p) => ({
        value: p.value,
        label: t(p.i18nKey, p.defaultLabel),
      })),
    [t]
  );

  const assigneeOptions = useMemo(
    () => [
      { value: '', label: t('unassigned', 'Unassigned') },
      ...assignees.map((a) => ({ value: a.id, label: a.name })),
    ],
    [assignees, t]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      showToast(t('requiredError', 'Please provide both subject and description.'), 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(
        {
          subject: subject.trim(),
          description: description.trim(),
          category,
          priority,
          is_confidential: isConfidential,
          assigned_to: assignedTo || null,
        },
        initialTicket?.id
      );
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save ticket', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none">
      <form onSubmit={handleSubmit} className="@container space-y-5 pt-2 text-start">
        <div className="space-y-4">
          <CustomInput
            label={t('subjectLabel', 'Subject')}
            value={subject}
            onChange={(val: string) => setSubject(String(val ?? ''))}
            placeholder={t('subjectPlaceholder', 'Brief summary of the issue or request')}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <CustomSelect
              label={t('categoryLabel', 'Category')}
              value={category}
              onChange={(val: string) => setCategory((val as HelpdeskTicketCategory) || 'GENERAL')}
              options={categoryOptions}
              searchable={false}
            />
            <CustomSelect
              label={t('priorityLabel', 'Priority')}
              value={priority}
              onChange={(val: string) => setPriority((val as HelpdeskTicketPriority) || 'MEDIUM')}
              options={priorityOptions}
              searchable={false}
            />
          </div>

          <CustomSelect
            label={t('assigneeLabel', 'Assigned To')}
            value={assignedTo}
            onChange={(val: string) => setAssignedTo(val || '')}
            options={assigneeOptions}
          />

          <CustomInput
            label={t('descriptionLabel', 'Description')}
            type="textarea"
            rows={5}
            value={description}
            onChange={(val: string) => setDescription(String(val ?? ''))}
            placeholder={t(
              'descriptionPlaceholder',
              'Provide complete details so the team can resolve this quickly...'
            )}
            required
          />
        </div>

        <button
          type="button"
          onClick={() => setIsConfidential((prev) => !prev)}
          aria-pressed={isConfidential}
          className={`w-full p-4 rounded-2xl border-0 ring-0 text-start flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            isConfidential
              ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
              : 'theme-bg-surface hover:theme-bg-elevated/40'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldCheckIcon className="w-4 h-4 theme-accent shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="text-xs font-bold theme-text-primary block">
                {t('confidentialTitle', 'Confidential / Private Ticket')}
              </span>
              <span className="text-[11px] theme-text-secondary block mt-0.5">
                {t(
                  'confidentialDesc',
                  'Visible only to you, the assignee, and campus administrators.'
                )}
              </span>
            </div>
          </div>
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-0 ${
              isConfidential ? 'theme-bg-accent theme-accent-text' : 'theme-bg-app'
            }`}
          >
            {isConfidential && <CheckIcon className="w-3 h-3" />}
          </span>
        </button>

        <div className="flex items-center justify-end gap-2 pt-2">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('cancelBtn', 'Cancel')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" size="sm" loading={submitting}>
            {initialTicket ? t('saveBtn', 'Save Changes') : t('createBtn', 'Submit Ticket')}
          </CustomButton>
        </div>
      </form>
    </DrawerContainer>
  );
};
