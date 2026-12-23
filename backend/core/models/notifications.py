from django.db import models
from django.db.models import Max, Q, Count, Sum, Avg
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.utils import timezone
import uuid
import json

# Re-export SavedMessage from core.models.templates for 100% backward compatibility
from .templates import SavedMessage


class NotificationGatewayConfig(models.Model):
    GATEWAY_TYPE_CHOICES = (
        ('SMS', 'SMS Gateway Provider'),
        ('WHATSAPP', 'WhatsApp Cloud API'),
        ('SMTP_EMAIL', 'SMTP Email Server'),
        ('TELEGRAM', 'Telegram Bot / Channel'),
        ('PUSH_FCM', 'Firebase Push Notification (FCM)'),
    )

    PROVIDER_CHOICES = (
        ('SSL_WIRELESS', 'SSL Wireless (Bangladesh)'),
        ('GREENWEB', 'Greenweb SMS Gateway'),
        ('TWILIO', 'Twilio Global SMS / Messaging'),
        ('BULK_SMS_BD', 'BulkSMS BD Provider'),
        ('WHATSAPP_META', 'Meta WhatsApp Business Cloud API'),
        ('SMTP_CUSTOM', 'Custom SMTP Email Server'),
        ('TELEGRAM_BOT', 'Telegram Official Bot API'),
        ('GENERIC_REST', 'Custom REST Webhook Gateway'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey('core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='notification_gateways'
    )
    gateway_type = models.CharField(max_length=20, choices=GATEWAY_TYPE_CHOICES, default='SMS', db_index=True)
    provider_name = models.CharField(max_length=40, choices=PROVIDER_CHOICES, default='SSL_WIRELESS')
    api_key = models.CharField(max_length=255, blank=True, default='')
    api_secret_or_token = models.TextField(blank=True, default='')
    sender_id_or_phone = models.CharField(max_length=100, blank=True, default='')
    api_url = models.CharField(max_length=255, blank=True, default='')
    port = models.IntegerField(default=587, null=True, blank=True)
    use_tls_ssl = models.BooleanField(default=True)
    is_active = models.BooleanField(default=False)
    extra_headers_or_params = models.JSONField(default=dict, blank=True)
    balance_cache = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, default=0.00)
    last_ping_status = models.CharField(max_length=50, blank=True, default='UNTESTED')
    last_ping_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['gateway_type', 'provider_name']
        verbose_name = "Notification Gateway Config"
        verbose_name_plural = "Notification Gateway Configs"

    def __str__(self):
        return f"{self.get_gateway_type_display()} ({self.get_provider_name_display()}) - {self.institution.name}"


class NotificationTemplate(models.Model):
    EVENT_TYPE_CHOICES = (
        ('STUDENT_ABSENT', 'Student Absent / Unexcused Alert'),
        ('STUDENT_LATE', 'Student Late Arrival Alert'),
        ('RESIDENTIAL_CHECKPOINT_ALERT', 'Residential Checkpoint Roll-Call Alert'),
        ('GATE_BUNK_ALERT', 'Gate Discrepancy & Bunk Alert'),
        ('NEW_ADMISSION', 'Student Admission Confirmation Voucher'),
        ('DAILY_REPORT_SAVED', 'Daily Recitation Progress Report'),
        ('FEE_INVOICE_DUE', 'Fee Invoice & Due Reminder'),
        ('FEE_PAYMENT_RECEIVED', 'Fee Payment Receipt Notice'),
        ('EXAM_RESULT_PUBLISHED', 'Examination Result & Merit Alert'),
        ('STAFF_LEAVE_ACTION', 'Staff Leave Desk Notice'),
        ('GENERAL_BROADCAST', 'General Institutional Announcement'),
        ('CUSTOM', 'Custom Template'),
    )

    NOTIFICATION_TYPE_CHOICES = (
        ('INFO', 'Information'),
        ('WARNING', 'Warning / Notice'),
        ('SUCCESS', 'Success / Verified'),
        ('ALERT', 'Critical Alert'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey('core.AcademicInstitution',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='notification_templates'
    )
    name = models.CharField(max_length=150)
    name_i18n = models.JSONField(default=dict, blank=True)
    event_type = models.CharField(max_length=40, choices=EVENT_TYPE_CHOICES, default='CUSTOM', db_index=True)
    scope_id = models.CharField(max_length=60, blank=True, default='', db_index=True)
    subject = models.CharField(max_length=255, blank=True, default='')
    subject_i18n = models.JSONField(default=dict, blank=True)
    body = models.TextField()
    body_i18n = models.JSONField(default=dict, blank=True)
    available_tags = models.JSONField(default=list, blank=True)
    default_channels = models.JSONField(default=list, blank=True)
    channel_overrides = models.JSONField(default=dict, blank=True)
    channel_overrides_i18n = models.JSONField(default=dict, blank=True)
    notification_type = models.CharField(max_length=20, choices=NOTIFICATION_TYPE_CHOICES, default='INFO')
    is_quick_action = models.BooleanField(default=True)
    is_global_default = models.BooleanField(default=False, db_index=True)
    is_system_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_global_default', '-is_system_default', 'name']
        verbose_name = "Notification Template"
        verbose_name_plural = "Notification Templates"

    def __str__(self):
        owner = "GLOBAL" if (self.is_global_default or not self.institution_id) else self.institution.name
        return f"{self.name} [{self.get_event_type_display()}] - {owner}"


class NotificationTriggerRule(models.Model):
    EVENT_TYPE_CHOICES = (
        ('STUDENT_ABSENT', 'Student Absent / Unexcused Alert'),
        ('STUDENT_LATE', 'Student Late Arrival Alert'),
        ('RESIDENTIAL_CHECKPOINT_ALERT', 'Residential Checkpoint Roll-Call Alert'),
        ('GATE_BUNK_ALERT', 'Gate Entry/Exit Discrepancy & Bunk Alert'),
        ('NEW_ADMISSION', 'Student Admission Confirmation'),
        ('DAILY_REPORT_SAVED', 'Daily Recitation Report Generated'),
        ('FEE_INVOICE_DUE', 'Fee Invoice & Due Reminder'),
        ('FEE_PAYMENT_RECEIVED', 'Fee Payment Receipt Notice'),
        ('EXAM_RESULT_PUBLISHED', 'Examination Result & Merit Alert'),
        ('STAFF_LEAVE_ACTION', 'Staff Leave Applied / Approved'),
        ('INSTITUTIONAL_ANNOUNCEMENT', 'General Institutional Announcement'),
    )

    RECIPIENT_ROLE_CHOICES = (
        ('GUARDIAN', 'Student Guardian / Parent'),
        ('STUDENT', 'Student Account'),
        ('TEACHER', 'Assigned Teacher / Ustaz'),
        ('STAFF', 'Institutional Staff'),
        ('ADMIN', 'Institution Administrators'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey('core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='notification_triggers'
    )
    event_type = models.CharField(max_length=40, choices=EVENT_TYPE_CHOICES, db_index=True)
    target_recipient_role = models.CharField(max_length=24, choices=RECIPIENT_ROLE_CHOICES, default='GUARDIAN')
    channels = models.JSONField(
        default=list,
        blank=True,
        help_text="List of active channels e.g. ['IN_APP', 'SMS', 'WHATSAPP', 'EMAIL']"
    )
    is_enabled = models.BooleanField(default=True)
    template = models.ForeignKey(
        NotificationTemplate,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='trigger_rules'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['event_type']
        constraints = [
            models.UniqueConstraint(
                fields=['institution', 'event_type'],
                name='unique_institution_notification_trigger'
            )
        ]
        verbose_name = "Notification Trigger Rule"
        verbose_name_plural = "Notification Trigger Rules"

    def __str__(self):
        return f"{self.get_event_type_display()} Trigger ({', '.join(self.channels)}) - {self.institution.name}"


class InAppNotification(models.Model):
    NOTIFICATION_TYPE_CHOICES = (
        ('INFO', 'Information'),
        ('WARNING', 'Warning / Notice'),
        ('SUCCESS', 'Success / Verified'),
        ('ALERT', 'Critical Alert'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey('core.AcademicInstitution',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='in_app_notifications'
    )
    recipient = models.ForeignKey('core.User',
        on_delete=models.CASCADE,
        related_name='in_app_notifications',
        db_index=True
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    notification_type = models.CharField(max_length=20, choices=NOTIFICATION_TYPE_CHOICES, default='INFO')
    action_url = models.CharField(max_length=255, blank=True, default='')
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at'], name='idx_notif_rec_read_crt'),
        ]
        verbose_name = "In-App Notification"
        verbose_name_plural = "In-App Notifications"

    def __str__(self):
        user_label = getattr(self.recipient, 'name', '') or getattr(self.recipient, 'phone_number', '') or f"User #{self.recipient.id}"
        return f"[{self.notification_type}] {self.title} to {user_label} (Read: {self.is_read})"


class NotificationDispatchLog(models.Model):
    CHANNEL_CHOICES = (
        ('IN_APP', 'In-App Bell Dropdown'),
        ('SMS', 'SMS Gateway Provider'),
        ('WHATSAPP', 'WhatsApp Cloud API'),
        ('EMAIL', 'SMTP Email Server'),
        ('TELEGRAM', 'Telegram Bot / Channel'),
        ('PUSH_FCM', 'Firebase Push Notification'),
    )

    STATUS_CHOICES = (
        ('QUEUED', 'Queued'),
        ('SENT', 'Sent'),
        ('DELIVERED', 'Delivered'),
        ('FAILED', 'Failed'),
        ('SIMULATED', 'Simulated (Dev Mode)'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey('core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='notification_dispatch_logs'
    )
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default='SMS', db_index=True)
    event_type = models.CharField(max_length=50, blank=True, default='', db_index=True)
    recipient_identifier = models.CharField(max_length=150, blank=True, default='')
    recipient_user = models.ForeignKey('core.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='dispatched_notifications'
    )
    message_title = models.CharField(max_length=200, blank=True, default='')
    message_body = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='SENT', db_index=True)
    provider_response = models.JSONField(default=dict, blank=True)
    error_reason = models.TextField(blank=True, default='')
    dispatched_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-dispatched_at']
        verbose_name = "Notification Dispatch Log"
        verbose_name_plural = "Notification Dispatch Logs"

    def __str__(self):
        return f"[{self.channel}] to {self.recipient_identifier} - {self.status} at {self.dispatched_at}"


class ScheduledNotificationJob(models.Model):
    STATUS_CHOICES = (
        ('PENDING', 'Scheduled / Pending'),
        ('PROCESSING', 'Processing'),
        ('COMPLETED', 'Completed'),
        ('FAILED', 'Failed'),
        ('CANCELLED', 'Cancelled'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey('core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='scheduled_notification_jobs'
    )
    created_by = models.ForeignKey('core.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='scheduled_notifications'
    )
    template = models.ForeignKey(
        NotificationTemplate,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='scheduled_jobs'
    )
    scope_id = models.CharField(max_length=60, blank=True, default='')
    event_type = models.CharField(max_length=40, default='GENERAL_BROADCAST')
    target_audience = models.CharField(max_length=30, default='ALL')
    audience_filters = models.JSONField(default=dict, blank=True)
    channels = models.JSONField(default=list, blank=True)
    title = models.CharField(max_length=255, blank=True, default='')
    message = models.TextField()
    action_url = models.CharField(max_length=255, blank=True, default='')
    notification_type = models.CharField(max_length=20, default='INFO')
    scheduled_for = models.DateTimeField(db_index=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING', db_index=True)
    total_recipients = models.IntegerField(default=0)
    dispatched_count = models.IntegerField(default=0)
    error_reason = models.TextField(blank=True, default='')
    executed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-scheduled_for']
        indexes = [
            models.Index(fields=['status', 'scheduled_for'], name='idx_sched_notif_st_dt'),
        ]
        verbose_name = "Scheduled Notification Job"
        verbose_name_plural = "Scheduled Notification Jobs"

    def __str__(self):
        return f"[{self.status}] {self.title or self.event_type} @ {self.scheduled_for}"
