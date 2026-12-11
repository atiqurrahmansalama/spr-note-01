"""
Guardian Management Domain Models.
Re-exported from core domain models while preserving exact table names (`core_...`).
"""
from core.models.iam import GuardianProfile, GuardianCommunicationLog
from core.models.students import Student, StudentGuardian

__all__ = [
    'GuardianProfile',
    'GuardianCommunicationLog',
    'Student',
    'StudentGuardian',
]
