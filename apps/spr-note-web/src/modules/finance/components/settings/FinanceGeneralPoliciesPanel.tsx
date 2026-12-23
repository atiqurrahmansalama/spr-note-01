import React, { useState, useEffect, useMemo } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { BanknotesIcon, CheckCircleIcon, RefreshIcon, ShieldCheckIcon } from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import {
  CURRENCY_PRESETS,
  financePoliciesStore,
  type FinancePolicyConfig,
} from '@/stores/financePoliciesStore';
import { useFinanceTranslation } from '../../locales';
import type { ChartOfAccount, InstitutionalFund, PaymentMethod } from '../../types';

interface FinanceGeneralPoliciesPanelProps {
  accounts?: ChartOfAccount[];
  funds?: InstitutionalFund[];
}

export const FinanceGeneralPoliciesPanel: React.FC<FinanceGeneralPoliciesPanelProps> = ({
  accounts = [],
  funds = [],
}) => {
  const { t } = useFinanceTranslation();
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;

  const [policy, setPolicy] = useState<FinancePolicyConfig>(() =>
    financePoliciesStore.getPolicies(activeTenantId)
  );

  useEffect(() => {
    setPolicy(financePoliciesStore.getPolicies(activeTenantId));
  }, [activeTenantId]);

  const currencyPresetOptions = useMemo(
    () => CURRENCY_PRESETS.map((p) => ({ value: p.code, label: p.label })),
    []
  );

  const revenueAccountOptions = useMemo(
    () => [
      { value: '', label: t('autoSelectAccount', 'Auto-select Primary Income Account') },
      ...accounts
        .filter((a) => !a.is_group && a.category === 'REVENUE')
        .map((a) => ({ value: a.id, label: a.name_en })),
    ],
    [accounts, t]
  );

  const treasuryAccountOptions = useMemo(
    () => [
      { value: '', label: t('autoSelectTreasury', 'Auto-select Primary Cash Account') },
      ...accounts
        .filter((a) => !a.is_group && a.category === 'ASSET')
        .map((a) => ({ value: a.id, label: a.name_en })),
    ],
    [accounts, t]
  );

  const fundOptions = useMemo(
    () => [
      { value: '', label: t('generalFund', 'General Institutional Fund') },
      ...funds.map((f) => ({ value: f.id, label: f.name })),
    ],
    [funds, t]
  );

  const methodOptions: Array<{ value: PaymentMethod; label: string }> = [
    { value: 'CASH', label: t('methodCash', 'Cash') },
    { value: 'BANK', label: t('methodBank', 'Bank Transfer') },
    { value: 'BKASH', label: t('methodBkash', 'bKash') },
    { value: 'NAGAD', label: t('methodNagad', 'Nagad') },
    { value: 'ROCKET', label: t('methodRocket', 'Rocket') },
    { value: 'CARD', label: t('methodCard', 'Card') },
  ];

  const handleCurrencyChange = (code: string) => {
    const preset = CURRENCY_PRESETS.find((p) => p.code === code);
    if (!preset) return;
    setPolicy((prev) => ({
      ...prev,
      currency_code: preset.code,
      currency_symbol: preset.symbol,
      currency_word_unit: preset.wordUnitEn,
      currency_word_subunit: preset.wordSubunitEn,
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    financePoliciesStore.savePolicies(activeTenantId, policy);
    showToast(t('savedSuccess', 'Finance policies updated successfully'), 'success');
  };

  const handleReset = () => {
    const reset = financePoliciesStore.resetPolicies(activeTenantId);
    setPolicy(reset);
    showToast(t('policiesResetSuccess', 'Default finance policies restored'), 'info');
  };

  return (
    <form onSubmit={handleSave} className="@container space-y-6">
      {/* Section 1: Currency & Amount Formatting */}
      <div className="p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <BanknotesIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold theme-text-primary">
                {t('currencyAndAmountRules', 'Default Currency & Amount Formatting')}
              </h3>
              <p className="text-xs theme-text-secondary">
                {t(
                  'currencyAndAmountDesc',
                  'Configure institutional money symbol, currency code, and automatic amount-in-words rendering.'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4">
          <CustomSelect
            label={t('currencyPresetLabel', 'Institution Currency')}
            value={policy.currency_code}
            onChange={(v: string) => handleCurrencyChange(v || 'BDT')}
            options={currencyPresetOptions}
          />
          <CustomInput
            label={t('currencySymbolLabel', 'Currency Symbol')}
            value={policy.currency_symbol}
            onChange={(v: string) => setPolicy((p) => ({ ...p, currency_symbol: String(v ?? '') }))}
            placeholder="৳"
          />
          <CustomInput
            label={t('currencyWordUnitLabel', 'Amount Word Unit')}
            value={policy.currency_word_unit}
            onChange={(v: string) =>
              setPolicy((p) => ({ ...p, currency_word_unit: String(v ?? '') }))
            }
            placeholder="Taka"
          />
        </div>

        {/* Toggle Card: Auto Amount in Words */}
        <button
          type="button"
          onClick={() =>
            setPolicy((p) => ({ ...p, auto_amount_in_words: !p.auto_amount_in_words }))
          }
          className={`w-full p-4 rounded-2xl border-0 text-start flex items-center justify-between gap-4 transition-colors cursor-pointer ${
            policy.auto_amount_in_words
              ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
              : 'theme-bg-app hover:theme-bg-elevated'
          }`}
        >
          <div className="min-w-0">
            <span className="text-sm font-bold theme-text-primary block">
              {t('autoAmountInWordsTitle', 'Automatic Amount in Words on POS & Money Receipts')}
            </span>
            <span className="text-xs theme-text-secondary block mt-0.5">
              {t(
                'autoAmountInWordsDesc',
                'Automatically convert numeric payment amounts to written words in live POS previews and printed receipts.'
              )}
            </span>
          </div>
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              policy.auto_amount_in_words
                ? 'theme-bg-accent theme-accent-text shadow-xs'
                : 'theme-bg-surface theme-text-muted'
            }`}
          >
            {policy.auto_amount_in_words && <CheckCircleIcon className="w-4 h-4" />}
          </div>
        </button>
      </div>

      {/* Section 2: Quick POS & Money Receipt Defaults */}
      <div className="p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl theme-bg-emerald-soft text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold theme-text-primary">
              {t('posAndReceiptDefaults', 'Quick POS & Official Receipt Defaults')}
            </h3>
            <p className="text-xs theme-text-secondary">
              {t(
                'posAndReceiptDefaultsDesc',
                'Control default treasury deposit accounts, income categories, receipt prefixes, and print terms.'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4">
          <CustomInput
            label={t('receiptPrefixLabel', 'Receipt Prefix')}
            value={policy.receipt_prefix}
            onChange={(v: string) =>
              setPolicy((p) => ({ ...p, receipt_prefix: String(v ?? '').toUpperCase().slice(0, 8) }))
            }
            placeholder="REC"
          />
          <CustomInput
            label={t('trxPrefixLabel', 'Transaction Prefix')}
            value={policy.trx_prefix}
            onChange={(v: string) =>
              setPolicy((p) => ({ ...p, trx_prefix: String(v ?? '').toUpperCase().slice(0, 8) }))
            }
            placeholder="TRX"
          />
          <CustomSelect
            label={t('defaultPaymentMethodLabel', 'Default Payment Method')}
            value={policy.default_payment_method}
            onChange={(v: string) =>
              setPolicy((p) => ({ ...p, default_payment_method: (v as PaymentMethod) || 'CASH' }))
            }
            options={methodOptions}
          />
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4">
          <CustomSelect
            label={t('defaultIncomeCategoryLabel', 'Default Income Category')}
            value={policy.default_income_account_id}
            onChange={(v: string) =>
              setPolicy((p) => ({ ...p, default_income_account_id: v || '' }))
            }
            options={revenueAccountOptions}
            searchable
          />
          <CustomSelect
            label={t('defaultTreasuryAccountLabel', 'Default Cash or Bank Account')}
            value={policy.default_treasury_account_id}
            onChange={(v: string) =>
              setPolicy((p) => ({ ...p, default_treasury_account_id: v || '' }))
            }
            options={treasuryAccountOptions}
            searchable
          />
          <CustomSelect
            label={t('defaultFundLabel', 'Default Institutional Fund')}
            value={policy.default_fund_id}
            onChange={(v: string) => setPolicy((p) => ({ ...p, default_fund_id: v || '' }))}
            options={fundOptions}
          />
        </div>

        <CustomInput
          multiLanguage={true}
          label={t('receiptFooterNoteLabel', 'Official Receipt Footer Declaration')}
          value={policy.receipt_footer_note}
          onChange={(v: any) => {
            const text = typeof v === 'string' ? v : v?.en || v?.bn || v?.ar || v?.ur || '';
            setPolicy((p) => ({ ...p, receipt_footer_note: String(text) }));
          }}
          placeholder="Official Verified Receipt — Recorded in Institutional Digital Ledger"
        />

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <CustomButton type="button" variant="sub" size="sm" icon={RefreshIcon} onClick={handleReset}>
            {t('resetDefaultsBtn', 'Restore Defaults')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" size="sm" icon={CheckCircleIcon}>
            {t('saveFinancePoliciesBtn', 'Save Finance Policies')}
          </CustomButton>
        </div>
      </div>
    </form>
  );
};
