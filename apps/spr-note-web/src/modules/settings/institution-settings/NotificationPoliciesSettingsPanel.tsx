import React, { useEffect, useRef, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import {
  AlertCircleIcon,
  CheckIcon,
  ClockIcon,
  MoonIcon,
  RefreshIcon,
  ShieldCheckIcon,
} from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import {
  DISPATCH_DELAY_PRESETS,
  notificationPoliciesStore,
  type NotificationPolicyConfig,
} from '@/stores/notificationPoliciesStore';
import { useNotificationPoliciesTranslation } from './locales';

interface ToggleCardProps {
  active: boolean;
  title: string;
  description: string;
  onToggle: () => void;
}

const PolicyToggleCard: React.FC<ToggleCardProps> = ({
  active,
  title,
  description,
  onToggle,
}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={active}
    className={`w-full p-4 rounded-2xl border-0 ring-0 text-start flex items-center justify-between gap-4 transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
        : 'theme-bg-app hover:theme-bg-elevated/40'
    }`}
  >
    <div className="min-w-0">
      <span className="text-sm font-bold theme-text-primary block">{title}</span>
      <span className="text-xs theme-text-secondary block mt-0.5 leading-relaxed">
        {description}
      </span>
    </div>
    <span
      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors border-0 ${
        active
          ? 'theme-bg-accent theme-accent-text shadow-xs'
          : 'theme-bg-surface'
      }`}
    >
      {active && <CheckIcon className="w-3 h-3" />}
    </span>
  </button>
);

export const NotificationPoliciesSettingsPanel: React.FC = () => {
  const { t, formatNumber } = useNotificationPoliciesTranslation();
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;

  const [policy, setPolicy] = useState<NotificationPolicyConfig>(() =>
    notificationPoliciesStore.getPolicies(activeTenantId)
  );
  const [savedVisible, setSavedVisible] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPolicy(notificationPoliciesStore.getPolicies(activeTenantId));
  }, [activeTenantId]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const flashSaved = () => {
    setSavedVisible(true);
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setSavedVisible(false), 1800);
  };

  const updatePolicy = (patch: Partial<NotificationPolicyConfig>) => {
    const next = notificationPoliciesStore.savePolicies(activeTenantId, patch);
    setPolicy(next);
    flashSaved();
  };

  const handleReset = () => {
    const next = notificationPoliciesStore.resetPolicies(activeTenantId);
    setPolicy(next);
    flashSaved();
    showToast(t('resetToast', 'Default notification policies restored'), 'info');
  };

  const delayMinutes = policy.trigger_dispatch_delay_minutes;

  return (
    <div className="@container space-y-5 w-full text-start">
      {/* Compact Header Strip with Auto-Save Indicator & Reset Action */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h2 className="text-base font-bold theme-text-primary">
            {t('title', 'Notification Timing & Policies')}
          </h2>
          <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
            {t(
              'subtitle',
              'Control how long notifications wait after an event trigger, quiet hours, duplicate protection, and automatic retry behavior.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {savedVisible && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CheckIcon className="w-3 h-3" />
              <span>{t('saved', 'Saved')}</span>
            </span>
          )}
          <CustomButton
            type="button"
            variant="ghost"
            size="sm"
            icon={RefreshIcon}
            onClick={handleReset}
          >
            {t('resetDefaults', 'Reset Defaults')}
          </CustomButton>
        </div>
      </div>

      {/* Section 1: Trigger Dispatch Delay */}
      <section className="p-5 @[520px]:p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
            <ClockIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary">
              {t('delaySectionTitle', 'Trigger Dispatch Delay')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'delaySectionDesc',
                'Set a grace window after an automated trigger fires before dispatching notifications. Helps avoid premature alerts while teachers or admins finish editing.'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-end">
          <CustomInput
            type="number"
            min={0}
            max={1440}
            step={1}
            label={t('delayInputLabel', 'Dispatch Delay After Trigger')}
            value={String(delayMinutes)}
            onChange={(val: string) => {
              const parsed = val === '' ? 0 : Math.max(0, Math.min(1440, parseInt(String(val), 10) || 0));
              updatePolicy({ trigger_dispatch_delay_minutes: parsed });
            }}
            placeholder={t('delayInputPlaceholder', '0')}
            unit={t('minutesUnit', 'min')}
          />

          <div className="flex flex-wrap gap-2">
            {DISPATCH_DELAY_PRESETS.map((preset) => {
              const isSelected = delayMinutes === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updatePolicy({ trigger_dispatch_delay_minutes: preset })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border-0 ring-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent'
                      : 'theme-bg-app theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated/40'
                  }`}
                >
                  {preset === 0
                    ? t('presetInstant', 'Instant')
                    : t('presetMinutes', '{{count}}m', { count: formatNumber(preset) })}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-3.5 py-2.5 rounded-2xl theme-bg-app text-xs font-medium theme-text-secondary">
          {delayMinutes === 0
            ? t('delayStatusInstant', 'Notifications dispatch immediately when a trigger fires.')
            : t(
                'delayStatusDelayed',
                'Notifications wait {{count}} minute(s) after a trigger fires before dispatching.',
                { count: formatNumber(delayMinutes) }
              )}
        </div>
      </section>

      {/* Section 2: Quiet Hours */}
      <section className="p-5 @[520px]:p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl theme-bg-app theme-text-primary flex items-center justify-center shrink-0">
            <MoonIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary">
              {t('quietHoursTitle', 'Quiet Hours & Delivery Window')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'quietHoursDesc',
                'Pause non-urgent outbound alerts during late-night or rest periods to respect families and staff.'
              )}
            </p>
          </div>
        </div>

        <PolicyToggleCard
          active={policy.quiet_hours_enabled}
          title={t('quietHoursToggleTitle', 'Enable Quiet Hours (Do Not Disturb)')}
          description={t(
            'quietHoursToggleDesc',
            'Hold outbound SMS, WhatsApp, and email alerts until the quiet window ends.'
          )}
          onToggle={() =>
            updatePolicy({ quiet_hours_enabled: !policy.quiet_hours_enabled })
          }
        />

        {policy.quiet_hours_enabled && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <CustomInput
              type="time"
              label={t('quietStartLabel', 'Start Time')}
              value={policy.quiet_hours_start}
              onChange={(val: string) =>
                updatePolicy({ quiet_hours_start: String(val || '22:00') })
              }
            />
            <CustomInput
              type="time"
              label={t('quietEndLabel', 'End Time')}
              value={policy.quiet_hours_end}
              onChange={(val: string) =>
                updatePolicy({ quiet_hours_end: String(val || '07:00') })
              }
            />
          </div>
        )}
      </section>

      {/* Section 3: Reliability & Duplicate Protection */}
      <section className="p-5 @[520px]:p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm @[520px]:text-base font-bold theme-text-primary">
              {t('reliabilityTitle', 'Duplicate Protection & Retry Rules')}
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
              {t(
                'reliabilityDesc',
                'Prevent repeated alerts for the same event and control recovery attempts for failed gateway deliveries.'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <CustomInput
            type="number"
            min={0}
            max={1440}
            step={1}
            label={t('duplicateWindowLabel', 'Duplicate Suppression Window')}
            value={String(policy.duplicate_suppression_minutes)}
            onChange={(val: string) => {
              const parsed = val === '' ? 0 : Math.max(0, Math.min(1440, parseInt(String(val), 10) || 0));
              updatePolicy({ duplicate_suppression_minutes: parsed });
            }}
            placeholder={t('duplicateWindowPlaceholder', '5')}
            unit={t('minutesUnit', 'min')}
          />

          <CustomInput
            type="number"
            min={0}
            max={5}
            step={1}
            disabled={!policy.auto_retry_failed}
            label={t('maxRetriesLabel', 'Max Retry Attempts')}
            value={String(policy.max_retry_attempts)}
            onChange={(val: string) => {
              const parsed = val === '' ? 0 : Math.max(0, Math.min(5, parseInt(String(val), 10) || 0));
              updatePolicy({ max_retry_attempts: parsed });
            }}
            placeholder={t('maxRetriesPlaceholder', '2')}
            unit={t('retriesUnit', 'tries')}
          />
        </div>

        <div className="space-y-3">
          <PolicyToggleCard
            active={policy.auto_retry_failed}
            title={t('autoRetryTitle', 'Auto-Retry Failed Dispatches')}
            description={t(
              'autoRetryDesc',
              'Automatically re-attempt failed SMS, WhatsApp, or email sends up to the configured limit.'
            )}
            onToggle={() =>
              updatePolicy({ auto_retry_failed: !policy.auto_retry_failed })
            }
          />

          <PolicyToggleCard
            active={policy.digest_mode_enabled}
            title={t('digestTitle', 'Digest Mode for Low-Priority Alerts')}
            description={t(
              'digestDesc',
              'Bundle informational notifications instead of firing separate alerts for each event.'
            )}
            onToggle={() =>
              updatePolicy({ digest_mode_enabled: !policy.digest_mode_enabled })
            }
          />
        </div>
      </section>

      {/* Honest Storage Scope Notice */}
      <div className="px-4 py-3 rounded-2xl theme-bg-surface shadow-xs border-0 flex items-start gap-2.5 text-xs theme-text-secondary leading-relaxed">
        <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5 theme-accent" />
        <span>
          {t(
            'localPolicyNote',
            'These policies are stored locally per campus. Server-side delayed dispatch queueing requires connecting these values to the backend scheduled notification worker.'
          )}
        </span>
      </div>
    </div>
  );
};

export default NotificationPoliciesSettingsPanel;
