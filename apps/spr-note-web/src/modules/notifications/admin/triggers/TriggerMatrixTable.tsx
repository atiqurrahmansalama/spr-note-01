import React, { useMemo } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  BellIcon,
  MailIcon,
  MessageSquareIcon,
  WhatsAppIcon,
  TelegramIcon,
  CheckIcon,
  UsersIcon,
  TemplateIcon,
  SparklesIcon,
  UserIcon,
} from '@/components/ui/Icons';
import { useNotificationsAdminTranslation } from '../../locales';
import type {
  NotificationTriggerRule,
  NotificationTemplate,
  TargetRecipientRole,
  TriggerChannel,
} from '../../types';

export interface TriggerMatrixTableProps {
  matrix: NotificationTriggerRule[];
  templates: NotificationTemplate[];
  onChangeMatrix: (newMatrix: NotificationTriggerRule[]) => void;
}

const CHANNEL_DEFS: {
  id: TriggerChannel;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'IN_APP', label: 'In-App Bell', Icon: BellIcon },
  { id: 'SMS', label: 'SMS', Icon: MessageSquareIcon },
  { id: 'WHATSAPP', label: 'WhatsApp', Icon: WhatsAppIcon },
  { id: 'EMAIL', label: 'Email', Icon: MailIcon },
  { id: 'TELEGRAM', label: 'Telegram', Icon: TelegramIcon },
];

const LIVE_TRIGGER_SET = new Set(['NEW_ADMISSION', 'DAILY_REPORT_SAVED']);

const EVENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  NEW_ADMISSION: UserIcon,
  DAILY_REPORT_SAVED: SparklesIcon,
};

const DEFAULT_EVENT_DESCRIPTIONS: Record<string, string> = {
  NEW_ADMISSION:
    'Fires automatically when a new student admission is created, enrolled online, or approved.',
  DAILY_REPORT_SAVED:
    'Fires automatically when a daily recitation / progress report is submitted or updated.',
};

/**
 * TriggerMatrixTable
 * Borderless, container-responsive card matrix for live automated notification triggers.
 */
export default function TriggerMatrixTable({
  matrix,
  templates,
  onChangeMatrix,
}: TriggerMatrixTableProps) {
  const { t, formatNumber } = useNotificationsAdminTranslation();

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

  const liveMatrix = useMemo(
    () => (Array.isArray(matrix) ? matrix.filter((r) => r && LIVE_TRIGGER_SET.has(r.event_type)) : []),
    [matrix]
  );

  const handleToggleChannel = (eventType: string, channel: TriggerChannel) => {
    const updated = matrix.map((rule) => {
      if (rule.event_type !== eventType) return rule;
      const currentChannels = Array.isArray(rule.channels) ? rule.channels : [];
      const exists = currentChannels.includes(channel);
      return {
        ...rule,
        channels: exists
          ? currentChannels.filter((c) => c !== channel)
          : [...currentChannels, channel],
      };
    });
    onChangeMatrix(updated);
  };

  const handleToggleEnabled = (eventType: string) => {
    const updated = matrix.map((rule) =>
      rule.event_type === eventType ? { ...rule, is_enabled: !rule.is_enabled } : rule
    );
    onChangeMatrix(updated);
  };

  const handleRoleChange = (eventType: string, role: string) => {
    const updated = matrix.map((rule) =>
      rule.event_type === eventType
        ? { ...rule, target_recipient_role: role as TargetRecipientRole }
        : rule
    );
    onChangeMatrix(updated);
  };

  const handleTemplateChange = (eventType: string, templateId: string) => {
    const updated = matrix.map((rule) =>
      rule.event_type === eventType ? { ...rule, template: templateId || null } : rule
    );
    onChangeMatrix(updated);
  };

  if (liveMatrix.length === 0) {
    return (
      <div className="p-10 theme-radius-card theme-bg-surface border-0 text-center space-y-2 shadow-xs">
        <div className="w-12 h-12 rounded-2xl theme-bg-app flex items-center justify-center mx-auto theme-accent">
          <SparklesIcon className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-bold theme-text-primary">
          {t('triggers.emptyTitle', 'No Live Triggers Available')}
        </h4>
        <p className="text-xs theme-text-secondary max-w-md mx-auto">
          {t(
            'triggers.emptyDesc',
            'Sync default templates to initialize active institutional trigger rules.'
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {liveMatrix.map((rule) => {
        const EventIcon = EVENT_ICONS[rule.event_type] || SparklesIcon;
        const activeChannels = Array.isArray(rule.channels) ? rule.channels : [];
        const ruleTemplates = templates.filter(
          (tpl) => tpl.event_type === rule.event_type || tpl.event_type === 'CUSTOM'
        );
        const templateOptions = [
          {
            value: '',
            label: t('triggers.systemDefaultOption', 'System Built-in Default'),
          },
          ...ruleTemplates.map((tpl) => ({ value: tpl.id, label: tpl.name })),
        ];

        return (
          <article
            key={rule.event_type}
            className={`theme-radius-card theme-bg-surface border-0 ring-0 shadow-xs p-5 @[640px]:p-6 space-y-5 transition-opacity duration-200 ${
              rule.is_enabled ? 'opacity-100' : 'opacity-70'
            }`}
          >
            {/* Card Header: Event Identity + Status Toggle */}
            <div className="flex flex-col @[540px]:flex-row @[540px]:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                    rule.is_enabled
                      ? 'bg-[var(--accent-main)]/15 theme-accent'
                      : 'theme-bg-app theme-text-secondary'
                  }`}
                >
                  <EventIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm @[580px]:text-[15px] font-bold theme-text-primary leading-snug">
                      {t(
                        `triggers.events.${rule.event_type}`,
                        rule.event_type_display || rule.event_type.replace(/_/g, ' ')
                      )}
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 ${
                        rule.is_enabled
                          ? 'bg-[var(--accent-main)]/15 theme-accent'
                          : 'theme-bg-app theme-text-secondary'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          rule.is_enabled ? 'theme-bg-accent' : 'bg-current opacity-50'
                        }`}
                      />
                      {rule.is_enabled
                        ? t('triggers.statusActive', 'Active')
                        : t('triggers.statusPaused', 'Paused')}
                    </span>
                  </div>
                  <p className="text-xs theme-text-secondary leading-relaxed max-w-2xl">
                    {t(
                      `triggers.descriptions.${rule.event_type}`,
                      DEFAULT_EVENT_DESCRIPTIONS[rule.event_type] || ''
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-end @[540px]:self-start">
                <span className="text-[11px] font-semibold theme-text-secondary">
                  {t('triggers.colStatus', 'Status')}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.is_enabled}
                  onClick={() => handleToggleEnabled(rule.event_type)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center px-0.5 cursor-pointer rounded-full border-0 ring-0 transition-colors duration-200 focus:outline-none ${
                    rule.is_enabled ? 'theme-bg-accent' : 'bg-black/15 dark:bg-white/15'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                      rule.is_enabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Soft-Surface Configuration Well */}
            <div className="theme-bg-app theme-radius-card-inner border-0 p-4 @[640px]:p-5 space-y-4">
              {/* Recipient & Assigned Template */}
              <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                    <UsersIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                    <span>{t('triggers.colRecipient', 'Target Recipient')}</span>
                  </label>
                  <CustomSelect
                    options={roleOptions}
                    value={rule.target_recipient_role || 'GUARDIAN'}
                    onChange={(val: string) => handleRoleChange(rule.event_type, val)}
                    disabled={!rule.is_enabled}
                    size="sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                    <TemplateIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                    <span>{t('triggers.colTemplate', 'Assigned Message Template')}</span>
                  </label>
                  <CustomSelect
                    options={templateOptions}
                    value={rule.template || ''}
                    onChange={(val: string) => handleTemplateChange(rule.event_type, val)}
                    disabled={!rule.is_enabled}
                    size="sm"
                  />
                </div>
              </div>

              {/* Delivery Channels Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                    {t('triggers.deliveryChannelsLabel', 'Active Delivery Channels')}
                  </span>
                  <span className="text-[11px] font-medium theme-text-secondary">
                    {t('triggers.selectedChannelsCount', '{{count}} selected', {
                      count: formatNumber(activeChannels.length),
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-2 @[520px]:grid-cols-3 @[860px]:grid-cols-5 gap-2.5">
                  {CHANNEL_DEFS.map(({ id, label, Icon }) => {
                    const isChecked = activeChannels.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={!rule.is_enabled}
                        onClick={() => handleToggleChannel(rule.event_type, id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border-0 ring-0 transition-all duration-150 cursor-pointer disabled:cursor-not-allowed text-start ${
                          isChecked
                            ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-semibold'
                            : 'theme-bg-surface hover:theme-bg-elevated/50 theme-text-secondary'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="text-xs truncate">
                            {t(`triggers.channels.${id}`, label)}
                          </span>
                        </span>
                        <span
                          className={`w-4.5 h-4.5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                            isChecked
                              ? 'theme-bg-accent theme-accent-text shadow-2xs'
                              : 'theme-bg-app opacity-60'
                          }`}
                        >
                          {isChecked && <CheckIcon className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
