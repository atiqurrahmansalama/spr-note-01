import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { financeApi } from '@/api/financeApi';
import { ShieldCheckIcon, SpinnerIcon, AlertTriangleIcon } from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';

export const PublicVerifyReceiptView: React.FC = () => {
  const { receiptNumber } = useParams<{ receiptNumber: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { t, formatNumber } = useFinanceTranslation();

  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!receiptNumber) return;
    const verify = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await financeApi.verifyReceiptPublic(receiptNumber, token);
        setData(res);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Verification failed. Record not found.');
      } finally {
        setLoading(false);
      }
    };
    verify();
  }, [receiptNumber, token]);

  const isValid = Boolean(data?.is_valid);

  return (
    <div className="min-h-screen theme-bg-app flex flex-col items-center justify-center p-4 theme-text-primary">
      <div className="w-full max-w-md theme-bg-surface border-0 rounded-3xl shadow-xl overflow-hidden">
        <div
          className={`p-6 text-center ${
            loading
              ? 'theme-bg-accent-soft theme-accent'
              : isValid
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-600 text-white'
          }`}
        >
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center mx-auto mb-3">
            {loading ? (
              <SpinnerIcon className="w-6 h-6 animate-spin" />
            ) : isValid ? (
              <ShieldCheckIcon className="w-6 h-6" />
            ) : (
              <AlertTriangleIcon className="w-6 h-6" />
            )}
          </div>
          <h2 className="text-lg font-bold">
            {loading
              ? 'Verifying Receipt Authenticity...'
              : isValid
              ? t('verifiedAuthentic', 'Verified & Genuine')
              : t('unverifiedWarning', 'Record Not Found or Invalid')}
          </h2>
          <p className="text-xs opacity-80 mt-1">
            SPR Note Institutional Verification Portal
          </p>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {loading ? (
            <div className="py-8 text-center theme-text-secondary">
              Verifying cryptographic signature...
            </div>
          ) : error || !isValid ? (
            <div className="p-4 rounded-2xl theme-bg-rose-soft text-rose-600 dark:text-rose-400 text-center space-y-2">
              <p className="font-semibold">
                {error || data?.message || t('unverifiedWarning', 'Record Not Found or Invalid')}
              </p>
              <p className="text-[11px] theme-text-secondary">
                The receipt number or QR verification token could not be verified.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl theme-bg-app space-y-2">
                <div className="flex justify-between">
                  <span className="theme-text-secondary">{t('receiptNumber', 'Receipt #')}:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {data?.receipt_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="theme-text-secondary">Institution:</span>
                  <span className="font-semibold theme-text-primary">{data?.institution_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="theme-text-secondary">{t('student', 'Student')}:</span>
                  <span className="font-bold theme-text-primary">{data?.student_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="theme-text-secondary">ID:</span>
                  <span className="font-mono theme-text-primary">{data?.student_id}</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl theme-bg-emerald-soft flex items-center justify-between">
                <div>
                  <span className="text-[11px] theme-text-secondary block">
                    {t('paid', 'Verified Amount Paid')}
                  </span>
                  <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                    ৳ {formatNumber(Number(data?.amount_paid || 0))}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] theme-text-secondary block">
                    {t('voucherDate', 'Date')}
                  </span>
                  <span className="font-semibold theme-text-primary">{data?.payment_date}</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl theme-bg-app text-[10px] theme-text-secondary space-y-1">
                <div className="font-mono truncate">Hash: {data?.security_hash}</div>
                <div>
                  {t('paymentMethod', 'Method')}: {data?.payment_method}{' '}
                  {data?.transaction_ref ? `(${data.transaction_ref})` : ''}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 theme-bg-app text-center text-[11px] theme-text-secondary">
          SPR Note Enterprise Security Engine • #{receiptNumber}
        </div>
      </div>
    </div>
  );
};

export default PublicVerifyReceiptView;
