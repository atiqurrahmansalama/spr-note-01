import React from 'react';
import { BuildingLibraryIcon } from '@/components/ui/Icons';
import EmptyState from '@/components/ui/EmptyState';
import { SkeletonBlock } from '@/components/ui/ModuleSkeletons';
import { useFinanceTranslation } from '../../locales';
import { useFinanceCurrency } from '../../hooks/useFinanceCurrency';
import type { InstitutionalFund } from '../../types';

interface FundBalanceMatrixProps {
  funds: InstitutionalFund[];
  loading?: boolean;
  onManageFunds?: () => void;
}

export const FundBalanceMatrix: React.FC<FundBalanceMatrixProps> = ({
  funds,
  loading = false,
}) => {
  const { t } = useFinanceTranslation();
  const { formatMoney } = useFinanceCurrency();

  return (
    <div className="@container p-5 rounded-3xl border-0 theme-bg-surface shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <BuildingLibraryIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary truncate">
              {t('fundAllocation', 'Institutional Funds & Capital')}
            </h3>
            <p className="text-xs theme-text-secondary truncate">
              {t('activeFundsLabel', 'Active Restricted Funds')}
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : funds.length === 0 ? (
        <EmptyState
          icon={BuildingLibraryIcon}
          title={t('noRecordsFound', 'No segregated funds registered')}
          description={t('fundAllocation', 'Add an institutional fund in General Ledger to track balances.')}
        />
      ) : (
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-4 gap-3">
          {funds.map((fund) => (
            <div
              key={fund.id}
              className="p-4 rounded-2xl border-0 theme-bg-app hover:theme-bg-elevated/40 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold theme-text-primary block truncate">
                    {fund.name}
                  </span>
                  <span className="text-[11px] theme-text-secondary block mt-0.5">
                    {fund.fund_type}
                  </span>
                </div>
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-lg theme-bg-surface theme-text-secondary shrink-0">
                  {fund.fund_code}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-base font-bold font-mono theme-text-primary">
                  {formatMoney(fund.current_balance, { decimals: 2 })}
                </span>
                {fund.fund_type !== 'GENERAL' && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-400">
                    {fund.fund_type}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
