import uuid
from django.db import models
from django.conf import settings


class HelpdeskTicket(models.Model):
    """
    Enterprise Institutional Helpdesk & Issue Reporting
    ===================================================
    Tracks internal service requests, maintenance issues, grievances, and inquiries
    across academy branches and departments.
    """

    CATEGORY_CHOICES = (
        ('FACILITY', 'Facility & Dormitory Maintenance'),
        ('ACADEMIC', 'Academic & Curriculum Support'),
        ('GRIEVANCE', 'Discipline & Grievance (Confidential)'),
        ('ADMINISTRATIVE', 'Administrative & Payroll Query'),
        ('GENERAL', 'General Inquiry & Assistance'),
    )

    PRIORITY_CHOICES = (
        ('LOW', 'Low'),
        ('MEDIUM', 'Medium'),
        ('HIGH', 'High'),
        ('URGENT', 'Urgent / Critical'),
    )

    STATUS_CHOICES = (
        ('OPEN', 'Open'),
        ('IN_PROGRESS', 'In Progress'),
        ('WAITING', 'Waiting on Reporter'),
        ('RESOLVED', 'Resolved'),
        ('CLOSED', 'Closed'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket_number = models.CharField(max_length=64, unique=True, db_index=True)
    institution = models.ForeignKey(
        'core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='helpdesk_tickets',
        db_index=True
    )
    category = models.CharField(max_length=32, choices=CATEGORY_CHOICES, default='GENERAL', db_index=True)
    priority = models.CharField(max_length=16, choices=PRIORITY_CHOICES, default='MEDIUM', db_index=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='OPEN', db_index=True)

    subject = models.CharField(max_length=255)
    description = models.TextField()
    is_confidential = models.BooleanField(default=False)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_helpdesk_tickets'
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='assigned_helpdesk_tickets'
    )

    resolution_notes = models.TextField(blank=True, default='')
    resolved_at = models.DateTimeField(null=True, blank=True)

    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Helpdesk Ticket"
        verbose_name_plural = "Helpdesk Tickets"

    def __str__(self):
        return f"[{self.ticket_number}] {self.subject} ({self.get_status_display()})"


class TicketMessage(models.Model):
    """Activity and conversation thread for Helpdesk Tickets."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(HelpdeskTicket, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='ticket_messages'
    )
    message = models.TextField()
    is_internal_note = models.BooleanField(default=False)
    attachments = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at']
        verbose_name = "Ticket Message"
        verbose_name_plural = "Ticket Messages"


class InstitutionalCommunication(models.Model):
    """
    Enterprise In-App Communications & Academy Announcements
    ========================================================
    Internal notices, administrative memos, and official campus announcements.
    """

    CATEGORY_CHOICES = (
        ('GENERAL', 'General Notice'),
        ('ACADEMIC', 'Academic & Exams'),
        ('EVENT', 'Campus Event'),
        ('HOLIDAY', 'Holiday / Break'),
        ('ADMIN', 'Administrative Directive'),
        ('URGENT', 'Urgent Alert'),
    )

    PRIORITY_CHOICES = (
        ('NORMAL', 'Normal'),
        ('IMPORTANT', 'Important'),
        ('URGENT', 'Urgent'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        'core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='communications',
        db_index=True
    )
    title = models.CharField(max_length=255)
    body = models.TextField()
    category = models.CharField(max_length=32, choices=CATEGORY_CHOICES, default='GENERAL', db_index=True)
    priority = models.CharField(max_length=16, choices=PRIORITY_CHOICES, default='NORMAL', db_index=True)
    target_category = models.CharField(max_length=32, default='ALL', db_index=True)
    audience = models.CharField(max_length=64, default='ALL')
    target_role = models.ForeignKey(
        'core.UserRole',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='targeted_announcements'
    )
    target_department = models.ForeignKey(
        'core.AcademicDepartment',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='targeted_announcements'
    )
    target_class = models.ForeignKey(
        'core.StudentClass',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='targeted_announcements'
    )
    target_section = models.ForeignKey(
        'core.ClassSection',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='targeted_announcements'
    )
    is_pinned = models.BooleanField(default=False)
    is_published = models.BooleanField(default=True)
    is_archived = models.BooleanField(default=False, db_index=True)
    notify_in_app = models.BooleanField(default=False)
    scheduled_publish_at = models.DateTimeField(null=True, blank=True, db_index=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='sent_communications'
    )
    attachments = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-is_pinned', '-created_at']
        verbose_name = "Institutional Communication"
        verbose_name_plural = "Institutional Communications"

    def __str__(self):
        return f"{self.title} ({self.target_category or self.audience or 'ALL'})"


class SystemBugReport(models.Model):
    """
    Enterprise System Bug & IT Feedback
    ===================================
    Allows institutional operators to report software issues with diagnostic client metadata.
    """

    SEVERITY_CHOICES = (
        ('LOW', 'Minor Visual / Cosmetic'),
        ('MEDIUM', 'Functional Inconvenience'),
        ('HIGH', 'Major Feature Malfunction'),
        ('BLOCKER', 'System Crashing / Blocker'),
    )

    STATUS_CHOICES = (
        ('NEW', 'New / Triaged'),
        ('INVESTIGATING', 'Under Investigation'),
        ('IN_PROGRESS', 'Fix In Progress'),
        ('RESOLVED', 'Resolved & Deployed'),
        ('CLOSED', 'Closed / Won\'t Fix'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    report_code = models.CharField(max_length=64, unique=True, db_index=True)
    institution = models.ForeignKey(
        'core.AcademicInstitution',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='bug_reports',
        db_index=True
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reported_bugs'
    )
    title = models.CharField(max_length=255)
    description = models.TextField()
    steps_to_reproduce = models.TextField(blank=True, default='')
    severity = models.CharField(max_length=16, choices=SEVERITY_CHOICES, default='MEDIUM')
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='NEW')

    client_metadata = models.JSONField(default=dict, blank=True, help_text="Browser, OS, Screen, Sync Engine state")
    screenshot_url = models.CharField(max_length=512, blank=True, default='')

    admin_notes = models.TextField(blank=True, default='')
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "System Bug Report"
        verbose_name_plural = "System Bug Reports"

    def __str__(self):
        return f"[{self.report_code}] {self.title} ({self.get_severity_display()})"


class ChatConversation(models.Model):
    """
    In-App Messaging Conversation (1-to-1 Direct or Group Channel).
    Strictly tenant-scoped to core.AcademicInstitution.
    """
    TYPE_CHOICES = (
        ('DIRECT', 'Direct Message'),
        ('GROUP', 'Group Channel'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        'core.AcademicInstitution',
        on_delete=models.CASCADE,
        related_name='chat_conversations',
        db_index=True,
    )
    type = models.CharField(max_length=16, choices=TYPE_CHOICES, default='DIRECT', db_index=True)
    title = models.CharField(max_length=160, blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_chat_conversations',
    )
    last_message_at = models.DateTimeField(null=True, blank=True, db_index=True)
    last_message_preview = models.CharField(max_length=240, blank=True, default='')
    is_archived = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_chatconversation'
        ordering = ['-last_message_at', '-updated_at']
        verbose_name = 'Chat Conversation'
        verbose_name_plural = 'Chat Conversations'

    def __str__(self):
        return f"{self.title or self.type} ({self.id})"


class ChatParticipant(models.Model):
    """Membership & read-state tracking for a ChatConversation."""
    ROLE_CHOICES = (
        ('MEMBER', 'Member'),
        ('ADMIN', 'Admin'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(
        ChatConversation,
        on_delete=models.CASCADE,
        related_name='participants',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='chat_memberships',
    )
    role = models.CharField(max_length=16, choices=ROLE_CHOICES, default='MEMBER')
    last_read_at = models.DateTimeField(null=True, blank=True)
    is_pinned = models.BooleanField(default=False)
    is_muted = models.BooleanField(default=False)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'core_chatparticipant'
        unique_together = ('conversation', 'user')
        verbose_name = 'Chat Participant'
        verbose_name_plural = 'Chat Participants'


class ChatMessage(models.Model):
    """Individual message inside a ChatConversation with idempotent offline client_temp_id."""
    MESSAGE_TYPES = (
        ('TEXT', 'Text'),
        ('SYSTEM', 'System'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client_temp_id = models.CharField(max_length=64, null=True, blank=True, unique=True, db_index=True)
    conversation = models.ForeignKey(
        ChatConversation,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='sent_chat_messages',
    )
    reply_to = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='replies',
    )
    body = models.TextField()
    message_type = models.CharField(max_length=16, choices=MESSAGE_TYPES, default='TEXT')
    is_edited = models.BooleanField(default=False)
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_chatmessage'
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['conversation', 'created_at']),
        ]
        verbose_name = 'Chat Message'
        verbose_name_plural = 'Chat Messages'

