import type { PaymentMethod } from '@/modules/finance/types';

export interface CurrencyPreset {
  code: string;
  symbol: string;
  wordUnitEn: string;
  wordSubunitEn: string;
  wordUnitBn: string;
  label: string;
}

export const CURRENCY_PRESETS: CurrencyPreset[] = [
  {
    code: 'BDT',
    symbol: '৳',
    wordUnitEn: 'Taka',
    wordSubunitEn: 'Paisa',
    wordUnitBn: 'টাকা',
    label: 'Bangladeshi Taka (BDT — ৳)',
  },
  {
    code: 'USD',
    symbol: '$',
    wordUnitEn: 'Dollars',
    wordSubunitEn: 'Cents',
    wordUnitBn: 'ডলার',
    label: 'US Dollar (USD — $)',
  },
  {
    code: 'SAR',
    symbol: '﷼',
    wordUnitEn: 'Riyals',
    wordSubunitEn: 'Halala',
    wordUnitBn: 'রিয়াল',
    label: 'Saudi Riyal (SAR — ﷼)',
  },
  {
    code: 'INR',
    symbol: '₹',
    wordUnitEn: 'Rupees',
    wordSubunitEn: 'Paise',
    wordUnitBn: 'রুপি',
    label: 'Indian Rupee (INR — ₹)',
  },
  {
    code: 'PKR',
    symbol: 'Rs',
    wordUnitEn: 'Rupees',
    wordSubunitEn: 'Paisa',
    wordUnitBn: 'রুপি',
    label: 'Pakistani Rupee (PKR — Rs)',
  },
  {
    code: 'GBP',
    symbol: '£',
    wordUnitEn: 'Pounds',
    wordSubunitEn: 'Pence',
    wordUnitBn: 'পাউন্ড',
    label: 'British Pound (GBP — £)',
  },
  {
    code: 'EUR',
    symbol: '€',
    wordUnitEn: 'Euros',
    wordSubunitEn: 'Cents',
    wordUnitBn: 'ইউরো',
    label: 'Euro (EUR — €)',
  },
];

export interface FinancePolicyConfig {
  currency_code: string;
  currency_symbol: string;
  currency_word_unit: string;
  currency_word_subunit: string;
  auto_amount_in_words: boolean;
  receipt_prefix: string;
  trx_prefix: string;
  default_payment_method: PaymentMethod;
  default_treasury_account_id: string;
  default_income_account_id: string;
  default_fund_id: string;
  receipt_footer_note: string;
  updated_at?: string;
}

export const DEFAULT_FINANCE_POLICIES: FinancePolicyConfig = {
  currency_code: 'BDT',
  currency_symbol: '৳',
  currency_word_unit: 'Taka',
  currency_word_subunit: 'Paisa',
  auto_amount_in_words: true,
  receipt_prefix: 'REC',
  trx_prefix: 'TRX',
  default_payment_method: 'CASH',
  default_treasury_account_id: '',
  default_income_account_id: '',
  default_fund_id: '',
  receipt_footer_note: 'Genuine Verified Receipt — Recorded in Institutional Digital Ledger',
};

function resolveStorageKey(tenantId?: string | null): string {
  return `spr_finance_policies_${tenantId || 'default'}_v1`;
}

export const financePoliciesStore = {
  getPolicies(tenantId?: string | null): FinancePolicyConfig {
    try {
      const raw = localStorage.getItem(resolveStorageKey(tenantId));
      if (!raw) return { ...DEFAULT_FINANCE_POLICIES };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_FINANCE_POLICIES,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
      };
    } catch {
      return { ...DEFAULT_FINANCE_POLICIES };
    }
  },

  savePolicies(
    tenantId: string | null | undefined,
    patch: Partial<FinancePolicyConfig>
  ): FinancePolicyConfig {
    const next: FinancePolicyConfig = {
      ...this.getPolicies(tenantId),
      ...patch,
      updated_at: new Date().toISOString(),
    };
    try {
      localStorage.setItem(resolveStorageKey(tenantId), JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('spr_finance_policies_updated', { detail: next })
        );
      }
    } catch {
      // Ignore storage quota issues safely
    }
    return next;
  },

  resetPolicies(tenantId?: string | null): FinancePolicyConfig {
    const next = { ...DEFAULT_FINANCE_POLICIES, updated_at: new Date().toISOString() };
    try {
      localStorage.setItem(resolveStorageKey(tenantId), JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('spr_finance_policies_updated', { detail: next })
        );
      }
    } catch {
      // Ignore storage errors safely
    }
    return next;
  },
};
