import React, { useState } from 'react';
import TabSwitcher from '@/components/ui/TabSwitcher';
import { ScaleIcon, BuildingLibraryIcon } from '@/components/ui/Icons';
import { ChartOfAccountsTree } from '../general-ledger/ChartOfAccountsTree';
import { FundsAndBudgetsDesk } from '../general-ledger/FundsAndBudgetsDesk';
import { useFinanceTranslation } from '../../locales';
import type { ChartOfAccount, InstitutionalFund, FiscalYear, DepartmentBudget } from '../../types';

interface AccountsCategoriesSettingsDeskProps {
  accounts: ChartOfAccount[];
  funds: InstitutionalFund[];
  fiscalYears: FiscalYear[];
  budgets: DepartmentBudget[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenCreateAccount: () => void;
  onOpenCreateFund: () => void;
  onOpenCreateFiscalYear: () => void;
  onOpenCreateBudget: () => void;
  onToggleFiscalYearLock: (fy: FiscalYear) => Promise<unknown>;
  onDeleteBudget: (budgetId: string) => Promise<void>;
}

/**
 * Institution Settings panel for managing Income Categories (4000 Revenue),
 * Expense Categories (5000 Expense), Cash/Bank Treasury Accounts, Institutional Funds & Fiscal Years.
 */
export const AccountsCategoriesSettingsDesk: React.FC<AccountsCategoriesSettingsDeskProps> = ({
  accounts,
  funds,
  fiscalYears,
  budgets,
  loading = false,
  onRefresh,
  onOpenCreateAccount,
  onOpenCreateFund,
  onOpenCreateFiscalYear,
  onOpenCreateBudget,
  onToggleFiscalYearLock,
  onDeleteBudget,
}) => {
  const { t } = useFinanceTranslation();
  const [tab, setTab] = useState<'coa' | 'funds'>('coa');

  return (
    <div className="@container space-y-5">
      <TabSwitcher
        activeTab={tab}
        onChange={(v: string) => setTab(v === 'funds' ? 'funds' : 'coa')}
        tabs={[
          {
            id: 'coa',
            label: `${t('incomeExpenseCoaTab', 'Income & Expense Categories')} (${accounts.length})`,
            icon: ScaleIcon,
          },
          {
            id: 'funds',
            label: `${t('fundsAndFiscalTab', 'Institutional Funds & Fiscal Years')} (${funds.length})`,
            icon: BuildingLibraryIcon,
          },
        ]}
      />

      {tab === 'coa' ? (
        <ChartOfAccountsTree
          accounts={accounts}
          loading={loading}
          onRefresh={onRefresh}
          onOpenCreateAccount={onOpenCreateAccount}
        />
      ) : (
        <FundsAndBudgetsDesk
          funds={funds}
          fiscalYears={fiscalYears}
          budgets={budgets}
          loading={loading}
          onRefresh={onRefresh}
          onOpenCreateFund={onOpenCreateFund}
          onOpenCreateFiscalYear={onOpenCreateFiscalYear}
          onOpenCreateBudget={onOpenCreateBudget}
          onToggleFiscalYearLock={onToggleFiscalYearLock}
          onDeleteBudget={onDeleteBudget}
        />
      )}
    </div>
  );
};
