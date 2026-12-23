"""
System Default Notification Templates & Key Taxonomy Catalog
============================================================
Live production-ready system templates and merge key catalog aligned with
verified active institutional event triggers (Admission & Daily Progress Report).
"""

DEFAULT_SYSTEM_TEMPLATES = [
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
            "student_name", "class_name", "section_name", "department_name", "institution_name",
            "student_id", "roll_number", "date", "guardian_name", "father_name",
        ],
    },
    {
        "event_type": "DAILY_REPORT_SAVED",
        "scope_id": "hifz_daily_report",
        "name": "Daily Recitation & Hifz Progress Report",
        "notification_type": "SUCCESS",
        "default_channels": ["IN_APP", "WHATSAPP"],
        "subject": "Daily Progress Report: {{student_name}} ({{date}})",
        "body": (
            "Assalamu Alaikum {{guardian_name|default:'Guardian'}}, daily recitation report for {{student_name}} "
            "({{date}}, {{session_name|default:'Recitation'}}): Status {{status|default:'PRESENT'}}, "
            "Pages: {{total_page|default:'0'}}, Mistakes: {{total_mistake|default:'0'}}, Stuck: {{total_stuck|default:'0'}}. "
            "{{#if remarks}}Remarks: {{remarks}}{{/if}}"
        ),
        "available_tags": [
            "student_name", "guardian_name", "date", "session_name", "status",
            "total_page", "total_mistake", "total_stuck", "score", "remarks",
            "class_name", "section_name", "teacher_name", "institution_name",
        ],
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
    {"key": "guardian_email", "label": "Guardian Email", "category": "guardian"},
    {"key": "session_name", "label": "Recitation Session", "category": "hifz"},
    {"key": "total_page", "label": "Pages Recited", "category": "hifz"},
    {"key": "total_mistake", "label": "Total Mistakes", "category": "hifz"},
    {"key": "total_stuck", "label": "Total Stuck", "category": "hifz"},
    {"key": "score", "label": "Score", "category": "hifz"},
    {"key": "status", "label": "Status", "category": "hifz"},
    {"key": "remarks", "label": "Teacher Remarks", "category": "hifz"},
    {"key": "teacher_name", "label": "Teacher Name", "category": "staff"},
    {"key": "institution_name", "label": "Institution Name", "category": "institution"},
    {"key": "date", "label": "Date", "category": "system"},
    {"key": "time", "label": "Time", "category": "system"},
    {"key": "action_url", "label": "Action URL", "category": "system"},
]
