/**
 * Notification Ecosystem — Enterprise TypeScript Definitions
 * ==========================================================
 * Explicit type interfaces for Gateways, Templates, Trigger Rules,
 * In-App Notifications, Delivery Logs, Scheduled Jobs, Quick Dispatch, and Manual Broadcasts.
 */

export type GatewayType = 'SMS' | 'WHATSAPP' | 'SMTP_EMAIL' | 'TELEGRAM' | 'PUSH_FCM';

export type ProviderName =
  | 'SSL_WIRELESS'
  | 'GREENWEB'
  | 'TWILIO'
  | 'BULK_SMS_BD'
  | 'WHATSAPP_META'
  | 'SMTP_CUSTOM'
  | 'TELEGRAM_BOT'
  | 'GENERIC_REST';

export interface NotificationGateway {
  id: string;
  institution?: string;
  gateway_type: GatewayType;
  provider_name: ProviderName;
  api_key: string;
  api_secret_or_token?: string;
  sender_id_or_phone?: string;
  api_url?: string;
  port?: number;
  use_tls_ssl?: boolean;
  is_active: boolean;
  extra_headers_or_params?: Record<string, any>;
  balance_cache?: number | string | null;
  last_ping_status?: 'SUCCESS' | 'FAILED' | 'UNTESTED' | string;
  last_ping_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface GatewayFormData {
  gateway_type: GatewayType;
  provider_name: ProviderName;
  api_key: string;
  api_secret_or_token: string;
  sender_id_or_phone: string;
  api_url: string;
  port: number;
  use_tls_ssl: boolean;
  is_active: boolean;
  extra_headers_or_params: Record<string, any>;
}

export type EventType =
  | 'STUDENT_ABSENT'
  | 'STUDENT_LATE'
  | 'RESIDENTIAL_CHECKPOINT_ALERT'
  | 'GATE_BUNK_ALERT'
  | 'NEW_ADMISSION'
  | 'DAILY_REPORT_SAVED'
  | 'FEE_INVOICE_DUE'
  | 'FEE_PAYMENT_RECEIVED'
  | 'EXAM_RESULT_PUBLISHED'
  | 'STAFF_LEAVE_ACTION'
  | 'GENERAL_BROADCAST'
  | 'INSTITUTIONAL_ANNOUNCEMENT'
  | 'CUSTOM';

export type NotificationType = 'INFO' | 'WARNING' | 'SUCCESS' | 'ALERT';
export type TriggerChannel = 'IN_APP' | 'SMS' | 'WHATSAPP' | 'EMAIL' | 'TELEGRAM' | 'PUSH_FCM';
export type TargetRecipientRole = 'GUARDIAN' | 'STUDENT' | 'TEACHER' | 'STAFF' | 'ADMIN';

export interface AvailableTag {
  tag: string;
  label: string;
  category?: string;
  description?: string;
}

export type TemplateLocaleCode = 'en' | 'bn' | 'ar' | 'ur';

export interface NotificationTemplate {
  id: string;
  institution?: string;
  name: string;
  name_i18n?: Partial<Record<TemplateLocaleCode, string>>;
  event_type: EventType;
  event_type_display?: string;
  scope_id?: string;
  subject?: string;
  subject_i18n?: Partial<Record<TemplateLocaleCode, string>>;
  body: string;
  body_i18n?: Partial<Record<TemplateLocaleCode, string>>;
  available_tags?: string[];
  default_channels?: TriggerChannel[];
  channel_overrides?: Record<string, string>;
  channel_overrides_i18n?: Partial<Record<TemplateLocaleCode, Record<string, string>>>;
  available_locales?: TemplateLocaleCode[];
  notification_type?: NotificationType;
  is_quick_action?: boolean;
  is_global_default?: boolean;
  is_system_default?: boolean;
  is_locked?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TemplateFormData {
  name: string;
  name_i18n: Partial<Record<TemplateLocaleCode, string>>;
  event_type: EventType;
  scope_id: string;
  subject: string;
  subject_i18n: Partial<Record<TemplateLocaleCode, string>>;
  body: string;
  body_i18n: Partial<Record<TemplateLocaleCode, string>>;
  available_tags: string[];
  default_channels: TriggerChannel[];
  channel_overrides: Record<string, string>;
  channel_overrides_i18n: Partial<Record<TemplateLocaleCode, Record<string, string>>>;
  notification_type: NotificationType;
  is_quick_action: boolean;
  is_global_default?: boolean;
}

export interface NotificationTriggerRule {
  id: string;
  institution?: string;
  event_type: EventType;
  event_type_display?: string;
  target_recipient_role?: TargetRecipientRole;
  channels: TriggerChannel[];
  is_enabled: boolean;
  template?: string | null;
  template_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface InAppNotification {
  id: string;
  institution?: string | null;
  recipient: string | number;
  recipient_username?: string;
  title: string;
  message: string;
  notification_type: NotificationType;
  action_url?: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export type DispatchChannel = 'IN_APP' | 'SMS' | 'WHATSAPP' | 'EMAIL' | 'TELEGRAM' | 'PUSH_FCM';
export type DispatchStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'SIMULATED';

export interface NotificationDispatchLog {
  id: string;
  institution?: string;
  channel: DispatchChannel;
  event_type?: string;
  recipient_identifier: string;
  recipient_user?: string | number | null;
  recipient_name?: string;
  message_title?: string;
  message_body: string;
  status: DispatchStatus;
  provider_response?: Record<string, any>;
  error_reason?: string;
  dispatched_at: string;
}

export interface DeliveryLogFilterParams {
  search?: string;
  channel?: string;
  status?: string;
  event_type?: string;
}

export interface DeliveryLogAnalytics {
  total_dispatched: number;
  delivered: number;
  failed: number;
  simulated: number;
  queued: number;
  channel_counts: {
    IN_APP?: number;
    SMS?: number;
    WHATSAPP?: number;
    EMAIL?: number;
    TELEGRAM?: number;
    PUSH_FCM?: number;
    [key: string]: number | undefined;
  };
}

export type BroadcastAudience =
  | 'ALL'
  | 'STUDENTS'
  | 'CLASS'
  | 'SECTION'
  | 'TEACHERS'
  | 'STAFF'
  | 'CUSTOM';

export interface ManualBroadcastPayload {
  target_audience: BroadcastAudience;
  department_id?: string;
  class_id?: string;
  section_id?: string;
  student_ids?: number[];
  staff_ids?: number[];
  template_id?: string | null;
  scope_id?: string;
  channels: TriggerChannel[];
  title: string;
  message: string;
  channel_overrides?: Record<string, string>;
  extra_context?: Record<string, any>;
  notification_type?: NotificationType;
  action_url?: string;
  scheduled_for?: string | null;
}

export interface TemplatePreviewPayload {
  subject?: string;
  body: string;
  language?: TemplateLocaleCode;
  channel_overrides?: Record<string, string>;
  scope_id?: string;
  student_id?: number | null;
  staff_id?: number | null;
  sample_context?: Record<string, any>;
}

export interface TemplatePreviewResponse {
  rendered_subject: string;
  rendered_body: string;
  channel_previews: Record<
    string,
    {
      subject: string;
      body: string;
      html?: string;
    }
  >;
  context_used: Record<string, any>;
}

export interface QuickNotificationSendPayload {
  scope_id?: string;
  event_type?: string;
  template_id?: string | null;
  channels: TriggerChannel[];
  student_ids?: number[];
  staff_ids?: number[];
  custom_recipients?: Record<string, any>[];
  subject?: string;
  body?: string;
  channel_overrides?: Record<string, string>;
  extra_context?: Record<string, any>;
  notification_type?: NotificationType;
  action_url?: string;
  scheduled_for?: string | null;
  dry_run?: boolean;
}

export interface QuickNotificationPreviewItem {
  index: number;
  recipient_name: string;
  recipient_identifier: string;
  rendered_subject: string;
  rendered_body: string;
}

export interface ScheduledNotificationJob {
  id: string;
  institution?: string;
  template?: string | null;
  template_name?: string;
  scope_id?: string;
  event_type: string;
  target_audience: string;
  channels: TriggerChannel[];
  title: string;
  message: string;
  scheduled_for: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  status_display?: string;
  total_recipients: number;
  dispatched_count: number;
  error_reason?: string;
  executed_at?: string | null;
  created_at?: string;
}
