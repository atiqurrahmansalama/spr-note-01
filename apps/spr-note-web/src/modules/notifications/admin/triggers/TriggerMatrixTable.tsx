import React, { useMemo } from 'react';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DataCardGrid from '@/components/ui/DataCardGrid';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import {
  BellIcon,
  MailIcon,
  MessageSquareIcon,
  WhatsAppIcon,
  TelegramIcon,
  SparklesIcon,
  UserIcon,
  SettingsIcon,
} from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useNotificationsAdminTranslation } from '../../locales';
import { TriggerRuleConfigDrawer } from './TriggerRuleConfigDrawer';
import type {
  NotificationGateway,
  NotificationTriggerRule,
  NotificationTemplate,
  TriggerChannel,
} from '../../types';

export type TriggerMatrixViewMode = 'table' | 'card';

export interface TriggerMatrixTableProps {
  matrix: NotificationTriggerRule[];
  templates: NotificationTemplate[];
  gateways?: NotificationGateway[];
  viewMode?: TriggerMatrixViewMode;
  onChangeMatrix: (newMatrix: NotificationTriggerRule[]) => void;
}

const CHANNEL_META: Record<
  TriggerChannel,
  { label: string; shortLabel: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  IN_APP: { label: 'In-App', shortLabel: 'App', Icon: BellIcon },
  SMS: { label: 'SMS', shortLabel: 'SMS', Icon: MessageSquareIcon },
  WHATSAPP: { label: 'WhatsApp', shortLabel: 'WA', Icon: WhatsAppIcon },
  EMAIL: { label: 'Email', shortLabel: 'Mail', Icon: MailIcon },
  TELEGRAM: { label: 'Telegram', shortLabel: 'TG', Icon: TelegramIcon },
  PUSH_FCM: { label: 'Push', shortLabel: 'Push', Icon: BellIcon },
};

const GATEWAY_TYPE_TO_CHANNEL: Record<string, TriggerChannel | undefined> = {
  SMS: 'SMS',
  WHATSAPP: 'WHATSAPP',
  SMTP_EMAIL: 'EMAIL',
  EMAIL: 'EMAIL',
  TELEGRAM: 'TELEGRAM',
  PUSH_FCM: 'PUSH_FCM',
};

const LIVE_TRIGGER_SET = new Set(['NEW_ADMISSION', 'DAILY_REPORT_SAVED']);

const EVENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  NEW_ADMISSION: UserIcon,
  DAILY_REPORT_SAVED: SparklesIcon,
};

const CompactSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onToggle: () => void;
}> = ({ checked, disabled = false, ariaLabel, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={onToggle}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center px-0.5 rounded-full border-0 ring-0 transition-colors duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none ${
      checked ? 'theme-bg-accent' : 'bg-black/15 dark:bg-white/15'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ${
        checked ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
      }`}
    />
  </button>
);

/**
 * TriggerMatrixTable
 * Zero-horizontal-scroll table layout on desktop:
 * Trigger Event (with recipient/template subtitle) + Status + compact switch-only channel columns
 * + 3-dot ActionMenu opening TriggerRuleConfigDrawer for Recipient / Template / Default config.
 */
export default function TriggerMatrixTable({
  matrix,
  templates,
  gateways = [],
  viewMode = 'table',
  onChangeMatrix,
}: TriggerMatrixTableProps) {
  const { t } = useNotificationsAdminTranslation();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();

  const availableChannels = useMemo<TriggerChannel[]>(() => {
    const activeSet = new Set<TriggerChannel>(['IN_APP']);
    (gateways || []).forEach((gw) => {
      if (!gw || !gw.is_active) return;
      const mapped = GATEWAY_TYPE_TO_CHANNEL[String(gw.gateway_type || '').toUpperCase()];
      if (mapped) activeSet.add(mapped);
    });
    const order: TriggerChannel[] = ['IN_APP', 'SMS', 'WHATSAPP', 'EMAIL', 'TELEGRAM', 'PUSH_FCM'];
    return order.filter((ch) => activeSet.has(ch));
  }, [gateways]);

  const roleOptions = useMemo(
    () => [
      { value: 'GUARDIAN', label: t('triggers.roles.GUARDIAN', 'Guardian') },
      { value: 'STUDENT', label: t('triggers.roles.STUDENT', 'Student') },
      { value: 'TEACHER', label: t('triggers.roles.TEACHER', 'Teacher') },
      { value: 'STAFF', label: t('triggers.roles.STAFF', 'Staff') },
      { value: 'ADMIN', label: t('triggers.roles.ADMIN', 'Admin') },
    ],
    [t]
  );

  const liveMatrix = useMemo(
    () =>
      Array.isArray(matrix)
        ? matrix.filter((r) => r && LIVE_TRIGGER_SET.has(r.event_type))
        : [],
    [matrix]
  );

  const updateRule = (eventType: string, patch: Partial<NotificationTriggerRule>) => {
    onChangeMatrix(
      matrix.map((rule) => (rule.event_type === eventType ? { ...rule, ...patch } : rule))
    );
  };

  const handleToggleChannel = (eventType: string, channel: TriggerChannel) => {
    const target = matrix.find((r) => r.event_type === eventType);
    if (!target) return;
    const curr = Array.isArray(target.channels) ? target.channels : [];
    const next = curr.includes(channel) ? curr.filter((c) => c !== channel) : [...curr, channel];
    updateRule(eventType, { channels: next });
  };

  const openConfigDrawer = (rule: NotificationTriggerRule) => {
    openRightSidebar({
      drawerKey: `trigger-rule-cfg-${rule.event_type}`,
      title: t(
        `triggers.events.${rule.event_type}`,
        rule.event_type_display || rule.event_type.replace(/_/g, ' ')
      ),
      category: t('triggers.bannerTitle', 'Trigger Rules'),
      width: 'md',
      content: (
        <TriggerRuleConfigDrawer
          key={`trigger-drawer-${rule.event_type}`}
          rule={rule}
          templates={templates}
          availableChannels={availableChannels}
          roleOptions={roleOptions}
          onUpdate={(patch) => updateRule(rule.event_type, patch)}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const getRuleSummary = (rule: NotificationTriggerRule) => {
    const roleLabel =
      roleOptions.find((r) => r.value === rule.target_recipient_role)?.label ||
      rule.target_recipient_role ||
      'Guardian';
    const tplName = rule.template
      ? templates.find((tpl) => tpl.id === rule.template)?.name || 'Custom'
      : t('triggers.systemDefaultOption', 'System Default');
    return `${roleLabel} · ${tplName}`;
  };

  const columns = useMemo<Column<NotificationTriggerRule>[]>(() => {
    const channelColumns: Column<NotificationTriggerRule>[] = availableChannels.map((chId) => {
      const meta = CHANNEL_META[chId];
      const Icon = meta.Icon;
      return {
        key: `channel_${chId}`,
        header: (
          <div className="flex flex-col items-center justify-center gap-0.5 py-0.5" title={t(`triggers.channels.${chId}`, meta.label)}>
            <Icon className="w-3.5 h-3.5 theme-accent shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wide whitespace-nowrap">
              {meta.shortLabel}
            </span>
          </div>
        ),
        align: 'center',
        width: 58,
        render: (rule) => {
          const isChecked = (rule.channels || []).includes(chId);
          return (
            <div className="flex justify-center py-2.5">
              <CompactSwitch
                checked={isChecked}
                disabled={!rule.is_enabled}
                ariaLabel={`${rule.event_type} ${meta.label}`}
                onToggle={() => handleToggleChannel(rule.event_type, chId)}
              />
            </div>
          );
        },
      };
    });

    return [
      {
        key: 'event',
        header: t('triggers.colEvent', 'Trigger Event'),
        minWidth: 210,
        render: (rule) => {
          const EventIcon = EVENT_ICONS[rule.event_type] || SparklesIcon;
          return (
            <div className="flex items-center gap-3 min-w-0 py-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  rule.is_enabled
                    ? 'bg-[var(--accent-main)]/15 theme-accent'
                    : 'theme-bg-app theme-text-secondary'
                }`}
              >
                <EventIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold theme-text-primary truncate">
                  {t(
                    `triggers.events.${rule.event_type}`,
                    rule.event_type_display || rule.event_type.replace(/_/g, ' ')
                  )}
                </div>
                <div className="text-[11px] theme-text-secondary truncate mt-0.5">
                  {getRuleSummary(rule)}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: 'is_enabled',
        header: t('triggers.colStatus', 'Active'),
        align: 'center',
        width: 64,
        render: (rule) => (
          <div className="flex justify-center py-2.5">
            <CompactSwitch
              checked={Boolean(rule.is_enabled)}
              ariaLabel={rule.event_type}
              onToggle={() => updateRule(rule.event_type, { is_enabled: !rule.is_enabled })}
            />
          </div>
        ),
      },
      ...channelColumns,
      {
        key: 'actions',
        header: '',
        align: 'right',
        width: 52,
        sticky: false,
        cellClassName: '!bg-transparent',
        headerClassName: '!bg-transparent',
        render: (rule) => (
          <div className="flex justify-end py-2.5" onClick={(e) => e.stopPropagation()}>
            <ActionMenu
              size="sm"
              align="right"
              items={[
                {
                  label: t('triggers.configureRule', 'Configure Rule'),
                  icon: SettingsIcon,
                  onClick: () => openConfigDrawer(rule),
                },
              ]}
            />
          </div>
        ),
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableChannels, matrix, roleOptions, t, templates]);

  if (liveMatrix.length === 0) {
    return (
      <div className="p-8 rounded-3xl theme-bg-surface border-0 text-center space-y-2 shadow-xs">
        <div className="w-10 h-10 rounded-2xl theme-bg-app flex items-center justify-center mx-auto theme-accent">
          <SparklesIcon className="w-5 h-5" />
        </div>
        <h4 className="text-sm font-bold theme-text-primary">
          {t('triggers.emptyTitle', 'No Live Triggers Available')}
        </h4>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {viewMode === 'card' ? (
        <DataCardGrid
          data={liveMatrix}
          keyExtractor={(row) => row.event_type}
          gridClassName="grid grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3 gap-4"
          renderCard={(rule) => {
            const EventIcon = EVENT_ICONS[rule.event_type] || SparklesIcon;
            const activeChannels = Array.isArray(rule.channels) ? rule.channels : [];
            return (
              <article
                key={rule.event_type}
                className={`rounded-3xl theme-bg-surface border-0 ring-0 shadow-xs p-4 @[480px]:p-5 space-y-3.5 transition-opacity duration-200 ${
                  rule.is_enabled ? 'opacity-100' : 'opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        rule.is_enabled
                          ? 'bg-[var(--accent-main)]/15 theme-accent'
                          : 'theme-bg-app theme-text-secondary'
                      }`}
                    >
                      <EventIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold theme-text-primary truncate">
                        {t(
                          `triggers.events.${rule.event_type}`,
                          rule.event_type_display || rule.event_type.replace(/_/g, ' ')
                        )}
                      </h4>
                      <span className="text-[11px] theme-text-secondary truncate block mt-0.5">
                        {getRuleSummary(rule)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <CompactSwitch
                      checked={Boolean(rule.is_enabled)}
                      ariaLabel={rule.event_type}
                      onToggle={() => updateRule(rule.event_type, { is_enabled: !rule.is_enabled })}
                    />
                    <ActionMenu
                      size="xs"
                      align="right"
                      items={[
                        {
                          label: t('triggers.configureRule', 'Configure Rule'),
                          icon: SettingsIcon,
                          onClick: () => openConfigDrawer(rule),
                        },
                      ]}
                    />
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 pt-0.5">
                  {availableChannels.map((chId) => {
                    const meta = CHANNEL_META[chId];
                    const Icon = meta.Icon;
                    const isChecked = activeChannels.includes(chId);
                    return (
                      <div
                        key={chId}
                        className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors border-0 ring-0 shrink-0 ${
                          isChecked
                            ? 'bg-[var(--accent-main)]/12 theme-accent'
                            : 'theme-bg-app theme-text-secondary'
                        }`}
                      >
                        <CustomCheckbox
                          size="sm"
                          checked={isChecked}
                          disabled={!rule.is_enabled}
                          onChange={() => handleToggleChannel(rule.event_type, chId)}
                          label={
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap">
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{t(`triggers.channels.${chId}`, meta.shortLabel)}</span>
                            </span>
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          }}
        />
      ) : (
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs overflow-clip">
          <DataTable
            columns={columns}
            data={liveMatrix}
            keyExtractor={(row) => row.event_type}
            onRowClick={openConfigDrawer}
            emptyTitle={t('triggers.emptyTitle', 'No Live Triggers Available')}
            emptyIcon={SparklesIcon}
            transparent
          />
        </div>
      )}

      {availableChannels.length === 1 && (
        <p className="text-[11px] theme-text-secondary italic px-1">
          Activate gateways in Push &amp; SMS Gateways to enable SMS, WhatsApp, Email, Telegram, or Push switches.
        </p>
      )}
    </div>
  );
}
