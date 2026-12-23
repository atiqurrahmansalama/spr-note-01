import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useParams, useLocation, useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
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
  QuickActionToolbar,
  QuickPosCashDesk,
  PosMoneyReceiptsDrawer,
  StudentBillingDesk,
  BatchInvoiceGeneratorDrawer,
  StudentLedgerModal,
  WaiverGrantDrawer,
  FeeSetupDesk,
  FeeConfigDrawer,
  ChartOfAccountsTree,
  VoucherManagementDesk,
  CreateVoucherDrawer,
  FundsAndBudgetsDesk,
  LedgerSetupDrawer,
  StaffPayrollRoster,
  PayrollBatchRunnerDrawer,
  StaffAdvanceManagerDrawer,
  StaffPayslipModal,
  SalaryStructureDesk,
  SalaryConfigDrawer,
  ReceiptPrintPreviewModal,
  TrialBalanceReport,
  IncomeExpenseReport,
  DuesAgingAnalysisReport,
  FinancialAuditTrail,
} from './components';
import type {
  FinanceTabKey,
  FeeHead,
  FeeStructure,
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

const BILLING_SECTIONS = ['desk', 'pos', 'setup'] as const;
const PAYROLL_SECTIONS = ['roster', 'structures'] as const;
const LEDGER_SECTIONS = ['vouchers', 'coa', 'funds_budgets'] as const;
const REPORT_SECTIONS = ['trial_balance', 'income_expense', 'aging', 'audit'] as const;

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
  const billingSection: BillingSection = resolveAllowedSection(rawSection, BILLING_SECTIONS, 'desk');
  const payrollSection: PayrollSection = resolveAllowedSection(rawSection, PAYROLL_SECTIONS, 'roster');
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
    feeStructures,
    waivers,
    loading: loadingBilling,
    refreshing: refreshingBilling,
    refreshBilling,
    collectPayment,
    cancelReceipt,
    runBatchBilling,
    createWaiver,
    createFeeHead,
    updateFeeHead,
    deleteFeeHead,
    createFeeStructure,
    updateFeeStructure,
    deleteFeeStructure,
  } = useStudentBilling({
    enabled:
      activeScreen === 'overview' ||
      activeScreen === 'student_billing' ||
      (activeScreen === 'reports' && reportSection === 'aging'),
  });

  const {
    payrollRuns,
    payslips,
    advances,
    payHeads,
    salaryStructures,
    loading: loadingPayroll,
    refreshing: refreshingPayroll,
    refreshPayroll,
    processPayrollMonth,
    requestAdvance,
    disburseAdvance,
    createPayHead,
    deletePayHead,
    createSalaryStructure,
    deleteSalaryStructure,
  } = useStaffPayroll({ enabled: activeScreen === 'staff_payroll' });

  const {
    accounts,
    vouchers,
    funds,
    fiscalYears,
    budgets,
    auditLogs,
    trialBalance,
    incomeExpense,
    loading: loadingLedger,
    refreshing: refreshingLedger,
    refreshLedger,
    createVoucher,
    reverseVoucher,
    createAccount,
    createFund,
    createFiscalYear,
    updateFiscalYear,
    createBudget,
    deleteBudget,
    fetchTrialBalance,
    fetchIncomeExpense,
  } = useGeneralLedger({
    enabled:
      activeScreen === 'overview' ||
      activeScreen === 'general_ledger' ||
      activeScreen === 'reports' ||
      (activeScreen === 'student_billing' && billingSection === 'setup'),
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

  // Context state for URL-linked preselected invoice & modals
  const urlInvoiceId = searchParams.get('invoiceId');
  const [preselectedInvoice, setPreselectedInvoice] = useState<StudentInvoice | null>(null);
  const [ledgerStudent, setLedgerStudent] = useState<{ id: string; name: string } | null>(null);
  const [activePayslip, setActivePayslip] = useState<StaffPayslip | null>(null);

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
    createPayHead,
    createSalaryStructure,
    createFeeHead,
    updateFeeHead,
    createFeeStructure,
    updateFeeStructure,
    receipts,
    feeHeads,
    feeStructures,
    accounts,
    funds,
    fiscalYears,
    payHeads,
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
    createPayHead,
    createSalaryStructure,
    createFeeHead,
    updateFeeHead,
    createFeeStructure,
    updateFeeStructure,
    receipts,
    feeHeads,
    feeStructures,
    accounts,
    funds,
    fiscalYears,
    payHeads,
  };

  useDrawerRegistration(
    'finance-pos-receipts',
    useCallback(
      () => ({
        title: `${t('receipts', 'Money Receipts')} (${refs.current.receipts.length})`,
        category: t('quickPosCashier', 'Quick POS Cash Desk'),
        icon: BanknotesIcon,
        width: 560,
        content: (
          <PosMoneyReceiptsDrawer
            key={`pos-receipts-${refs.current.receipts.length}`}
            receipts={refs.current.receipts}
            onPrintReceipt={(rec) => refs.current.openPrintModal(rec, 'A4')}
          />
        ),
      }),
      [t]
    ),
    [receipts.length]
  );

  // Register Right Sidebar Drawers
  useDrawerRegistration(
    'finance-batch-billing',
    useCallback(
      () => ({
        title: t('batchInvoicing', 'Batch Invoicing'),
        category: t('tabStudentBilling', 'Student Billing'),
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
        category: t('tabStudentBilling', 'Student Billing'),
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
    'finance-fee-config',
    useCallback(
      (params: URLSearchParams) => {
        const mode = params?.get?.('mode') === 'head' ? 'head' : 'structure';
        const editId = params?.get?.('id') || '';
        const editHead =
          mode === 'head' && editId
            ? refs.current.feeHeads.find((h) => h.id === editId) || null
            : null;
        const editStructure =
          mode === 'structure' && editId
            ? refs.current.feeStructures.find((s) => s.id === editId) || null
            : null;
        return {
          title:
            mode === 'head'
              ? t('feeHeads', 'Fee Head Setup')
              : t('configureFee', 'Configure Fee Schedule'),
          category: t('tabStudentBilling', 'Student Billing'),
          icon: InvoiceIcon,
          width: 540,
          content: (
            <FeeConfigDrawer
              key={`fee-config-${mode}-${editId || 'new'}`}
              mode={mode}
              initialHead={editHead}
              initialStructure={editStructure}
              feeHeads={refs.current.feeHeads}
              accounts={refs.current.accounts}
              onClose={() => refs.current.closeDrawer()}
              onSaveFeeHead={async (payload, saveEditId) => {
                if (saveEditId) return refs.current.updateFeeHead(saveEditId, payload);
                return refs.current.createFeeHead(payload);
              }}
              onSaveFeeStructure={async (payload, saveEditId) => {
                if (saveEditId) return refs.current.updateFeeStructure(saveEditId, payload);
                return refs.current.createFeeStructure(payload);
              }}
            />
          ),
        };
      },
      [t]
    ),
    [feeHeads.length, feeStructures.length, accounts.length]
  );

  useDrawerRegistration(
    'finance-create-voucher',
    useCallback(
      () => ({
        title: t('newVoucher', 'Create Voucher'),
        category: t('tabGeneralLedger', 'General Ledger'),
        icon: ScaleIcon,
        width: 620,
        content: (
          <CreateVoucherDrawer
            key={`voucher-form-${refs.current.accounts.length}-${refs.current.funds.length}`}
            accounts={refs.current.accounts}
            funds={refs.current.funds}
            onClose={() => refs.current.closeDrawer()}
            onCreateVoucher={async (payload) => {
              const res = await refs.current.createVoucher(payload);
              await refs.current.refreshAll();
              return res;
            }}
          />
        ),
      }),
      [t]
    ),
    [accounts.length, funds.length]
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

  useDrawerRegistration(
    'finance-salary-config',
    useCallback(
      (params: URLSearchParams) => {
        const mode = params?.get?.('mode') === 'pay_head' ? 'pay_head' : 'salary_item';
        return {
          title:
            mode === 'pay_head'
              ? t('payHeads', 'Pay Head')
              : t('configureSalary', 'Configure Salary Item'),
          category: t('tabStaffPayroll', 'Staff Payroll'),
          icon: CalculatorIcon,
          width: 520,
          content: (
            <SalaryConfigDrawer
              key={`salary-config-${mode}-${refs.current.payHeads.length}`}
              mode={mode}
              payHeads={refs.current.payHeads}
              accounts={refs.current.accounts}
              onClose={() => refs.current.closeDrawer()}
              onCreatePayHead={(p) => refs.current.createPayHead(p)}
              onCreateSalaryItem={(p) => refs.current.createSalaryStructure(p)}
            />
          ),
        };
      },
      [t]
    ),
    [payHeads.length, accounts.length]
  );

  const safeKpis = kpis || {
    today_collection: 0,
    month_collection: 0,
    total_outstanding_dues: 0,
    month_expenses: 0,
    cash_bank_balance: 0,
    net_surplus: 0,
  };

  const handleOpenFeeConfig = (mode: 'head' | 'structure', editItem?: FeeHead | FeeStructure) => {
    openDrawer('finance-fee-config', { mode, id: editItem?.id || '' });
  };

  const handleOpenLedgerSetup = (mode: 'account' | 'fund' | 'fiscal_year' | 'budget') => {
    openDrawer('finance-ledger-setup', { mode });
  };

  const handleOpenSalaryConfig = (mode: 'pay_head' | 'salary_item') => {
    openDrawer('finance-salary-config', { mode });
  };

  const screenMeta = useMemo(() => {
    switch (activeScreen) {
      case 'student_billing':
        return {
          title: t('tabStudentBilling', 'Student Billing & Fees'),
          subtitle: 'POS Cash Counter, Automated Invoices, Verified Money Receipts & Fee Schedules',
          Icon: InvoiceIcon,
          primaryLabel: t('collectFee', 'POS Cash Desk'),
          onPrimary: () => updateUrlSection('pos'),
        };
      case 'staff_payroll':
        return {
          title: t('tabStaffPayroll', 'Staff Payroll'),
          subtitle: 'Monthly Salary Disbursements, Advances, Pay Heads & Compensation Rules',
          Icon: CalculatorIcon,
          primaryLabel: t('processPayroll', 'Run Payroll'),
          onPrimary: () => openDrawer('finance-run-payroll'),
        };
      case 'general_ledger':
        return {
          title: t('tabGeneralLedger', 'General Ledger'),
          subtitle: 'Double-Entry Vouchers, 5-Tier Chart of Accounts, Institutional Funds & Budgets',
          Icon: ScaleIcon,
          primaryLabel: t('newVoucher', 'Create Voucher'),
          onPrimary: () => openDrawer('finance-create-voucher'),
        };
      case 'reports':
        return {
          title: t('tabReports', 'Reports & Statements'),
          subtitle: 'Trial Balance, Income & Expense Statement, Dues Aging & Immutable Audit Trail',
          Icon: ChartBarIcon,
          primaryLabel: t('newVoucher', 'Create Voucher'),
          onPrimary: () => openDrawer('finance-create-voucher'),
        };
      default:
        return {
          title: t('title', 'Finance & Accounts'),
          subtitle: t(
            'subtitle',
            'Institutional Double-Entry Bookkeeping, Student Billing, Staff Payroll & Verified Receipts'
          ),
          Icon: BanknotesIcon,
          primaryLabel: t('collectFee', 'Collect Fee'),
          onPrimary: () => navigate('/finance/student-billing?section=pos'),
        };
    }
  }, [activeScreen, t, openDrawer, navigate, updateUrlSection]);

  const HeaderIcon = screenMeta.Icon;

  return (
    <ErrorBoundary>
      <PageContainer
        className="space-y-5"
        header={
          <PageHeader
            icon={HeaderIcon}
            title={screenMeta.title}
            subtitle={screenMeta.subtitle}
            className="print:hidden"
            actions={
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <CustomButton
                  size="sm"
                  variant="sub"
                  icon={RefreshIcon}
                  loading={
                    refreshingMetrics ||
                    refreshingBilling ||
                    refreshingPayroll ||
                    refreshingLedger
                  }
                  onClick={() => refs.current.refreshAll()}
                >
                  {t('refreshData', 'Refresh')}
                </CustomButton>
                <CustomButton
                  size="sm"
                  variant="primary"
                  icon={PlusIcon}
                  onClick={screenMeta.onPrimary}
                >
                  {screenMeta.primaryLabel}
                </CustomButton>
              </div>
            }
          />
        }
      >
        {/* Route 1: Overview Dashboard (/finance) */}
        {activeScreen === 'overview' && (
          <div className="space-y-5">
            <FinanceKpiStats kpis={safeKpis} loading={loadingMetrics} />
            <QuickActionToolbar
              onOpenQuickPos={() => navigate('/finance/student-billing?section=pos')}
              onOpenBatchBilling={() => openDrawer('finance-batch-billing')}
              onOpenCreateVoucher={() => openDrawer('finance-create-voucher')}
              onOpenProcessPayroll={() => openDrawer('finance-run-payroll')}
              onOpenGrantWaiver={() => openDrawer('finance-grant-waiver')}
              onOpenSalaryAdvance={() => openDrawer('finance-salary-advance')}
            />
            <div className="@container grid grid-cols-1 @[1024px]:grid-cols-12 gap-4 items-stretch">
              <div className="@[1024px]:col-span-8 flex flex-col">
                <FinanceTrendsChart
                  receipts={receipts}
                  vouchers={vouchers}
                  invoices={invoices}
                  funds={metricFunds.length > 0 ? metricFunds : funds}
                  className="h-full flex flex-col justify-between"
                />
              </div>
              <div className="@[1024px]:col-span-4 flex flex-col">
                <FinanceDistributionBreakdown
                  receipts={receipts}
                  funds={metricFunds.length > 0 ? metricFunds : funds}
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

        {/* Route 2: Student Billing & Fees (/finance/student-billing?section=...) */}
        {activeScreen === 'student_billing' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={billingSection}
              onChange={(val: string) => updateUrlSection(val, { invoiceId: null })}
              tabs={[
                { id: 'desk', label: t('invoices', 'Invoices & Receipts'), icon: InvoiceIcon },
                { id: 'pos', label: t('quickPosCashier', 'Quick POS Desk'), icon: BanknotesIcon },
                { id: 'setup', label: t('feeSetup', 'Fee Setup'), icon: ScaleIcon },
              ]}
            />

            {billingSection === 'pos' && (
              <QuickPosCashDesk
                invoices={invoices}
                receipts={receipts}
                preselectedInvoice={preselectedInvoice}
                onCollectPayment={async (payload) => {
                  const rec = await collectPayment(payload);
                  await refreshMetrics();
                  updateUrlSection('pos', { invoiceId: null });
                  return rec;
                }}
                onOpenReceiptPrint={(rec) => openPrintModal(rec, 'A4')}
                onOpenAllReceiptsDrawer={() => openDrawer('finance-pos-receipts')}
              />
            )}

            {billingSection === 'desk' && (
              <StudentBillingDesk
                invoices={invoices}
                receipts={receipts}
                waivers={waivers}
                loading={loadingBilling}
                onRefresh={() => refreshBilling()}
                onOpenLedger={(id, name) => setLedgerStudent({ id, name })}
                onOpenCollect={(inv) => updateUrlSection('pos', { invoiceId: inv.id })}
                onOpenBatchBilling={() => openDrawer('finance-batch-billing')}
                onOpenGrantWaiver={() => openDrawer('finance-grant-waiver')}
                onPrintReceipt={(rec) => openPrintModal(rec, 'A4')}
                onCancelReceipt={async (id, reason) => {
                  const res = await cancelReceipt(id, reason);
                  await refreshMetrics();
                  await refreshLedger();
                  return res;
                }}
              />
            )}

            {billingSection === 'setup' && (
              <FeeSetupDesk
                feeHeads={feeHeads}
                feeStructures={feeStructures}
                loading={loadingBilling}
                onRefresh={() => refreshBilling()}
                onOpenCreateFeeHead={(item) => handleOpenFeeConfig('head', item)}
                onOpenCreateFeeStructure={(item) => handleOpenFeeConfig('structure', item)}
                onDeleteFeeHead={deleteFeeHead}
                onDeleteFeeStructure={deleteFeeStructure}
              />
            )}
          </div>
        )}

        {/* Route 3: Staff Payroll (/finance/staff-payroll?section=...) */}
        {activeScreen === 'staff_payroll' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={payrollSection}
              onChange={(val: string) => updateUrlSection(val)}
              tabs={[
                { id: 'roster', label: t('payslips', 'Payslips & Advances'), icon: CalculatorIcon },
                { id: 'structures', label: t('salaryStructures', 'Salary Structures & Heads'), icon: ScaleIcon },
              ]}
            />

            {payrollSection === 'roster' ? (
              <StaffPayrollRoster
                payrollRuns={payrollRuns}
                payslips={payslips}
                advances={advances}
                loading={loadingPayroll}
                onRefresh={() => refreshPayroll()}
                onOpenPayslip={(slip) => setActivePayslip(slip)}
                onOpenRunPayroll={() => openDrawer('finance-run-payroll')}
                onOpenAdvance={() => openDrawer('finance-salary-advance')}
                onDisburseAdvance={disburseAdvance}
              />
            ) : (
              <SalaryStructureDesk
                payHeads={payHeads}
                salaryStructures={salaryStructures}
                loading={loadingPayroll}
                onRefresh={() => refreshPayroll()}
                onOpenCreatePayHead={() => handleOpenSalaryConfig('pay_head')}
                onOpenCreateSalaryItem={() => handleOpenSalaryConfig('salary_item')}
                onDeletePayHead={deletePayHead}
                onDeleteSalaryItem={deleteSalaryStructure}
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
              tabs={[
                { id: 'vouchers', label: `${t('vouchers', 'Vouchers')} (${vouchers.length})`, icon: ScaleIcon },
                { id: 'coa', label: `${t('chartOfAccounts', 'Chart of Accounts')} (${accounts.length})`, icon: ChartBarIcon },
                { id: 'funds_budgets', label: t('fundsAndBudgets', 'Funds & Budgets'), icon: BuildingLibraryIcon },
              ]}
            />

            {ledgerSection === 'vouchers' && (
              <VoucherManagementDesk
                vouchers={vouchers}
                loading={loadingLedger}
                onRefresh={() => refreshLedger()}
                onOpenCreateVoucher={() => openDrawer('finance-create-voucher')}
                onReverseVoucher={async (id) => {
                  const res = await reverseVoucher(id);
                  await refreshMetrics();
                  return res;
                }}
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
              tabs={[
                { id: 'trial_balance', label: t('trialBalance', 'Trial Balance'), icon: ScaleIcon },
                { id: 'income_expense', label: t('profitLoss', 'Income & Expense'), icon: TrendingUpIcon },
                { id: 'aging', label: t('duesAging', 'Dues Aging'), icon: InvoiceIcon },
                { id: 'audit', label: t('auditTrail', 'Audit Trail'), icon: HistoryIcon },
              ]}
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
