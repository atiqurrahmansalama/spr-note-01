import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SparklesIcon, CheckIcon, SpinnerIcon } from '@/components/ui/Icons';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import TriggerMatrixTable, { type TriggerMatrixViewMode } from './TriggerMatrixTable';
import {
  batchUpdateTriggerRules,
  getGateways,
  getTemplates,
  getTriggerRulesMatrix,
} from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useNotificationsAdminTranslation } from '../../locales';
import type {
  NotificationGateway,
  NotificationTemplate,
  NotificationTriggerRule,
} from '../../types';

export default function TriggerRulesTab() {
  const { showToast } = useToast();
  const { t, formatNumber } = useNotificationsAdminTranslation();
  const [matrix, setMatrix] = useState<NotificationTriggerRule[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [gateways, setGateways] = useState<NotificationGateway[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [viewMode, setViewMode] = useState<TriggerMatrixViewMode>(() => {
    try {
      return localStorage.getItem('spr_trigger_rules_view') === 'card' ? 'card' : 'table';
    } catch {
      return 'table';
    }
  });
  const savedTimerRef = useRef<number | null>(null);

  const handleViewModeChange = (mode: TriggerMatrixViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('spr_trigger_rules_view', mode);
    } catch {}
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [matrixData, tplData, gwData] = await Promise.all([
        getTriggerRulesMatrix(),
        getTemplates(),
        getGateways(),
      ]);
      setMatrix(Array.isArray(matrixData) ? matrixData : []);
      setTemplates(Array.isArray(tplData) ? tplData : []);
      setGateways(Array.isArray(gwData) ? gwData : []);
    } catch {
      showToast(t('triggers.loadFailed', 'Failed to load trigger rules matrix'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    loadData();
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, [loadData]);

  useGlobalRefreshListener(loadData);

  const activeCount = useMemo(
    () => matrix.filter((r) => r && r.is_enabled).length,
    [matrix]
  );

  // Instant auto-save whenever any trigger toggle, recipient, template, or channel changes
  const handleChangeMatrix = useCallback(
    async (nextMatrix: NotificationTriggerRule[]) => {
      const prevMatrix = matrix;
      setMatrix(nextMatrix);
      setSaveState('saving');
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);

      try {
        const res = await batchUpdateTriggerRules(nextMatrix);
        if (Array.isArray(res?.matrix) && res.matrix.length > 0) {
          setMatrix(res.matrix);
        }
        setSaveState('saved');
        savedTimerRef.current = window.setTimeout(() => setSaveState('idle'), 1800);
      } catch (err: any) {
        setMatrix(prevMatrix);
        setSaveState('idle');
        showToast(
          err?.message || t('triggers.saveFailed', 'Failed to save trigger rules'),
          'error'
        );
      }
    },
    [matrix, showToast, t]
  );

  return (
    <div className="@container space-y-3.5 animate-fade-in text-start">
      {/* Compact Header Strip (Zero Save Button — Auto-Saved!) */}
      <div className="px-4 py-3 rounded-2xl border-0 theme-bg-surface flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
            <SparklesIcon className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <h3 className="text-xs @[520px]:text-sm font-bold theme-text-primary truncate">
              {t('triggers.bannerTitle', 'Live Automated Event Trigger Rules')}
            </h3>
            {!loading && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold theme-bg-app theme-text-secondary border-0">
                {t('triggers.activeSummaryBadge', '{{active}} / {{total}} Active', {
                  active: formatNumber(activeCount),
                  total: formatNumber(matrix.length),
                })}
              </span>
            )}
          </div>
        </div>

        {/* Right: Auto-Save Status Pill + View Mode Toggle */}
        <div className="shrink-0 flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full theme-bg-app theme-text-secondary">
                <SpinnerIcon className="w-3 h-3 animate-spin" />
                <span>Saving...</span>
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <CheckIcon className="w-3 h-3" />
                <span>Saved</span>
              </span>
            )}
          </div>

          <ViewModeToggle
            viewMode={viewMode === 'card' ? 'grid' : 'table'}
            onChange={(next) => handleViewModeChange(next === 'grid' ? 'card' : 'table')}
            tableLabel="Table"
            cardsLabel="Cards"
            className="!py-1.5 !px-3 !rounded-xl"
          />
        </div>
      </div>

      {/* Trigger Matrix / Skeleton */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-3xl theme-bg-surface border-0 p-4 space-y-3 shadow-xs animate-pulse"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-9 h-9 rounded-xl theme-bg-app shrink-0" />
                  <div className="h-4 w-48 rounded-lg theme-bg-app" />
                </div>
                <div className="h-6 w-11 rounded-full theme-bg-app" />
              </div>
              <div className="h-16 rounded-2xl theme-bg-app/70" />
            </div>
          ))}
        </div>
      ) : (
        <TriggerMatrixTable
          matrix={matrix}
          templates={templates}
          gateways={gateways}
          viewMode={viewMode}
          onChangeMatrix={handleChangeMatrix}
        />
      )}
    </div>
  );
}
