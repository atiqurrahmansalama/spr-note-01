import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useParams, useLocation, useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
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
  FundBalanceMatrix,
  QuickActionToolbar,
  QuickPosCashDesk,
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

export const FinanceHubView: React.FC = () => {
  const { t } = useFinanceTranslation();
  const [searchParams] = useSearchParams();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { openDrawer, closeDrawer } = useRightSidebar() as any;

  const activeScreen = resolveFinanceScreenFromRoute(routeTab, searchParams.get('tab'), pathname);

  // Inner workspace tabs inside dedicated sidebar screens
  const [billingSection, setBillingSection] = useState<'desk' | 'pos' | 'setup'>('desk');
  const [payrollSection, setPayrollSection] = useState<'roster' | 'structures'>('roster');
  const [ledgerSection, setLedgerSection] = useState<'vouchers' | 'coa' | 'funds_budgets'>(
    'vouchers'
  );
  const [reportSection, setReportSection] = useState<
    'trial_balance' | 'income_expense' | 'aging' | 'audit'
  >('trial_balance');

  // Hooks
  const {
    kpis,
    funds: metricFunds,
    loading: loadingMetrics,
    refreshMetrics,
  } = useFinanceMetrics();

  const {
    invoices,
    receipts,
    feeHeads,
    feeStructures,
    waivers,
    loading: loadingBilling,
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
  } = useStudentBilling();

  const {
    payrollRuns,
    payslips,
    advances,
    payHeads,
    salaryStructures,
    loading: loadingPayroll,
    refreshPayroll,
    processPayrollMonth,
    requestAdvance,
    disburseAdvance,
    createPayHead,
    deletePayHead,
    createSalaryStructure,
    deleteSalaryStructure,
  } = useStaffPayroll();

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
  } = useGeneralLedger();

  const {
    activeReceipt,
    printModalOpen,
    printFormat,
    setPrintFormat,
    openPrintModal,
    closePrintModal,
    triggerPrint,
  } = useReceiptPrinter();

  // Context state for drawers & modals
  const [preselectedInvoice, setPreselectedInvoice] = useState<StudentInvoice | null>(null);
  const [ledgerStudent, setLedgerStudent] = useState<{ id: string; name: string } | null>(null);
  const [activePayslip, setActivePayslip] = useState<StaffPayslip | null>(null);
  const [feeConfigState, setFeeConfigState] = useState<{
    mode: 'head' | 'structure';
    editHead?: FeeHead | null;
    editStructure?: FeeStructure | null;
    nonce: number;
  }>({ mode: 'structure', nonce: 0 });
  const [ledgerSetupMode, setLedgerSetupMode] = useState<
    'account' | 'fund' | 'fiscal_year' | 'budget'
  >('account');
  const [salaryConfigMode, setSalaryConfigMode] = useState<'pay_head' | 'salary_item'>(
    'salary_item'
  );

  // Reset modal/preselection cleanly on screen transitions
  useEffect(() => {
    setPreselectedInvoice(null);
  }, [activeScreen]);

  // Refs to avoid stale drawer callbacks
  const refs = useRef({
    closeDrawer,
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
    feeHeads,
    accounts,
    funds,
    fiscalYears,
    payHeads,
  });

  refs.current = {
    closeDrawer,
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
    feeHeads,
    accounts,
    funds,
    fiscalYears,
    payHeads,
  };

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
      () => ({
        title:
          feeConfigState.mode === 'head'
            ? t('feeHeads', 'Fee Head Setup')
            : t('configureFee', 'Configure Fee Schedule'),
        category: t('tabStudentBilling', 'Student Billing'),
        icon: InvoiceIcon,
        width: 540,
        content: (
          <FeeConfigDrawer
            key={`fee-config-${feeConfigState.mode}-${feeConfigState.editHead?.id || ''}-${
              feeConfigState.editStructure?.id || ''
            }-${feeConfigState.nonce}`}
            mode={feeConfigState.mode}
            initialHead={feeConfigState.editHead}
            initialStructure={feeConfigState.editStructure}
            feeHeads={refs.current.feeHeads}
            accounts={refs.current.accounts}
            onClose={() => refs.current.closeDrawer()}
            onSaveFeeHead={async (payload, editId) => {
              if (editId) return refs.current.updateFeeHead(editId, payload);
              return refs.current.createFeeHead(payload);
            }}
            onSaveFeeStructure={async (payload, editId) => {
              if (editId) return refs.current.updateFeeStructure(editId, payload);
              return refs.current.createFeeStructure(payload);
            }}
          />
        ),
      }),
      [feeConfigState, t]
    ),
    [feeConfigState, feeHeads.length, accounts.length]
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
      () => ({
        title:
          ledgerSetupMode === 'account'
            ? t('newAccount', 'New GL Account')
            : ledgerSetupMode === 'fund'
            ? t('newFund', 'New Fund')
            : ledgerSetupMode === 'fiscal_year'
            ? t('newFiscalYear', 'New Fiscal Year')
            : t('newBudget', 'Allocate Budget'),
        category: t('tabGeneralLedger', 'General Ledger'),
        icon: ScaleIcon,
        width: 540,
        content: (
          <LedgerSetupDrawer
            key={`ledger-setup-${ledgerSetupMode}-${refs.current.accounts.length}-${refs.current.fiscalYears.length}`}
            mode={ledgerSetupMode}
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
      }),
      [ledgerSetupMode, t, refreshMetrics]
    ),
    [ledgerSetupMode, accounts.length, funds.length, fiscalYears.length]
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
      () => ({
        title:
          salaryConfigMode === 'pay_head'
            ? t('payHeads', 'Pay Head')
            : t('configureSalary', 'Configure Salary Item'),
        category: t('tabStaffPayroll', 'Staff Payroll'),
        icon: CalculatorIcon,
        width: 520,
        content: (
          <SalaryConfigDrawer
            key={`salary-config-${salaryConfigMode}-${refs.current.payHeads.length}`}
            mode={salaryConfigMode}
            payHeads={refs.current.payHeads}
            accounts={refs.current.accounts}
            onClose={() => refs.current.closeDrawer()}
            onCreatePayHead={(p) => refs.current.createPayHead(p)}
            onCreateSalaryItem={(p) => refs.current.createSalaryStructure(p)}
          />
        ),
      }),
      [salaryConfigMode, t]
    ),
    [salaryConfigMode, payHeads.length, accounts.length]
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
    setFeeConfigState({
      mode,
      editHead: mode === 'head' ? (editItem as FeeHead) || null : null,
      editStructure: mode === 'structure' ? (editItem as FeeStructure) || null : null,
      nonce: Date.now(),
    });
    openDrawer('finance-fee-config');
  };

  const handleOpenLedgerSetup = (mode: 'account' | 'fund' | 'fiscal_year' | 'budget') => {
    setLedgerSetupMode(mode);
    openDrawer('finance-ledger-setup');
  };

  const handleOpenSalaryConfig = (mode: 'pay_head' | 'salary_item') => {
    setSalaryConfigMode(mode);
    openDrawer('finance-salary-config');
  };

  const screenMeta = useMemo(() => {
    switch (activeScreen) {
      case 'student_billing':
        return {
          title: t('tabStudentBilling', 'Student Billing & Fees'),
          subtitle: 'POS Cash Counter, Automated Invoices, Verified Money Receipts & Fee Schedules',
          Icon: InvoiceIcon,
          primaryLabel: t('collectFee', 'POS Cash Desk'),
          onPrimary: () => setBillingSection('pos'),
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
          onPrimary: () => {
            setBillingSection('pos');
            navigate('/finance/student-billing');
          },
        };
    }
  }, [activeScreen, t, openDrawer, navigate]);

  const HeaderIcon = screenMeta.Icon;

  return (
    <ErrorBoundary>
      <PageContainer maxWidth="full" className="space-y-5">
        {/* Clean Contextual Screen Header (Dedicated per Sidebar Route — Zero Duplicate Tabs) */}
        <div className="rounded-3xl theme-bg-surface border-0 shadow-xs p-5 flex flex-col @[720px]:flex-row @[720px]:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold theme-text-primary truncate">{screenMeta.title}</h1>
              <p className="text-xs theme-text-secondary truncate mt-0.5">{screenMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <CustomButton
              size="sm"
              variant="sub"
              icon={RefreshIcon}
              loading={loadingMetrics || loadingBilling || loadingPayroll || loadingLedger}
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
        </div>

        {/* Route 1: Overview Dashboard (/finance) */}
        {activeScreen === 'overview' && (
          <div className="space-y-5">
            <FinanceKpiStats kpis={safeKpis} loading={loadingMetrics} />
            <QuickActionToolbar
              onOpenQuickPos={() => {
                setBillingSection('pos');
                navigate('/finance/student-billing');
              }}
              onOpenBatchBilling={() => openDrawer('finance-batch-billing')}
              onOpenCreateVoucher={() => openDrawer('finance-create-voucher')}
              onOpenProcessPayroll={() => openDrawer('finance-run-payroll')}
              onOpenGrantWaiver={() => openDrawer('finance-grant-waiver')}
              onOpenSalaryAdvance={() => openDrawer('finance-salary-advance')}
            />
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

        {/* Route 2: Student Billing & Fees (/finance/student-billing) */}
        {activeScreen === 'student_billing' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={billingSection}
              onChange={(val: string) => setBillingSection(val as any)}
              tabs={[
                { id: 'desk', label: t('invoices', 'Invoices & Receipts'), icon: InvoiceIcon },
                { id: 'pos', label: t('quickPosCashier', 'Quick POS Desk'), icon: BanknotesIcon },
                { id: 'setup', label: t('feeSetup', 'Fee Setup'), icon: ScaleIcon },
              ]}
            />

            {billingSection === 'pos' && (
              <QuickPosCashDesk
                invoices={invoices}
                preselectedInvoice={preselectedInvoice}
                onCollectPayment={async (payload) => {
                  const rec = await collectPayment(payload);
                  await refreshMetrics();
                  setPreselectedInvoice(null);
                  return rec;
                }}
                onOpenReceiptPrint={(rec) => openPrintModal(rec, 'A4')}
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
                onOpenCollect={(inv) => {
                  setPreselectedInvoice(inv);
                  setBillingSection('pos');
                }}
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
                onOpenCreateFeeHead={(item) => handleOpenFeeConfig('head', item)}
                onOpenCreateFeeStructure={(item) => handleOpenFeeConfig('structure', item)}
                onDeleteFeeHead={deleteFeeHead}
                onDeleteFeeStructure={deleteFeeStructure}
              />
            )}
          </div>
        )}

        {/* Route 3: Staff Payroll (/finance/staff-payroll) */}
        {activeScreen === 'staff_payroll' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={payrollSection}
              onChange={(val: string) => setPayrollSection(val as any)}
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
                onOpenCreatePayHead={() => handleOpenSalaryConfig('pay_head')}
                onOpenCreateSalaryItem={() => handleOpenSalaryConfig('salary_item')}
                onDeletePayHead={deletePayHead}
                onDeleteSalaryItem={deleteSalaryStructure}
              />
            )}
          </div>
        )}

        {/* Route 4: General Ledger (/finance/general-ledger) */}
        {activeScreen === 'general_ledger' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={ledgerSection}
              onChange={(val: string) => setLedgerSection(val as any)}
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
                onOpenCreateAccount={() => handleOpenLedgerSetup('account')}
              />
            )}

            {ledgerSection === 'funds_budgets' && (
              <FundsAndBudgetsDesk
                funds={funds}
                fiscalYears={fiscalYears}
                budgets={budgets}
                loading={loadingLedger}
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

        {/* Route 5: Reports & Statements (/finance/reports) */}
        {activeScreen === 'reports' && (
          <div className="space-y-5">
            <TabSwitcher
              activeTab={reportSection}
              onChange={(val: string) => setReportSection(val as any)}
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
