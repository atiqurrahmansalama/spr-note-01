from django.test import TestCase
from django.utils import timezone
from decimal import Decimal
from datetime import date

from core.models.institutions import AcademicInstitution
from core.models.students import Student
from core.models.staff import StaffProfile
from core.models.finance import (
    InstitutionalFund,
    ChartOfAccount,
    AccountCategory,
    FeeHead,
    StudentInvoice,
    MoneyReceipt,
    ReceiptStatus,
    InvoiceStatus,
    generate_receipt_security_hash,
)
from core.services.finance_service import (
    FinanceLedgerService,
    FinanceBillingService,
    FinancePayrollService,
)


class FinanceEngineTestCase(TestCase):
    def setUp(self):
        self.institution = AcademicInstitution.objects.create(
            name="Darul Uloom Test Academy",
            slug="dut-test",
        )
        self.student = Student.objects.create(
            institution=self.institution,
            uniq_id="STU-9901",
            name_en="Abdullah Al Mamun",
            status="Active"
        )
        self.staff = StaffProfile.objects.create(
            institution=self.institution,
            employee_id="DUT-EMP-01",
            designation="Senior Lecturer",
            base_salary=Decimal('25000.00'),
            employment_status="PERMANENT"
        )

    def test_default_accounts_seeding_and_kpis(self):
        accounts = FinanceLedgerService.ensure_default_accounts(self.institution)
        self.assertIn("1000", accounts)
        self.assertIn("4100", accounts)
        self.assertIn("5100", accounts)

        # Direct institutional income (donation) & direct operational expense (utilities)
        FinanceLedgerService.create_voucher(
            institution=self.institution,
            voucher_type="RV",
            date_val=timezone.localdate(),
            narration="General Donation Received",
            entries_data=[
                {"account_id": accounts["1110"].id, "entry_type": "DEBIT", "amount": Decimal("5000.00")},
                {"account_id": accounts["4600"].id, "entry_type": "CREDIT", "amount": Decimal("5000.00")},
            ],
        )
        FinanceLedgerService.create_voucher(
            institution=self.institution,
            voucher_type="PV",
            date_val=timezone.localdate(),
            narration="Campus Electricity Bill",
            entries_data=[
                {"account_id": accounts["5200"].id, "entry_type": "DEBIT", "amount": Decimal("1200.00")},
                {"account_id": accounts["1110"].id, "entry_type": "CREDIT", "amount": Decimal("1200.00")},
            ],
        )

        kpis = FinanceLedgerService.get_financial_kpis(self.institution)
        self.assertEqual(kpis["today_collection"], 5000.0)
        self.assertEqual(kpis["month_collection"], 5000.0)
        self.assertEqual(kpis["month_expenses"], 1200.0)
        self.assertEqual(kpis["net_surplus"], 3800.0)

    def test_student_batch_billing_and_pos_collection(self):
        # Create monthly tuition fee head
        FeeHead.objects.create(
            institution=self.institution,
            code="TUIT-01",
            name="Monthly Tuition Fee",
            default_amount=Decimal('1500.00'),
            frequency="MONTHLY"
        )

        res = FinanceBillingService.generate_batch_invoices(
            institution=self.institution,
            billing_month="2026-09",
            due_date=date(2026, 9, 20)
        )
        self.assertEqual(res["created_count"], 1)

        invoice = StudentInvoice.objects.get(student=self.student, billing_month="2026-09")
        self.assertEqual(invoice.total_payable, Decimal('1500.00'))
        self.assertEqual(invoice.due_amount, Decimal('1500.00'))
        self.assertEqual(invoice.status, InvoiceStatus.UNPAID)

        # Collect Payment (passing manual transaction_ref must be ignored in favor of backend TrxID)
        receipt = FinanceBillingService.collect_fee_payment(
            institution=self.institution,
            student_id=self.student.id,
            amount_paid=Decimal('1500.00'),
            payment_method="CASH",
            invoice_id=invoice.id,
            transaction_ref="MANUAL-FAKE-123"
        )

        self.assertEqual(receipt.status, ReceiptStatus.VALID)
        self.assertTrue(receipt.transaction_ref.startswith("TRX-CSH-"))
        self.assertNotEqual(receipt.transaction_ref, "MANUAL-FAKE-123")
        self.assertTrue(len(receipt.security_hash) > 16)
        self.assertTrue(len(receipt.qr_verification_token) > 8)

        invoice.refresh_from_db()
        self.assertEqual(invoice.paid_amount, Decimal('1500.00'))
        self.assertEqual(invoice.due_amount, Decimal('0.00'))
        self.assertEqual(invoice.status, InvoiceStatus.PAID)

    def test_staff_payroll_run(self):
        payroll_run = FinancePayrollService.process_monthly_payroll(
            institution=self.institution,
            payroll_month="2026-09"
        )
        self.assertEqual(payroll_run.total_staff_count, 1)
        self.assertEqual(payroll_run.total_net_disbursed, Decimal('25000.00'))
        self.assertEqual(payroll_run.payslips.count(), 1)

    def test_fund_balances_maker_checker_reversal_and_reconcile(self):
        from core.models.finance import VoucherStatus

        accounts = FinanceLedgerService.ensure_default_accounts(self.institution)
        gen_fund = InstitutionalFund.objects.get(institution=self.institution, fund_code="GEN-01")

        # 1. Draft voucher must NOT mutate account or fund balances
        draft = FinanceLedgerService.create_voucher(
            institution=self.institution,
            voucher_type="RV",
            date_val=timezone.localdate(),
            narration="Pending Donation",
            entries_data=[
                {"account_id": accounts["1110"].id, "entry_type": "DEBIT", "amount": Decimal("5000.00"), "fund_id": gen_fund.id},
                {"account_id": accounts["4600"].id, "entry_type": "CREDIT", "amount": Decimal("5000.00"), "fund_id": gen_fund.id},
            ],
            voucher_status=VoucherStatus.DRAFT,
        )
        gen_fund.refresh_from_db()
        accounts["1110"].refresh_from_db()
        self.assertEqual(gen_fund.current_balance, Decimal("0.00"))
        self.assertEqual(accounts["1110"].current_balance, Decimal("0.00"))

        # 2. Approve & Post -> fund increases by 5000 (NOT double-counted to 10000!)
        FinanceLedgerService.post_draft_voucher(draft)
        gen_fund.refresh_from_db()
        accounts["1110"].refresh_from_db()
        self.assertEqual(gen_fund.current_balance, Decimal("5000.00"))
        self.assertEqual(accounts["1110"].current_balance, Decimal("5000.00"))

        # 3. Expense reduces fund to 3800
        FinanceLedgerService.create_voucher(
            institution=self.institution,
            voucher_type="PV",
            date_val=timezone.localdate(),
            narration="Electricity",
            entries_data=[
                {"account_id": accounts["5200"].id, "entry_type": "DEBIT", "amount": Decimal("1200.00"), "fund_id": gen_fund.id},
                {"account_id": accounts["1110"].id, "entry_type": "CREDIT", "amount": Decimal("1200.00"), "fund_id": gen_fund.id},
            ],
        )
        gen_fund.refresh_from_db()
        self.assertEqual(gen_fund.current_balance, Decimal("3800.00"))

        # 4. Simulate drift & reconcile back to exact ledger parity
        InstitutionalFund.objects.filter(id=gen_fund.id).update(current_balance=Decimal("999.00"))
        FinanceLedgerService.reconcile_all_balances(self.institution)
        gen_fund.refresh_from_db()
        self.assertEqual(gen_fund.current_balance, Decimal("3800.00"))

        # 5. Reversing voucher posts immutable mirrored JV and nets out balances
        FinanceLedgerService.reverse_voucher_with_entry(draft, reason="Duplicate entry")
        gen_fund.refresh_from_db()
        self.assertEqual(gen_fund.current_balance, Decimal("-1200.00"))

    def test_balance_sheet_cash_flow_and_day_book_statements(self):
        accounts = FinanceLedgerService.ensure_default_accounts(self.institution)
        FinanceLedgerService.create_voucher(
            institution=self.institution,
            voucher_type="RV",
            date_val=timezone.localdate(),
            narration="Waqf Contribution",
            entries_data=[
                {"account_id": accounts["1120"].id, "entry_type": "DEBIT", "amount": Decimal("10000.00")},
                {"account_id": accounts["4600"].id, "entry_type": "CREDIT", "amount": Decimal("10000.00")},
            ],
        )
        bs = FinanceLedgerService.get_balance_sheet(self.institution)
        self.assertTrue(bs["is_balanced"])
        self.assertEqual(bs["total_assets"], 10000.0)
        self.assertEqual(bs["retained_surplus"], 10000.0)

        cf = FinanceLedgerService.get_cash_flow_statement(self.institution)
        self.assertEqual(cf["closing_balance"], 10000.0)
        self.assertEqual(cf["total_inflows"], 10000.0)

        db = FinanceLedgerService.get_day_book(self.institution)
        self.assertEqual(db["count"], 1)
        self.assertEqual(db["total_debit"], 10000.0)
        self.assertEqual(db["total_credit"], 10000.0)

    def test_fee_head_gl_routing_and_overpayment_liability(self):
        accounts = FinanceLedgerService.ensure_default_accounts(self.institution)
        FeeHead.objects.create(
            institution=self.institution,
            code="HOSTEL-01",
            name="Hostel Boarding Fee",
            default_amount=Decimal("2000.00"),
            frequency="MONTHLY",
            gl_account=accounts["4300"],
        )
        FinanceBillingService.generate_batch_invoices(
            institution=self.institution,
            billing_month="2026-10",
            due_date=date(2026, 10, 20),
        )
        inv = StudentInvoice.objects.get(student=self.student, billing_month="2026-10")
        FinanceBillingService.collect_fee_payment(
            institution=self.institution,
            student_id=self.student.id,
            amount_paid=Decimal("2500.00"),
            payment_method="CASH",
            invoice_id=inv.id,
        )
        accounts["4300"].refresh_from_db()
        accounts["2120"].refresh_from_db()
        self.assertEqual(accounts["4300"].current_balance, Decimal("2000.00"))
        self.assertEqual(accounts["2120"].current_balance, Decimal("500.00"))

    def test_salary_advance_gl_posting_and_zero_balance_regression(self):
        from core.models.finance import StaffSalaryAdvance, AdvanceStatus

        adv = StaffSalaryAdvance.objects.create(
            institution=self.institution,
            staff=self.staff,
            principal_amount=Decimal("5000.00"),
            monthly_installment=Decimal("5000.00"),
            remaining_balance=Decimal("5000.00"),
        )
        FinancePayrollService.disburse_salary_advance(adv)
        adv.refresh_from_db()
        self.assertEqual(adv.status, AdvanceStatus.DISBURSED)
        adv_acc = ChartOfAccount.objects.get(institution=self.institution, code="1150")
        self.assertEqual(adv_acc.current_balance, Decimal("5000.00"))

        # Payroll deducts entire 5000 -> remaining_balance must stay 0.00 (NOT reset to 5000!)
        FinancePayrollService.process_monthly_payroll(
            institution=self.institution,
            payroll_month="2026-11",
        )
        adv.refresh_from_db()
        self.assertEqual(adv.status, AdvanceStatus.REPAID)
        self.assertEqual(adv.remaining_balance, Decimal("0.00"))

    def test_rbac_denies_student_and_guardian_access(self):
        from types import SimpleNamespace
        from core.permissions import HasFinanceAccess

        perm = HasFinanceAccess()
        view = SimpleNamespace(required_finance_key="nav_finance", action="list")
        for role in ("STUDENT", "GUARDIAN"):
            req = SimpleNamespace(
                user=SimpleNamespace(is_authenticated=True, is_superuser=False, is_staff=False, user_type=role)
            )
            self.assertFalse(perm.has_permission(req, view))

        admin_req = SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, is_superuser=False, is_staff=True, user_type="ADMIN")
        )
        self.assertTrue(perm.has_permission(admin_req, view))
