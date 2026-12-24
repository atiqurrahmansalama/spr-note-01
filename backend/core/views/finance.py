from datetime import datetime, date
from decimal import Decimal
import hmac
from django.db import transaction
from django.db.models import Sum, Q, Count, F
from django.utils import timezone
from rest_framework import viewsets, permissions, status, views
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny

from core.models.institutions import AcademicBranch
from core.models.finance import (
    InstitutionalFund,
    FiscalYear,
    ChartOfAccount,
    FinancialVoucher,
    VoucherEntry,
    FeeHead,
    FeeStructure,
    StudentFeeWaiver,
    StudentMonthlyFeePlan,
    StudentFeePlanItem,
    StudentInvoice,
    StudentInvoiceItem,
    MoneyReceipt,
    ReceiptItemAllocation,
    StaffPayHead,
    StaffSalaryStructureItem,
    StaffSalaryAdvance,
    StaffPayrollRun,
    StaffPayslip,
    DepartmentBudget,
    FinancialAuditLog,
    AccountCategory,
    EntryType,
    VoucherStatus,
    ReceiptStatus,
    InvoiceStatus,
)
from core.serializers.finance import (
    InstitutionalFundSerializer,
    FiscalYearSerializer,
    ChartOfAccountSerializer,
    FinancialVoucherSerializer,
    VoucherEntrySerializer,
    FeeHeadSerializer,
    FeeStructureSerializer,
    StudentFeeWaiverSerializer,
    StudentMonthlyFeePlanSerializer,
    StudentFeePlanItemSerializer,
    StudentInvoiceSerializer,
    StudentInvoiceItemSerializer,
    MoneyReceiptSerializer,
    StaffPayHeadSerializer,
    StaffSalaryStructureItemSerializer,
    StaffSalaryAdvanceSerializer,
    StaffPayrollRunSerializer,
    StaffPayslipSerializer,
    DepartmentBudgetSerializer,
    FinancialAuditLogSerializer,
)
from core.services.finance_service import (
    FinanceLedgerService,
    FinanceBillingService,
    FinancePayrollService,
)
from core.permissions import HasFinanceAccess
from core.services import get_scoped_tenant_id
from core.models.institutions import AcademicInstitution
from core.models.students import Student


def _parse_iso_date(raw_val):
    if not raw_val:
        return None
    try:
        return datetime.strptime(str(raw_val).strip()[:10], '%Y-%m-%d').date()
    except ValueError:
        return None


def _resolve_finance_institution(request):
    """Resolve active institution object respecting Super-Admin multi-tenant context."""
    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return None
    tenant_id = get_scoped_tenant_id(request)
    if tenant_id and str(tenant_id).upper() != 'ALL':
        inst = AcademicInstitution.objects.filter(id=tenant_id, is_deleted=False).first()
        if inst:
            return inst
    inst = getattr(user, 'institution', None)
    if inst:
        return inst
    if getattr(user, 'is_superuser', False) or getattr(user, 'user_type', '').upper() == 'SUPER_ADMIN':
        return AcademicInstitution.objects.filter(is_deleted=False).first()
    return None


def _ensure_fiscal_year_open(institution, target_date):
    """Reject mutations into a locked/closed fiscal year."""
    if not institution or not target_date:
        return
    if isinstance(target_date, str):
        try:
            target_date = datetime.strptime(target_date[:10], '%Y-%m-%d').date()
        except ValueError:
            return
    closed_fy = FiscalYear.objects.filter(
        institution=institution,
        is_closed=True,
        start_date__lte=target_date,
        end_date__gte=target_date,
    ).first()
    if closed_fy:
        raise ValueError(f"Fiscal Year '{closed_fy.name}' is closed and locked against new entries.")


def _validate_tenant_fk_ownership(institution, data: dict):
    """
    Defense-in-depth multi-tenant FK ownership validator.
    Rejects any request referencing a foreign-tenant record (student, staff,
    branch, department, class, group, fund, GL account, fee head, pay head, fiscal year).
    """
    if not institution or not isinstance(data, dict):
        return
    direct_inst_fields = (
        'student',
        'staff',
        'branch',
        'department',
        'student_class',
        'student_group',
        'fund',
        'gl_account',
        'parent_account',
        'fee_head',
        'pay_head',
        'fiscal_year',
        'invoice',
        'voucher',
    )
    for field in direct_inst_fields:
        rel_obj = data.get(field)
        if rel_obj is None:
            continue
        rel_inst_id = getattr(rel_obj, 'institution_id', None)
        if rel_inst_id is not None and str(rel_inst_id) != str(institution.id):
            raise PermissionDenied(
                f"Cross-tenant reference denied for field '{field}'."
            )
        # Department/class/group may link via student_class or department
        if field == 'student_group' and rel_inst_id is None:
            cls_obj = getattr(rel_obj, 'student_class', None)
            cls_inst_id = getattr(cls_obj, 'institution_id', None) if cls_obj else None
            if cls_inst_id is not None and str(cls_inst_id) != str(institution.id):
                raise PermissionDenied(
                    "Cross-tenant reference denied for field 'student_group'."
                )


class TenantFinanceBaseMixin:
    """Ensures strict multi-tenant isolation, FK ownership checks, and RBAC for all finance operations"""
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'nav_finance'

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()
        institution = _resolve_finance_institution(self.request)
        if not institution:
            return self.queryset.none()
        return self.queryset.filter(institution=institution)

    def perform_create(self, serializer):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            raise PermissionDenied("No associated institution found.")
        _validate_tenant_fk_ownership(institution, serializer.validated_data)
        serializer.save(institution=institution)

    def perform_update(self, serializer):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            raise PermissionDenied("No associated institution found.")
        _validate_tenant_fk_ownership(institution, serializer.validated_data)
        serializer.save(institution=institution)


class FinanceDashboardKpiView(views.APIView):
    """Aggregate high-level financial KPIs and metrics"""
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_dashboard'

    def get(self, request):
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        
        FinanceLedgerService.ensure_default_accounts(institution)
        start_date = _parse_iso_date(request.query_params.get('start_date'))
        end_date = _parse_iso_date(request.query_params.get('end_date'))
        kpis = FinanceLedgerService.get_financial_kpis(institution, start_date=start_date, end_date=end_date)
        return Response(kpis, status=status.HTTP_200_OK)


class InstitutionalFundViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = InstitutionalFund.objects.all()
    serializer_class = InstitutionalFundSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_general_ledger'
    filterset_fields = ['fund_type', 'is_active']
    search_fields = ['name', 'fund_code']


class FiscalYearViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = FiscalYear.objects.all()
    serializer_class = FiscalYearSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_general_ledger'


class ChartOfAccountViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = ChartOfAccount.objects.all().select_related('parent_account', 'fund')
    serializer_class = ChartOfAccountSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_general_ledger'
    filterset_fields = ['category', 'fund', 'is_group', 'is_active']
    search_fields = ['code', 'name_en', 'name_bn']

    @action(detail=False, methods=['get'], url_path='tree-structure')
    def tree_structure(self, request):
        """Return hierarchical COA tree grouped by 5 Core Categories"""
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response([], status=status.HTTP_200_OK)
        FinanceLedgerService.ensure_default_accounts(institution)
        accounts = ChartOfAccount.objects.filter(institution=institution, is_active=True).order_by('code')
        serializer = self.get_serializer(accounts, many=True)
        return Response(serializer.data)


class FinancialVoucherViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = FinancialVoucher.objects.all().select_related('branch', 'created_by', 'approved_by').prefetch_related('entries__account', 'entries__fund')
    serializer_class = FinancialVoucherSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_general_ledger'
    filterset_fields = ['voucher_type', 'status', 'branch', 'date']
    search_fields = ['voucher_number', 'reference_no', 'narration']

    def get_queryset(self):
        qs = super().get_queryset()
        start_date = _parse_iso_date(self.request.query_params.get('start_date'))
        end_date = _parse_iso_date(self.request.query_params.get('end_date'))
        if start_date:
            qs = qs.filter(date__gte=start_date)
        if end_date:
            qs = qs.filter(date__lte=end_date)
        return qs

    def create(self, request, *args, **kwargs):
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        voucher_type = request.data.get('voucher_type', 'JV')
        date_val = request.data.get('date', timezone.localdate())
        narration = request.data.get('narration', '')
        reference_no = request.data.get('reference_no', '')
        entries = request.data.get('entries', [])
        branch_id = request.data.get('branch')
        requested_status = str(request.data.get('status', VoucherStatus.POSTED)).upper()
        target_status = VoucherStatus.DRAFT if requested_status == VoucherStatus.DRAFT else VoucherStatus.POSTED

        if not entries or len(entries) < 2:
            return Response({"error": "A double-entry voucher must contain at least two entries."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            _ensure_fiscal_year_open(institution, date_val)
            branch_obj = (
                AcademicBranch.objects.filter(id=branch_id, institution=institution).first()
                if branch_id
                else None
            )
            voucher = FinanceLedgerService.create_voucher(
                institution=institution,
                voucher_type=voucher_type,
                date_val=date_val,
                narration=narration,
                entries_data=entries,
                created_by=request.user,
                reference_no=reference_no,
                branch=branch_obj,
                voucher_status=target_status,
                approved_by=request.user if target_status == VoucherStatus.POSTED else None,
            )
            serializer = self.get_serializer(voucher)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    def update(self, request, *args, **kwargs):
        return Response(
            {"error": "Posted/recorded vouchers are immutable. Use reverse-voucher or reject-voucher."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        return Response(
            {"error": "Financial vouchers cannot be deleted directly. Use reverse-voucher for audit compliance."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=True, methods=['post'], url_path='approve-voucher')
    def approve_voucher(self, request, pk=None):
        """Maker-Checker approval: post a DRAFT voucher to General Ledger, Funds & Budgets."""
        voucher = self.get_object()
        try:
            _ensure_fiscal_year_open(voucher.institution, voucher.date)
            posted = FinanceLedgerService.post_draft_voucher(voucher, approved_by=request.user)
            return Response(self.get_serializer(posted).data, status=status.HTTP_200_OK)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='reject-voucher')
    def reject_voucher(self, request, pk=None):
        """Maker-Checker rejection: cancel a DRAFT voucher without affecting ledger balances."""
        voucher = self.get_object()
        if voucher.status != VoucherStatus.DRAFT:
            return Response({"error": "Only DRAFT vouchers can be rejected."}, status=status.HTTP_400_BAD_REQUEST)
        reason = request.data.get('reason', '')
        voucher.status = VoucherStatus.CANCELLED
        voucher.save(update_fields=['status', 'updated_at'])
        FinancialAuditLog.objects.create(
            institution=voucher.institution,
            entity_type="VOUCHER",
            entity_id=str(voucher.id),
            action="REJECTED",
            performed_by=request.user,
            details={"voucher_number": voucher.voucher_number, "reason": reason},
        )
        return Response(self.get_serializer(voucher).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='reverse-voucher')
    def reverse_voucher(self, request, pk=None):
        """Audit-compliant reversal via immutable mirrored Journal Voucher."""
        voucher = self.get_object()
        try:
            _ensure_fiscal_year_open(voucher.institution, voucher.date)
            reversed_vch = FinanceLedgerService.reverse_voucher_with_entry(
                voucher,
                performed_by=request.user,
                reason=request.data.get('reason', ''),
            )
            return Response(self.get_serializer(reversed_vch).data, status=status.HTTP_200_OK)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'], url_path='reconcile-balances')
    def reconcile_balances(self, request):
        """Rebuild all COA, Fund & DepartmentBudget balances strictly from posted ledger entries."""
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        result = FinanceLedgerService.reconcile_all_balances(institution)
        return Response(result, status=status.HTTP_200_OK)


class FeeHeadViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = FeeHead.objects.all().select_related('gl_account')
    serializer_class = FeeHeadSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_student_billing'
    filterset_fields = ['frequency', 'is_optional', 'is_active']
    search_fields = ['name', 'code']


class FeeStructureViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = FeeStructure.objects.all().select_related('fee_head', 'student_class', 'student_group', 'department', 'branch')
    serializer_class = FeeStructureSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_student_billing'
    filterset_fields = ['fee_head', 'student_class', 'student_group', 'branch', 'is_active']


class StudentFeeWaiverViewSet(viewsets.ModelViewSet):
    queryset = StudentFeeWaiver.objects.all().select_related('student', 'fee_head', 'approved_by')
    serializer_class = StudentFeeWaiverSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_student_billing'
    filterset_fields = ['waiver_type', 'fee_head', 'is_active']
    search_fields = ['student__name_en', 'student__uniq_id', 'reason']

    def get_queryset(self):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            return self.queryset.none()
        return self.queryset.filter(student__institution=institution)

    def perform_create(self, serializer):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            raise PermissionDenied("No associated institution found.")
        _validate_tenant_fk_ownership(institution, serializer.validated_data)
        serializer.save(approved_by=self.request.user)

    def perform_update(self, serializer):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            raise PermissionDenied("No associated institution found.")
        _validate_tenant_fk_ownership(institution, serializer.validated_data)
        serializer.save()


class StudentMonthlyFeePlanViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = StudentMonthlyFeePlan.objects.all().select_related('student', 'academic_session').prefetch_related('items__fee_head')
    serializer_class = StudentMonthlyFeePlanSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_student_billing'
    filterset_fields = ['student', 'academic_session', 'is_active']

    def create(self, request, *args, **kwargs):
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        student_id = request.data.get('student') or request.data.get('student_id')
        if not student_id:
            return Response({"error": "Student ID is required."}, status=status.HTTP_400_BAD_REQUEST)
        from core.models.students import Student
        student = Student.objects.filter(id=student_id, institution=institution).first()
        if not student:
            return Response({"error": "Student not found."}, status=status.HTTP_404_NOT_FOUND)
        items = request.data.get('items') or request.data.get('fee_plan_items') or []
        plan = FinanceBillingService.sync_student_fee_plan(
            student=student,
            institution=institution,
            fee_plan_items=items,
            session_year=request.data.get('session_year', ''),
            effective_from=request.data.get('effective_from') or None,
            notes=request.data.get('notes', ''),
            created_by=request.user,
        )
        if not plan:
            return Response({"error": "At least one valid fee plan item is required."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(plan).data, status=status.HTTP_201_CREATED)


class StudentInvoiceViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = StudentInvoice.objects.all().select_related('student', 'academic_session').prefetch_related('items__fee_head')
    serializer_class = StudentInvoiceSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_student_billing'
    filterset_fields = ['billing_month', 'status', 'student__student_class', 'student__branch']
    search_fields = ['invoice_number', 'student__name_en', 'student__uniq_id']

    @action(detail=False, methods=['post'], url_path='batch-generate')
    def batch_generate(self, request):
        """1-Click Automated Batch Billing Generation"""
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        billing_month = request.data.get('billing_month')
        billing_months = request.data.get('billing_months')
        custom_monthly_amount = request.data.get('custom_monthly_amount')
        due_date_str = request.data.get('due_date')
        student_id = request.data.get('student_id')
        department_id = request.data.get('department_id')
        class_id = request.data.get('class_id')
        section_id = request.data.get('section_id')
        group_id = request.data.get('group_id')
        branch_id = request.data.get('branch_id')

        if (not billing_month and not billing_months) or not due_date_str:
            return Response({"error": "Billing month and due date are required."}, status=status.HTTP_400_BAD_REQUEST)

        due_date = _parse_iso_date(due_date_str)
        if not due_date:
            return Response({"error": "Invalid due_date format (expected YYYY-MM-DD)."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            _ensure_fiscal_year_open(institution, due_date)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        result = FinanceBillingService.generate_batch_invoices(
            institution=institution,
            billing_month=billing_month or (billing_months[0] if isinstance(billing_months, list) and billing_months else ''),
            due_date=due_date,
            department_id=department_id,
            class_id=class_id,
            section_id=section_id,
            group_id=group_id,
            branch_id=branch_id,
            student_id=student_id,
            created_by=request.user,
            billing_months=billing_months,
            custom_monthly_amount=custom_monthly_amount,
        )

        return Response({
            "message": f"Batch invoicing completed. Created {result['created_count']} invoices. (Skipped: {result['skipped_count']})",
            "created_count": result['created_count'],
            "skipped_count": result['skipped_count']
        }, status=status.HTTP_200_OK)


class MoneyReceiptViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = MoneyReceipt.objects.all().select_related('student', 'invoice', 'collected_by', 'branch', 'voucher').prefetch_related('allocations__invoice_item__fee_head')
    serializer_class = MoneyReceiptSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_student_billing'
    filterset_fields = ['payment_method', 'status', 'payment_date', 'branch']
    search_fields = ['receipt_number', 'student__name_en', 'student__uniq_id', 'transaction_ref']

    def get_queryset(self):
        qs = super().get_queryset()
        start_date = _parse_iso_date(self.request.query_params.get('start_date'))
        end_date = _parse_iso_date(self.request.query_params.get('end_date'))
        if start_date:
            qs = qs.filter(payment_date__gte=start_date)
        if end_date:
            qs = qs.filter(payment_date__lte=end_date)
        return qs

    def update(self, request, *args, **kwargs):
        return Response(
            {"error": "Money receipts are immutable. Use cancel-receipt for audit-compliant reversals."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        return Response(
            {"error": "Money receipts cannot be deleted directly. Use cancel-receipt."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=['post'], url_path='collect-pos-payment')
    def collect_pos_payment(self, request):
        """Fast Keyboard-Driven Cash Desk Collection Endpoint"""
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        student_id = request.data.get('student_id')
        amount_paid = request.data.get('amount_paid')
        payment_method = request.data.get('payment_method', 'CASH')
        invoice_id = request.data.get('invoice_id')
        cashier_shift = request.data.get('cashier_shift', 'Morning')
        remarks = request.data.get('remarks', '')
        raw_payment_date = request.data.get('payment_date')

        parsed_payment_date = None
        if raw_payment_date:
            try:
                parsed_payment_date = datetime.strptime(str(raw_payment_date), '%Y-%m-%d').date()
            except ValueError:
                return Response({"error": "Invalid payment_date format (expected YYYY-MM-DD)."}, status=status.HTTP_400_BAD_REQUEST)

        if not student_id or not amount_paid:
            return Response({"error": "Student ID and Amount are required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            _ensure_fiscal_year_open(institution, parsed_payment_date or timezone.localdate())
            receipt = FinanceBillingService.collect_fee_payment(
                institution=institution,
                student_id=student_id,
                amount_paid=amount_paid,
                payment_method=payment_method,
                invoice_id=invoice_id,
                collected_by=request.user,
                cashier_shift=cashier_shift,
                remarks=remarks,
                payment_date=parsed_payment_date,
            )
            serializer = self.get_serializer(receipt)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='cancel-receipt')
    @transaction.atomic
    def cancel_receipt(self, request, pk=None):
        """Cancel or refund a receipt while restoring invoice balances and audit trail"""
        receipt = self.get_object()
        if receipt.status == ReceiptStatus.CANCELLED:
            return Response({"error": "Receipt is already cancelled."}, status=status.HTTP_400_BAD_REQUEST)

        for alloc in receipt.allocations.select_related('invoice_item__invoice').all():
            item = alloc.invoice_item
            item.paid_amount = max(Decimal('0.00'), item.paid_amount - alloc.allocated_amount)
            item.save(update_fields=['paid_amount'])
            inv = item.invoice
            inv.paid_amount = sum([it.paid_amount for it in inv.items.all()])
            inv.recalculate_balances()

        receipt.status = ReceiptStatus.CANCELLED
        receipt.save(update_fields=['status'])

        # Audit-compliant linked GL voucher reversal (posts immutable mirrored reversing JV)
        linked_voucher = getattr(receipt, 'voucher', None)
        if linked_voucher and linked_voucher.status == VoucherStatus.POSTED:
            FinanceLedgerService.reverse_voucher_with_entry(
                linked_voucher,
                performed_by=request.user,
                reason=f"Receipt #{receipt.receipt_number} cancelled",
            )
        FinancialAuditLog.objects.create(
            institution=receipt.institution,
            entity_type="RECEIPT",
            entity_id=str(receipt.id),
            action="CANCELLED",
            performed_by=request.user,
            details={"receipt_number": receipt.receipt_number, "reason": request.data.get('reason', '')}
        )
        return Response(self.get_serializer(receipt).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='record-print')
    def record_print(self, request, pk=None):
        """Audit print count increment on thermal or multi-copy printing"""
        receipt = self.get_object()
        MoneyReceipt.objects.filter(id=receipt.id).update(
            print_count=F('print_count') + 1,
            last_printed_at=timezone.now(),
        )
        receipt.refresh_from_db(fields=['print_count'])
        return Response({"status": "Print audit updated", "print_count": receipt.print_count})


class PublicReceiptVerificationView(views.APIView):
    """Public Unauthenticated Endpoint for QR Code Receipt Verification"""
    permission_classes = [AllowAny]

    def get(self, request, receipt_number):
        token = (request.query_params.get('token') or '').strip()
        receipt = MoneyReceipt.objects.filter(receipt_number=receipt_number).select_related('institution', 'student', 'invoice').first()

        if not receipt:
            return Response({
                "is_valid": False,
                "verification_status": "NOT_FOUND",
                "message": "Receipt not found in institutional records."
            }, status=status.HTTP_404_NOT_FOUND)

        stored_token = (receipt.qr_verification_token or '').strip()
        if not token or not stored_token or not hmac.compare_digest(stored_token, token):
            return Response({
                "is_valid": False,
                "verification_status": "INVALID_TOKEN",
                "message": "A valid QR verification token is required to verify this receipt."
            }, status=status.HTTP_403_FORBIDDEN)

        return Response({
            "is_valid": receipt.status == ReceiptStatus.VALID,
            "verification_status": receipt.status,
            "receipt_number": receipt.receipt_number,
            "institution_name": receipt.institution.name,
            "student_name": receipt.student.name_en or receipt.student.uniq_id,
            "student_id": receipt.student.uniq_id,
            "class_name": receipt.student.student_class.name if receipt.student.student_class else "N/A",
            "amount_paid": float(receipt.amount_paid),
            "payment_date": receipt.payment_date,
            "payment_method": receipt.payment_method,
            "transaction_ref": receipt.transaction_ref,
            "security_hash": receipt.security_hash,
            "print_count": receipt.print_count,
        }, status=status.HTTP_200_OK)


class StaffPayHeadViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = StaffPayHead.objects.all().select_related('gl_account')
    serializer_class = StaffPayHeadSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_staff_payroll'
    filterset_fields = ['head_type', 'is_active']
    search_fields = ['name', 'code']


class StaffSalaryStructureItemViewSet(viewsets.ModelViewSet):
    queryset = StaffSalaryStructureItem.objects.all().select_related('staff', 'pay_head')
    serializer_class = StaffSalaryStructureItemSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_staff_payroll'
    filterset_fields = ['staff', 'pay_head', 'calculation_type', 'is_active']

    def get_queryset(self):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            return self.queryset.none()
        return self.queryset.filter(staff__institution=institution)

    def perform_create(self, serializer):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            raise PermissionDenied("No associated institution found.")
        _validate_tenant_fk_ownership(institution, serializer.validated_data)
        serializer.save()

    def perform_update(self, serializer):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            raise PermissionDenied("No associated institution found.")
        _validate_tenant_fk_ownership(institution, serializer.validated_data)
        serializer.save()


class StaffSalaryAdvanceViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = StaffSalaryAdvance.objects.all().select_related('staff', 'approved_by')
    serializer_class = StaffSalaryAdvanceSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_staff_payroll'
    filterset_fields = ['status', 'staff']
    search_fields = ['staff__employee_id', 'purpose']

    @action(detail=True, methods=['post'], url_path='disburse')
    def disburse(self, request, pk=None):
        advance = self.get_object()
        try:
            _ensure_fiscal_year_open(advance.institution, timezone.localdate())
            disbursed = FinancePayrollService.disburse_salary_advance(
                advance,
                disbursed_by=request.user,
                treasury_account_id=request.data.get('treasury_account_id'),
            )
            return Response(self.get_serializer(disbursed).data, status=status.HTTP_200_OK)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class StaffPayrollRunViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = StaffPayrollRun.objects.all().select_related('processed_by', 'voucher').prefetch_related('payslips__staff__department')
    serializer_class = StaffPayrollRunSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_staff_payroll'
    filterset_fields = ['payroll_month', 'status']

    def destroy(self, request, *args, **kwargs):
        run = self.get_object()
        if run.status == 'DISBURSED':
            return Response(
                {"error": "Disbursed payroll runs cannot be deleted directly."},
                status=status.HTTP_405_METHOD_NOT_ALLOWED,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='process-month')
    def process_month(self, request):
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "No associated institution found."}, status=status.HTTP_400_BAD_REQUEST)
        payroll_month = request.data.get('payroll_month')
        payment_method = request.data.get('payment_method', 'BANK')
        treasury_account_id = request.data.get('treasury_account_id')
        deduct_absents = bool(request.data.get('deduct_absents', True))

        if not payroll_month:
            return Response({"error": "Payroll month is required (e.g. 2026-09)."}, status=status.HTTP_400_BAD_REQUEST)

        # Validate fiscal year lock against the actual payroll month date
        target_fy_date = _parse_iso_date(f"{str(payroll_month)[:7]}-01") or timezone.localdate()

        try:
            _ensure_fiscal_year_open(institution, target_fy_date)
            run = FinancePayrollService.process_monthly_payroll(
                institution=institution,
                payroll_month=payroll_month,
                processed_by=request.user,
                payment_method=payment_method,
                treasury_account_id=treasury_account_id,
                deduct_absents=deduct_absents,
            )
            serializer = self.get_serializer(run)
            return Response(serializer.data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class StaffPayslipViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = StaffPayslip.objects.all().select_related('payroll_run', 'staff__department', 'staff__user')
    serializer_class = StaffPayslipSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_staff_payroll'
    filterset_fields = ['payroll_run', 'staff', 'payment_status']
    search_fields = ['payslip_number', 'staff__employee_id']

    def get_queryset(self):
        institution = _resolve_finance_institution(self.request)
        if not institution:
            return self.queryset.none()
        return self.queryset.filter(payroll_run__institution=institution)


class DepartmentBudgetViewSet(TenantFinanceBaseMixin, viewsets.ModelViewSet):
    queryset = DepartmentBudget.objects.all().select_related('department', 'branch', 'fiscal_year')
    serializer_class = DepartmentBudgetSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_general_ledger'
    filterset_fields = ['department', 'branch', 'fiscal_year', 'is_active']


class FinancialStatementReportsView(views.APIView):
    """Generate Trial Balance, Income & Expense, Balance Sheet, Cash Flow, Day Book & Aging Statements"""
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_reports'

    def get(self, request, statement_type):
        institution = _resolve_finance_institution(request)
        if not institution:
            return Response({"error": "Institution not found."}, status=status.HTTP_400_BAD_REQUEST)

        FinanceLedgerService.ensure_default_accounts(institution)

        start_date = _parse_iso_date(request.query_params.get('start_date'))
        end_date = _parse_iso_date(request.query_params.get('end_date'))
        as_of_date = _parse_iso_date(request.query_params.get('as_of_date')) or end_date
        branch_id = request.query_params.get('branch') or None
        fund_id = request.query_params.get('fund') or None
        voucher_type = request.query_params.get('voucher_type') or None

        if branch_id and not AcademicBranch.objects.filter(id=branch_id, institution=institution).exists():
            return Response({"error": "Invalid branch for active institution."}, status=status.HTTP_403_FORBIDDEN)
        if fund_id and not InstitutionalFund.objects.filter(id=fund_id, institution=institution).exists():
            return Response({"error": "Invalid fund for active institution."}, status=status.HTTP_403_FORBIDDEN)

        if statement_type == 'trial-balance':
            return Response(
                FinanceLedgerService.get_trial_balance(
                    institution,
                    start_date=start_date,
                    end_date=end_date,
                    branch_id=branch_id,
                )
            )

        elif statement_type == 'income-expense':
            return Response(
                FinanceLedgerService.get_income_expense(
                    institution,
                    start_date=start_date,
                    end_date=end_date,
                    branch_id=branch_id,
                    fund_id=fund_id,
                )
            )

        elif statement_type == 'balance-sheet':
            return Response(
                FinanceLedgerService.get_balance_sheet(
                    institution,
                    as_of_date=as_of_date,
                    branch_id=branch_id,
                )
            )

        elif statement_type == 'cash-flow':
            return Response(
                FinanceLedgerService.get_cash_flow_statement(
                    institution,
                    start_date=start_date,
                    end_date=end_date,
                    branch_id=branch_id,
                )
            )

        elif statement_type == 'day-book':
            return Response(
                FinanceLedgerService.get_day_book(
                    institution,
                    start_date=start_date,
                    end_date=end_date,
                    branch_id=branch_id,
                    voucher_type=voucher_type,
                )
            )

        elif statement_type == 'dues-aging':
            today = timezone.localdate()
            invoices = StudentInvoice.objects.filter(
                institution=institution,
                status__in=[InvoiceStatus.UNPAID, InvoiceStatus.PARTIAL, InvoiceStatus.OVERDUE]
            ).select_related('student__student_class')
            if branch_id:
                invoices = invoices.filter(student__branch_id=branch_id)

            aging = {
                "days_0_30": {"count": 0, "amount": 0.0},
                "days_31_60": {"count": 0, "amount": 0.0},
                "days_61_90": {"count": 0, "amount": 0.0},
                "days_90_plus": {"count": 0, "amount": 0.0},
                "total_due": 0.0
            }

            for inv in invoices:
                due_amt = Decimal(str(inv.due_amount or '0.00'))
                days_overdue = max(0, (today - inv.due_date).days) if today > inv.due_date else 0
                aging["total_due"] += float(due_amt)

                if days_overdue <= 30:
                    aging["days_0_30"]["count"] += 1
                    aging["days_0_30"]["amount"] += float(due_amt)
                elif days_overdue <= 60:
                    aging["days_31_60"]["count"] += 1
                    aging["days_31_60"]["amount"] += float(due_amt)
                elif days_overdue <= 90:
                    aging["days_61_90"]["count"] += 1
                    aging["days_61_90"]["amount"] += float(due_amt)
                else:
                    aging["days_90_plus"]["count"] += 1
                    aging["days_90_plus"]["amount"] += float(due_amt)

            return Response(aging)

        return Response({"error": f"Invalid statement type {statement_type}"}, status=status.HTTP_400_BAD_REQUEST)


class FinancialAuditLogViewSet(TenantFinanceBaseMixin, viewsets.ReadOnlyModelViewSet):
    queryset = FinancialAuditLog.objects.all().select_related('performed_by')
    serializer_class = FinancialAuditLogSerializer
    permission_classes = [IsAuthenticated, HasFinanceAccess]
    required_finance_key = 'finance_reports'
    filterset_fields = ['entity_type', 'action']
    search_fields = ['entity_id']
