import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import {
  BellIcon,
  MailIcon,
  MessageSquareIcon,
  WhatsAppIcon,
  TelegramIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
  TemplateIcon,
  SettingsIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useNotificationsAdminTranslation } from '../../locales';
import type {
  NotificationGateway,
  NotificationTriggerRule,
  NotificationTemplate,
  TargetRecipientRole,
  TriggerChannel,
} from '../../types';

export interface TriggerRuleConfigDrawerProps {
  rule: NotificationTriggerRule;
  templates: NotificationTemplate[];
  availableChannels: TriggerChannel[];
  roleOptions: Array<{ value: string; label: string }>;
  onUpdate: (patch: Partial<NotificationTriggerRule>) => void;
  onClose: () => void;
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
 * TriggerRuleConfigDrawer
 * Houses Target Recipient, Assigned Message Template, System Default Reset,
 * and Delivery Channel toggles cleanly inside the Right Sidebar Drawer.
 */
export const TriggerRuleConfigDrawer: React.FC<TriggerRuleConfigDrawerProps> = ({
  rule: initialRule,
  templates,
  availableChannels,
  roleOptions,
  onUpdate,
  onClose,
}) => {
  const { t } = useNotificationsAdminTranslation();
  const [localRule, setLocalRule] = useState<NotificationTriggerRule>(initialRule);

  const ruleTemplates = useMemo(
    () =>
      templates.filter(
        (tpl) => tpl.event_type === localRule.event_type || tpl.event_type === 'CUSTOM'
      ),
    [localRule.event_type, templates]
  );

  const templateOptions = useMemo(
    () => [
      {
        value: '',
        label: t('triggers.systemDefaultOption', 'System Default'),
      },
      ...ruleTemplates.map((tpl) => ({ value: tpl.id, label: tpl.name })),
    ],
    [ruleTemplates, t]
  );

  const applyPatch = (patch: Partial<NotificationTriggerRule>) => {
    setLocalRule((prev) => ({ ...prev, ...patch }));
    onUpdate(patch);
  };

  const toggleChannel = (chId: TriggerChannel) => {
    const curr = Array.isArray(localRule.channels) ? localRule.channels : [];
    const next = curr.includes(chId) ? curr.filter((c) => c !== chId) : [...curr, chId];
    applyPatch({ channels: next });
  };

  const handleResetDefault = () => {
    applyPatch({
      target_recipient_role: 'GUARDIAN' as TargetRecipientRole,
      template: null,
      channels: ['IN_APP'],
      is_enabled: true,
    });
  };

  return (
    <DrawerContainer padding="none">
      <div className="@container space-y-5 pt-2 text-start">
        {/* Rule Status Banner */}
        <div className="p-4 rounded-3xl theme-bg-surface shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-bold theme-text-primary truncate">
              {t(
                `triggers.events.${localRule.event_type}`,
                localRule.event_type_display || localRule.event_type.replace(/_/g, ' ')
              )}
            </h4>
            <span className="text-[11px] font-mono theme-text-secondary block mt-0.5">
              {localRule.event_type}
            </span>
          </div>
          <CompactSwitch
            checked={Boolean(localRule.is_enabled)}
            ariaLabel={localRule.event_type}
            onToggle={() => applyPatch({ is_enabled: !localRule.is_enabled })}
          />
        </div>

        {/* Recipient & Template Configuration */}
        <div className="space-y-4">
          <CustomSelect
            label={t('triggers.colRecipient', 'Target Recipient')}
            icon={UsersIcon}
            options={roleOptions}
            value={localRule.target_recipient_role || 'GUARDIAN'}
            onChange={(val: string) =>
              applyPatch({ target_recipient_role: val as TargetRecipientRole })
            }
            disabled={!localRule.is_enabled}
          />

          <CustomSelect
            label={t('triggers.colTemplate', 'Assigned Message Template')}
            icon={TemplateIcon}
            options={templateOptions}
            value={localRule.template || ''}
            onChange={(val: string) => applyPatch({ template: val || null })}
            disabled={!localRule.is_enabled}
          />
        </div>

        {/* Delivery Channels */}
        <div className="space-y-2.5">
          <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary block">
            {t('triggers.deliveryChannelsLabel', 'Active Delivery Channels')}
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {availableChannels.map((chId) => {
              const meta = CHANNEL_META[chId];
              const Icon = meta.Icon;
              const isChecked = (localRule.channels || []).includes(chId);
              return (
                <div
                  key={chId}
                  className={`px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 transition-colors ${
                    isChecked
                      ? 'bg-[var(--accent-main)]/15 theme-accent'
                      : 'theme-bg-surface theme-text-secondary'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-semibold truncate">
                      {t(`triggers.channels.${chId}`, meta.label)}
                    </span>
                  </div>
                  <CompactSwitch
                    checked={isChecked}
                    disabled={!localRule.is_enabled}
                    ariaLabel={`${localRule.event_type} ${meta.label}`}
                    onToggle={() => toggleChannel(chId)}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-2">
          <CustomButton
            type="button"
            variant="ghost"
            size="sm"
            icon={RefreshIcon}
            onClick={handleResetDefault}
          >
            {t('triggers.resetRuleDefault', 'Reset Default')}
          </CustomButton>
          <CustomButton type="button" variant="primary" size="sm" onClick={onClose}>
            {t('triggers.doneBtn', 'Done')}
          </CustomButton>
        </div>
      </div>
    </DrawerContainer>
  );
};

export type { NotificationGateway, NotificationTriggerRule, NotificationTemplate, TriggerChannel };
