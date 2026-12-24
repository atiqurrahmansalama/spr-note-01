/**
 * TaleemOS — Tenant-Scoped Notification Policies Store
 * ====================================================
 * Persists institution-level notification delivery timing, quiet hours,
 * duplicate suppression, and retry defaults under a strict tenant-scoped key.
 */

export interface NotificationPolicyConfig {
  /** Minutes to wait after an event trigger fires before dispatching (0 = instant). */
  trigger_dispatch_delay_minutes: number;
  /** Suppress outbound alerts during quiet hours window. */
  quiet_hours_enabled: boolean;
  /** Quiet hours start time in 24h HH:mm format. */
  quiet_hours_start: string;
  /** Quiet hours end time in 24h HH:mm format. */
  quiet_hours_end: string;
  /** Prevent identical alerts to the same recipient within this window (0 = disabled). */
  duplicate_suppression_minutes: number;
  /** Automatically retry failed outbound dispatches. */
  auto_retry_failed: boolean;
  /** Maximum automatic retry attempts when auto-retry is enabled. */
  max_retry_attempts: number;
  /** Group low-priority informational alerts into a consolidated digest. */
  digest_mode_enabled: boolean;
  updated_at?: string;
}

export const DISPATCH_DELAY_PRESETS = [0, 2, 5, 15, 30, 60] as const;

export const DEFAULT_NOTIFICATION_POLICIES: NotificationPolicyConfig = {
  trigger_dispatch_delay_minutes: 0,
  quiet_hours_enabled: false,
  quiet_hours_start: '22:00',
  quiet_hours_end: '07:00',
  duplicate_suppression_minutes: 5,
  auto_retry_failed: true,
  max_retry_attempts: 2,
  digest_mode_enabled: false,
};

function resolveStorageKey(tenantId?: string | null): string {
  return `spr_notification_policies_${tenantId || 'default'}_v1`;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeConfig(raw: Partial<NotificationPolicyConfig> | null | undefined): NotificationPolicyConfig {
  const merged = {
    ...DEFAULT_NOTIFICATION_POLICIES,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };

  return {
    ...merged,
    trigger_dispatch_delay_minutes: clampNumber(
      merged.trigger_dispatch_delay_minutes,
      DEFAULT_NOTIFICATION_POLICIES.trigger_dispatch_delay_minutes,
      0,
      1440
    ),
    duplicate_suppression_minutes: clampNumber(
      merged.duplicate_suppression_minutes,
      DEFAULT_NOTIFICATION_POLICIES.duplicate_suppression_minutes,
      0,
      1440
    ),
    max_retry_attempts: clampNumber(
      merged.max_retry_attempts,
      DEFAULT_NOTIFICATION_POLICIES.max_retry_attempts,
      0,
      5
    ),
    quiet_hours_enabled: Boolean(merged.quiet_hours_enabled),
    auto_retry_failed: Boolean(merged.auto_retry_failed),
    digest_mode_enabled: Boolean(merged.digest_mode_enabled),
    quiet_hours_start: merged.quiet_hours_start || DEFAULT_NOTIFICATION_POLICIES.quiet_hours_start,
    quiet_hours_end: merged.quiet_hours_end || DEFAULT_NOTIFICATION_POLICIES.quiet_hours_end,
  };
}

export const notificationPoliciesStore = {
  getPolicies(tenantId?: string | null): NotificationPolicyConfig {
    try {
      const raw = localStorage.getItem(resolveStorageKey(tenantId));
      if (!raw) return { ...DEFAULT_NOTIFICATION_POLICIES };
      return normalizeConfig(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_NOTIFICATION_POLICIES };
    }
  },

  savePolicies(
    tenantId: string | null | undefined,
    patch: Partial<NotificationPolicyConfig>
  ): NotificationPolicyConfig {
    const next = normalizeConfig({
      ...this.getPolicies(tenantId),
      ...patch,
      updated_at: new Date().toISOString(),
    });
    try {
      localStorage.setItem(resolveStorageKey(tenantId), JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('spr_notification_policies_updated', {
            detail: { tenantId: tenantId || 'default', policies: next },
          })
        );
      }
    } catch {
      // Ignore storage quota issues safely
    }
    return next;
  },

  resetPolicies(tenantId?: string | null): NotificationPolicyConfig {
    const next: NotificationPolicyConfig = {
      ...DEFAULT_NOTIFICATION_POLICIES,
      updated_at: new Date().toISOString(),
    };
    try {
      localStorage.setItem(resolveStorageKey(tenantId), JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('spr_notification_policies_updated', {
            detail: { tenantId: tenantId || 'default', policies: next },
          })
        );
      }
    } catch {
      // Ignore storage errors safely
    }
    return next;
  },
};
