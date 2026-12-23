import React, { useEffect, useMemo, useState, useCallback } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import {
  BanknotesIcon,
  CheckIcon,
  RefreshIcon,
  ShieldCheckIcon,
} from '@/components/ui/Icons';
import { fetchWithAuth } from '@/utils/authService';
import { useStudentAdmissionTranslation } from '../../locales';
import type { AdmissionFeePlanItem, FullAdmissionFormData } from '../types';

export interface Step4FeePlanProps {
  sharedData: FullAdmissionFormData;
  setSharedData: React.Dispatch<React.SetStateAction<FullAdmissionFormData>>;
  isPublicOnlineMode?: boolean;
}

interface RawFeeHead {
  id: string;
  code?: string;
  name: string;
  name_bn?: string;
  frequency?: string;
  default_amount?: number | string;
  is_active?: boolean;
}

interface RawFeeStructure {
  id: string;
  student_class?: string | number | null;
  fee_head: string;
  amount: number | string;
  is_active?: boolean;
}

function parseApiList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object' && Array.isArray((res as any).results)) {
    return (res as any).results as T[];
  }
  return [];
}

function formatBDT(value: number): string {
  const num = Number.isFinite(value) ? Math.max(0, value) : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(num);
}

export default function Step4FeePlan({
  sharedData,
  setSharedData,
  isPublicOnlineMode = false,
}: Step4FeePlanProps) {
  const { t, language, formatNumber } = useStudentAdmissionTranslation();
  const [feeHeads, setFeeHeads] = useState<RawFeeHead[]>([]);
  const [feeStructures, setFeeStructures] = useState<RawFeeStructure[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const buildStandardItems = useCallback(
    (heads: RawFeeHead[], structures: RawFeeStructure[]): AdmissionFeePlanItem[] => {
      const selectedClassId = String(sharedData.student_class || '');
      const activeHeads = heads.filter((h) => h.is_active !== false);

      return activeHeads.map((head) => {
        const classMatch = structures.find(
          (s) =>
            s.is_active !== false &&
            String(s.fee_head) === String(head.id) &&
            selectedClassId &&
            String(s.student_class || '') === selectedClassId
        );
        const globalMatch = structures.find(
          (s) =>
            s.is_active !== false &&
            String(s.fee_head) === String(head.id) &&
            !s.student_class
        );
        const standardAmt = Number(
          classMatch?.amount ?? globalMatch?.amount ?? head.default_amount ?? 0
        );
        const isMonthly = !head.frequency || head.frequency === 'MONTHLY';
        return {
          fee_head: head.id,
          fee_head_name: head.name,
          fee_head_name_bn: head.name_bn || '',
          fee_head_code: head.code || '',
          frequency: head.frequency || 'MONTHLY',
          standard_amount: standardAmt,
          agreed_amount: standardAmt,
          discount_amount: 0,
          is_enabled: isMonthly || Boolean(classMatch),
          remarks: '',
        };
      });
    },
    [sharedData.student_class]
  );

  const loadFeeCatalog = useCallback(async () => {
    if (isPublicOnlineMode) return;
    setLoading(true);
    try {
      const [headsRes, structsRes] = await Promise.all([
        fetchWithAuth('/api/v1/finance/fee-heads/?is_active=true').then((r) =>
          r.ok ? r.json() : []
        ),
        fetchWithAuth('/api/v1/finance/fee-structures/?is_active=true').then((r) =>
          r.ok ? r.json() : []
        ),
      ]);
      const headsList = parseApiList<RawFeeHead>(headsRes);
      const structsList = parseApiList<RawFeeStructure>(structsRes);
      setFeeHeads(headsList);
      setFeeStructures(structsList);

      // Hydrate defaults only if no user fee plan items exist yet
      setSharedData((prev) => {
        if (Array.isArray(prev.fee_plan_items) && prev.fee_plan_items.length > 0) {
          return prev;
        }
        return {
          ...prev,
          fee_plan_items: buildStandardItems(headsList, structsList),
        };
      });
    } catch {
      // Fail gracefully when finance endpoints are unavailable or restricted
    } finally {
      setLoading(false);
    }
  }, [isPublicOnlineMode, buildStandardItems, setSharedData]);

  useEffect(() => {
    loadFeeCatalog();
  }, [loadFeeCatalog]);

  const items: AdmissionFeePlanItem[] = useMemo(
    () => (Array.isArray(sharedData.fee_plan_items) ? sharedData.fee_plan_items : []),
    [sharedData.fee_plan_items]
  );

  const handleToggleItem = (feeHeadId: string) => {
    setSharedData((prev) => ({
      ...prev,
      fee_plan_items: (prev.fee_plan_items || []).map((item) =>
        String(item.fee_head) === String(feeHeadId)
          ? { ...item, is_enabled: !item.is_enabled }
          : item
      ),
    }));
  };

  const handleUpdateAmount = (
    feeHeadId: string,
    field: 'agreed_amount' | 'discount_amount',
    rawVal: string
  ) => {
    const clean = Number(String(rawVal ?? '').replace(/,/g, ''));
    const numeric = Number.isFinite(clean) ? Math.max(0, clean) : 0;
    setSharedData((prev) => ({
      ...prev,
      fee_plan_items: (prev.fee_plan_items || []).map((item) => {
        if (String(item.fee_head) !== String(feeHeadId)) return item;
        if (field === 'discount_amount') {
          return { ...item, discount_amount: Math.min(numeric, Number(item.agreed_amount || 0)) };
        }
        return {
          ...item,
          agreed_amount: numeric,
          discount_amount: Math.min(Number(item.discount_amount || 0), numeric),
        };
      }),
    }));
  };

  const handleResetToStandard = () => {
    setSharedData((prev) => ({
      ...prev,
      fee_plan_items: buildStandardItems(feeHeads, feeStructures),
    }));
  };

  const summary = useMemo(() => {
    let standardTotal = 0;
    let agreedTotal = 0;
    let discountTotal = 0;
    let enabledCount = 0;

    items.forEach((item) => {
      if (!item.is_enabled) return;
      enabledCount += 1;
      standardTotal += Number(item.standard_amount || 0);
      agreedTotal += Number(item.agreed_amount || 0);
      discountTotal += Number(item.discount_amount || 0);
    });

    const netMonthly = Math.max(0, agreedTotal - discountTotal);
    return {
      standardTotal,
      agreedTotal,
      discountTotal,
      netMonthly,
      annualEstimate: netMonthly * 12,
      enabledCount,
    };
  }, [items]);

  if (isPublicOnlineMode) {
    return (
      <div className="theme-bg-surface rounded-3xl p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm @[560px]:text-base font-bold theme-text-primary">
              {t('step4Fee.publicTitle', 'Monthly Fee Plan & Billing')}
            </h3>
            <p className="text-xs theme-text-secondary">
              {t(
                'step4Fee.publicHint',
                'Fee agreements, applicable scholarships, and monthly billing heads will be finalized by the Accounts Office upon application review.'
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="@container space-y-5">
      {/* Header & Summary Card */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <BanknotesIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm @[560px]:text-base font-bold theme-text-primary truncate">
                {t('step4Fee.title', 'Monthly Fee Plan & Head Agreement')}
              </h3>
              <p className="text-xs theme-text-secondary">
                {t(
                  'step4Fee.subtitle',
                  'Toggle applicable fee heads and set committed monthly rates. Invoices will automatically use this plan.'
                )}
              </p>
            </div>
          </div>

          {feeHeads.length > 0 && (
            <CustomButton
              type="button"
              size="sm"
              variant="sub"
              icon={RefreshIcon}
              loading={loading}
              onClick={handleResetToStandard}
            >
              {t('step4Fee.resetStandard', 'Reset to Standard')}
            </CustomButton>
          )}
        </div>

        {/* Live Metric Strip */}
        <div className="grid grid-cols-2 @[640px]:grid-cols-4 gap-3">
          <div className="rounded-2xl theme-bg-app p-3.5 border-0">
            <span className="text-[11px] font-medium theme-text-secondary block">
              {t('step4Fee.standardTotal', 'Standard Total')}
            </span>
            <span className="text-base font-mono font-bold theme-text-primary mt-0.5 block">
              ৳ {formatBDT(summary.standardTotal)}
            </span>
          </div>
          <div className="rounded-2xl theme-bg-app p-3.5 border-0">
            <span className="text-[11px] font-medium theme-text-secondary block">
              {t('step4Fee.totalDiscount', 'Monthly Discount')}
            </span>
            <span className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
              - ৳ {formatBDT(summary.discountTotal)}
            </span>
          </div>
          <div className="rounded-2xl bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20 p-3.5 border-0">
            <span className="text-[11px] font-semibold theme-accent block">
              {t('step4Fee.netMonthly', 'Net Monthly Payable')}
            </span>
            <span className="text-base font-mono font-bold theme-accent mt-0.5 block">
              ৳ {formatBDT(summary.netMonthly)}
            </span>
          </div>
          <div className="rounded-2xl theme-bg-app p-3.5 border-0">
            <span className="text-[11px] font-medium theme-text-secondary block">
              {t('step4Fee.annualEstimate', 'Annual Estimate (12 Mo)')}
            </span>
            <span className="text-base font-mono font-bold theme-text-primary mt-0.5 block">
              ৳ {formatBDT(summary.annualEstimate)}
            </span>
          </div>
        </div>

        {/* Fee Heads List */}
        {loading && items.length === 0 ? (
          <div className="space-y-2.5 animate-pulse">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-16 rounded-2xl theme-bg-app" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={BanknotesIcon}
            title={t('step4Fee.emptyTitle', 'No Fee Heads Configured Yet')}
            description={t(
              'step4Fee.emptyDesc',
              'You can complete admission now and configure Fee Heads later inside Institution Settings > Finance.'
            )}
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const netItem = item.is_enabled
                ? Math.max(0, Number(item.agreed_amount || 0) - Number(item.discount_amount || 0))
                : 0;
              const displayLabel =
                language === 'bn' && item.fee_head_name_bn
                  ? item.fee_head_name_bn
                  : item.fee_head_name;

              return (
                <div
                  key={String(item.fee_head)}
                  className={`rounded-2xl p-4 border-0 transition-all ${
                    item.is_enabled
                      ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/18'
                      : 'theme-bg-app opacity-75'
                  }`}
                >
                  <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-3.5 items-center">
                    {/* Toggle + Label */}
                    <button
                      type="button"
                      onClick={() => handleToggleItem(String(item.fee_head))}
                      className="@[760px]:col-span-4 flex items-center gap-3 text-start cursor-pointer min-w-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-0 shadow-xs transition-colors ${
                          item.is_enabled
                            ? 'theme-bg-accent theme-accent-text'
                            : 'theme-bg-surface'
                        }`}
                      >
                        {item.is_enabled && <CheckIcon className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs @[560px]:text-sm font-bold theme-text-primary block truncate">
                          {displayLabel}
                        </span>
                        <span className="text-[11px] theme-text-secondary block">
                          {t('step4Fee.standardLabel', 'Standard')}: ৳{' '}
                          {formatBDT(Number(item.standard_amount || 0))} ·{' '}
                          {formatNumber(item.is_enabled ? 1 : 0) === '0'
                            ? t('step4Fee.excluded', 'Excluded')
                            : item.frequency || 'MONTHLY'}
                        </span>
                      </div>
                    </button>

                    {/* Agreed Monthly Amount */}
                    <div className="@[760px]:col-span-3">
                      <CustomInput
                        type="currency"
                        size="sm"
                        label={t('step4Fee.agreedMonthly', 'Agreed Amount')}
                        value={String(item.agreed_amount ?? 0)}
                        onChange={(val: string) =>
                          handleUpdateAmount(String(item.fee_head), 'agreed_amount', val)
                        }
                        disabled={!item.is_enabled}
                        placeholder="0"
                      />
                    </div>

                    {/* Discount Amount */}
                    <div className="@[760px]:col-span-3">
                      <CustomInput
                        type="currency"
                        size="sm"
                        label={t('step4Fee.discountAmount', 'Discount / Waiver')}
                        value={String(item.discount_amount ?? 0)}
                        onChange={(val: string) =>
                          handleUpdateAmount(String(item.fee_head), 'discount_amount', val)
                        }
                        disabled={!item.is_enabled}
                        placeholder="0"
                      />
                    </div>

                    {/* Net Monthly Line Total */}
                    <div className="@[760px]:col-span-2 text-start @[760px]:text-end">
                      <span className="text-[10px] font-medium theme-text-secondary block uppercase tracking-wide">
                        {t('step4Fee.netLine', 'Net / Month')}
                      </span>
                      <span
                        className={`text-sm font-mono font-bold block ${
                          item.is_enabled ? 'theme-accent' : 'theme-text-secondary'
                        }`}
                      >
                        ৳ {formatBDT(netItem)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Commitment Notes */}
        <CustomInput
          type="textarea"
          rows={2}
          label={t('step4Fee.notesLabel', 'Fee Agreement Remarks')}
          placeholder={t(
            'step4Fee.notesPlaceholder',
            'e.g. Sibling concession approved by Principal, effective from admission month...'
          )}
          value={sharedData.fee_plan_notes || ''}
          onChange={(val: string) =>
            setSharedData((prev) => ({
              ...prev,
              fee_plan_notes: String(val ?? ''),
            }))
          }
        />
      </div>
    </div>
  );
}
