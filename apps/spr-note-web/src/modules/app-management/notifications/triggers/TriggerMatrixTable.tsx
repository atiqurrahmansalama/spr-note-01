import React, { useMemo } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { useNotificationsAdminTranslation } from '../locales';
import type {
  NotificationTriggerRule,
  NotificationTemplate,
  TargetRecipientRole,
  TriggerChannel,
} from '@/types/notifications';

export interface TriggerMatrixTableProps {
  matrix: NotificationTriggerRule[];
  templates: NotificationTemplate[];
  onChangeMatrix: (newMatrix: NotificationTriggerRule[]) => void;
}

const CHANNELS: { id: TriggerChannel; label: string }[] = [
  { id: 'IN_APP', label: 'In-App Bell' },
  { id: 'SMS', label: 'SMS' },
  { id: 'WHATSAPP', label: 'WhatsApp' },
  { id: 'EMAIL', label: 'Email' },
  { id: 'TELEGRAM', label: 'Telegram' },
];

const EVENT_DESCRIPTIONS: Record<string, string> = {
  STUDENT_ABSENT: 'Fired when a student is marked absent during class or residential attendance.',
  STUDENT_LATE: 'Fired when a student arrives past the configured grace threshold.',
  RESIDENTIAL_CHECKPOINT_ALERT:
    'Fired on prayer, dormitory, or residential checkpoint absence or discrepancy.',
  GATE_BUNK_ALERT: 'Fired upon campus gate biometric discrepancy or unapproved exit.',
  NEW_ADMISSION: 'Fired when a new student admission record is confirmed.',
  DAILY_REPORT_SAVED: 'Fired when daily Quran / Hifz recitation progress is logged.',
  FEE_INVOICE_DUE: 'Fired when a tuition or hostel fee invoice approaches or passes due date.',
  FEE_PAYMENT_RECEIVED: 'Fired when a student fee payment voucher is settled.',
  EXAM_RESULT_PUBLISHED: 'Fired when examination tabulation results are published to portal.',
  STAFF_LEAVE_ACTION: 'Fired when staff leave management approves or rejects a leave request.',
  GENERAL_BROADCAST: 'Fired on targeted manual campus announcements.',
  INSTITUTIONAL_ANNOUNCEMENT: 'Fired on institutional-wide official notices.',
};

export default function TriggerMatrixTable({
  matrix,
  templates,
  onChangeMatrix,
}: TriggerMatrixTableProps) {
  const { t } = useNotificationsAdminTranslation();

  const roleOptions = useMemo(
    () => [
      { value: 'GUARDIAN', label: t('triggers.roles.GUARDIAN', 'Guardian / Parent') },
      { value: 'STUDENT', label: t('triggers.roles.STUDENT', 'Student') },
      { value: 'TEACHER', label: t('triggers.roles.TEACHER', 'Class Teacher') },
      { value: 'STAFF', label: t('triggers.roles.STAFF', 'Assigned Staff') },
      { value: 'ADMIN', label: t('triggers.roles.ADMIN', 'Campus Admin') },
    ],
    [t]
  );

  const handleToggleChannel = (ruleIndex: number, channel: TriggerChannel) => {
    const updated = [...matrix];
    const currentChannels = Array.isArray(updated[ruleIndex].channels)
      ? updated[ruleIndex].channels
      : [];
    const exists = currentChannels.includes(channel);

    updated[ruleIndex] = {
      ...updated[ruleIndex],
      channels: exists
        ? currentChannels.filter((c) => c !== channel)
        : [...currentChannels, channel],
    };
    onChangeMatrix(updated);
  };

  const handleToggleEnabled = (ruleIndex: number) => {
    const updated = [...matrix];
    updated[ruleIndex] = {
      ...updated[ruleIndex],
      is_enabled: !updated[ruleIndex].is_enabled,
    };
    onChangeMatrix(updated);
  };

  const handleRoleChange = (ruleIndex: number, role: string) => {
    const updated = [...matrix];
    updated[ruleIndex] = {
      ...updated[ruleIndex],
      target_recipient_role: role as TargetRecipientRole,
    };
    onChangeMatrix(updated);
  };

  const handleTemplateChange = (ruleIndex: number, templateId: string) => {
    const updated = [...matrix];
    updated[ruleIndex] = {
      ...updated[ruleIndex],
      template: templateId || null,
    };
    onChangeMatrix(updated);
  };

  return (
    <div className="rounded-3xl border-0 theme-bg-surface overflow-hidden shadow-xs">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="theme-bg-app text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
              <th className="py-3.5 px-4">{t('triggers.colEvent', 'Event Trigger & Target Scope')}</th>
              <th className="py-3.5 px-4 min-w-[165px]">
                {t('triggers.colRecipient', 'Target Recipient')}
              </th>
              <th className="py-3.5 px-4 text-center">{t('triggers.colStatus', 'Status')}</th>
              {CHANNELS.map((ch) => (
                <th key={ch.id} className="py-3.5 px-3 text-center whitespace-nowrap">
                  {ch.label}
                </th>
              ))}
              <th className="py-3.5 px-4 min-w-[220px]">
                {t('triggers.colTemplate', 'Assigned Message Template')}
              </th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {matrix.map((rule, idx) => {
              const ruleTemplates = templates.filter(
                (tpl) =>
                  tpl.event_type === rule.event_type ||
                  tpl.event_type === 'CUSTOM' ||
                  tpl.event_type === 'GENERAL_BROADCAST'
              );
              const templateOptions = [
                {
                  value: '',
                  label: t('triggers.systemDefaultOption', 'System Built-in Default'),
                },
                ...ruleTemplates.map((tpl) => ({ value: tpl.id, label: tpl.name })),
              ];

              return (
                <tr
                  key={rule.event_type}
                  className={`transition-colors ${
                    idx % 2 === 1 ? 'theme-bg-app/45' : 'theme-bg-surface'
                  } hover:theme-bg-app/80 ${!rule.is_enabled ? 'opacity-55' : ''}`}
                >
                  {/* Event Info */}
                  <td className="py-3.5 px-4">
                    <div className="font-bold theme-text-primary">
                      {t(
                        `triggers.events.${rule.event_type}`,
                        rule.event_type_display || rule.event_type.replace(/_/g, ' ')
                      )}
                    </div>
                    <p className="text-[11px] theme-text-secondary leading-snug mt-0.5 max-w-xs">
                      {EVENT_DESCRIPTIONS[rule.event_type] ||
                        'Automated institutional workflow event.'}
                    </p>
                  </td>

                  {/* Target Recipient Role */}
                  <td className="py-3.5 px-4">
                    <CustomSelect
                      options={roleOptions}
                      value={rule.target_recipient_role || 'GUARDIAN'}
                      onChange={(val: string) => handleRoleChange(idx, val)}
                      disabled={!rule.is_enabled}
                      size="sm"
                    />
                  </td>

                  {/* Active Switch */}
                  <td className="py-3.5 px-4 text-center">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.is_enabled}
                        onChange={() => handleToggleEnabled(idx)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-neutral-300 dark:bg-neutral-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:theme-bg-accent" />
                    </label>
                  </td>

                  {/* Channel Checkboxes */}
                  {CHANNELS.map((ch) => {
                    const isChecked =
                      Array.isArray(rule.channels) && rule.channels.includes(ch.id);
                    return (
                      <td key={ch.id} className="py-3.5 px-3 text-center">
                        <div className="inline-flex justify-center">
                          <CustomCheckbox
                            checked={isChecked}
                            disabled={!rule.is_enabled}
                            onChange={() => handleToggleChannel(idx, ch.id)}
                            size="sm"
                          />
                        </div>
                      </td>
                    );
                  })}

                  {/* Template Dropdown */}
                  <td className="py-3.5 px-4">
                    <CustomSelect
                      options={templateOptions}
                      value={rule.template || ''}
                      onChange={(val: string) => handleTemplateChange(idx, val)}
                      disabled={!rule.is_enabled}
                      size="sm"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
