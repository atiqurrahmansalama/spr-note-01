import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useParams, useLocation, useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import {
  BanknotesIcon,
  InvoiceIcon,
  ScaleIcon,
  CalculatorIcon,
  ChartBarIcon,
  RefreshIcon,
  PlusIcon,
  HistoryIcon,
  TrendingUpIcon,
  BuildingLibraryIcon,
  ArrowsRightLeftIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from './locales';
import {
  useFinanceMetrics,
  useStudentBilling,
  useStaffPayroll,
  useGeneralLedger,
  useReceiptPrinter,
} from './hooks';
import {
  FinanceKpiStats,
  FinanceTrendsChart,
  FinanceDistributionBreakdown,
  FundBalanceMatrix,
  CashflowFilterBox,
  QuickPosCashDesk,
  PosMoneyReceiptsDrawer,
  StudentBillingDesk,
  BatchInvoiceGeneratorDrawer,
  StudentLedgerModal,
  WaiverGrantDrawer,
  ChartOfAccountsTree,
  VoucherManagementDesk,
  FundsAndBudgetsDesk,
  LedgerSetupDrawer,
  QuickExpenseVoucherDesk,
  PosExpenseVouchersDrawer,
  StaffPayrollRoster,
  PayrollBatchRunnerDrawer,
  StaffAdvanceManagerDrawer,
  StaffPayslipModal,
  ReceiptPrintPreviewModal,
  TrialBalanceReport,
  IncomeExpenseReport,
  BalanceSheetReport,
  CashFlowStatementReport,
  DayBookReport,
  DuesAgingAnalysisReport,
  FinancialAuditTrail,
} from './components';
import type { ExpenseVoucherMode } from './components/staff-payroll/QuickExpenseVoucherDesk';
import {
  DEFAULT_CASHFLOW_FILTERS,
  filterCashflowDataset,
  type CashflowFilterState,
} from './utils/cashflowFilterUtils';
import type {
  FinanceTabKey,
  StudentInvoice,
  StaffPayslip,
} from './types';

const VALID_SCREENS: FinanceTabKey[] = [
  'overview',
  'student_billing',
  'staff_payroll',
  'general_ledger',
  'reports',
];

const BILLING_SECTIONS = ['pos', 'desk'] as const;
const PAYROLL_SECTIONS = ['voucher', 'register'] as const;
const LEDGER_SECTIONS = ['vouchers', 'journal_contra', 'coa', 'funds_budgets'] as const;
const REPORT_SECTIONS = [
  'trial_balance',
  'income_expense',
  'balance_sheet',
  'cash_flow',
  'day_book',
  'aging',
  'audit',
] as const;

type BillingSection = (typeof BILLING_SECTIONS)[number];
type PayrollSection = (typeof PAYROLL_SECTIONS)[number];
type LedgerSection = (typeof LEDGER_SECTIONS)[number];
type ReportSection = (typeof REPORT_SECTIONS)[number];

function resolveFinanceScreenFromRoute(
  paramTab?: string,
  queryTab?: string | null,
  pathname = ''
): FinanceTabKey {
  const candidates = [
    paramTab,
    queryTab,
    pathname.startsWith('/student-billing')
      ? 'student_billing'
      : pathname.startsWith('/staff-payroll')
      ? 'staff_payroll'
      : pathname.startsWith('/general-ledger')
      ? 'general_ledger'
      : null,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const normalized = raw.replace(/-/g, '_') as FinanceTabKey;
    if (VALID_SCREENS.includes(normalized)) return normalized;
  }
  return 'overview';
}

function resolveAllowedSection<T extends string>(
  raw: string | null | undefined,
  allowed: readonly T[],
  fallback: T
): T {
  const clean = String(raw || '').replace(/-/g, '_') as T;
  return allowed.includes(clean) ? clean : fallback;
}

export const FinanceHubView: React.FC = () => {
  const { t } = useFinanceTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { openDrawer, closeDrawer } = useRightSidebar() as any;

  const activeScreen = resolveFinanceScreenFromRoute(routeTab, searchParams.get('tab'), pathname);

  // URL-authoritative inner section tabs across every Finance screen
  const rawSection = searchParams.get('section');
  const billingSection: BillingSection = resolveAllowedSection(rawSection, BILLING_SECTIONS, 'pos');
  const payrollSection: PayrollSection = resolveAllowedSection(rawSection, PAYROLL_SECTIONS, 'voucher');
  const rawVoucherMode = String(searchParams.get('voucherMode') || 'PV').toUpperCase();
  const voucherModeParam: ExpenseVoucherMode =
    rawVoucherMode === 'CV' || rawVoucherMode === 'JV' ? rawVoucherMode : 'PV';
  const ledgerSection: LedgerSection = resolveAllowedSection(rawSection, LEDGER_SECTIONS, 'vouchers');
  const reportSection: ReportSection = resolveAllowedSection(
    rawSection,
    REPORT_SECTIONS,
    'trial_balance'
  );

  const updateUrlSection = useCallback(
    (nextSection: string, extraParams: Record<string, string | null> = {}) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('section', nextSection);
          Object.entries(extraParams).forEach(([k, v]) => {
            if (v) next.set(k, v);
            else next.delete(k);
          });
          return next;
        },
        { replace: false }
      );
    },
    [setSearchParams]
  );

  // Screen-scoped lazy hook activation + 0ms SWR local cache hydration
  const {
    kpis,
    funds: metricFunds,
    loading: loadingMetrics,
    refreshing: refreshingMetrics,
    refreshMetrics,
  } = useFinanceMetrics({ enabled: activeScreen === 'overview' });

  const {
    invoices,
    receipts,
    feeHeads,
    waivers,
    loading: loadingBilling,
    refreshing: refreshingBilling,
    refreshBilling,
    collectPayment,
    cancelReceipt,
    runBatchBilling,
    createWaiver,
  } = useStudentBilling({
    enabled:
      activeScreen === 'overview' ||
      activeScreen === 'student_billing' ||
      activeScreen === 'staff_payroll' ||
      (activeScreen === 'reports' && reportSection === 'aging'),
  });

  const {
    payrollRuns,
    payslips,
    advances,
    loading: loadingPayroll,
    refreshing: refreshingPayroll,
    refreshPayroll,
    processPayrollMonth,
    requestAdvance,
    disburseAdvance,
  } = useStaffPayroll({
    enabled: activeScreen === 'overview' || activeScreen === 'staff_payroll',
  });

  const {
    accounts,
    vouchers,
    funds,
    fiscalYears,
    budgets,
    auditLogs,
    trialBalance,
    incomeExpense,
    balanceSheet,
    cashFlow,
    dayBook,
    loading: loadingLedger,
    refreshing: refreshingLedger,
    refreshLedger,
    createVoucher,
    reverseVoucher,
    approveVoucher,
    rejectVoucher,
    reconcileBalances,
    createAccount,
    createFund,
    createFiscalYear,
    updateFiscalYear,
    createBudget,
    deleteBudget,
    fetchTrialBalance,
    fetchIncomeExpense,
    fetchBalanceSheet,
    fetchCashFlow,
    fetchDayBook,
  } = useGeneralLedger({
    enabled:
      activeScreen === 'overview' ||
      activeScreen === 'student_billing' ||
      activeScreen === 'staff_payroll' ||
      activeScreen === 'general_ledger' ||
      activeScreen === 'reports',
  });

  const {
    activeReceipt,
    printModalOpen,
    printFormat,
    setPrintFormat,
    openPrintModal,
    closePrintModal,
    triggerPrint,
  } = useReceiptPrinter();

  // Context state for URL-linked preselected invoice, cashflow filters & modals
  const urlInvoiceId = searchParams.get('invoiceId');
  const [cashflowFilters, setCashflowFilters] = useState<CashflowFilterState>(
    DEFAULT_CASHFLOW_FILTERS
  );
  const [preselectedInvoice, setPreselectedInvoice] = useState<StudentInvoice | null>(null);
  const [ledgerStudent, setLedgerStudent] = useState<{ id: string; name: string } | null>(null);
  const [activePayslip, setActivePayslip] = useState<StaffPayslip | null>(null);

  const activeFunds = metricFunds.length > 0 ? metricFunds : funds;

  const filteredCashflow = useMemo(
    () =>
      filterCashflowDataset({
        filters: cashflowFilters,
        receipts,
        vouchers,
        invoices,
        payslips,
        payrollRuns,
        funds: activeFunds,
      }),
    [cashflowFilters, receipts, vouchers, invoices, payslips, payrollRuns, activeFunds]
  );

  useEffect(() => {
    if (urlInvoiceId && invoices.length > 0) {
      const found = invoices.find((inv) => inv.id === urlInvoiceId) || null;
      if (found) setPreselectedInvoice(found);
    } else if (!urlInvoiceId) {
      setPreselectedInvoice(null);
    }
  }, [urlInvoiceId, invoices]);

  // Refs to avoid stale drawer callbacks
  const refs = useRef({
    closeDrawer,
    openPrintModal,
    refreshAll: async () => {
      await Promise.all([refreshMetrics(), refreshBilling(), refreshPayroll(), refreshLedger()]);
    },
    runBatchBilling,
    createWaiver,
    createVoucher,
    createAccount,
    createFund,
    createFiscalYear,
    createBudget,
    processPayrollMonth,
    requestAdvance,
    receipts,
    vouchers,
    feeHeads,
    accounts,
    funds,
    fiscalYears,
  });

  refs.current = {
    closeDrawer,
    openPrintModal,
    refreshAll: async () => {
      await Promise.all([refreshMetrics(), refreshBilling(), refreshPayroll(), refreshLedger()]);
    },
    runBatchBilling,
    createWaiver,
    createVoucher,
    createAccount,
    createFund,
    createFiscalYear,
    createBudget,
    processPayrollMonth,
    requestAdvance,
    receipts,
    vouchers,
    feeHeads,
    accounts,
    funds,
    fiscalYears,
  };

  const totalCombinedReceiptsCount = useMemo(() => {
    const donorRvCount = vouchers.filter(
      (v) => v.voucher_type === 'RV' && !String(v.reference_no || '').startsWith('REC-')
    ).length;
    return receipts.length + donorRvCount;
  }, [receipts.length, vouchers]);

  useDrawerRegistration(
    'finance-pos-receipts',
    useCallback(
      () => ({
        title: `${t('receipts', 'Money Receipts')} (${totalCombinedReceiptsCount})`,
        category: t('quickPosTitle', 'Money Receipt'),
        icon: TrendingUpIcon,
        width: 560,
        content: (
          <PosMoneyReceiptsDrawer
            key={`pos-receipts-${totalCombinedReceiptsCount}`}
            receipts={refs.current.receipts}
            vouchers={refs.current.vouchers}
            onPrintReceipt={(rec) => refs.current.openPrintModal(rec, 'A4')}
          />
        ),
      }),
      [t, totalCombinedReceiptsCount]
    ),
    [totalCombinedReceiptsCount]
  );

  const totalExpenseVouchersCount = useMemo(
    () => vouchers.filter((v) => v.voucher_type === 'PV').length,
    [vouchers]
  );

  useDrawerRegistration(
    'finance-pos-expense-vouchers',
    useCallback(
      () => ({
        title: `${t('expenseVouchersBtn', 'Expense Vouchers')} (${totalExpenseVouchersCount})`,
        category: t('tabStaffPayroll', 'Expenses & Payroll'),
        icon: CalculatorIcon,
        width: 560,
        content: (
          <PosExpenseVouchersDrawer
            key={`expense-vouchers-${totalExpenseVouchersCount}`}
            vouchers={refs.current.vouchers}
            onPrintVoucher={(item) => refs.current.openPrintModal(item, 'A4')}
          />
        ),
      }),
      [t, totalExpenseVouchersCount]
    ),
    [totalExpenseVouchersCount]
  );

  // Register Right Sidebar Drawers
  useDrawerRegistration(
    'finance-batch-billing',
    useCallback(
      () => ({
        title: t('invoiceGeneratorTitle', 'Single & Batch Invoicing'),
        category: t('tabStudentBilling', 'Income & Billing'),
        icon: InvoiceIcon,
        width: 520,
        content: (
          <BatchInvoiceGeneratorDrawer
            key="batch-billing-form"
            onClose={() => refs.current.closeDrawer()}
            onRunBatch={async (payload) => {
              const res = await refs.current.runBatchBilling(payload);
              await refs.current.refreshAll();
              return res;
            }}
          />
        ),
      }),
      [t]
    )
  );

  useDrawerRegistration(
    'finance-grant-waiver',
    useCallback(
      () => ({
        title: t('grantWaiver', 'Grant Waiver'),
        category: t('tabStaffPayroll', 'Expenses & Payroll'),
        icon: InvoiceIcon,
        width: 520,
        content: (
          <WaiverGrantDrawer
            key={`waiver-form-${refs.current.feeHeads.length}`}
            feeHeads={refs.current.feeHeads}
            onClose={() => refs.current.closeDrawer()}
            onGrantWaiver={(payload) => refs.current.createWaiver(payload)}
          />
        ),
      }),
      [t]
    ),
    [feeHeads.length]
  );

  useDrawerRegistration(
    'finance-ledger-setup',
    useCallback(
      (params: URLSearchParams) => {
        const rawMode = params?.get?.('mode');
        const mode: 'account' | 'fund' | 'fiscal_year' | 'budget' =
          rawMode === 'fund' || rawMode === 'fiscal_year' || rawMode === 'budget'
            ? rawMode
            : 'account';
        return {
          title:
            mode === 'account'
              ? t('newAccount', 'New GL Account')
              : mode === 'fund'
              ? t('newFund', 'New Fund')
              : mode === 'fiscal_year'
              ? t('newFiscalYear', 'New Fiscal Year')
              : t('newBudget', 'Allocate Budget'),
          category: t('tabGeneralLedger', 'General Ledger'),
          icon: ScaleIcon,
          width: 540,
          content: (
            <LedgerSetupDrawer
              key={`ledger-setup-${mode}-${refs.current.accounts.length}-${refs.current.fiscalYears.length}`}
              mode={mode}
              accounts={refs.current.accounts}
              funds={refs.current.funds}
              fiscalYears={refs.current.fiscalYears}
              onClose={() => refs.current.closeDrawer()}
              onCreateAccount={(p) => refs.current.createAccount(p)}
              onCreateFund={async (p) => {
                const res = await refs.current.createFund(p);
                await refreshMetrics();
                return res;
              }}
              onCreateFiscalYear={(p) => refs.current.createFiscalYear(p)}
              onCreateBudget={(p) => refs.current.createBudget(p)}
            />
          ),
        };
      },
      [t, refreshMetrics]
    ),
    [accounts.length, funds.length, fiscalYears.length]
  );

  useDrawerRegistration(
    'finance-run-payroll',
    useCallback(
      () => ({
        title: t('processPayroll', 'Run Monthly Payroll'),
        category: t('tabStaffPayroll', 'Staff Payroll'),
        icon: CalculatorIcon,
        width: 500,
        content: (
          <PayrollBatchRunnerDrawer
            key="payroll-runner-form"
            onClose={() => refs.current.closeDrawer()}
            onProcessMonth={async (month) => {
              const res = await refs.current.processPayrollMonth(month);
              await refs.current.refreshAll();
              return res;
            }}
          />
        ),
      }),
      [t]
    )
  );

  useDrawerRegistration(
    'finance-salary-advance',
    useCallback(
      () => ({
        title: t('salaryAdvance', 'Salary Advance'),
        category: t('tabStaffPayroll', 'Staff Payroll'),
        icon: BanknotesIcon,
        width: 500,
        content: (
          <StaffAdvanceManagerDrawer
            key="salary-advance-form"
            onClose={() => refs.current.closeDrawer()}
            onRequestAdvance={(p) => refs.current.requestAdvance(p)}
          />
        ),
      }),
      [t]
    )
  );

  const safeKpis = kpis || {
    today_collection: 0,
    month_collection: 0,
    total_outstanding_dues: 0,
    month_expenses: 0,
    cash_bank_balance: 0,
    net_surplus: 0,
  };

  const handleOpenLedgerSetup = (mode: 'account' | 'fund' | 'fiscal_year' | 'budget') => {
    openDrawer('finance-ledger-setup', { mode });
  };

  const renderTabRightActions = (
    primaryLabel: string,
    onPrimary: () => void,
    primaryIcon: React.ComponentType<{ className?: string }> = PlusIcon
  ) => (
    <div className="flex items-center gap-1.5 shrink-0 pb-1 print:hidden">
      <IconButton
        icon={RefreshIcon}
        loading={
          refreshingMetrics ||
          refreshingBilling ||
          refreshingPayroll ||
          refreshingLedger
        }
        onClick={() => refs.current.refreshAll()}
        size="sm"
        variant="sub"
        title={t('refreshData', 'Refresh')}
        ariaLabel={t('refreshData', 'Refresh')}
      />
      <CustomButton
        size="sm"
        variant="primary"
        icon={primaryIcon}
        onClick={onPrimary}
      >
        {primaryLabel}
      </CustomButton>
    </div>
  );

  return (
    <ErrorBoundary>
      <PageContainer className="space-y-5">
        {/* Route 1: Overview Dashboard (/finance) */}
        {activeScreen === 'overview' && (
          <div className="space-y-5">
            <FinanceKpiStats kpis={safeKpis} loading={loadingMetrics} />
            <CashflowFilterBox
              filters={cashflowFilters}
              onChange={setCashflowFilters}
              receipts={receipts}
              invoices={invoices}
              payslips={payslips}
              funds={activeFunds}
              onRefresh={() => refs.current.refreshAll()}
              isRefreshing={
                refreshingMetrics ||
                refreshingBilling ||
                refreshingPayroll ||
                refreshingLedger
              }
              onOpenRecordExpense={() => navigate('/finance/staff-payroll?section=voucher')}
              onOpenBatchBilling={() => openDrawer('finance-batch-billing')}
              onOpenProcessPayroll={() => openDrawer('finance-run-payroll')}
            />
            <div className="@container grid grid-cols-1 @[1024px]:grid-cols-12 gap-4 items-stretch">
              <div className="@[1024px]:col-span-8 flex flex-col">
                <FinanceTrendsChart
                  receipts={filteredCashflow.receipts}
                  vouchers={filteredCashflow.vouchers}
                  invoices={filteredCashflow.invoices}
                  funds={activeFunds}
                  payslips={filteredCashflow.payslips}
                  payrollRuns={payrollRuns}
                  showAllDates={!filteredCashflow.isDefaultRange}
                  className="h-full flex flex-col justify-between"
                />
              </div>
              <div className="@[1024px]:col-span-4 flex flex-col">
                <FinanceDistributionBreakdown
                  receipts={filteredCashflow.receipts}
                  vouchers={filteredCashflow.vouchers}
                  funds={activeFunds}
                  payslips={filteredCashflow.payslips}
                  className="h-full flex flex-col justify-between"
                />
              </div>
            </div>
            <FundBalanceMatrix
              funds={metricFunds.length > 0 ? metricFunds : funds}
              loading={loadingMetrics}
            />
            <DuesAgingAnalysisReport
              invoices={invoices}
              onOpenLedger={(id, name) => setLedgerStudent({ id, name })}
            />
          </div>
        )}

        {/* Route 2: Institutional Income & Billing (/finance/student-billing?section=...) */}
        {activeScreen === 'student_billing' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={billingSection}
              onChange={(val: string) => updateUrlSection(val, { invoiceId: null })}
              keepRightContentInline
              tabs={[
                { id: 'pos', label: t('quickPosTitle', 'Money Receipt'), icon: TrendingUpIcon },
                { id: 'desk', label: t('incomeAndReceiptsTab', 'Income & Fee Register'), icon: InvoiceIcon },
              ]}
              rightContent={renderTabRightActions(
                billingSection === 'pos'
                  ? t('invoiceGeneratorAction', 'Single / Batch Invoice')
                  : t('quickPosTitle', 'Money Receipt'),
                () =>
                  billingSection === 'pos'
                    ? openDrawer('finance-batch-billing')
                    : updateUrlSection('pos'),
                billingSection === 'pos' ? InvoiceIcon : TrendingUpIcon
              )}
            />

            {billingSection === 'pos' && (
              <QuickPosCashDesk
                invoices={invoices}
                receipts={receipts}
                vouchers={vouchers}
                accounts={accounts}
                funds={funds}
                feeHeads={feeHeads}
                preselectedInvoice={preselectedInvoice}
                onCollectPayment={async (payload) => {
                  const rec = await collectPayment(payload);
                  await refreshMetrics();
                  updateUrlSection('pos', { invoiceId: null });
                  return rec;
                }}
                onCreateDonorReceipt={async (payload) => {
                  const res = await createVoucher(payload);
                  await refreshMetrics();
                  return res;
                }}
                onOpenReceiptPrint={(rec) => openPrintModal(rec, 'A4')}
                onOpenAllReceiptsDrawer={() => openDrawer('finance-pos-receipts')}
              />
            )}

            {billingSection === 'desk' && (
              <StudentBillingDesk
                invoices={invoices}
                receipts={receipts}
                vouchers={vouchers}
                loading={loadingBilling || loadingLedger}
                onRefresh={() => Promise.all([refreshBilling(), refreshLedger()])}
                onOpenLedger={(id, name) => setLedgerStudent({ id, name })}
                onOpenCollect={(inv) => updateUrlSection('pos', { invoiceId: inv.id })}
                onOpenBatchBilling={() => openDrawer('finance-batch-billing')}
                onPrintReceipt={(rec) => openPrintModal(rec, 'A4')}
                onCancelReceipt={async (id, reason) => {
                  const res = await cancelReceipt(id, reason);
                  await refreshMetrics();
                  await refreshLedger();
                  return res;
                }}
                onReverseIncomeVoucher={async (id) => {
                  const res = await reverseVoucher(id);
                  await refreshMetrics();
                  return res;
                }}
              />
            )}
          </div>
        )}

        {/* Route 3: Institutional Expenses & Payroll (/finance/staff-payroll?section=...) */}
        {activeScreen === 'staff_payroll' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={payrollSection}
              onChange={(val: string) => updateUrlSection(val)}
              keepRightContentInline
              tabs={[
                { id: 'voucher', label: t('expenseVoucherTab', 'Expense Voucher'), icon: CalculatorIcon },
                { id: 'register', label: t('expensePayrollRegisterTab', 'Expense & Payroll Register'), icon: InvoiceIcon },
              ]}
              rightContent={renderTabRightActions(
                payrollSection === 'voucher'
                  ? t('processPayroll', 'Run Payroll')
                  : t('expenseVoucherTab', 'Expense Voucher'),
                () =>
                  payrollSection === 'voucher'
                    ? openDrawer('finance-run-payroll')
                    : updateUrlSection('voucher'),
                CalculatorIcon
              )}
            />

            {payrollSection === 'voucher' && (
              <QuickExpenseVoucherDesk
                scope="expense"
                vouchers={vouchers}
                accounts={accounts}
                funds={funds}
                initialMode="PV"
                onCreateExpenseVoucher={async (payload) => {
                  const res = await createVoucher(payload);
                  await refreshMetrics();
                  return res;
                }}
                onOpenVoucherPrint={(item) => openPrintModal(item, 'A4')}
                onOpenAllVouchersDrawer={() => openDrawer('finance-pos-expense-vouchers')}
              />
            )}

            {payrollSection === 'register' && (
              <StaffPayrollRoster
                payrollRuns={payrollRuns}
                payslips={payslips}
                advances={advances}
                waivers={waivers}
                vouchers={vouchers}
                loading={loadingPayroll || loadingLedger}
                onRefresh={() => Promise.all([refreshPayroll(), refreshLedger()])}
                onOpenPayslip={(slip) => setActivePayslip(slip)}
                onOpenRunPayroll={() => openDrawer('finance-run-payroll')}
                onOpenAdvance={() => openDrawer('finance-salary-advance')}
                onOpenGrantWaiver={() => openDrawer('finance-grant-waiver')}
                onDisburseAdvance={disburseAdvance}
                onReverseExpenseVoucher={async (id) => {
                  const res = await reverseVoucher(id);
                  await refreshMetrics();
                  return res;
                }}
              />
            )}
          </div>
        )}

        {/* Route 4: General Ledger (/finance/general-ledger?section=...) */}
        {activeScreen === 'general_ledger' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={ledgerSection}
              onChange={(val: string) => updateUrlSection(val)}
              keepRightContentInline
              tabs={[
                { id: 'vouchers', label: `${t('vouchers', 'Vouchers')} (${vouchers.length})`, icon: ScaleIcon },
                { id: 'journal_contra', label: t('journalContraTab', 'Journal & Contra'), icon: ArrowsRightLeftIcon },
                { id: 'coa', label: `${t('chartOfAccounts', 'Chart of Accounts')} (${accounts.length})`, icon: ChartBarIcon },
                { id: 'funds_budgets', label: t('fundsAndBudgets', 'Funds & Budgets'), icon: BuildingLibraryIcon },
              ]}
              rightContent={renderTabRightActions(
                ledgerSection === 'journal_contra'
                  ? t('vouchers', 'Vouchers')
                  : t('journalContraTab', 'Journal & Contra'),
                () =>
                  updateUrlSection(
                    ledgerSection === 'journal_contra' ? 'vouchers' : 'journal_contra'
                  )
              )}
            />

            {ledgerSection === 'vouchers' && (
              <VoucherManagementDesk
                vouchers={vouchers}
                loading={loadingLedger}
                onRefresh={() => refreshLedger()}
                onOpenCreateVoucher={() => updateUrlSection('journal_contra', { voucherMode: 'JV' })}
                onOpenRecordIncome={() => navigate('/finance/student-billing?section=pos')}
                onOpenRecordExpense={() => navigate('/finance/staff-payroll?section=voucher')}
                onReverseVoucher={async (id) => {
                  const res = await reverseVoucher(id);
                  await refreshMetrics();
                  return res;
                }}
                onApproveVoucher={async (id) => {
                  const res = await approveVoucher(id);
                  await refreshMetrics();
                  return res;
                }}
                onRejectVoucher={async (id) => {
                  const res = await rejectVoucher(id);
                  await refreshMetrics();
                  return res;
                }}
                onReconcileBalances={async () => {
                  const res = await reconcileBalances();
                  await refreshMetrics();
                  return res;
                }}
              />
            )}

            {ledgerSection === 'journal_contra' && (
              <QuickExpenseVoucherDesk
                scope="ledger"
                vouchers={vouchers}
                accounts={accounts}
                funds={funds}
                initialMode={voucherModeParam === 'CV' ? 'CV' : 'JV'}
                onCreateExpenseVoucher={async (payload) => {
                  const res = await createVoucher(payload);
                  await refreshMetrics();
                  return res;
                }}
                onOpenVoucherPrint={(item) => openPrintModal(item, 'A4')}
              />
            )}

            {ledgerSection === 'coa' && (
              <ChartOfAccountsTree
                accounts={accounts}
                loading={loadingLedger}
                onRefresh={() => refreshLedger()}
                onOpenCreateAccount={() => handleOpenLedgerSetup('account')}
              />
            )}

            {ledgerSection === 'funds_budgets' && (
              <FundsAndBudgetsDesk
                funds={funds}
                fiscalYears={fiscalYears}
                budgets={budgets}
                loading={loadingLedger}
                onRefresh={() => refreshLedger()}
                onOpenCreateFund={() => handleOpenLedgerSetup('fund')}
                onOpenCreateFiscalYear={() => handleOpenLedgerSetup('fiscal_year')}
                onOpenCreateBudget={() => handleOpenLedgerSetup('budget')}
                onToggleFiscalYearLock={(fy) =>
                  updateFiscalYear(fy.id, { is_closed: !fy.is_closed })
                }
                onDeleteBudget={deleteBudget}
              />
            )}
          </div>
        )}

        {/* Route 5: Reports & Statements (/finance/reports?section=...) */}
        {activeScreen === 'reports' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={reportSection}
              onChange={(val: string) => updateUrlSection(val)}
              keepRightContentInline
              tabs={[
                { id: 'trial_balance', label: t('trialBalance', 'Trial Balance'), icon: ScaleIcon },
                { id: 'income_expense', label: t('profitLoss', 'Income & Expense'), icon: TrendingUpIcon },
                { id: 'balance_sheet', label: t('balanceSheet', 'Balance Sheet'), icon: BuildingLibraryIcon },
                { id: 'cash_flow', label: t('cashFlowStatement', 'Cash Flow'), icon: BanknotesIcon },
                { id: 'day_book', label: t('dayBookLabel', 'Day Book'), icon: HistoryIcon },
                { id: 'aging', label: t('duesAging', 'Dues Aging'), icon: InvoiceIcon },
                { id: 'audit', label: t('auditTrail', 'Audit Trail'), icon: HistoryIcon },
              ]}
              rightContent={renderTabRightActions(
                t('newVoucher', 'Create Voucher'),
                () => navigate('/finance/general-ledger?section=journal_contra&voucherMode=JV')
              )}
            />

            {reportSection === 'trial_balance' && (
              <TrialBalanceReport
                data={trialBalance}
                loading={loadingLedger}
                onFetch={fetchTrialBalance}
              />
            )}
            {reportSection === 'income_expense' && (
              <IncomeExpenseReport
                data={incomeExpense}
                loading={loadingLedger}
                onFetch={fetchIncomeExpense}
              />
            )}
            {reportSection === 'balance_sheet' && (
              <BalanceSheetReport
                data={balanceSheet}
                loading={loadingLedger}
                onFetch={fetchBalanceSheet}
              />
            )}
            {reportSection === 'cash_flow' && (
              <CashFlowStatementReport
                data={cashFlow}
                loading={loadingLedger}
                onFetch={fetchCashFlow}
              />
            )}
            {reportSection === 'day_book' && (
              <DayBookReport
                data={dayBook}
                loading={loadingLedger}
                onFetch={fetchDayBook}
              />
            )}
            {reportSection === 'aging' && (
              <DuesAgingAnalysisReport
                invoices={invoices}
                onOpenLedger={(id, name) => setLedgerStudent({ id, name })}
              />
            )}
            {reportSection === 'audit' && (
              <FinancialAuditTrail
                logs={auditLogs}
                loading={loadingLedger}
                onRefresh={() => refreshLedger()}
              />
            )}
          </div>
        )}

        {/* Modals */}
        <StudentLedgerModal
          isOpen={Boolean(ledgerStudent)}
          onClose={() => setLedgerStudent(null)}
          studentId={ledgerStudent?.id || ''}
          studentName={ledgerStudent?.name || ''}
          invoices={invoices}
          receipts={receipts}
          onPrintReceipt={(rec) => openPrintModal(rec, 'A4')}
        />

        <StaffPayslipModal
          isOpen={Boolean(activePayslip)}
          onClose={() => setActivePayslip(null)}
          payslip={activePayslip}
        />

        <ReceiptPrintPreviewModal
          isOpen={printModalOpen}
          onClose={closePrintModal}
          receipt={activeReceipt}
          printFormat={printFormat}
          onFormatChange={setPrintFormat}
          onPrint={triggerPrint}
        />
      </PageContainer>
    </ErrorBoundary>
  );
};

export default FinanceHubView;
