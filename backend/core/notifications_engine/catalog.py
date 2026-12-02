"""
System Default Notification Templates & Key Taxonomy Catalog
============================================================
Rich default templates aligned with DocLab merge tags and multi-channel overrides.
"""

DEFAULT_SYSTEM_TEMPLATES = [
    {
        "event_type": "STUDENT_ABSENT",
        "scope_id": "student_absent",
        "name": "Student Absence Notice to Guardian",
        "notification_type": "WARNING",
        "default_channels": ["IN_APP", "SMS"],
        "subject": "Absence Alert: {{student_name}} - {{institution_name}}",
        "body": (
            "Assalamu Alaikum {{guardian_name|default:'Guardian'}}, "
            "{{student_name}} (Roll: {{roll_number|default:'--'}}, Class: {{class_name}}{{#if section_name}}, {{section_name}}{{/if}}) "
            "was recorded ABSENT on {{date}} at {{institution_name}}. Please contact administration if excused."
        ),
        "available_tags": [
            "student_name", "roll_number", "class_name", "section_name",
            "institution_name", "date", "guardian_name", "action_url",
        ],
    },
    {
        "event_type": "STUDENT_LATE",
        "scope_id": "student_late",
        "name": "Student Late Arrival Notice",
        "notification_type": "INFO",
        "default_channels": ["IN_APP", "SMS"],
        "subject": "Late Arrival: {{student_name}} - {{institution_name}}",
        "body": (
            "Dear {{guardian_name|default:'Guardian'}}, {{student_name}} (Roll: {{roll_number|default:'--'}}) "
            "arrived LATE at {{time}} on {{date}}{{#if late_minutes}} ({{late_minutes}} mins delay){{/if}} at {{institution_name}}."
        ),
        "available_tags": [
            "student_name", "roll_number", "class_name", "section_name",
            "institution_name", "date", "time", "late_minutes", "guardian_name",
        ],
    },
    {
        "event_type": "RESIDENTIAL_CHECKPOINT_ALERT",
        "scope_id": "residential_checkpoint",
        "name": "Residential Dormitory Checkpoint Alert",
        "notification_type": "WARNING",
        "default_channels": ["IN_APP", "SMS"],
        "subject": "Residential Check-In Alert: {{student_name}}",
        "body": (
            "Residential Notice: {{student_name}} ({{class_name}}) check-in status for {{checkpoint_name|default:'Daily Checkpoint'}} "
            "on {{date}} at {{time}} is {{status|default:'ABSENT'}}."
        ),
        "available_tags": [
            "student_name", "class_name", "section_name", "checkpoint_name",
            "status", "date", "time", "institution_name",
        ],
    },
    {
        "event_type": "GATE_BUNK_ALERT",
        "scope_id": "gate_bunk",
        "name": "Gate Entry/Exit Discrepancy & Bunk Alert",
        "notification_type": "ALERT",
        "default_channels": ["IN_APP", "SMS"],
        "subject": "Gate Discrepancy Alert: {{student_name}}",
        "body": (
            "Urgent: {{student_name}} ({{class_name}}) was scanned at {{device_name|default:'Main Gate'}} "
            "({{direction|default:'EXIT'}}) at {{time}} on {{date}} without an authorized gate pass."
        ),
        "available_tags": [
            "student_name", "class_name", "institution_name", "time", "date", "direction", "device_name",
        ],
    },
    {
        "event_type": "NEW_ADMISSION",
        "scope_id": "new_admission",
        "name": "Student Admission Confirmation Voucher",
        "notification_type": "SUCCESS",
        "default_channels": ["IN_APP", "SMS", "EMAIL"],
        "subject": "Welcome to {{institution_name}}! Admission Confirmed",
        "body": (
            "Assalamu Alaikum {{guardian_name|default:'Guardian'}}, admission for {{student_name}} "
            "into {{class_name}}{{#if section_name}} ({{section_name}}){{/if}} has been confirmed at {{institution_name}}. "
            "Student ID: {{student_id}}."
        ),
        "available_tags": [
            "student_name", "class_name", "section_name", "institution_name",
            "student_id", "roll_number", "date", "guardian_name",
        ],
    },
    {
        "event_type": "DAILY_REPORT_SAVED",
        "scope_id": "hifz_daily_report",
        "name": "Daily Recitation & Hifz Progress Report",
        "notification_type": "SUCCESS",
        "default_channels": ["IN_APP", "WHATSAPP"],
        "subject": "Hifz Daily Report: {{student_name}} ({{date}})",
        "body": (
            "Assalamu Alaikum {{guardian_name|default:'Guardian'}}, daily recitation report for {{student_name}} "
            "({{date}}, {{session_name|default:'Recitation'}}): Status {{status|default:'PRESENT'}}, "
            "Pages: {{total_page|default:'0'}}, Mistakes: {{total_mistake|default:'0'}}, Stuck: {{total_stuck|default:'0'}}. "
            "{{#if remarks}}Remarks: {{remarks}}{{/if}}"
        ),
        "available_tags": [
            "student_name", "guardian_name", "date", "session_name", "status",
            "total_page", "total_mistake", "total_stuck", "score", "remarks", "institution_name",
        ],
    },
    {
        "event_type": "FEE_INVOICE_DUE",
        "scope_id": "fee_voucher",
        "name": "Fee Invoice & Payment Due Reminder",
        "notification_type": "WARNING",
        "default_channels": ["IN_APP", "SMS"],
        "subject": "Fee Reminder ({{voucher_no}}): {{student_name}}",
        "body": (
            "Dear {{guardian_name|default:'Guardian'}}, fee invoice {{voucher_no|default:''}} for {{student_name}} "
            "({{class_name}}) has an outstanding balance of {{due_amount}} due by {{due_date}}. - {{institution_name}}"
        ),
        "available_tags": [
            "student_name", "class_name", "guardian_name", "voucher_no",
            "fee_amount", "paid_amount", "due_amount", "due_date", "institution_name",
        ],
    },
    {
        "event_type": "FEE_PAYMENT_RECEIVED",
        "scope_id": "fee_voucher",
        "name": "Fee Payment Receipt Notice",
        "notification_type": "SUCCESS",
        "default_channels": ["IN_APP", "SMS", "EMAIL"],
        "subject": "Payment Receipt ({{voucher_no}}): {{student_name}}",
        "body": (
            "JazakAllahu Khairan! Payment of {{paid_amount}} received for {{student_name}} ({{class_name}}) "
            "against Voucher {{voucher_no}} on {{date}}.{{#if due_amount > 0}} Remaining due: {{due_amount}}.{{/if}} - {{institution_name}}"
        ),
        "available_tags": [
            "student_name", "class_name", "guardian_name", "voucher_no",
            "paid_amount", "due_amount", "date", "institution_name",
        ],
    },
    {
        "event_type": "EXAM_RESULT_PUBLISHED",
        "scope_id": "exam_result",
        "name": "Examination Result & Merit Notice",
        "notification_type": "SUCCESS",
        "default_channels": ["IN_APP", "SMS", "EMAIL"],
        "subject": "{{exam_name|default:'Exam'}} Result Published: {{student_name}}",
        "body": (
            "Dear {{guardian_name|default:'Guardian'}}, results for {{exam_name}} are out! "
            "{{student_name}} ({{class_name}}, Roll: {{roll_number}}) achieved {{obtained_marks}}/{{total_marks}} "
            "(Grade: {{grade}}, GPA: {{gpa}}{{#if merit_position}}, Rank: {{merit_position}}{{/if}})."
        ),
        "available_tags": [
            "student_name", "roll_number", "class_name", "guardian_name",
            "exam_name", "obtained_marks", "total_marks", "grade", "gpa", "merit_position", "institution_name",
        ],
    },
    {
        "event_type": "STAFF_LEAVE_ACTION",
        "scope_id": "staff_leave",
        "name": "Staff Leave Desk Notice",
        "notification_type": "INFO",
        "default_channels": ["IN_APP", "SMS"],
        "subject": "Staff Leave Update: {{staff_name}}",
        "body": (
            "Leave application for {{staff_name}} ({{leave_type}}) from {{start_date}} to {{end_date}} "
            "has been {{leave_status}}. - {{institution_name}}"
        ),
        "available_tags": [
            "staff_name", "leave_type", "start_date", "end_date", "leave_status", "institution_name",
        ],
    },
    {
        "event_type": "GENERAL_BROADCAST",
        "scope_id": "general_broadcast",
        "name": "General Institutional Announcement",
        "notification_type": "INFO",
        "default_channels": ["IN_APP"],
        "subject": "Announcement from {{institution_name}}",
        "body": "{{message}}",
        "available_tags": ["institution_name", "date", "message", "sender_name"],
    },
]


NOTIFICATION_KEY_CATALOG = [
    {"key": "student_name", "label": "Student Name", "category": "student"},
    {"key": "student_id", "label": "Student ID", "category": "student"},
    {"key": "roll_number", "label": "Roll Number", "category": "student"},
    {"key": "class_name", "label": "Class", "category": "academic"},
    {"key": "section_name", "label": "Section", "category": "academic"},
    {"key": "department_name", "label": "Department", "category": "academic"},
    {"key": "guardian_name", "label": "Guardian Name", "category": "guardian"},
    {"key": "father_name", "label": "Father Name", "category": "guardian"},
    {"key": "guardian_phone", "label": "Guardian Phone", "category": "guardian"},
    {"key": "session_name", "label": "Recitation Session", "category": "hifz"},
    {"key": "total_page", "label": "Pages Recited", "category": "hifz"},
    {"key": "total_mistake", "label": "Total Mistakes", "category": "hifz"},
    {"key": "total_stuck", "label": "Total Stuck", "category": "hifz"},
    {"key": "score", "label": "Score", "category": "hifz"},
    {"key": "remarks", "label": "Teacher Remarks", "category": "hifz"},
    {"key": "voucher_no", "label": "Voucher Number", "category": "finance"},
    {"key": "fee_amount", "label": "Fee Amount", "category": "finance"},
    {"key": "paid_amount", "label": "Paid Amount", "category": "finance"},
    {"key": "due_amount", "label": "Due Amount", "category": "finance"},
    {"key": "due_date", "label": "Due Date", "category": "finance"},
    {"key": "exam_name", "label": "Exam Name", "category": "exam"},
    {"key": "obtained_marks", "label": "Obtained Marks", "category": "exam"},
    {"key": "total_marks", "label": "Total Marks", "category": "exam"},
    {"key": "gpa", "label": "GPA", "category": "exam"},
    {"key": "grade", "label": "Grade", "category": "exam"},
    {"key": "merit_position", "label": "Merit Position", "category": "exam"},
    {"key": "staff_name", "label": "Staff Name", "category": "staff"},
    {"key": "leave_type", "label": "Leave Type", "category": "staff"},
    {"key": "leave_status", "label": "Leave Status", "category": "staff"},
    {"key": "checkpoint_name", "label": "Residential Checkpoint", "category": "system"},
    {"key": "late_minutes", "label": "Late Minutes", "category": "system"},
    {"key": "institution_name", "label": "Institution Name", "category": "institution"},
    {"key": "date", "label": "Date", "category": "system"},
    {"key": "time", "label": "Time", "category": "system"},
    {"key": "action_url", "label": "Action URL", "category": "system"},
]
