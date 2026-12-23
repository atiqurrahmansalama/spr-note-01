import React, { useState, useMemo } from 'react';
import FilterBox from '@/components/ui/FilterBox';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import {
  ScaleIcon,
  ChevronIcon,
  PlusIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import { useFinanceCurrency } from '../../hooks/useFinanceCurrency';
import { FinanceSkeleton } from '../FinanceSkeleton';
import type { ChartOfAccount, AccountCategory } from '../../types';

interface ChartOfAccountsTreeProps {
  accounts: ChartOfAccount[];
  loading?: boolean;
  onRefresh?: () => void;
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
  onRefresh,
  onSelectAccount,
  onOpenCreateAccount,
}) => {
  const { t } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();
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
    { id: 'ALL', label: t('allCategories', 'All Categories') },
    { id: 'ASSET', label: `1000 ${t('assets', 'Assets')}` },
    { id: 'LIABILITY', label: `2000 ${t('liabilities', 'Liabilities')}` },
    { id: 'EQUITY', label: `3000 ${t('equity', 'Equity & Funds')}` },
    { id: 'REVENUE', label: `4000 ${t('revenue', 'Revenue')}` },
    { id: 'EXPENSE', label: `5000 ${t('expense', 'Expenses')}` },
  ];

  const categoryOptions = useMemo(
    () => categories.map((cat) => ({ value: cat.id, label: cat.label })),
    [categories]
  );

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchesCat = selectedCategory === 'ALL' || acc.category === selectedCategory;
      const matchesSearch =
        !q ||
        (acc.code || '').toLowerCase().includes(q) ||
        (acc.name_en || '').toLowerCase().includes(q) ||
        (acc.name_bn || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [accounts, selectedCategory, searchQuery]);

  return (
    <div className="@container space-y-4">
      <FilterBox
        collapsible
        defaultExpanded={false}
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3 items-end">
            <CustomInput
              label={t('searchLabel', 'Search')}
              icon={SearchIcon}
              value={searchQuery}
              onChange={(val: string) => setSearchQuery(String(val ?? ''))}
              placeholder={t('searchAccountPlaceholder', 'Search account code or name...')}
              size="sm"
              clearable
            />
            <CustomSelect
              label={t('voucherType', 'Category')}
              value={selectedCategory}
              onChange={(val: string) =>
                setSelectedCategory((val as AccountCategory | 'ALL') || 'ALL')
              }
              options={categoryOptions}
              size="sm"
            />
          </div>
        }
        hasActiveFilters={Boolean(selectedCategory !== 'ALL' || searchQuery)}
        onResetFilters={() => {
          setSelectedCategory('ALL');
          setSearchQuery('');
        }}
        onRefresh={onRefresh}
        isRefreshing={loading}
        footerActions={
          onOpenCreateAccount ? (
            <CustomButton
              size="sm"
              variant="primary"
              icon={PlusIcon}
              onClick={onOpenCreateAccount}
            >
              {t('newAccount', 'New GL Account')}
            </CustomButton>
          ) : null
        }
      />

      {loading ? (
        <FinanceSkeleton compact />
      ) : filteredAccounts.length === 0 ? (
        <EmptyState
          icon={ScaleIcon}
          title={t('noRecordsFound', 'No accounts found')}
          description={t(
            'coaEmptyDesc',
            'Try clearing the category or search filter, or add a new ledger account.'
          )}
        />
      ) : (
        <div className="rounded-3xl border-0 theme-bg-surface shadow-xs p-4 space-y-2 max-h-[580px] overflow-y-auto">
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
                    {formatMoney(acc.current_balance || 0)}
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
