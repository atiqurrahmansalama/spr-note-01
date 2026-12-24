from django.db import transaction
from django.db.models import Sum, Q, F, DecimalField, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from datetime import datetime, date
import calendar
import uuid
import secrets
from decimal import Decimal

from core.models.finance import (
    AccountCategory,
    FundType,
    VoucherType,
    VoucherStatus,
    EntryType,
    PaymentMethod,
    FeeFrequency,
    InvoiceStatus,
    ReceiptStatus,
    WaiverType,
    AdvanceStatus,
    PayrollStatus,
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
    generate_receipt_security_hash,
)
from core.models.students import Student
from core.models.staff import StaffProfile, StaffAttendance
from core.models.institutions import AcademicInstitution


class FinanceLedgerService:
    """Core General Ledger, Double-Entry Voucher, and Statement Calculations"""

    @staticmethod
    def ensure_default_accounts(institution: AcademicInstitution):
        """Seed default 5-Tier Chart of Accounts for new or existing institution"""
        default_funds = [
            ("GEN-01", "General Institutional Fund", FundType.GENERAL),
            ("ZAKAT-01", "Zakat & Sadaqah Fund", FundType.ZAKAT_SADAQAH),
            ("WAQF-01", "Waqf & Construction Fund", FundType.WAQF_BUILDING),
            ("WELFARE-01", "Student Welfare & Scholarship Fund", FundType.STUDENT_WELFARE),
        ]
        fund_map = {}
        for code, name, ftype in default_funds:
            fund, _ = InstitutionalFund.objects.get_or_create(
                institution=institution,
                fund_code=code,
                defaults={"name": name, "fund_type": ftype}
            )
            fund_map[code] = fund

        gen_fund = fund_map.get("GEN-01")

        # Default Chart of Accounts Hierarchy
        accounts_data = [
            # 1. Assets (1000)
            ("1000", "Assets", AccountCategory.ASSET, None, True),
            ("1100", "Current Assets", AccountCategory.ASSET, "1000", True),
            ("1110", "Cash in Hand (Counter Treasury)", AccountCategory.ASSET, "1100", False),
            ("1120", "Main Bank Account", AccountCategory.ASSET, "1100", False),
            ("1130", "bKash / Mobile Money Gateway", AccountCategory.ASSET, "1100", False),
            ("1140", "Student Accounts Receivable (Dues)", AccountCategory.ASSET, "1100", False),
            ("1150", "Staff Salary Advances Receivable", AccountCategory.ASSET, "1100", False),
            ("1200", "Fixed Assets", AccountCategory.ASSET, "1000", True),
            ("1210", "Campus Furniture & Equipment", AccountCategory.ASSET, "1200", False),
            ("1220", "Books & Library Assets", AccountCategory.ASSET, "1200", False),
            
            # 2. Liabilities (2000)
            ("2000", "Liabilities", AccountCategory.LIABILITY, None, True),
            ("2100", "Current Liabilities", AccountCategory.LIABILITY, "2000", True),
            ("2110", "Staff Salary Payable", AccountCategory.LIABILITY, "2100", False),
            ("2120", "Advance Student Fees Received", AccountCategory.LIABILITY, "2100", False),
            ("2130", "Accounts Payable (Suppliers/Vendors)", AccountCategory.LIABILITY, "2100", False),
            
            # 3. Equity / Funds (3000)
            ("3000", "Equity & Institutional Funds", AccountCategory.EQUITY, None, True),
            ("3100", "General Institutional Capital", AccountCategory.EQUITY, "3000", False),
            ("3200", "Zakat & Sadaqah Reserve", AccountCategory.EQUITY, "3000", False),
            ("3300", "Waqf & Mosque/Campus Endowment", AccountCategory.EQUITY, "3000", False),
            
            # 4. Revenue / Income (4000)
            ("4000", "Revenue & Income", AccountCategory.REVENUE, None, True),
            ("4100", "Academic & Tuition Fees", AccountCategory.REVENUE, "4000", False),
            ("4200", "Admission & Registration Fees", AccountCategory.REVENUE, "4000", False),
            ("4300", "Residential & Boarding/Mess Fees", AccountCategory.REVENUE, "4000", False),
            ("4400", "Examination & Certificate Fees", AccountCategory.REVENUE, "4000", False),
            ("4500", "Late Fines & Penalties", AccountCategory.REVENUE, "4000", False),
            ("4600", "Institutional Donations & Grants", AccountCategory.REVENUE, "4000", False),
            ("4700", "Miscellaneous Income", AccountCategory.REVENUE, "4000", False),
            
            # 5. Expenses (5000)
            ("5000", "Operational Expenses", AccountCategory.EXPENSE, None, True),
            ("5100", "Staff Salaries & Honorariums", AccountCategory.EXPENSE, "5000", False),
            ("5200", "Campus Rent & Utilities", AccountCategory.EXPENSE, "5000", False),
            ("5300", "Mess & Food Supplies", AccountCategory.EXPENSE, "5000", False),
            ("5400", "Academic & Office Stationery", AccountCategory.EXPENSE, "5000", False),
            ("5500", "Campus Repairs & Maintenance", AccountCategory.EXPENSE, "5000", False),
            ("5600", "Scholarships & Fee Waivers Granted", AccountCategory.EXPENSE, "5000", False),
            ("5700", "Miscellaneous Expenses", AccountCategory.EXPENSE, "5000", False),
        ]

        created_accs = {}
        for code, name, category, parent_code, is_group in accounts_data:
            parent_acc = created_accs.get(parent_code)
            acc, _ = ChartOfAccount.objects.get_or_create(
                institution=institution,
                code=code,
                defaults={
                    "name_en": name,
                    "category": category,
                    "parent_account": parent_acc,
                    "is_group": is_group,
                    "fund": gen_fund,
                    "is_system_default": True,
                }
            )
            created_accs[code] = acc

        return created_accs

    @staticmethod
    def get_financial_kpis(institution: AcademicInstitution, start_date=None, end_date=None):
        """Aggregate high-level real-time KPI metrics for executive overview"""
        today = timezone.localdate()
        if not start_date:
            start_date = today.replace(day=1)
        if not end_date:
            end_date = today

        # 1. Total Collections & Direct Institutional Revenue Today & Month
        today_receipts = MoneyReceipt.objects.filter(
            institution=institution,
            payment_date=today,
            status=ReceiptStatus.VALID
        ).aggregate(total=Coalesce(Sum('amount_paid'), Value(Decimal('0.00'))))['total']

        today_other_income = VoucherEntry.objects.filter(
            voucher__institution=institution,
            voucher__date=today,
            voucher__status=VoucherStatus.POSTED,
            voucher__receipt__isnull=True,
            account__category=AccountCategory.REVENUE,
            entry_type=EntryType.CREDIT
        ).aggregate(total=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['total']

        month_receipts = MoneyReceipt.objects.filter(
            institution=institution,
            payment_date__gte=start_date,
            payment_date__lte=end_date,
            status=ReceiptStatus.VALID
        ).aggregate(total=Coalesce(Sum('amount_paid'), Value(Decimal('0.00'))))['total']

        month_other_income = VoucherEntry.objects.filter(
            voucher__institution=institution,
            voucher__date__gte=start_date,
            voucher__date__lte=end_date,
            voucher__status=VoucherStatus.POSTED,
            voucher__receipt__isnull=True,
            account__category=AccountCategory.REVENUE,
            entry_type=EntryType.CREDIT
        ).aggregate(total=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['total']

        today_total_income = today_receipts + today_other_income
        month_total_income = month_receipts + month_other_income

        # 2. Total Outstanding Student Dues
        total_dues = StudentInvoice.objects.filter(
            institution=institution,
            status__in=[InvoiceStatus.UNPAID, InvoiceStatus.PARTIAL, InvoiceStatus.OVERDUE]
        ).aggregate(total=Coalesce(Sum('due_amount'), Value(Decimal('0.00'))))['total']

        # 3. Total Monthly Expenses (Payroll + All Institutional Operational Expenses)
        month_expenses = VoucherEntry.objects.filter(
            voucher__institution=institution,
            voucher__date__gte=start_date,
            voucher__date__lte=end_date,
            voucher__status=VoucherStatus.POSTED,
            account__category=AccountCategory.EXPENSE,
            entry_type=EntryType.DEBIT
        ).aggregate(total=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['total']

        # 4. Total Cash & Bank Balances
        cash_accounts = ChartOfAccount.objects.filter(
            institution=institution,
            category=AccountCategory.ASSET,
            code__in=['1110', '1120', '1130']
        )
        total_cash_bank = sum((acc.current_balance for acc in cash_accounts), Decimal('0.00')) if cash_accounts.exists() else month_total_income - month_expenses

        # 5. Net Surplus / Deficit
        net_surplus = month_total_income - month_expenses

        # 6. Pending Maker-Checker Draft Vouchers Count
        pending_drafts_count = FinancialVoucher.objects.filter(
            institution=institution,
            status=VoucherStatus.DRAFT,
        ).count()

        return {
            "today_collection": float(today_total_income),
            "month_collection": float(month_total_income),
            "total_outstanding_dues": float(total_dues),
            "month_expenses": float(month_expenses),
            "cash_bank_balance": float(total_cash_bank),
            "net_surplus": float(net_surplus),
            "pending_drafts_count": pending_drafts_count,
        }

    @staticmethod
    def _apply_entry_balance(account: ChartOfAccount, entry_type: str, amount: Decimal, reverse: bool = False):
        """Authoritative single-source balance mutation for a Chart of Account leg."""
        signed_amount = -amount if reverse else amount
        if account.category in (AccountCategory.ASSET, AccountCategory.EXPENSE):
            delta = signed_amount if entry_type == EntryType.DEBIT else -signed_amount
        else:
            delta = signed_amount if entry_type == EntryType.CREDIT else -signed_amount
        ChartOfAccount.objects.filter(id=account.id).update(
            current_balance=F('current_balance') + delta
        )

    @staticmethod
    def _apply_fund_balance(fund_id, account_category: str, entry_type: str, amount: Decimal, reverse: bool = False):
        """
        Update InstitutionalFund reserve strictly on Revenue / Expense / Equity legs
        to avoid double-counting against Asset/Liability balancing legs (e.g. Dr Cash / Cr Revenue).
        """
        if not fund_id:
            return
        delta = None
        if account_category in (AccountCategory.REVENUE, AccountCategory.EQUITY):
            delta = amount if entry_type == EntryType.CREDIT else -amount
        elif account_category == AccountCategory.EXPENSE:
            delta = -amount if entry_type == EntryType.DEBIT else amount
        if delta is None:
            return
        if reverse:
            delta = -delta
        InstitutionalFund.objects.filter(id=fund_id).update(
            current_balance=F('current_balance') + delta
        )

    @staticmethod
    def _resolve_fiscal_year_for_date(institution: AcademicInstitution, target_date):
        if not target_date:
            return None
        return FiscalYear.objects.filter(
            institution=institution,
            start_date__lte=target_date,
            end_date__gte=target_date,
        ).first()

    @staticmethod
    def _sync_budget_for_voucher(institution: AcademicInstitution, voucher: FinancialVoucher):
        """Recalculate spent_amount for matching active DepartmentBudgets based on posted expense vouchers."""
        fy = voucher.fiscal_year or FinanceLedgerService._resolve_fiscal_year_for_date(institution, voucher.date)
        if not fy:
            return
        budgets_qs = DepartmentBudget.objects.filter(
            institution=institution,
            fiscal_year=fy,
            is_active=True,
        )
        if voucher.branch_id:
            budgets_qs = budgets_qs.filter(Q(branch_id=voucher.branch_id) | Q(branch__isnull=True))
        for budget in budgets_qs:
            exp_filter = Q(
                voucher__institution=institution,
                voucher__status=VoucherStatus.POSTED,
                voucher__date__gte=fy.start_date,
                voucher__date__lte=fy.end_date,
                account__category=AccountCategory.EXPENSE,
                entry_type=EntryType.DEBIT,
            )
            if budget.branch_id:
                exp_filter &= Q(voucher__branch_id=budget.branch_id)
            spent = VoucherEntry.objects.filter(exp_filter).aggregate(
                total=Coalesce(Sum('amount'), Value(Decimal('0.00')))
            )['total']
            # Deduct expense credits (reversals/refunds posted directly as Cr Expense)
            credited = VoucherEntry.objects.filter(
                voucher__institution=institution,
                voucher__status=VoucherStatus.POSTED,
                voucher__date__gte=fy.start_date,
                voucher__date__lte=fy.end_date,
                account__category=AccountCategory.EXPENSE,
                entry_type=EntryType.CREDIT,
                **({"voucher__branch_id": budget.branch_id} if budget.branch_id else {}),
            ).aggregate(total=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['total']
            net_spent = max(Decimal('0.00'), spent - credited)
            DepartmentBudget.objects.filter(id=budget.id).update(spent_amount=net_spent)

    @staticmethod
    @transaction.atomic
    def create_voucher(
        institution,
        voucher_type,
        date_val,
        narration,
        entries_data,
        created_by=None,
        reference_no='',
        branch=None,
        voucher_status=VoucherStatus.POSTED,
        approved_by=None,
    ):
        """Create and optionally post a validated Double-Entry financial voucher (supports DRAFT Maker-Checker)."""
        if not entries_data or len(entries_data) < 2:
            raise ValueError("A double-entry voucher must contain at least two entries.")

        total_debit = Decimal('0.00')
        total_credit = Decimal('0.00')
        parsed_entries = []

        for entry in entries_data:
            amount = Decimal(str(entry['amount']))
            if amount <= Decimal('0.00'):
                raise ValueError("All voucher entry amounts must be strictly greater than zero.")
            etype = str(entry['entry_type']).upper()
            if etype == EntryType.DEBIT:
                total_debit += amount
            elif etype == EntryType.CREDIT:
                total_credit += amount
            else:
                raise ValueError(f"Invalid entry type: {etype}")
            account = ChartOfAccount.objects.get(id=entry['account_id'], institution=institution)
            if account.is_group:
                raise ValueError(f"Cannot post directly to group account '{account.code} - {account.name_en}'.")
            fund_id = entry.get('fund_id')
            if fund_id:
                if not InstitutionalFund.objects.filter(id=fund_id, institution=institution).exists():
                    raise ValueError("Selected institutional fund does not belong to this institution.")
            parsed_entries.append((entry, account, etype, amount, fund_id))

        if total_debit != total_credit:
            raise ValueError(f"Debit ({total_debit}) and Credit ({total_credit}) amounts must be strictly equal.")

        resolved_date = date_val or timezone.localdate()
        if isinstance(resolved_date, str):
            resolved_date = datetime.strptime(resolved_date[:10], '%Y-%m-%d').date()

        fiscal_year = FinanceLedgerService._resolve_fiscal_year_for_date(institution, resolved_date)
        prefix = voucher_type
        rand_id = secrets.token_hex(3).upper()
        voucher_no = f"{prefix}-{resolved_date.strftime('%Y%m')}-{rand_id}"
        target_status = VoucherStatus.DRAFT if voucher_status == VoucherStatus.DRAFT else VoucherStatus.POSTED

        voucher = FinancialVoucher.objects.create(
            institution=institution,
            branch=branch,
            fiscal_year=fiscal_year,
            voucher_number=voucher_no,
            voucher_type=voucher_type,
            date=resolved_date,
            reference_no=reference_no,
            narration=narration,
            total_amount=total_debit,
            status=target_status,
            created_by=created_by,
            approved_by=approved_by if target_status == VoucherStatus.POSTED else None,
        )

        has_expense_leg = False
        for entry, account, etype, amount, fund_id in parsed_entries:
            VoucherEntry.objects.create(
                voucher=voucher,
                account=account,
                entry_type=etype,
                amount=amount,
                fund_id=fund_id,
                description=entry.get('description', ''),
                subledger_type=entry.get('subledger_type', ''),
                subledger_id=entry.get('subledger_id', '')
            )
            if target_status == VoucherStatus.POSTED:
                FinanceLedgerService._apply_entry_balance(account, etype, amount, reverse=False)
                FinanceLedgerService._apply_fund_balance(fund_id, account.category, etype, amount, reverse=False)
                if account.category == AccountCategory.EXPENSE:
                    has_expense_leg = True

        if target_status == VoucherStatus.POSTED and has_expense_leg:
            FinanceLedgerService._sync_budget_for_voucher(institution, voucher)

        FinancialAuditLog.objects.create(
            institution=institution,
            entity_type="VOUCHER",
            entity_id=str(voucher.id),
            action="CREATED_DRAFT" if target_status == VoucherStatus.DRAFT else "CREATED",
            performed_by=created_by,
            details={
                "voucher_number": voucher_no,
                "total_amount": str(total_debit),
                "status": target_status,
            }
        )

        return voucher

    @staticmethod
    @transaction.atomic
    def post_draft_voucher(voucher: FinancialVoucher, approved_by=None):
        """Approve and post a DRAFT voucher (Maker-Checker workflow)."""
        if voucher.status != VoucherStatus.DRAFT:
            raise ValueError("Only DRAFT vouchers can be approved and posted.")

        has_expense_leg = False
        for entry in voucher.entries.select_related('account').all():
            FinanceLedgerService._apply_entry_balance(entry.account, entry.entry_type, Decimal(str(entry.amount)), reverse=False)
            FinanceLedgerService._apply_fund_balance(entry.fund_id, entry.account.category, entry.entry_type, Decimal(str(entry.amount)), reverse=False)
            if entry.account.category == AccountCategory.EXPENSE:
                has_expense_leg = True

        voucher.status = VoucherStatus.POSTED
        voucher.approved_by = approved_by
        voucher.save(update_fields=['status', 'approved_by', 'updated_at'])

        if has_expense_leg:
            FinanceLedgerService._sync_budget_for_voucher(voucher.institution, voucher)

        FinancialAuditLog.objects.create(
            institution=voucher.institution,
            entity_type="VOUCHER",
            entity_id=str(voucher.id),
            action="APPROVED",
            performed_by=approved_by,
            details={"voucher_number": voucher.voucher_number, "total_amount": str(voucher.total_amount)},
        )
        return voucher

    @staticmethod
    @transaction.atomic
    def reverse_voucher_with_entry(voucher: FinancialVoucher, performed_by=None, reason=''):
        """
        Audit-compliant reversal: preserves original voucher record as REVERSED and posts
        an immutable mirrored reversing Journal Voucher (swapping Debit <-> Credit legs).
        """
        if voucher.status == VoucherStatus.REVERSED:
            raise ValueError("Voucher is already reversed.")
        if voucher.status == VoucherStatus.DRAFT:
            voucher.status = VoucherStatus.CANCELLED
            voucher.save(update_fields=['status', 'updated_at'])
            FinancialAuditLog.objects.create(
                institution=voucher.institution,
                entity_type="VOUCHER",
                entity_id=str(voucher.id),
                action="CANCELLED",
                performed_by=performed_by,
                details={"voucher_number": voucher.voucher_number, "reason": reason},
            )
            return voucher

        reversing_entries = []
        for entry in voucher.entries.select_related('account').all():
            flipped = EntryType.CREDIT if entry.entry_type == EntryType.DEBIT else EntryType.DEBIT
            reversing_entries.append({
                "account_id": entry.account_id,
                "entry_type": flipped,
                "amount": Decimal(str(entry.amount)),
                "fund_id": entry.fund_id,
                "description": f"Reversal of {voucher.voucher_number}" + (f": {reason}" if reason else ""),
                "subledger_type": entry.subledger_type,
                "subledger_id": entry.subledger_id,
            })

        reversing_voucher = FinanceLedgerService.create_voucher(
            institution=voucher.institution,
            voucher_type=VoucherType.JOURNAL,
            date_val=voucher.date,
            narration=f"REVERSAL of {voucher.voucher_number}" + (f" — {reason}" if reason else ""),
            entries_data=reversing_entries,
            created_by=performed_by,
            reference_no=f"REV-{voucher.voucher_number}",
            branch=voucher.branch,
            voucher_status=VoucherStatus.POSTED,
            approved_by=performed_by,
        )

        voucher.status = VoucherStatus.REVERSED
        voucher.save(update_fields=['status', 'updated_at'])

        FinancialAuditLog.objects.create(
            institution=voucher.institution,
            entity_type="VOUCHER",
            entity_id=str(voucher.id),
            action="REVERSED",
            performed_by=performed_by,
            details={
                "voucher_number": voucher.voucher_number,
                "reversing_voucher_number": reversing_voucher.voucher_number,
                "reason": reason,
            }
        )
        return voucher

    @staticmethod
    @transaction.atomic
    def reconcile_all_balances(institution: AcademicInstitution):
        """
        Rebuild ChartOfAccount, InstitutionalFund, and DepartmentBudget balances purely
        from POSTED VoucherEntry records to guarantee 100% single-source mathematical parity.
        """
        FinanceLedgerService.ensure_default_accounts(institution)

        # 1. Reset & rebuild COA balances
        accounts = list(ChartOfAccount.objects.filter(institution=institution))
        acc_totals = {acc.id: Decimal('0.00') for acc in accounts}
        acc_cats = {acc.id: acc.category for acc in accounts}

        posted_entries = VoucherEntry.objects.filter(
            voucher__institution=institution,
            voucher__status__in=[VoucherStatus.POSTED, VoucherStatus.REVERSED],
        ).select_related('account')

        # 2. Reset & rebuild Fund balances
        funds = list(InstitutionalFund.objects.filter(institution=institution))
        fund_totals = {f.id: Decimal('0.00') for f in funds}

        # Note: REVERSED original vouchers have a mirrored reversing JV in POSTED,
        # so including both original REVERSED + reversing POSTED nets out to exact zero!
        for entry in posted_entries:
            amt = Decimal(str(entry.amount))
            cat = acc_cats.get(entry.account_id, entry.account.category)
            if cat in (AccountCategory.ASSET, AccountCategory.EXPENSE):
                delta = amt if entry.entry_type == EntryType.DEBIT else -amt
            else:
                delta = amt if entry.entry_type == EntryType.CREDIT else -amt
            if entry.account_id in acc_totals:
                acc_totals[entry.account_id] += delta

            if entry.fund_id and entry.fund_id in fund_totals:
                if cat in (AccountCategory.REVENUE, AccountCategory.EQUITY):
                    f_delta = amt if entry.entry_type == EntryType.CREDIT else -amt
                elif cat == AccountCategory.EXPENSE:
                    f_delta = -amt if entry.entry_type == EntryType.DEBIT else amt
                else:
                    f_delta = Decimal('0.00')
                fund_totals[entry.fund_id] += f_delta

        for acc in accounts:
            new_bal = acc_totals[acc.id]
            if acc.current_balance != new_bal:
                ChartOfAccount.objects.filter(id=acc.id).update(current_balance=new_bal)

        for fund in funds:
            new_fbal = fund_totals[fund.id]
            if fund.current_balance != new_fbal:
                InstitutionalFund.objects.filter(id=fund.id).update(current_balance=new_fbal)

        # 3. Rebuild DepartmentBudgets
        for budget in DepartmentBudget.objects.filter(institution=institution, is_active=True).select_related('fiscal_year'):
            fy = budget.fiscal_year
            base_qs = VoucherEntry.objects.filter(
                voucher__institution=institution,
                voucher__status__in=[VoucherStatus.POSTED, VoucherStatus.REVERSED],
                voucher__date__gte=fy.start_date,
                voucher__date__lte=fy.end_date,
                account__category=AccountCategory.EXPENSE,
            )
            if budget.branch_id:
                base_qs = base_qs.filter(voucher__branch_id=budget.branch_id)
            dr = base_qs.filter(entry_type=EntryType.DEBIT).aggregate(t=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['t']
            cr = base_qs.filter(entry_type=EntryType.CREDIT).aggregate(t=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['t']
            DepartmentBudget.objects.filter(id=budget.id).update(spent_amount=max(Decimal('0.00'), dr - cr))

        return {
            "accounts_reconciled": len(accounts),
            "funds_reconciled": len(funds),
            "status": "reconciled",
        }

    @staticmethod
    def _compute_account_balances_by_period(institution: AcademicInstitution, start_date=None, end_date=None, branch_id=None, fund_id=None):
        """Compute exact account balances directly from ledger entries for any date/branch/fund scope."""
        accounts = ChartOfAccount.objects.filter(institution=institution, is_active=True).order_by('code')
        entries_qs = VoucherEntry.objects.filter(
            voucher__institution=institution,
            voucher__status__in=[VoucherStatus.POSTED, VoucherStatus.REVERSED],
        )
        if start_date:
            entries_qs = entries_qs.filter(voucher__date__gte=start_date)
        if end_date:
            entries_qs = entries_qs.filter(voucher__date__lte=end_date)
        if branch_id:
            entries_qs = entries_qs.filter(voucher__branch_id=branch_id)
        if fund_id:
            entries_qs = entries_qs.filter(fund_id=fund_id)

        dr_map = {}
        cr_map = {}
        for row in entries_qs.values('account_id', 'entry_type').annotate(total=Coalesce(Sum('amount'), Value(Decimal('0.00')))):
            if row['entry_type'] == EntryType.DEBIT:
                dr_map[row['account_id']] = row['total']
            else:
                cr_map[row['account_id']] = row['total']

        balances = {}
        for acc in accounts:
            dr = dr_map.get(acc.id, Decimal('0.00'))
            cr = cr_map.get(acc.id, Decimal('0.00'))
            if acc.category in (AccountCategory.ASSET, AccountCategory.EXPENSE):
                balances[acc.id] = dr - cr
            else:
                balances[acc.id] = cr - dr
        return accounts, balances

    @staticmethod
    def get_trial_balance(institution, start_date=None, end_date=None, branch_id=None):
        use_period = bool(start_date or end_date or branch_id)
        if use_period:
            accounts, balances = FinanceLedgerService._compute_account_balances_by_period(
                institution, start_date=start_date, end_date=end_date, branch_id=branch_id
            )
        else:
            accounts = ChartOfAccount.objects.filter(institution=institution, is_active=True).order_by('code')
            balances = {acc.id: Decimal(str(acc.current_balance or '0.00')) for acc in accounts}

        data = []
        total_dr = Decimal('0.00')
        total_cr = Decimal('0.00')
        for acc in accounts:
            if acc.is_group:
                continue
            bal = balances.get(acc.id, Decimal('0.00'))
            if acc.category in (AccountCategory.ASSET, AccountCategory.EXPENSE):
                dr = bal if bal > 0 else Decimal('0.00')
                cr = abs(bal) if bal < 0 else Decimal('0.00')
            else:
                cr = bal if bal > 0 else Decimal('0.00')
                dr = abs(bal) if bal < 0 else Decimal('0.00')
            total_dr += dr
            total_cr += cr
            data.append({
                "id": str(acc.id),
                "code": acc.code,
                "name": acc.name_en,
                "category": acc.category,
                "debit": float(dr),
                "credit": float(cr),
            })

        return {
            "accounts": data,
            "total_debit": float(total_dr),
            "total_credit": float(total_cr),
            "is_balanced": total_dr == total_cr,
            "start_date": str(start_date) if start_date else None,
            "end_date": str(end_date) if end_date else None,
        }

    @staticmethod
    def get_income_expense(institution, start_date=None, end_date=None, branch_id=None, fund_id=None):
        use_period = bool(start_date or end_date or branch_id or fund_id)
        if use_period:
            accounts, balances = FinanceLedgerService._compute_account_balances_by_period(
                institution, start_date=start_date, end_date=end_date, branch_id=branch_id, fund_id=fund_id
            )
        else:
            accounts = ChartOfAccount.objects.filter(institution=institution, is_active=True, is_group=False).order_by('code')
            balances = {acc.id: Decimal(str(acc.current_balance or '0.00')) for acc in accounts}

        rev_items = []
        exp_items = []
        for a in accounts:
            if a.is_group:
                continue
            bal = float(balances.get(a.id, Decimal('0.00')))
            if a.category == AccountCategory.REVENUE:
                rev_items.append({"id": str(a.id), "code": a.code, "name": a.name_en, "amount": bal})
            elif a.category == AccountCategory.EXPENSE:
                exp_items.append({"id": str(a.id), "code": a.code, "name": a.name_en, "amount": bal})

        total_rev = sum(i["amount"] for i in rev_items)
        total_exp = sum(i["amount"] for i in exp_items)
        return {
            "revenues": rev_items,
            "expenses": exp_items,
            "total_revenue": total_rev,
            "total_expense": total_exp,
            "net_surplus": total_rev - total_exp,
            "start_date": str(start_date) if start_date else None,
            "end_date": str(end_date) if end_date else None,
        }

    @staticmethod
    def get_balance_sheet(institution, as_of_date=None, branch_id=None):
        """Standard institutional Balance Sheet: Assets = Liabilities + Equity + Retained Surplus."""
        if as_of_date or branch_id:
            accounts, balances = FinanceLedgerService._compute_account_balances_by_period(
                institution, end_date=as_of_date, branch_id=branch_id
            )
        else:
            accounts = ChartOfAccount.objects.filter(institution=institution, is_active=True).order_by('code')
            balances = {acc.id: Decimal(str(acc.current_balance or '0.00')) for acc in accounts}

        assets, liabilities, equity = [], [], []
        total_rev = Decimal('0.00')
        total_exp = Decimal('0.00')

        for a in accounts:
            if a.is_group:
                continue
            bal = balances.get(a.id, Decimal('0.00'))
            item = {"id": str(a.id), "code": a.code, "name": a.name_en, "amount": float(bal)}
            if a.category == AccountCategory.ASSET:
                assets.append(item)
            elif a.category == AccountCategory.LIABILITY:
                liabilities.append(item)
            elif a.category == AccountCategory.EQUITY:
                equity.append(item)
            elif a.category == AccountCategory.REVENUE:
                total_rev += bal
            elif a.category == AccountCategory.EXPENSE:
                total_exp += bal

        retained_surplus = total_rev - total_exp
        total_assets = sum(Decimal(str(i["amount"])) for i in assets)
        total_liabilities = sum(Decimal(str(i["amount"])) for i in liabilities)
        total_equity = sum(Decimal(str(i["amount"])) for i in equity) + retained_surplus

        return {
            "as_of_date": str(as_of_date) if as_of_date else str(timezone.localdate()),
            "assets": assets,
            "liabilities": liabilities,
            "equity": equity,
            "retained_surplus": float(retained_surplus),
            "total_assets": float(total_assets),
            "total_liabilities": float(total_liabilities),
            "total_equity": float(total_equity),
            "total_liabilities_and_equity": float(total_liabilities + total_equity),
            "is_balanced": abs(total_assets - (total_liabilities + total_equity)) < Decimal('0.01'),
        }

    @staticmethod
    def get_cash_flow_statement(institution, start_date=None, end_date=None, branch_id=None):
        """Cash Flow Statement derived from movements on Cash, Bank & Mobile Money accounts (1110, 1120, 1130)."""
        today = timezone.localdate()
        eff_start = start_date or today.replace(day=1)
        eff_end = end_date or today

        cash_accounts = list(
            ChartOfAccount.objects.filter(
                institution=institution,
                is_active=True,
                code__in=['1110', '1120', '1130'],
            ).order_by('code')
        )
        cash_acc_ids = [a.id for a in cash_accounts]

        def net_cash_movement(date_filter_q):
            qs = VoucherEntry.objects.filter(
                voucher__institution=institution,
                voucher__status__in=[VoucherStatus.POSTED, VoucherStatus.REVERSED],
                account_id__in=cash_acc_ids,
            ).filter(date_filter_q)
            if branch_id:
                qs = qs.filter(voucher__branch_id=branch_id)
            dr = qs.filter(entry_type=EntryType.DEBIT).aggregate(t=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['t']
            cr = qs.filter(entry_type=EntryType.CREDIT).aggregate(t=Coalesce(Sum('amount'), Value(Decimal('0.00'))))['t']
            return dr, cr

        open_dr, open_cr = net_cash_movement(Q(voucher__date__lt=eff_start))
        opening_balance = open_dr - open_cr

        period_dr, period_cr = net_cash_movement(Q(voucher__date__gte=eff_start, voucher__date__lte=eff_end))
        net_change = period_dr - period_cr
        closing_balance = opening_balance + net_change

        # Breakdown by voucher type for operational transparency
        period_qs = VoucherEntry.objects.filter(
            voucher__institution=institution,
            voucher__status__in=[VoucherStatus.POSTED, VoucherStatus.REVERSED],
            voucher__date__gte=eff_start,
            voucher__date__lte=eff_end,
            account_id__in=cash_acc_ids,
        ).select_related('voucher')
        if branch_id:
            period_qs = period_qs.filter(voucher__branch_id=branch_id)

        fee_inflow = Decimal('0.00')
        other_inflow = Decimal('0.00')
        payroll_outflow = Decimal('0.00')
        expense_outflow = Decimal('0.00')
        contra_net = Decimal('0.00')

        for en in period_qs:
            amt = Decimal(str(en.amount))
            ref = str(en.voucher.reference_no or '').upper()
            vtype = en.voucher.voucher_type
            if vtype == VoucherType.CONTRA:
                contra_net += amt if en.entry_type == EntryType.DEBIT else -amt
            elif en.entry_type == EntryType.DEBIT:
                if ref.startswith('REC-'):
                    fee_inflow += amt
                else:
                    other_inflow += amt
            else:
                if ref.startswith('PAYROLL-'):
                    payroll_outflow += amt
                else:
                    expense_outflow += amt

        return {
            "start_date": str(eff_start),
            "end_date": str(eff_end),
            "opening_balance": float(opening_balance),
            "total_inflows": float(period_dr),
            "total_outflows": float(period_cr),
            "net_cash_change": float(net_change),
            "closing_balance": float(closing_balance),
            "breakdown": {
                "student_fee_inflow": float(fee_inflow),
                "donations_and_other_inflow": float(other_inflow),
                "payroll_outflow": float(payroll_outflow),
                "operational_expense_outflow": float(expense_outflow),
                "contra_transfer_net": float(contra_net),
            },
        }

    @staticmethod
    def get_day_book(institution, start_date=None, end_date=None, branch_id=None, voucher_type=None):
        """Chronological Day Book / General Ledger Journal Register."""
        qs = FinancialVoucher.objects.filter(
            institution=institution,
            status__in=[VoucherStatus.POSTED, VoucherStatus.REVERSED],
        ).prefetch_related('entries__account', 'entries__fund').order_by('date', 'created_at')
        if start_date:
            qs = qs.filter(date__gte=start_date)
        if end_date:
            qs = qs.filter(date__lte=end_date)
        if branch_id:
            qs = qs.filter(branch_id=branch_id)
        if voucher_type and voucher_type != 'ALL':
            qs = qs.filter(voucher_type=voucher_type)

        rows = []
        total_dr = Decimal('0.00')
        total_cr = Decimal('0.00')
        for v in qs[:500]:
            debit_legs = []
            credit_legs = []
            for e in v.entries.all():
                amt = Decimal(str(e.amount))
                if e.entry_type == EntryType.DEBIT:
                    total_dr += amt
                    debit_legs.append(f"{e.account.code} {e.account.name_en}")
                else:
                    total_cr += amt
                    credit_legs.append(f"{e.account.code} {e.account.name_en}")
            rows.append({
                "id": str(v.id),
                "date": str(v.date),
                "voucher_number": v.voucher_number,
                "voucher_type": v.voucher_type,
                "reference_no": v.reference_no,
                "narration": v.narration,
                "debit_accounts": ", ".join(debit_legs),
                "credit_accounts": ", ".join(credit_legs),
                "amount": float(v.total_amount),
                "status": v.status,
            })

        return {
            "entries": rows,
            "total_debit": float(total_dr),
            "total_credit": float(total_cr),
            "count": len(rows),
        }


class FinanceBillingService:
    """Student Fee Billing, Batch Invoicing, Waivers & Money Receipt Collections"""

    @staticmethod
    @transaction.atomic
    def sync_student_fee_plan(
        student,
        institution,
        fee_plan_items,
        session_year='',
        effective_from=None,
        notes='',
        created_by=None,
    ):
        """Create or replace a student's active monthly fee plan from admission or settings."""
        if not student or not institution or not isinstance(fee_plan_items, (list, tuple)):
            return None

        valid_entries = []
        for raw in fee_plan_items:
            if not isinstance(raw, dict):
                continue
            head_id = raw.get('fee_head') or raw.get('fee_head_id') or raw.get('id')
            if not head_id:
                continue
            fee_head = FeeHead.objects.filter(id=head_id, institution=institution).first()
            if not fee_head:
                continue
            try:
                standard_amt = Decimal(str(raw.get('standard_amount') or raw.get('default_amount') or fee_head.default_amount or '0.00'))
            except Exception:
                standard_amt = Decimal('0.00')
            try:
                agreed_amt = Decimal(str(raw.get('agreed_amount') if raw.get('agreed_amount') not in (None, '') else standard_amt))
            except Exception:
                agreed_amt = standard_amt
            try:
                discount_amt = Decimal(str(raw.get('discount_amount') or '0.00'))
            except Exception:
                discount_amt = Decimal('0.00')
            is_enabled = bool(raw.get('is_enabled', True))
            remarks = str(raw.get('remarks') or '')[:255]
            valid_entries.append((
                fee_head,
                max(Decimal('0.00'), standard_amt),
                max(Decimal('0.00'), agreed_amt),
                max(Decimal('0.00'), min(agreed_amt, discount_amt)),
                is_enabled,
                remarks,
            ))

        if not valid_entries:
            return None

        eff_date = effective_from or getattr(student, 'admission_date', None) or timezone.localdate()
        if isinstance(eff_date, str):
            try:
                eff_date = date.fromisoformat(eff_date[:10])
            except Exception:
                eff_date = timezone.localdate()

        # Deactivate prior active plans for this student so only one plan governs billing
        StudentMonthlyFeePlan.objects.filter(
            institution=institution,
            student=student,
            is_active=True,
        ).update(is_active=False)

        plan = StudentMonthlyFeePlan.objects.create(
            institution=institution,
            student=student,
            session_year=str(session_year or '')[:32],
            effective_from=eff_date,
            notes=str(notes or ''),
            is_active=True,
            created_by=created_by,
        )

        for fee_head, standard_amt, agreed_amt, discount_amt, is_enabled, remarks in valid_entries:
            StudentFeePlanItem.objects.create(
                plan=plan,
                fee_head=fee_head,
                standard_amount=standard_amt,
                agreed_amount=agreed_amt,
                discount_amount=discount_amt,
                is_enabled=is_enabled,
                remarks=remarks,
            )

        return plan

    @staticmethod
    @transaction.atomic
    def generate_batch_invoices(
        institution,
        billing_month,
        due_date,
        department_id=None,
        class_id=None,
        section_id=None,
        group_id=None,
        branch_id=None,
        student_id=None,
        created_by=None,
        billing_months=None,
        custom_monthly_amount=None,
    ):
        """Automated 1-Click Single/Batch & Full-Year Monthly Invoicing with Waiver & Agreed-Rate Engine"""
        students_qs = Student.objects.filter(
            institution=institution,
            is_deleted=False
        )
        if student_id:
            students_qs = students_qs.filter(id=student_id)
        if department_id:
            students_qs = students_qs.filter(student_class__department_id=department_id)
        if class_id:
            students_qs = students_qs.filter(student_class_id=class_id)
        if section_id:
            students_qs = students_qs.filter(section_id=section_id)
        if group_id:
            students_qs = students_qs.filter(student_group_id=group_id)
        if branch_id:
            students_qs = students_qs.filter(branch_id=branch_id)

        students_list = list(students_qs)
        months_list = (
            [str(m).strip() for m in billing_months if str(m).strip()]
            if isinstance(billing_months, (list, tuple)) and len(billing_months) > 0
            else [str(billing_month).strip()]
        )

        agreed_amount = None
        if custom_monthly_amount not in (None, '', 'null', 'undefined'):
            try:
                parsed_agreed = Decimal(str(custom_monthly_amount))
                if parsed_agreed >= Decimal('0.00'):
                    agreed_amount = parsed_agreed
            except Exception:
                agreed_amount = None

        created_invoices = []
        skipped_count = 0
        today = timezone.localdate()

        for target_month in months_list:
            # Resolve valid due_date clamped to target_month days
            month_due_date = due_date
            try:
                m_parts = target_month.split('-')
                if len(m_parts) == 2:
                    m_year, m_mon = int(m_parts[0]), int(m_parts[1])
                    max_day = calendar.monthrange(m_year, m_mon)[1]
                    month_due_date = date(m_year, m_mon, min(due_date.day, max_day))
            except Exception:
                month_due_date = due_date

            for student in students_list:
                # Prevent duplicate invoices for same month and student
                existing = StudentInvoice.objects.filter(
                    institution=institution,
                    student=student,
                    billing_month=target_month
                ).first()
                if existing:
                    skipped_count += 1
                    continue

                # Resolve student's active committed monthly fee plan FIRST (agreed at admission/revision)
                active_plan = (
                    StudentMonthlyFeePlan.objects.filter(
                        institution=institution,
                        student=student,
                        is_active=True,
                        effective_from__lte=month_due_date,
                    )
                    .filter(Q(effective_until__isnull=True) | Q(effective_until__gte=month_due_date))
                    .prefetch_related('items__fee_head')
                    .first()
                )
                plan_items = (
                    [it for it in active_plan.items.all() if it.is_enabled]
                    if active_plan
                    else []
                )
                using_student_plan = False

                if plan_items and agreed_amount is None:
                    using_student_plan = True
                    items_to_bill = [
                        (it.fee_head, it.agreed_amount, it.discount_amount)
                        for it in plan_items
                    ]
                else:
                    fee_structures = FeeStructure.objects.filter(
                        institution=institution,
                        is_active=True
                    ).filter(
                        Q(student_class=student.student_class) | Q(student_class__isnull=True)
                    )

                    if plan_items:
                        items_to_bill = [(it.fee_head, it.agreed_amount, Decimal('0.00')) for it in plan_items]
                    elif not fee_structures.exists():
                        fee_heads = FeeHead.objects.filter(
                            institution=institution,
                            is_active=True,
                            frequency=FeeFrequency.MONTHLY
                        )
                        if not fee_heads.exists() and agreed_amount is not None:
                            fee_heads = FeeHead.objects.filter(institution=institution, is_active=True)[:1]
                        items_to_bill = [(head, head.default_amount, Decimal('0.00')) for head in fee_heads]
                    else:
                        items_to_bill = [(struct.fee_head, struct.amount, Decimal('0.00')) for struct in fee_structures]

                if not items_to_bill and agreed_amount is None:
                    continue

                waivers = StudentFeeWaiver.objects.filter(
                    student=student,
                    is_active=True,
                    valid_from__lte=month_due_date
                ).filter(Q(valid_until__isnull=True) | Q(valid_until__gte=month_due_date))

                invoice_number = f"INV-{target_month.replace('-', '')}-{student.uniq_id or student.id.hex[:6].upper()}-{secrets.token_hex(2).upper()}"
                subtotal = Decimal('0.00')
                total_waiver = Decimal('0.00')

                invoice = StudentInvoice.objects.create(
                    institution=institution,
                    invoice_number=invoice_number,
                    student=student,
                    billing_month=target_month,
                    issue_date=today,
                    due_date=month_due_date,
                    subtotal_amount=0,
                    waiver_amount=0,
                    total_payable=0,
                    due_amount=0,
                    status=InvoiceStatus.UNPAID,
                    created_by=created_by
                )

                if agreed_amount is not None and len(items_to_bill) > 0:
                    # Allocate student's annual/agreed fixed monthly rate accurately
                    raw_total = sum(Decimal(str(amt)) for _, amt, _ in items_to_bill)
                    if raw_total <= 0:
                        primary_head = items_to_bill[0][0]
                        subtotal = agreed_amount
                        StudentInvoiceItem.objects.create(
                            invoice=invoice,
                            fee_head=primary_head,
                            gross_amount=agreed_amount,
                            waiver_amount=Decimal('0.00'),
                            net_amount=agreed_amount,
                            paid_amount=0
                        )
                    elif agreed_amount <= raw_total:
                        remaining_net = agreed_amount
                        for idx, (fee_head, gross_amount, _plan_disc) in enumerate(items_to_bill):
                            gross = Decimal(str(gross_amount))
                            subtotal += gross
                            if idx == len(items_to_bill) - 1:
                                net = remaining_net
                            else:
                                net = (agreed_amount * (gross / raw_total)).quantize(Decimal('0.01'))
                                net = min(net, remaining_net)
                                remaining_net -= net
                            waiver_val = max(Decimal('0.00'), gross - net)
                            total_waiver += waiver_val
                            StudentInvoiceItem.objects.create(
                                invoice=invoice,
                                fee_head=fee_head,
                                gross_amount=gross,
                                waiver_amount=waiver_val,
                                net_amount=net,
                                paid_amount=0
                            )
                    else:
                        first_head, _, _ = items_to_bill[0]
                        subtotal = agreed_amount
                        StudentInvoiceItem.objects.create(
                            invoice=invoice,
                            fee_head=first_head,
                            gross_amount=agreed_amount,
                            waiver_amount=Decimal('0.00'),
                            net_amount=agreed_amount,
                            paid_amount=0
                        )
                else:
                    for fee_head, gross_amount, plan_discount in items_to_bill:
                        gross = Decimal(str(gross_amount))
                        subtotal += gross

                        waiver_val = Decimal(str(plan_discount or '0.00')) if using_student_plan else Decimal('0.00')
                        if not using_student_plan or waiver_val <= Decimal('0.00'):
                            head_waiver = waivers.filter(Q(fee_head=fee_head) | Q(fee_head__isnull=True)).first()
                            if head_waiver:
                                if head_waiver.waiver_type == WaiverType.FULL_SCHOLARSHIP:
                                    waiver_val = gross
                                elif head_waiver.waiver_type == WaiverType.PERCENTAGE:
                                    waiver_val = (gross * Decimal(str(head_waiver.discount_value))) / Decimal('100.00')
                                elif head_waiver.waiver_type == WaiverType.FIXED_AMOUNT:
                                    waiver_val = min(gross, Decimal(str(head_waiver.discount_value)))

                        waiver_val = min(gross, max(Decimal('0.00'), waiver_val))
                        total_waiver += waiver_val
                        net = max(Decimal('0.00'), gross - waiver_val)

                        StudentInvoiceItem.objects.create(
                            invoice=invoice,
                            fee_head=fee_head,
                            gross_amount=gross,
                            waiver_amount=waiver_val,
                            net_amount=net,
                            paid_amount=0
                        )

                total_payable = max(Decimal('0.00'), subtotal - total_waiver)
                invoice.subtotal_amount = subtotal
                invoice.waiver_amount = total_waiver
                invoice.total_payable = total_payable
                invoice.due_amount = total_payable
                invoice.status = InvoiceStatus.WAIVED if total_payable == 0 else InvoiceStatus.UNPAID
                invoice.save()

                created_invoices.append(invoice)

        return {
            "created_count": len(created_invoices),
            "skipped_count": skipped_count,
            "invoices": created_invoices
        }

    @staticmethod
    @transaction.atomic
    def collect_fee_payment(institution, student_id, amount_paid, payment_method, invoice_id=None, transaction_ref='', collected_by=None, cashier_shift='Morning', remarks='', branch=None, payment_date=None):
        """Counter POS Fee Collection, Tamper-Proof QR Receipt & Automated GL Voucher Posting"""
        student = Student.objects.get(id=student_id, institution=institution)
        if branch and getattr(branch, 'institution_id', None) != institution.id:
            raise ValueError("Selected branch does not belong to this institution.")
        amount = Decimal(str(amount_paid))

        if amount <= 0:
            raise ValueError("Payment amount must be greater than zero.")

        # Row-level locking prevents concurrent double-allocation race conditions
        target_invoices = []
        if invoice_id:
            target_invoices = [
                StudentInvoice.objects.select_for_update().get(
                    id=invoice_id,
                    institution=institution,
                    student=student,
                )
            ]
        else:
            target_invoices = list(
                StudentInvoice.objects.select_for_update().filter(
                    institution=institution,
                    student=student,
                    status__in=[InvoiceStatus.UNPAID, InvoiceStatus.PARTIAL, InvoiceStatus.OVERDUE],
                ).order_by('issue_date')
            )

        primary_invoice = target_invoices[0] if target_invoices else None

        resolved_payment_date = payment_date or timezone.localdate()

        # 1. Create Money Receipt with server-generated TrxID & Tamper-Proof Cryptographic Hash
        receipt = MoneyReceipt.objects.create(
            institution=institution,
            branch=branch or student.branch,
            invoice=primary_invoice,
            student=student,
            payment_date=resolved_payment_date,
            amount_paid=amount,
            payment_method=payment_method,
            transaction_ref="",
            collected_by=collected_by,
            cashier_shift=cashier_shift,
            status=ReceiptStatus.VALID,
            remarks=remarks
        )

        # 2. Allocate payment across invoice items and track GL account credit splits
        remaining_to_allocate = amount
        revenue_splits = {}
        default_fee_rev = ChartOfAccount.objects.filter(institution=institution, code='4100').first()
        advance_fee_liab = ChartOfAccount.objects.filter(institution=institution, code='2120').first()

        for inv in target_invoices:
            if remaining_to_allocate <= 0:
                break
            
            for item in inv.items.select_related('fee_head__gl_account').all():
                item_due = Decimal(str(item.net_amount)) - Decimal(str(item.paid_amount))
                if item_due > 0 and remaining_to_allocate > 0:
                    alloc_amt = min(remaining_to_allocate, item_due)
                    item.paid_amount = Decimal(str(item.paid_amount)) + alloc_amt
                    item.save(update_fields=['paid_amount'])

                    ReceiptItemAllocation.objects.create(
                        receipt=receipt,
                        invoice_item=item,
                        allocated_amount=alloc_amt
                    )
                    target_rev_acc = item.fee_head.gl_account if (item.fee_head and item.fee_head.gl_account_id) else default_fee_rev
                    if target_rev_acc:
                        revenue_splits[target_rev_acc.id] = revenue_splits.get(target_rev_acc.id, Decimal('0.00')) + alloc_amt
                    remaining_to_allocate -= alloc_amt

            inv.paid_amount = sum((Decimal(str(it.paid_amount)) for it in inv.items.all()), Decimal('0.00'))
            inv.recalculate_balances()

        # 3. Post Automatic General Ledger Voucher (Dr Cash/Bank, Cr FeeHead GL Accounts + Advance Fees if overpaid)
        FinanceLedgerService.ensure_default_accounts(institution)
        default_fund = InstitutionalFund.objects.filter(institution=institution, fund_code='GEN-01').first()
        default_fund_id = default_fund.id if default_fund else None
        
        cash_acc_code = '1110' if payment_method == PaymentMethod.CASH else '1120'
        if payment_method in [PaymentMethod.BKASH, PaymentMethod.NAGAD, PaymentMethod.ROCKET, PaymentMethod.UPAY]:
            cash_acc_code = '1130'

        debit_account = ChartOfAccount.objects.filter(institution=institution, code=cash_acc_code).first()
        if not default_fee_rev:
            default_fee_rev = ChartOfAccount.objects.filter(institution=institution, code='4100').first()
        if not advance_fee_liab:
            advance_fee_liab = ChartOfAccount.objects.filter(institution=institution, code='2120').first()

        # Any unallocated amount (overpayment or payment without invoice) goes to Advance Fees Liability (2120) or Revenue (4100)
        if remaining_to_allocate > Decimal('0.00'):
            if primary_invoice and advance_fee_liab:
                revenue_splits[advance_fee_liab.id] = revenue_splits.get(advance_fee_liab.id, Decimal('0.00')) + remaining_to_allocate
            elif default_fee_rev:
                revenue_splits[default_fee_rev.id] = revenue_splits.get(default_fee_rev.id, Decimal('0.00')) + remaining_to_allocate

        if debit_account and revenue_splits:
            entries_data = [
                {
                    "account_id": debit_account.id,
                    "entry_type": EntryType.DEBIT,
                    "amount": amount,
                    "fund_id": default_fund_id,
                    "description": f"Receipt #{receipt.receipt_number}",
                    "subledger_type": "STUDENT",
                    "subledger_id": str(student.id),
                }
            ]
            for acc_id, split_amt in revenue_splits.items():
                if split_amt > Decimal('0.00'):
                    entries_data.append({
                        "account_id": acc_id,
                        "entry_type": EntryType.CREDIT,
                        "amount": split_amt,
                        "fund_id": default_fund_id,
                        "description": f"Fee allocation from {student.uniq_id}",
                        "subledger_type": "STUDENT",
                        "subledger_id": str(student.id),
                    })
            voucher = FinanceLedgerService.create_voucher(
                institution=institution,
                voucher_type=VoucherType.RECEIPT,
                date_val=resolved_payment_date,
                narration=f"Student Fee Collection - Receipt #{receipt.receipt_number} for {student.name_en or student.uniq_id}",
                entries_data=entries_data,
                created_by=collected_by,
                reference_no=receipt.receipt_number,
                branch=branch or student.branch
            )
            receipt.voucher = voucher
            receipt.save(update_fields=['voucher', 'updated_at'])

        # Audit Log
        FinancialAuditLog.objects.create(
            institution=institution,
            entity_type="RECEIPT",
            entity_id=str(receipt.id),
            action="CREATED",
            performed_by=collected_by,
            details={"receipt_number": receipt.receipt_number, "amount": str(amount), "student_id": str(student.id)}
        )

        return receipt


class FinancePayrollService:
    """Staff Payroll Processing, Allowances, Deductions & Salary Advances"""

    @staticmethod
    @transaction.atomic
    def sync_staff_salary_structure(staff, institution, salary_structure_items):
        """Persist staff pay head allowances/deductions into Finance salary structure."""
        if not staff or not institution or not isinstance(salary_structure_items, (list, tuple)):
            return []

        created_items = []
        seen_head_ids = set()
        for raw in salary_structure_items:
            if not isinstance(raw, dict):
                continue
            head_id = raw.get('pay_head') or raw.get('pay_head_id') or raw.get('id')
            if not head_id:
                continue
            pay_head = StaffPayHead.objects.filter(id=head_id, institution=institution).first()
            if not pay_head:
                continue
            is_active = bool(raw.get('is_active', True))
            calc_type = str(raw.get('calculation_type') or 'FIXED').upper()
            if calc_type not in ('FIXED', 'PERCENTAGE_OF_BASIC'):
                calc_type = 'FIXED'
            try:
                val = Decimal(str(raw.get('amount_or_percent') or '0.00'))
            except Exception:
                val = Decimal('0.00')
            if val < Decimal('0.00'):
                val = Decimal('0.00')

            item, _ = StaffSalaryStructureItem.objects.update_or_create(
                staff=staff,
                pay_head=pay_head,
                defaults={
                    'calculation_type': calc_type,
                    'amount_or_percent': val,
                    'is_active': is_active,
                },
            )
            seen_head_ids.add(pay_head.id)
            created_items.append(item)

        return created_items

    @staticmethod
    @transaction.atomic
    def process_monthly_payroll(institution, payroll_month, processed_by=None, payment_method='BANK', treasury_account_id=None, deduct_absents=True):
        """1-Click Institutional Payroll Batch Processor with Attendance and Advance Deductions"""
        staff_qs = StaffProfile.objects.filter(
            institution=institution,
            employment_status__in=['PERMANENT', 'FULL_TIME', 'PROBATION', 'CONTRACT']
        )

        # Check existing payroll run
        existing_run = StaffPayrollRun.objects.filter(
            institution=institution,
            payroll_month=payroll_month
        ).first()
        if existing_run and existing_run.status == PayrollStatus.DISBURSED:
            raise ValueError(f"Payroll for {payroll_month} has already been disbursed.")

        # Resolve payroll month calendar bounds for attendance penalties
        month_start, month_end, days_in_month = None, None, 30
        try:
            parts = str(payroll_month).split('-')
            if len(parts) == 2:
                y, m = int(parts[0]), int(parts[1])
                days_in_month = calendar.monthrange(y, m)[1]
                month_start = date(y, m, 1)
                month_end = date(y, m, days_in_month)
        except Exception:
            month_start = None

        payroll_run, _ = StaffPayrollRun.objects.get_or_create(
            institution=institution,
            payroll_month=payroll_month,
            defaults={
                "processed_date": timezone.localdate(),
                "status": PayrollStatus.DRAFT,
                "processed_by": processed_by
            }
        )

        total_gross_batch = Decimal('0.00')
        total_deductions_batch = Decimal('0.00')
        total_net_batch = Decimal('0.00')

        # Clean existing draft payslips
        payroll_run.payslips.all().delete()

        for staff in staff_qs:
            base_salary = Decimal(str(staff.base_salary or 0.00))
            if base_salary <= 0:
                continue

            # Allowances and deductions from salary structure
            allocations = staff.salary_structure_items.filter(is_active=True)
            allowances = Decimal('0.00')
            deductions = Decimal('0.00')

            for item in allocations:
                val = Decimal(str(item.amount_or_percent))
                amt = val if item.calculation_type == 'FIXED' else (base_salary * val) / Decimal('100.00')
                if item.pay_head.head_type == 'EARNING':
                    allowances += amt
                else:
                    deductions += amt

            # Real attendance absent / half-day deduction (when attendance records exist)
            attendance_penalty = Decimal('0.00')
            if deduct_absents and month_start and month_end:
                att_qs = StaffAttendance.objects.filter(
                    staff=staff,
                    date__gte=month_start,
                    date__lte=month_end,
                    status__in=['ABSENT', 'HALF_DAY'],
                )
                absent_count = att_qs.filter(status='ABSENT').count()
                half_day_count = att_qs.filter(status='HALF_DAY').count()
                unpaid_days = Decimal(str(absent_count)) + (Decimal(str(half_day_count)) * Decimal('0.5'))
                if unpaid_days > Decimal('0.00'):
                    daily_rate = base_salary / Decimal(str(days_in_month))
                    attendance_penalty = (daily_rate * unpaid_days).quantize(Decimal('0.01'))

            # Check active salary advances for monthly installment deduction
            advances = staff.salary_advances.filter(status=AdvanceStatus.DISBURSED, remaining_balance__gt=0)
            advance_deduction = Decimal('0.00')
            for adv in advances:
                inst_amt = min(Decimal(str(adv.remaining_balance)), Decimal(str(adv.monthly_installment)))
                advance_deduction += inst_amt
                adv.remaining_balance = max(Decimal('0.00'), Decimal(str(adv.remaining_balance)) - inst_amt)
                adv.total_repaid = Decimal(str(adv.total_repaid)) + inst_amt
                if adv.remaining_balance <= Decimal('0.00'):
                    adv.status = AdvanceStatus.REPAID
                adv.save(update_fields=['remaining_balance', 'total_repaid', 'status', 'updated_at'])

            gross = base_salary + allowances
            total_staff_deductions = deductions + attendance_penalty + advance_deduction
            net_payable = max(Decimal('0.00'), gross - total_staff_deductions)

            StaffPayslip.objects.create(
                payroll_run=payroll_run,
                staff=staff,
                base_salary=base_salary,
                total_allowances=allowances,
                total_deductions=total_staff_deductions,
                attendance_penalty=attendance_penalty,
                advance_deduction=advance_deduction,
                net_payable=net_payable,
                payment_status='PAID',
                payment_method=payment_method or PaymentMethod.BANK,
                bank_account_no=staff.bank_account_no or '',
                bank_name=staff.bank_name or 'Institutional Bank Transfer'
            )

            total_gross_batch += gross
            total_deductions_batch += total_staff_deductions
            total_net_batch += net_payable

        payroll_run.total_gross = total_gross_batch
        payroll_run.total_deductions = total_deductions_batch
        payroll_run.total_net_disbursed = total_net_batch
        payroll_run.total_staff_count = payroll_run.payslips.count()
        payroll_run.status = PayrollStatus.DISBURSED
        payroll_run.save()

        # Post Salary Expense GL Voucher (Dr 5100 Staff Salary Expense, Cr Selected Treasury/Bank/Cash)
        FinanceLedgerService.ensure_default_accounts(institution)
        default_fund = InstitutionalFund.objects.filter(institution=institution, fund_code='GEN-01').first()
        default_fund_id = default_fund.id if default_fund else None
        salary_exp_acc = ChartOfAccount.objects.filter(institution=institution, code='5100').first()
        payout_acc = None
        if treasury_account_id:
            payout_acc = ChartOfAccount.objects.filter(id=treasury_account_id, institution=institution, is_group=False).first()
        if not payout_acc:
            payout_code = '1110' if payment_method == PaymentMethod.CASH else '1120'
            payout_acc = ChartOfAccount.objects.filter(institution=institution, code=payout_code).first()
        if not payout_acc:
            payout_acc = ChartOfAccount.objects.filter(institution=institution, code='1110').first()

        if salary_exp_acc and payout_acc and total_net_batch > 0:
            voucher = FinanceLedgerService.create_voucher(
                institution=institution,
                voucher_type=VoucherType.PAYMENT,
                date_val=timezone.localdate(),
                narration=f"Monthly Staff Payroll Disbursement for {payroll_month} ({payroll_run.total_staff_count} Staff)",
                entries_data=[
                    {"account_id": salary_exp_acc.id, "entry_type": EntryType.DEBIT, "amount": total_net_batch, "fund_id": default_fund_id, "description": f"Staff Payroll {payroll_month}"},
                    {"account_id": payout_acc.id, "entry_type": EntryType.CREDIT, "amount": total_net_batch, "fund_id": default_fund_id, "description": f"Payroll Payout {payroll_month}"},
                ],
                created_by=processed_by,
                reference_no=f"PAYROLL-{payroll_month}"
            )
            payroll_run.voucher = voucher
            payroll_run.save(update_fields=['voucher', 'updated_at'])

        return payroll_run

    @staticmethod
    @transaction.atomic
    def disburse_salary_advance(advance: StaffSalaryAdvance, disbursed_by=None, treasury_account_id=None):
        """Approve & disburse a staff salary advance with automated GL voucher posting."""
        if advance.status == AdvanceStatus.DISBURSED:
            raise ValueError("Salary advance has already been disbursed.")
        if advance.status == AdvanceStatus.REPAID:
            raise ValueError("Salary advance is already repaid.")

        institution = advance.institution
        FinanceLedgerService.ensure_default_accounts(institution)
        advance_acc = ChartOfAccount.objects.filter(institution=institution, code='1150').first()
        payout_acc = None
        if treasury_account_id:
            payout_acc = ChartOfAccount.objects.filter(id=treasury_account_id, institution=institution, is_group=False).first()
        if not payout_acc:
            payout_acc = ChartOfAccount.objects.filter(institution=institution, code='1110').first()

        amt = Decimal(str(advance.principal_amount))
        if advance_acc and payout_acc and amt > Decimal('0.00'):
            FinanceLedgerService.create_voucher(
                institution=institution,
                voucher_type=VoucherType.PAYMENT,
                date_val=timezone.localdate(),
                narration=f"Staff Salary Advance Disbursement - {advance.staff.employee_id} ({advance.purpose or 'Advance'})",
                entries_data=[
                    {
                        "account_id": advance_acc.id,
                        "entry_type": EntryType.DEBIT,
                        "amount": amt,
                        "description": f"Advance to {advance.staff.employee_id}",
                        "subledger_type": "STAFF",
                        "subledger_id": str(advance.staff_id),
                    },
                    {
                        "account_id": payout_acc.id,
                        "entry_type": EntryType.CREDIT,
                        "amount": amt,
                        "description": f"Cash/Bank payout for advance {advance.staff.employee_id}",
                        "subledger_type": "STAFF",
                        "subledger_id": str(advance.staff_id),
                    },
                ],
                created_by=disbursed_by,
                reference_no=f"ADV-{str(advance.id)[:8].upper()}",
            )

        advance.status = AdvanceStatus.DISBURSED
        advance.approved_by = disbursed_by
        advance.save(update_fields=['status', 'approved_by', 'updated_at'])

        FinancialAuditLog.objects.create(
            institution=institution,
            entity_type="SALARY_ADVANCE",
            entity_id=str(advance.id),
            action="DISBURSED",
            performed_by=disbursed_by,
            details={"staff_id": str(advance.staff_id), "amount": str(amt)},
        )
        return advance
