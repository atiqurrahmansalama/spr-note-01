"""
Guardian Management Serializers.
Cleanly exposes GuardianProfile, linked wards (Student), consolidated fee summaries,
and communication / PTM logs with zero N+1 overhead when paired with prefetched querysets.
"""
from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers

from .models import GuardianProfile, GuardianCommunicationLog, StudentGuardian


class GuardianCommunicationLogSerializer(serializers.ModelSerializer):
    guardian_name = serializers.SerializerMethodField()
    student_name = serializers.SerializerMethodField()
    student_uniq_id = serializers.SerializerMethodField()
    logged_by_name = serializers.SerializerMethodField()

    class Meta:
        model = GuardianCommunicationLog
        fields = [
            'id',
            'institution',
            'guardian',
            'guardian_name',
            'student',
            'student_name',
            'student_uniq_id',
            'channel',
            'subject',
            'notes',
            'outcome',
            'follow_up_date',
            'logged_by',
            'logged_by_name',
            'created_at',
        ]
        read_only_fields = ['id', 'institution', 'logged_by', 'created_at']

    def get_guardian_name(self, obj):
        return obj.guardian.name_en or obj.guardian.name_bn or getattr(obj.guardian.user, 'name', '') or ''

    def get_student_name(self, obj):
        if not obj.student:
            return ''
        return obj.student.name_en or obj.student.name or ''

    def get_student_uniq_id(self, obj):
        return obj.student.uniq_id if obj.student else ''

    def get_logged_by_name(self, obj):
        if not obj.logged_by:
            return ''
        return obj.logged_by.name or obj.logged_by.phone_number or ''


class GuardianProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    phone_number = serializers.CharField(source='user.phone_number', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True, allow_null=True)
    is_user_active = serializers.BooleanField(source='user.is_active', read_only=True)
    last_login = serializers.DateTimeField(source='user.last_login', read_only=True, allow_null=True)
    has_usable_password = serializers.SerializerMethodField()
    wards_count = serializers.SerializerMethodField()
    wards = serializers.SerializerMethodField()
    finance_summary = serializers.SerializerMethodField()
    communications_count = serializers.SerializerMethodField()

    class Meta:
        model = GuardianProfile
        fields = [
            'id',
            'guardian_code',
            'user_id',
            'institution',
            'name_en',
            'name_bn',
            'name_i18n',
            'occupation',
            'occupation_i18n',
            'nid_no',
            'relation_default',
            'phone_number',
            'email',
            'alternate_phone',
            'emergency_contact_phone',
            'address',
            'address_i18n',
            'notes',
            'portal_enabled',
            'is_active',
            'is_user_active',
            'is_deleted',
            'last_login',
            'has_usable_password',
            'wards_count',
            'wards',
            'finance_summary',
            'communications_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'guardian_code', 'user_id', 'created_at', 'updated_at']

    def get_has_usable_password(self, obj):
        try:
            return bool(obj.user and obj.user.has_usable_password())
        except Exception:
            return False

    def get_wards_count(self, obj):
        prefetched = getattr(obj, '_prefetched_objects_cache', {})
        if 'students' in prefetched:
            return len(prefetched['students'])
        return obj.students.count()

    def get_wards(self, obj):
        students = list(obj.students.all())
        ward_rows = []
        for s in students:
            gd = getattr(s, 'guardian_detail', None)
            ward_rows.append({
                'id': s.id,
                'uniq_id': s.uniq_id or '',
                'student_id_card_number': s.student_id_card_number or '',
                'name': s.name_en or s.name or '',
                'name_en': s.name_en or s.name or '',
                'bangla_name': s.bangla_name or '',
                'name_i18n': s.name_i18n or {},
                'class_id': s.student_class_id,
                'class_name': getattr(s.student_class, 'name', '') if s.student_class else '',
                'section_id': s.section_id,
                'section_name': getattr(s.section, 'name', '') if s.section else '',
                'branch_id': str(s.branch_id) if s.branch_id else '',
                'branch_name': getattr(s.branch, 'name', '') if s.branch else '',
                'roll_number': s.roll_number,
                'status': s.status or 'Active',
                'admission_mode': s.admission_mode or 'QUICK',
                'relation': getattr(gd, 'guardian_relation', None) or obj.relation_default or 'Father',
                'father_name': getattr(gd, 'father_name', '') or '',
                'mother_name': getattr(gd, 'mother_name', '') or '',
            })
        return ward_rows

    def get_finance_summary(self, obj):
        include_finance = self.context.get('include_finance', False)
        if not include_finance:
            return None
        from core.models.finance import StudentInvoice
        student_ids = [s.id for s in obj.students.all()]
        if not student_ids:
            return {
                'total_payable': '0.00',
                'total_paid': '0.00',
                'total_due': '0.00',
                'unpaid_invoices': 0,
            }
        agg = StudentInvoice.objects.filter(student_id__in=student_ids).aggregate(
            total_payable=Sum('total_payable'),
            total_paid=Sum('paid_amount'),
            total_due=Sum('due_amount'),
        )
        unpaid_count = StudentInvoice.objects.filter(
            student_id__in=student_ids,
            due_amount__gt=Decimal('0.00'),
        ).count()
        return {
            'total_payable': f"{(agg.get('total_payable') or Decimal('0.00')):.2f}",
            'total_paid': f"{(agg.get('total_paid') or Decimal('0.00')):.2f}",
            'total_due': f"{(agg.get('total_due') or Decimal('0.00')):.2f}",
            'unpaid_invoices': unpaid_count,
        }

    def get_communications_count(self, obj):
        prefetched = getattr(obj, '_prefetched_objects_cache', {})
        if 'communications' in prefetched:
            return len(prefetched['communications'])
        return obj.communications.count()
