import React, { useCallback, useRef } from 'react';
import { InvoiceIcon, CalculatorIcon, ScaleIcon } from '@/components/ui/Icons';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useStudentBilling, useStaffPayroll, useGeneralLedger } from '../../hooks';
import { useFinanceTranslation } from '../../locales';
import { FeeSetupDesk } from '../student-billing/FeeSetupDesk';
import { FeeConfigDrawer } from '../student-billing/FeeConfigDrawer';
import { SalaryStructureDesk } from '../staff-payroll/SalaryStructureDesk';
import { SalaryConfigDrawer } from '../staff-payroll/SalaryConfigDrawer';
import { LedgerSetupDrawer } from '../general-ledger/LedgerSetupDrawer';
import { FinanceGeneralPoliciesPanel } from './FinanceGeneralPoliciesPanel';
import { AccountsCategoriesSettingsDesk } from './AccountsCategoriesSettingsDesk';

export interface FinanceSettingsPanelProps {
  section: 'general-policies' | 'accounts-categories' | 'fee-setup' | 'payroll-setup';
}

/**
 * Institution Settings Integration Panel for Finance Configurations.
 * Hosts Currency & POS Policies, Income/Expense Categories & Funds, Fee Heads & Class Schedules,
 * and Staff Salary Pay Heads & Compensation Rules.
 */
export const FinanceSettingsPanel: React.FC<FinanceSettingsPanelProps> = ({ section }) => {
  const { t } = useFinanceTranslation();
  const { openDrawer, closeDrawer } = useRightSidebar() as any;

  const {
    feeHeads,
    feeStructures,
    loading: loadingBilling,
    refreshBilling,
    createFeeHead,
    updateFeeHead,
    deleteFeeHead,
    createFeeStructure,
    updateFeeStructure,
    deleteFeeStructure,
  } = useStudentBilling({ enabled: section === 'fee-setup' });

  const {
    payHeads,
    salaryStructures,
    loading: loadingPayroll,
    refreshPayroll,
    createPayHead,
    deletePayHead,
    createSalaryStructure,
    deleteSalaryStructure,
  } = useStaffPayroll({ enabled: section === 'payroll-setup' });

  const {
    accounts,
    funds,
    fiscalYears,
    budgets,
    loading: loadingLedger,
    refreshLedger,
    createAccount,
    createFund,
    createFiscalYear,
    updateFiscalYear,
    createBudget,
    deleteBudget,
  } = useGeneralLedger({ enabled: true });

  const refs = useRef({
    closeDrawer,
    feeHeads,
    feeStructures,
    payHeads,
    accounts,
    funds,
    fiscalYears,
    createFeeHead,
    updateFeeHead,
    createFeeStructure,
    updateFeeStructure,
    createPayHead,
    createSalaryStructure,
    createAccount,
    createFund,
    createFiscalYear,
    createBudget,
  });

  refs.current = {
    closeDrawer,
    feeHeads,
    feeStructures,
    payHeads,
    accounts,
    funds,
    fiscalYears,
    createFeeHead,
    updateFeeHead,
    createFeeStructure,
    updateFeeStructure,
    createPayHead,
    createSalaryStructure,
    createAccount,
    createFund,
    createFiscalYear,
    createBudget,
  };

  useDrawerRegistration(
    'settings-finance-fee-config',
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
          category: t('financePoliciesGroup', 'Finance & Fee Policies'),
          icon: InvoiceIcon,
          width: 540,
          content: (
            <FeeConfigDrawer
              key={`settings-fee-config-${mode}-${editId || 'new'}`}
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
    'settings-finance-salary-config',
    useCallback(
      (params: URLSearchParams) => {
        const mode = params?.get?.('mode') === 'pay_head' ? 'pay_head' : 'salary_item';
        return {
          title:
            mode === 'pay_head'
              ? t('payHeads', 'Pay Head')
              : t('configureSalary', 'Configure Salary Item'),
          category: t('financePoliciesGroup', 'Finance & Fee Policies'),
          icon: CalculatorIcon,
          width: 520,
          content: (
            <SalaryConfigDrawer
              key={`settings-salary-config-${mode}-${refs.current.payHeads.length}`}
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

  useDrawerRegistration(
    'settings-finance-ledger-setup',
    useCallback(
      (params: URLSearchParams) => {
        const rawMode = params?.get?.('mode') || 'account';
        const mode: 'account' | 'fund' | 'fiscal_year' | 'budget' =
          rawMode === 'fund' || rawMode === 'fiscal_year' || rawMode === 'budget'
            ? rawMode
            : 'account';
        const titles: Record<typeof mode, string> = {
          account: t('newAccount', 'New Income / Expense Account'),
          fund: t('newFund', 'New Institutional Fund'),
          fiscal_year: t('newFiscalYear', 'New Fiscal Year'),
          budget: t('newBudget', 'Allocate Department Budget'),
        };
        return {
          title: titles[mode],
          category: t('financePoliciesGroup', 'Finance & Accounting Policies'),
          icon: ScaleIcon,
          width: 520,
          content: (
            <LedgerSetupDrawer
              key={`settings-ledger-setup-${mode}`}
              mode={mode}
              accounts={refs.current.accounts}
              funds={refs.current.funds}
              fiscalYears={refs.current.fiscalYears}
              onClose={() => refs.current.closeDrawer()}
              onCreateAccount={(p) => refs.current.createAccount(p)}
              onCreateFund={(p) => refs.current.createFund(p)}
              onCreateFiscalYear={(p) => refs.current.createFiscalYear(p)}
              onCreateBudget={(p) => refs.current.createBudget(p)}
            />
          ),
        };
      },
      [t]
    ),
    [accounts.length, funds.length, fiscalYears.length]
  );

  if (section === 'general-policies') {
    return <FinanceGeneralPoliciesPanel accounts={accounts} funds={funds} />;
  }

  if (section === 'accounts-categories') {
    return (
      <AccountsCategoriesSettingsDesk
        accounts={accounts}
        funds={funds}
        fiscalYears={fiscalYears}
        budgets={budgets}
        loading={loadingLedger}
        onRefresh={() => refreshLedger()}
        onOpenCreateAccount={() => openDrawer('settings-finance-ledger-setup', { mode: 'account' })}
        onOpenCreateFund={() => openDrawer('settings-finance-ledger-setup', { mode: 'fund' })}
        onOpenCreateFiscalYear={() =>
          openDrawer('settings-finance-ledger-setup', { mode: 'fiscal_year' })
        }
        onOpenCreateBudget={() => openDrawer('settings-finance-ledger-setup', { mode: 'budget' })}
        onToggleFiscalYearLock={(fy) => updateFiscalYear(fy.id, { is_closed: !fy.is_closed })}
        onDeleteBudget={deleteBudget}
      />
    );
  }

  if (section === 'payroll-setup') {
    return (
      <SalaryStructureDesk
        payHeads={payHeads}
        salaryStructures={salaryStructures}
        loading={loadingPayroll}
        onRefresh={() => refreshPayroll()}
        onOpenCreatePayHead={() =>
          openDrawer('settings-finance-salary-config', { mode: 'pay_head' })
        }
        onOpenCreateSalaryItem={() =>
          openDrawer('settings-finance-salary-config', { mode: 'salary_item' })
        }
        onDeletePayHead={deletePayHead}
        onDeleteSalaryItem={deleteSalaryStructure}
      />
    );
  }

  return (
    <FeeSetupDesk
      feeHeads={feeHeads}
      feeStructures={feeStructures}
      loading={loadingBilling}
      onRefresh={() => refreshBilling()}
      onOpenCreateFeeHead={(item) =>
        openDrawer('settings-finance-fee-config', { mode: 'head', id: item?.id || '' })
      }
      onOpenCreateFeeStructure={(item) =>
        openDrawer('settings-finance-fee-config', { mode: 'structure', id: item?.id || '' })
      }
      onDeleteFeeHead={deleteFeeHead}
      onDeleteFeeStructure={deleteFeeStructure}
    />
  );
};

export default FinanceSettingsPanel;
