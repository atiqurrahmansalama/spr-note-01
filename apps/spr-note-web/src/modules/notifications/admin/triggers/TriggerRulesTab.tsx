import React, { useEffect, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import { SparklesIcon, CheckCircle2Icon } from '@/components/ui/Icons';
import TriggerMatrixTable from './TriggerMatrixTable';
import {
  batchUpdateTriggerRules,
  getTemplates,
  getTriggerRulesMatrix,
  seedDefaultTemplates,
} from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useNotificationsAdminTranslation } from '../../locales';
import type { NotificationTemplate, NotificationTriggerRule } from '../../types';

export default function TriggerRulesTab() {
  const { showToast } = useToast();
  const { t } = useNotificationsAdminTranslation();
  const [matrix, setMatrix] = useState<NotificationTriggerRule[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [isSeeding, setIsSeeding] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [matrixData, tplData] = await Promise.all([
        getTriggerRulesMatrix(),
        getTemplates(),
      ]);
      setMatrix(matrixData);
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

  const handleSave = async () => {
    setSaving(true);
    try {
      await batchUpdateTriggerRules(matrix);
      showToast(t('triggers.savedSuccess', 'Trigger rules matrix updated successfully'), 'success');
    } catch (err: any) {
      showToast(err.message || t('triggers.saveFailed', 'Failed to save trigger rules'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDefaults = async () => {
    setIsSeeding(true);
    try {
      const res = await seedDefaultTemplates();
      showToast(res.message || 'Default templates synced', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to seed templates', 'error');
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="@container space-y-6 animate-fade-in text-start">
      {/* Top Banner Guide */}
      <div className="p-5 rounded-3xl border-0 theme-bg-surface flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <SparklesIcon className="w-5 h-5 theme-accent shrink-0" />
            <h3 className="text-sm @[580px]:text-base font-bold theme-text-primary">
              {t('triggers.bannerTitle', 'Automated Event Trigger Rules')}
            </h3>
          </div>
          <p className="text-xs theme-text-secondary leading-relaxed max-w-2xl">
            {t(
              'triggers.bannerDesc',
              'Configure target recipients, active channels, and DocLab templates for every automated institutional event.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            onClick={handleSeedDefaults}
            loading={isSeeding}
          >
            {t('triggers.resetDefaults', 'Reset Default Templates')}
          </CustomButton>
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

      {/* Trigger Matrix Table */}
      {loading ? (
        <div className="py-16 text-center text-xs theme-text-secondary">
          {t('triggers.loading', 'Loading event trigger matrix...')}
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
