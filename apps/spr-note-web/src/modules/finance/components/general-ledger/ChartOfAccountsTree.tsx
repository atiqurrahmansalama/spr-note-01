import React, { useState, useMemo } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import EmptyState from '@/components/ui/EmptyState';
import {
  ScaleIcon,
  ChevronIcon,
  PlusIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { ChartOfAccount, AccountCategory } from '../../types';

interface ChartOfAccountsTreeProps {
  accounts: ChartOfAccount[];
  loading?: boolean;
  onSelectAccount?: (account: ChartOfAccount) => void;
  onOpenCreateAccount?: () => void;
}

const CATEGORY_TONES: Record<AccountCategory, string> = {
  ASSET: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  LIABILITY: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  EQUITY: 'bg-purple-500/12 text-purple-600 dark:text-purple-400',
  REVENUE: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
  EXPENSE: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
};

export const ChartOfAccountsTree: React.FC<ChartOfAccountsTreeProps> = ({
  accounts,
  loading = false,
  onSelectAccount,
  onOpenCreateAccount,
}) => {
  const { t, formatNumber } = useFinanceTranslation();
  const [selectedCategory, setSelectedCategory] = useState<AccountCategory | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});

  const toggleNode = (code: string) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [code]: prev[code] === false,
    }));
  };

  const categories: Array<{ id: AccountCategory | 'ALL'; label: string }> = [
    { id: 'ALL', label: t('allStatuses', 'All Categories') },
    { id: 'ASSET', label: `1000 ${t('assets', 'Assets')}` },
    { id: 'LIABILITY', label: `2000 ${t('liabilities', 'Liabilities')}` },
    { id: 'EQUITY', label: `3000 ${t('equity', 'Equity & Funds')}` },
    { id: 'REVENUE', label: `4000 ${t('revenue', 'Revenue')}` },
    { id: 'EXPENSE', label: `5000 ${t('expense', 'Expenses')}` },
  ];

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return accounts.filter((acc) => {
      const catOk = selectedCategory === 'ALL' || acc.category === selectedCategory;
      const searchOk =
        !q ||
        acc.code.toLowerCase().includes(q) ||
        acc.name_en.toLowerCase().includes(q) ||
        (acc.name_bn || '').toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [accounts, selectedCategory, searchQuery]);

  return (
    <div className="@container rounded-3xl border-0 theme-bg-surface shadow-xs p-5 space-y-4">
      <div className="flex flex-col @[760px]:flex-row @[760px]:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl theme-bg-purple-soft text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
            <ScaleIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold theme-text-primary">
              {t('chartOfAccounts', 'Chart of Accounts (COA)')}
            </h3>
            <p className="text-xs theme-text-secondary">
              Hierarchical double-entry general ledger accounts
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CustomInput
            icon={SearchIcon}
            value={searchQuery}
            onChange={(val: string) => setSearchQuery(String(val ?? ''))}
            placeholder="Code or name..."
            className="w-44"
          />
          {onOpenCreateAccount && (
            <CustomButton
              size="sm"
              variant="primary"
              icon={PlusIcon}
              onClick={onOpenCreateAccount}
            >
              {t('newAccount', 'New GL Account')}
            </CustomButton>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {categories.map((cat) => {
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors border-0 cursor-pointer ${
                isActive
                  ? 'bg-[var(--accent-main)]/15 theme-accent font-semibold'
                  : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <FinanceSkeleton compact />
      ) : filteredAccounts.length === 0 ? (
        <EmptyState
          icon={ScaleIcon}
          title={t('noRecordsFound', 'No accounts found')}
          description="Try clearing the category filter or add a new ledger account."
        />
      ) : (
        <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
          {filteredAccounts.map((acc) => {
            const isGroup = acc.is_group;
            const isExpanded = expandedNodes[acc.code] !== false;
            return (
              <div
                key={acc.id}
                onClick={() => {
                  if (isGroup) toggleNode(acc.code);
                  onSelectAccount?.(acc);
                }}
                className={`p-3 rounded-2xl border-0 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isGroup
                    ? 'theme-bg-app font-semibold'
                    : 'theme-bg-app/60 hover:theme-bg-app pl-7'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isGroup && (
                    <ChevronIcon
                      className={`w-3.5 h-3.5 theme-text-secondary transition-transform ${
                        isExpanded ? 'rotate-90' : ''
                      }`}
                    />
                  )}
                  <span className="font-mono text-xs font-bold theme-accent shrink-0">
                    {acc.code}
                  </span>
                  <div className="min-w-0">
                    <span className="text-xs theme-text-primary block truncate">
                      {acc.name_en}
                    </span>
                    {acc.name_bn && (
                      <span className="text-[10px] theme-text-secondary block truncate">
                        {acc.name_bn}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      CATEGORY_TONES[acc.category] || 'theme-bg-surface theme-text-secondary'
                    }`}
                  >
                    {acc.category}
                  </span>
                  <span className="font-mono text-xs font-bold theme-text-primary min-w-[90px] text-right">
                    ৳ {formatNumber(Number(acc.current_balance || 0))}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
