import React, { useEffect, useMemo, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import { SparklesIcon, CheckCircle2Icon } from '@/components/ui/Icons';
import TriggerMatrixTable from './TriggerMatrixTable';
import {
  batchUpdateTriggerRules,
  getTemplates,
  getTriggerRulesMatrix,
} from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useNotificationsAdminTranslation } from '../../locales';
import type { NotificationTemplate, NotificationTriggerRule } from '../../types';

export default function TriggerRulesTab() {
  const { showToast } = useToast();
  const { t, formatNumber } = useNotificationsAdminTranslation();
  const [matrix, setMatrix] = useState<NotificationTriggerRule[]>([]);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [matrixData, tplData] = await Promise.all([
        getTriggerRulesMatrix(),
        getTemplates(),
      ]);
      setMatrix(matrixData);
      setInitialSnapshot(JSON.stringify(matrixData));
      setTemplates(tplData);
    } catch {
      showToast(t('triggers.loadFailed', 'Failed to load trigger rules matrix'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const hasUnsavedChanges = useMemo(
    () => Boolean(initialSnapshot) && JSON.stringify(matrix) !== initialSnapshot,
    [matrix, initialSnapshot]
  );

  const activeCount = useMemo(
    () => matrix.filter((r) => r && r.is_enabled).length,
    [matrix]
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await batchUpdateTriggerRules(matrix);
      const nextMatrix = Array.isArray(res?.matrix) && res.matrix.length > 0 ? res.matrix : matrix;
      setMatrix(nextMatrix);
      setInitialSnapshot(JSON.stringify(nextMatrix));
      showToast(t('triggers.savedSuccess', 'Trigger rules matrix updated successfully'), 'success');
    } catch (err: any) {
      showToast(err.message || t('triggers.saveFailed', 'Failed to save trigger rules'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="@container space-y-5 animate-fade-in text-start">
      {/* Top Banner Guide */}
      <div className="p-5 @[640px]:p-6 theme-radius-card border-0 theme-bg-surface flex flex-col @[720px]:flex-row @[720px]:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
            <SparklesIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm @[580px]:text-base font-bold theme-text-primary">
                {t('triggers.bannerTitle', 'Live Automated Event Trigger Rules')}
              </h3>
              {!loading && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-app theme-text-secondary border-0">
                  {t('triggers.activeSummaryBadge', '{{active}} / {{total}} Active', {
                    active: formatNumber(activeCount),
                    total: formatNumber(matrix.length),
                  })}
                </span>
              )}
              {hasUnsavedChanges && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent border-0">
                  {t('triggers.unsavedBadge', 'Unsaved changes')}
                </span>
              )}
            </div>
            <p className="text-xs theme-text-secondary leading-relaxed max-w-2xl">
              {t(
                'triggers.bannerDesc',
                'Only fully live, production-verified triggers are listed here. Configure recipients, channels, and assigned smart templates.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={CheckCircle2Icon}
            onClick={handleSave}
            loading={saving}
          >
            {t('triggers.saveMatrix', 'Save Trigger Matrix')}
          </CustomButton>
        </div>
      </div>

      {/* Trigger Cards / Skeleton */}
      {loading ? (
        <div className="space-y-4">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="theme-radius-card theme-bg-surface border-0 p-6 space-y-4 shadow-xs animate-pulse"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 flex-1">
                  <div className="w-11 h-11 rounded-2xl theme-bg-app shrink-0" />
                  <div className="space-y-2 flex-1 max-w-sm">
                    <div className="h-4 w-48 rounded-lg theme-bg-app" />
                    <div className="h-3 w-full rounded-lg theme-bg-app" />
                  </div>
                </div>
                <div className="h-6 w-11 rounded-full theme-bg-app" />
              </div>
              <div className="theme-bg-app/70 theme-radius-card-inner p-4 h-32" />
            </div>
          ))}
        </div>
      ) : (
        <TriggerMatrixTable
          matrix={matrix}
          templates={templates}
          onChangeMatrix={setMatrix}
        />
      )}
    </div>
  );
}
