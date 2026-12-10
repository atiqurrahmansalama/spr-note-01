import React, { useMemo, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import ActionMenu from '@/components/ui/ActionMenu';
import {
  TemplateIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  SearchIcon,
  SendIcon,
  SparklesIcon,
} from '@/components/ui/Icons';
import { seedDefaultTemplates } from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useNotificationsAdminTranslation } from '../../locales';
import { computeSmsMetrics } from '../../utils/templateMergeAdapter';
import type { NotificationTemplate } from '../../types';

export interface TemplateStudioTabProps {
  templates: NotificationTemplate[];
  loading?: boolean;
  onOpenTemplateDrawer: (template?: NotificationTemplate | null) => void;
  onDeleteTemplate: (template: NotificationTemplate) => void;
  onQuickTestTemplate?: (template: NotificationTemplate) => void;
  onRefreshData?: () => void;
}

export default function TemplateStudioTab({
  templates,
  loading = false,
  onOpenTemplateDrawer,
  onDeleteTemplate,
  onQuickTestTemplate,
  onRefreshData,
}: TemplateStudioTabProps) {
  const { showToast } = useToast();
  const { t, formatNumber } = useNotificationsAdminTranslation();
  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [isSeeding, setIsSeeding] = useState<boolean>(false);

  const categoryFilters = useMemo(
    () => [
      { value: 'ALL', label: t('templates.allCategories', 'All Categories') },
      { value: 'STUDENT_ABSENT', label: t('triggers.events.STUDENT_ABSENT', 'Student Absent Alert') },
      { value: 'STUDENT_LATE', label: 'Student Late Arrival' },
      {
        value: 'RESIDENTIAL_CHECKPOINT_ALERT',
        label: t('triggers.events.RESIDENTIAL_CHECKPOINT_ALERT', 'Residential Attendance Checkpoint'),
      },
      { value: 'GATE_BUNK_ALERT', label: t('triggers.events.GATE_BUNK_ALERT', 'Campus Gate Bunk Alert') },
      { value: 'NEW_ADMISSION', label: t('triggers.events.NEW_ADMISSION', 'New Student Admission') },
      { value: 'DAILY_REPORT_SAVED', label: t('triggers.events.DAILY_REPORT_SAVED', 'Daily Hifz Progress Report') },
      { value: 'FEE_INVOICE_DUE', label: t('triggers.events.FEE_INVOICE_DUE', 'Fee Invoice Reminder') },
      { value: 'FEE_PAYMENT_RECEIVED', label: t('triggers.events.FEE_PAYMENT_RECEIVED', 'Fee Payment Receipt') },
      { value: 'EXAM_RESULT_PUBLISHED', label: t('triggers.events.EXAM_RESULT_PUBLISHED', 'Exam Result Published') },
      { value: 'STAFF_LEAVE_ACTION', label: 'Staff Leave Desk' },
      { value: 'GENERAL_BROADCAST', label: 'General Broadcast' },
      { value: 'CUSTOM', label: 'Custom Templates' },
    ],
    [t]
  );

  const filteredTemplates = useMemo(() => {
    return (Array.isArray(templates) ? templates : []).filter((tpl) => {
      if (!tpl) return false;
      if (categoryFilter !== 'ALL' && tpl.event_type !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          (tpl.name || '').toLowerCase().includes(q) ||
          (tpl.subject || '').toLowerCase().includes(q) ||
          (tpl.body || '').toLowerCase().includes(q) ||
          (tpl.scope_id || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [templates, categoryFilter, search]);

  const handleSeedDefaults = async () => {
    setIsSeeding(true);
    try {
      const res = await seedDefaultTemplates();
      showToast(res.message || 'Default system templates seeded.', 'success');
      onRefreshData?.();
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
            <TemplateIcon className="w-5 h-5 theme-accent shrink-0" />
            <h3 className="text-sm @[580px]:text-base font-bold theme-text-primary">
              {t('templates.title', 'DocLab Smart Template Studio')}
            </h3>
          </div>
          <p className="text-xs theme-text-secondary leading-relaxed max-w-2xl">
            {t(
              'templates.subtitle',
              'Reusable multi-channel message blueprints powered by the DocLab dynamic key engine, conditionals, and per-channel overrides.'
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
            {t('templates.seedDefaults', 'Seed System Defaults')}
          </CustomButton>

          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={() => onOpenTemplateDrawer(null)}
          >
            {t('hub.actions.createTemplate', 'Create Template')}
          </CustomButton>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col @[580px]:flex-row items-stretch @[580px]:items-center gap-3">
        <div className="w-full @[580px]:flex-1">
          <CustomInput
            size="md"
            leftIcon={SearchIcon}
            placeholder={t(
              'templates.searchPlaceholder',
              'Search templates by name, keyword or body...'
            )}
            value={search}
            onChange={(val: string) => setSearch(val)}
          />
        </div>

        <div className="w-full @[580px]:w-64 shrink-0">
          <CustomSelect
            options={categoryFilters}
            value={categoryFilter}
            onChange={(val: string) => setCategoryFilter(val)}
            size="md"
          />
        </div>
      </div>

      {/* Templates Grid */}
      {loading ? (
        <div className="py-16 text-center text-xs theme-text-secondary">
          {t('templates.loading', 'Loading message templates...')}
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="py-16 px-6 rounded-3xl border-0 theme-bg-surface shadow-xs text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl theme-bg-app flex items-center justify-center mx-auto theme-accent">
            <TemplateIcon className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold theme-text-primary">
            {t('templates.emptyTitle', 'No Message Templates Found')}
          </h4>
          <p className="text-xs theme-text-secondary max-w-md mx-auto">
            {t(
              'templates.emptyDesc',
              'Create a smart DocLab-powered message template or seed system default templates for automatic and one-click notifications.'
            )}
          </p>
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            onClick={handleSeedDefaults}
            loading={isSeeding}
          >
            {t('templates.seedDefaults', 'Seed System Defaults')}
          </CustomButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1024px]:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => {
            const metrics = computeSmsMetrics(tpl.body || '');
            const actionItems = [
              ...(onQuickTestTemplate
                ? [
                    {
                      label: t('templates.quickSendAction', 'Quick Test'),
                      icon: SendIcon,
                      onClick: () => onQuickTestTemplate(tpl),
                    },
                  ]
                : []),
              {
                label: t('templates.editAction', 'Edit Template'),
                icon: EditIcon,
                onClick: () => onOpenTemplateDrawer(tpl),
              },
              {
                label: t('templates.deleteAction', 'Delete Template'),
                icon: TrashIcon,
                isDanger: true,
                onClick: () => onDeleteTemplate(tpl),
              },
            ];

            return (
              <div
                key={tpl.id}
                className="p-5 rounded-3xl border-0 theme-bg-surface hover:theme-bg-elevated/40 transition-all shadow-xs flex flex-col justify-between space-y-3.5"
              >
                <div className="space-y-3">
                  {/* Top Bar */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold theme-text-primary leading-tight truncate">
                        {tpl.name}
                      </h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary mt-0.5 block">
                        {tpl.event_type.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {tpl.is_quick_action && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent flex items-center gap-1 border-0">
                          <SparklesIcon className="w-2.5 h-2.5" />
                          <span>{t('templates.quickActionBadge', 'Quick Action')}</span>
                        </span>
                      )}
                      {tpl.is_system_default && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider theme-bg-app theme-text-secondary border-0">
                          {t('templates.systemBadge', 'System')}
                        </span>
                      )}
                      <ActionMenu items={actionItems} />
                    </div>
                  </div>

                  {/* Channels strip */}
                  {Array.isArray(tpl.default_channels) && tpl.default_channels.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {tpl.default_channels.map((ch) => (
                        <span
                          key={ch}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold theme-bg-app theme-text-secondary"
                        >
                          {ch}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Body Snippet */}
                  <div className="p-3.5 rounded-2xl theme-bg-app border-0 text-xs font-mono theme-text-primary leading-relaxed line-clamp-4">
                    {tpl.body}
                  </div>
                </div>

                {/* Footer */}
                <div className="pt-2 flex items-center justify-between text-[11px] theme-text-secondary">
                  <span>
                    {formatNumber(metrics.charCount)} {t('templates.charsLabel', 'Chars')} Â·{' '}
                    {formatNumber(metrics.smsSegments)} SMS
                  </span>
                  <div className="flex items-center gap-3">
                    {onQuickTestTemplate && (
                      <button
                        type="button"
                        onClick={() => onQuickTestTemplate(tpl)}
                        className="font-semibold theme-text-secondary hover:theme-accent cursor-pointer bg-transparent border-0"
                      >
                        {t('templates.quickSendAction', 'Quick Test')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenTemplateDrawer(tpl)}
                      className="font-bold theme-accent hover:underline cursor-pointer bg-transparent border-0"
                    >
                      {t('templates.editAction', 'Edit Template')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
