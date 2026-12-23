import React, { useMemo, useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import ActionMenu from '@/components/ui/ActionMenu';
import {
  TemplateIcon,
  EditIcon,
  TrashIcon,
  SearchIcon,
  SendIcon,
  BellIcon,
  MessageSquareIcon,
  WhatsAppIcon,
  MailIcon,
  TelegramIcon,
  LockClosedIcon,
} from '@/components/ui/Icons';
import { useNotificationsAdminTranslation } from '../../locales';
import { computeSmsMetrics } from '../../utils/templateMergeAdapter';
import type { NotificationTemplate } from '../../types';

export interface TemplateStudioTabProps {
  templates: NotificationTemplate[];
  loading?: boolean;
  isSuperAdmin?: boolean;
  testingTemplateId?: string | null;
  onOpenTemplateDrawer: (template?: NotificationTemplate | null) => void;
  onDeleteTemplate: (template: NotificationTemplate) => void;
  onQuickTestTemplate?: (template: NotificationTemplate) => void;
  onRefreshData?: () => void;
}

const CHANNEL_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  IN_APP: BellIcon,
  SMS: MessageSquareIcon,
  WHATSAPP: WhatsAppIcon,
  EMAIL: MailIcon,
  TELEGRAM: TelegramIcon,
};

/**
 * TemplateStudioTab
 * Clean borderless multi-language smart template studio supporting
 * Super Admin Global Default templates (read-only for campus admins)
 * and direct admin-only "Test to Me" previews.
 */
export default function TemplateStudioTab({
  templates,
  loading = false,
  isSuperAdmin = false,
  testingTemplateId = null,
  onOpenTemplateDrawer,
  onDeleteTemplate,
  onQuickTestTemplate,
}: TemplateStudioTabProps) {
  const { t, formatNumber, language } = useNotificationsAdminTranslation();
  const activeLocaleKey = (['en', 'bn', 'ar', 'ur'].includes(language) ? language : 'en') as 'en' | 'bn' | 'ar' | 'ur';
  const isRtlLocale = activeLocaleKey === 'ar' || activeLocaleKey === 'ur';

  const resolveTplText = (
    i18nMap: Partial<Record<'en' | 'bn' | 'ar' | 'ur', string>> | undefined,
    fallback: string | undefined
  ) => {
    if (i18nMap) {
      const req = i18nMap[activeLocaleKey];
      if (typeof req === 'string' && req.trim()) return req;
      if (typeof i18nMap.en === 'string' && i18nMap.en.trim()) return i18nMap.en;
    }
    return fallback || '';
  };

  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const categoryFilters = useMemo(
    () => [
      { value: 'ALL', label: t('templates.allCategories', 'All Triggers & Custom') },
      { value: 'NEW_ADMISSION', label: t('triggers.events.NEW_ADMISSION', 'New Student Admission') },
      {
        value: 'DAILY_REPORT_SAVED',
        label: t('triggers.events.DAILY_REPORT_SAVED', 'Daily Progress Report Submitted'),
      },
      { value: 'CUSTOM', label: t('templates.customCategory', 'Custom Template') },
    ],
    [t]
  );

  const filteredTemplates = useMemo(() => {
    const allowedEvents = new Set(['NEW_ADMISSION', 'DAILY_REPORT_SAVED', 'CUSTOM']);
    return (Array.isArray(templates) ? templates : []).filter((tpl) => {
      if (!tpl) return false;
      if (tpl.is_system_default && !tpl.is_global_default && !allowedEvents.has(tpl.event_type)) return false;
      if (categoryFilter !== 'ALL' && tpl.event_type !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const nameAll = [tpl.name || '', ...Object.values(tpl.name_i18n || {})].join(' ').toLowerCase();
        const subjectAll = [tpl.subject || '', ...Object.values(tpl.subject_i18n || {})].join(' ').toLowerCase();
        const bodyAll = [tpl.body || '', ...Object.values(tpl.body_i18n || {})].join(' ').toLowerCase();
        return (
          nameAll.includes(q) ||
          subjectAll.includes(q) ||
          bodyAll.includes(q) ||
          (tpl.scope_id || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [templates, categoryFilter, search]);

  return (
    <div className="@container space-y-5 animate-fade-in text-start">
      {/* Compact Header Summary (primary Create button lives cleanly in TabSwitcher) */}
      <div className="p-5 theme-radius-card border-0 theme-bg-surface flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
            <TemplateIcon className="w-5 h-5" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm @[580px]:text-base font-bold theme-text-primary">
                {t('templates.title', 'DocLab Smart Template Studio')}
              </h3>
              {!loading && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold theme-bg-app theme-text-secondary border-0">
                  {t('templates.countBadge', '{{count}} Templates', {
                    count: formatNumber(filteredTemplates.length),
                  })}
                </span>
              )}
            </div>
            <p className="text-xs theme-text-secondary leading-relaxed max-w-2xl">
              {t(
                'templates.subtitleGlobal',
                'Author templates across 4 languages. Global Default templates managed by Super Admins apply automatically unless your campus defines its own.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Borderless Search & Filter Toolbar */}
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

      {/* Templates Grid / Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1040px]:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="p-5 theme-radius-card border-0 theme-bg-surface shadow-xs space-y-4 animate-pulse"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-3/4 rounded-lg theme-bg-app" />
                  <div className="h-3 w-1/2 rounded-lg theme-bg-app" />
                </div>
                <div className="w-7 h-7 rounded-lg theme-bg-app shrink-0" />
              </div>
              <div className="h-24 w-full theme-radius-card-inner theme-bg-app" />
              <div className="flex items-center justify-between pt-1">
                <div className="h-3 w-24 rounded theme-bg-app" />
                <div className="h-7 w-28 rounded-xl theme-bg-app" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="py-14 px-6 theme-radius-card border-0 theme-bg-surface shadow-xs text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl theme-bg-app flex items-center justify-center mx-auto theme-accent">
            <TemplateIcon className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold theme-text-primary">
            {t('templates.emptyTitle', 'No Message Templates Found')}
          </h4>
          <p className="text-xs theme-text-secondary max-w-md mx-auto">
            {t(
              'templates.emptyDescClean',
              'Use the Create Template button above to author a multi-language notification template.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1040px]:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => {
            const displayName = resolveTplText(tpl.name_i18n, tpl.name);
            const displaySubject = resolveTplText(tpl.subject_i18n, tpl.subject);
            const displayBody = resolveTplText(tpl.body_i18n, tpl.body);
            const authoredLocales =
              Array.isArray(tpl.available_locales) && tpl.available_locales.length > 0
                ? tpl.available_locales
                : (['en'] as const);
            const isGlobalLocked = Boolean(tpl.is_global_default || tpl.is_locked);
            const canModify = !isGlobalLocked || isSuperAdmin;
            const metrics = computeSmsMetrics(displayBody);
            const isTesting = String(testingTemplateId) === String(tpl.id);

            const actionItems = [
              ...(onQuickTestTemplate
                ? [
                    {
                      label: t('templates.quickTestToMe', 'Test to Me'),
                      icon: SendIcon,
                      onClick: () => onQuickTestTemplate(tpl),
                    },
                  ]
                : []),
              ...(canModify
                ? [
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
                  ]
                : []),
            ];

            return (
              <article
                key={tpl.id}
                className="p-5 theme-radius-card border-0 ring-0 theme-bg-surface hover:theme-bg-elevated/35 transition-colors shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5 min-w-0">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <h4 className="text-sm font-bold theme-text-primary leading-snug truncate">
                        {displayName}
                      </h4>
                      <span className="inline-flex items-center text-[11px] font-medium theme-text-secondary truncate">
                        {t(
                          `triggers.events.${tpl.event_type}`,
                          tpl.event_type.replace(/_/g, ' ')
                        )}
                      </span>
                    </div>

                    {actionItems.length > 0 && <ActionMenu items={actionItems} />}
                  </div>

                  {/* Badges, Authored Languages & Channel Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isGlobalLocked && (
                      <span
                        title={t(
                          'templates.globalDefaultTooltip',
                          'Global default template managed by Super Admin'
                        )}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent inline-flex items-center gap-1 border-0"
                      >
                        <LockClosedIcon className="w-2.5 h-2.5 shrink-0" />
                        <span>{t('templates.globalDefaultBadge', 'Global Default')}</span>
                      </span>
                    )}
                    {authoredLocales.map((locCode) => (
                      <span
                        key={locCode}
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase border-0 ${
                          locCode === activeLocaleKey
                            ? 'bg-[var(--accent-main)]/15 theme-accent'
                            : 'theme-bg-app theme-text-secondary'
                        }`}
                      >
                        {locCode}
                      </span>
                    ))}
                    {Array.isArray(tpl.default_channels) &&
                      tpl.default_channels.map((ch) => {
                        const ChIcon = CHANNEL_ICON_MAP[ch] || BellIcon;
                        return (
                          <span
                            key={ch}
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold theme-bg-app theme-text-secondary inline-flex items-center gap-1 border-0"
                          >
                            <ChIcon className="w-2.5 h-2.5 opacity-80 shrink-0" />
                            <span>{t(`triggers.channels.${ch}`, ch)}</span>
                          </span>
                        );
                      })}
                  </div>

                  {/* Message Body Preview Well */}
                  <div
                    dir={isRtlLocale && tpl.body_i18n?.[activeLocaleKey] ? 'rtl' : 'ltr'}
                    className="p-3.5 theme-radius-card-inner theme-bg-app border-0 space-y-1.5"
                  >
                    {displaySubject && (
                      <div className="text-[11px] font-bold theme-text-primary truncate">
                        {displaySubject}
                      </div>
                    )}
                    <div className="text-xs theme-text-secondary leading-relaxed whitespace-pre-line line-clamp-4">
                      {displayBody}
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-medium theme-text-secondary tabular-nums">
                    {formatNumber(metrics.charCount)} {t('templates.charsLabel', 'Chars')} ·{' '}
                    {formatNumber(metrics.smsSegments)} {t('templates.smsLabel', 'SMS')}
                  </span>

                  <div className="flex items-center gap-2">
                    {onQuickTestTemplate && (
                      <CustomButton
                        type="button"
                        variant="sub"
                        size="xs"
                        icon={SendIcon}
                        loading={isTesting}
                        onClick={() => onQuickTestTemplate(tpl)}
                        title={t(
                          'templates.quickTestToMeTooltip',
                          'Send a preview notification strictly to your own account'
                        )}
                      >
                        {t('templates.quickTestToMe', 'Test to Me')}
                      </CustomButton>
                    )}
                    {canModify ? (
                      <CustomButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        icon={EditIcon}
                        onClick={() => onOpenTemplateDrawer(tpl)}
                      >
                        {t('templates.editShort', 'Edit')}
                      </CustomButton>
                    ) : (
                      <span className="px-2 py-1 rounded-lg theme-bg-app text-[10px] font-semibold theme-text-secondary">
                        {t('templates.readOnlyLabel', 'Read-only')}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
