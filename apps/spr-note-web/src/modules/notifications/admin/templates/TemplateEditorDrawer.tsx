import React, { useEffect, useMemo, useRef, useState } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import IconButton from '@/components/ui/IconButton';
import TemplateTextarea from '@/components/ui/TemplateTextarea';
import {
  TemplateIcon,
  SparklesIcon,
  EyeIcon,
  RefreshIcon,
  BellIcon,
  GlobeIcon,
  CheckIcon,
} from '@/components/ui/Icons';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import TagSelectorPills from './TagSelectorPills';
import MergeTokenAutocompletePopover from './MergeTokenAutocompletePopover';
import { useMergeTokenAutocomplete } from './useMergeTokenAutocomplete';
import {
  SAMPLE_PREVIEW_CONTEXT,
  resolveNotificationScopeByEvent,
} from '../../utils/notificationScopeRegistry';
import {
  computeSmsMetrics,
  mergeNotificationTemplate,
} from '../../utils/templateMergeAdapter';
import { useNotificationsAdminTranslation } from '../../locales';
import {
  createTemplate,
  previewNotificationTemplate,
  updateTemplate,
} from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useFormAutoSave } from '@/hooks';
import type {
  EventType,
  NotificationTemplate,
  NotificationType,
  TemplateFormData,
  TemplateLocaleCode,
  TemplatePreviewResponse,
  TriggerChannel,
} from '../../types';

export interface TemplateEditorDrawerProps {
  template?: NotificationTemplate | null;
  isSuperAdmin?: boolean;
  onSaveSuccess?: () => void;
  onCancel?: () => void;
}

const TEMPLATE_LOCALES: Array<{
  code: TemplateLocaleCode;
  short: string;
  label: string;
  isRTL: boolean;
}> = [
  { code: 'en', short: 'EN', label: 'English', isRTL: false },
  { code: 'bn', short: 'BN', label: 'বাংলা', isRTL: false },
  { code: 'ar', short: 'AR', label: 'العربية', isRTL: true },
  { code: 'ur', short: 'UR', label: 'اردو', isRTL: true },
];

const ALL_CONCRETE_CHANNELS: TriggerChannel[] = [
  'IN_APP',
  'SMS',
  'WHATSAPP',
  'EMAIL',
  'TELEGRAM',
];

const CHANNEL_SELECT_OPTIONS: Array<{
  value: TriggerChannel;
  label: string;
}> = [
  { value: 'IN_APP', label: 'In-App Bell' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'TELEGRAM', label: 'Telegram' },
];

const INITIAL_CHANNELS: TriggerChannel[] = ['IN_APP', 'SMS'];

function buildInitialFormData(template?: NotificationTemplate | null): TemplateFormData {
  const initialScope = resolveNotificationScopeByEvent(
    template?.event_type || 'NEW_ADMISSION',
    template?.scope_id
  );
  const nameI18n: Partial<Record<TemplateLocaleCode, string>> = {
    ...(template?.name_i18n || {}),
  };
  if (template?.name && !nameI18n.en) {
    nameI18n.en = template.name;
  }

  const subjectI18n: Partial<Record<TemplateLocaleCode, string>> = {
    ...(template?.subject_i18n || {}),
  };
  if (template?.subject && !subjectI18n.en) {
    subjectI18n.en = template.subject;
  }

  const bodyI18n: Partial<Record<TemplateLocaleCode, string>> = {
    ...(template?.body_i18n || {}),
  };
  if (template?.body && !bodyI18n.en) {
    bodyI18n.en = template.body;
  }

  const overridesI18n: Partial<Record<TemplateLocaleCode, Record<string, string>>> = {
    ...(template?.channel_overrides_i18n || {}),
  };
  if (
    template?.channel_overrides &&
    Object.keys(template.channel_overrides).length > 0 &&
    !overridesI18n.en
  ) {
    overridesI18n.en = { ...template.channel_overrides };
  }

  return {
    name: template?.name || nameI18n.en || '',
    name_i18n: nameI18n,
    event_type: (template?.event_type || 'NEW_ADMISSION') as EventType,
    scope_id: template?.scope_id || initialScope.id,
    subject: template?.subject || subjectI18n.en || '',
    subject_i18n: subjectI18n,
    body: template?.body || bodyI18n.en || '',
    body_i18n: bodyI18n,
    available_tags: template?.available_tags || [],
    default_channels:
      Array.isArray(template?.default_channels) && template.default_channels.length > 0
        ? template.default_channels
        : INITIAL_CHANNELS,
    channel_overrides: template?.channel_overrides || overridesI18n.en || {},
    channel_overrides_i18n: overridesI18n,
    notification_type: (template?.notification_type || 'INFO') as NotificationType,
    is_quick_action: true,
    is_global_default: Boolean(template?.is_global_default),
  };
}

/**
 * Clean, Enterprise Multi-Language TemplateEditorDrawer
 * Authors the same template simultaneously across EN, BN, AR, and UR with RTL support.
 */
export default function TemplateEditorDrawer({
  template,
  isSuperAdmin = false,
  onSaveSuccess,
  onCancel,
}: TemplateEditorDrawerProps) {
  const { showToast } = useToast();
  const { t, formatNumber, language } = useNotificationsAdminTranslation();

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const overrideRef = useRef<HTMLTextAreaElement>(null);

  const initialLocale: TemplateLocaleCode =
    TEMPLATE_LOCALES.some((l) => l.code === language)
      ? (language as TemplateLocaleCode)
      : 'en';

  const [formData, setFormData] = useState<TemplateFormData>(() =>
    buildInitialFormData(template)
  );
  const [activeLocale, setActiveLocale] = useState<TemplateLocaleCode>(initialLocale);
  const [activeContentChannel, setActiveContentChannel] = useState<'MASTER' | TriggerChannel>('MASTER');
  const [showKeyPalette, setShowKeyPalette] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [verifyingServer, setVerifyingServer] = useState<boolean>(false);
  const [serverPreview, setServerPreview] = useState<TemplatePreviewResponse | null>(null);

  const storageKey = `notification_template_form_${template?.id || 'new'}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    storageKey,
    formData,
    setFormData,
    enabled: !template?.id,
  });

  useEffect(() => {
    if (template) {
      setFormData(buildInitialFormData(template));
    }
  }, [template]);

  const activeLocaleMeta = useMemo(
    () => TEMPLATE_LOCALES.find((l) => l.code === activeLocale) || TEMPLATE_LOCALES[0],
    [activeLocale]
  );

  const localizedNameValue = formData.name_i18n?.[activeLocale] || '';
  const localizedSubjectValue = formData.subject_i18n?.[activeLocale] || '';
  const localizedBodyValue = formData.body_i18n?.[activeLocale] || '';
  const localizedOverrides = formData.channel_overrides_i18n?.[activeLocale] || {};

  const updateLocalizedName = (val: string) => {
    setFormData((prev) => ({
      ...prev,
      name: activeLocale === 'en' ? val : prev.name || val,
      name_i18n: {
        ...(prev.name_i18n || {}),
        [activeLocale]: val,
      },
    }));
  };

  const updateLocalizedSubject = (val: string) => {
    setFormData((prev) => ({
      ...prev,
      subject: activeLocale === 'en' ? val : prev.subject || val,
      subject_i18n: {
        ...(prev.subject_i18n || {}),
        [activeLocale]: val,
      },
    }));
  };

  const updateLocalizedBody = (val: string) => {
    setFormData((prev) => ({
      ...prev,
      body: activeLocale === 'en' ? val : prev.body || val,
      body_i18n: {
        ...(prev.body_i18n || {}),
        [activeLocale]: val,
      },
    }));
  };

  const updateLocalizedOverride = (channel: TriggerChannel, val: string) => {
    setFormData((prev) => {
      const nextLocaleOverrides = {
        ...(prev.channel_overrides_i18n?.[activeLocale] || {}),
        [channel]: val,
      };
      return {
        ...prev,
        channel_overrides:
          activeLocale === 'en' ? nextLocaleOverrides : prev.channel_overrides,
        channel_overrides_i18n: {
          ...(prev.channel_overrides_i18n || {}),
          [activeLocale]: nextLocaleOverrides,
        },
      };
    });
  };

  const eventOptions = useMemo(
    () => [
      { value: 'NEW_ADMISSION', label: t('triggers.events.NEW_ADMISSION', 'New Student Admission') },
      { value: 'DAILY_REPORT_SAVED', label: t('triggers.events.DAILY_REPORT_SAVED', 'Daily Progress Report Submitted') },
      { value: 'CUSTOM', label: t('triggers.events.CUSTOM', 'Custom Template') },
    ],
    [t]
  );

  const typeOptions = useMemo(
    () => [
      { value: 'INFO', label: t('templates.editor.typeInfo', 'Informational (INFO)') },
      { value: 'SUCCESS', label: t('templates.editor.typeSuccess', 'Positive / Confirmation (SUCCESS)') },
      { value: 'WARNING', label: t('templates.editor.typeWarning', 'Reminder / Warning (WARNING)') },
      { value: 'ALERT', label: t('templates.editor.typeAlert', 'Urgent Alert (ALERT)') },
    ],
    [t]
  );

  const channelDropdownOptions = useMemo(
    () => [
      { value: 'ALL', label: t('templates.editor.allChannelsLabel', 'All Channels') },
      ...CHANNEL_SELECT_OPTIONS.map((ch) => ({
        value: ch.value,
        label: t(`triggers.channels.${ch.value}`, ch.label),
      })),
    ],
    [t]
  );

  const contentLayerOptions = useMemo(
    () => [
      {
        value: 'MASTER',
        label: t('templates.editor.masterTab', 'Master Content'),
      },
      ...CHANNEL_SELECT_OPTIONS.map((ch) => {
        const hasOverride = Boolean(localizedOverrides?.[ch.value]?.trim());
        return {
          value: ch.value,
          label: t(`triggers.channels.${ch.value}`, ch.label),
          badge: hasOverride ? t('templates.editor.overrideBadge', 'Customized') : undefined,
        };
      }),
    ],
    [localizedOverrides, t]
  );

  const defaultChannelSelectValue = useMemo(() => {
    const selected = Array.isArray(formData.default_channels) ? formData.default_channels : [];
    const hasAll = ALL_CONCRETE_CHANNELS.every((ch) => selected.includes(ch));
    return hasAll ? ['ALL'] : selected;
  }, [formData.default_channels]);

  const handleDefaultChannelsChange = (nextValues: string[]) => {
    const safeList = Array.isArray(nextValues) ? nextValues : [];
    if (safeList.includes('ALL')) {
      setFormData((prev) => ({
        ...prev,
        default_channels: [...ALL_CONCRETE_CHANNELS],
      }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      default_channels: safeList as TriggerChannel[],
    }));
  };

  const activeTextValue =
    activeContentChannel === 'MASTER'
      ? localizedBodyValue
      : localizedOverrides?.[activeContentChannel] || '';

  const updateActiveTextValue = (nextValue: string) => {
    if (activeContentChannel === 'MASTER') {
      updateLocalizedBody(nextValue);
    } else {
      updateLocalizedOverride(activeContentChannel, nextValue);
    }
  };

  const autocomplete = useMergeTokenAutocomplete({
    value: activeTextValue,
    onChange: updateActiveTextValue,
    scopeId: formData.scope_id,
    eventType: formData.event_type,
  });

  const handleInsertTag = (tagToken: string) => {
    const targetRef = activeContentChannel === 'MASTER' ? bodyRef.current : overrideRef.current;
    if (!targetRef) {
      updateActiveTextValue(
        activeTextValue ? `${activeTextValue} ${tagToken}` : tagToken
      );
      return;
    }
    const start = targetRef.selectionStart ?? activeTextValue.length;
    const end = targetRef.selectionEnd ?? activeTextValue.length;
    const nextValue =
      activeTextValue.substring(0, start) + tagToken + activeTextValue.substring(end);
    updateActiveTextValue(nextValue);

    requestAnimationFrame(() => {
      targetRef.focus();
      const pos = start + tagToken.length;
      targetRef.setSelectionRange(pos, pos);
    });
  };

  const handleEventChange = (nextEvent: string) => {
    const bp = resolveNotificationScopeByEvent(nextEvent);
    setFormData((prev) => ({
      ...prev,
      event_type: nextEvent as EventType,
      scope_id: bp.id,
    }));
  };

  const activePreviewSource =
    activeContentChannel === 'MASTER'
      ? localizedBodyValue
      : localizedOverrides?.[activeContentChannel] || localizedBodyValue;

  const liveMergedSubject = useMemo(
    () => mergeNotificationTemplate(localizedSubjectValue || '', SAMPLE_PREVIEW_CONTEXT),
    [localizedSubjectValue]
  );

  const liveMergedBody = useMemo(
    () => mergeNotificationTemplate(activePreviewSource || '', SAMPLE_PREVIEW_CONTEXT),
    [activePreviewSource]
  );

  const smsMetrics = useMemo(
    () => computeSmsMetrics(liveMergedBody || localizedBodyValue),
    [liveMergedBody, localizedBodyValue]
  );

  const completedLocaleCount = useMemo(
    () =>
      TEMPLATE_LOCALES.filter((loc) =>
        Boolean(formData.body_i18n?.[loc.code]?.trim())
      ).length,
    [formData.body_i18n]
  );

  const handleServerVerify = async () => {
    if (!localizedBodyValue.trim()) return;
    setVerifyingServer(true);
    try {
      const cleanedOverrides: Record<string, string> = {};
      Object.entries(localizedOverrides || {}).forEach(([k, v]) => {
        if (typeof v === 'string' && v.trim()) {
          cleanedOverrides[k] = v;
        }
      });
      const res = await previewNotificationTemplate({
        subject: localizedSubjectValue,
        body: localizedBodyValue,
        language: activeLocale,
        channel_overrides: cleanedOverrides,
        scope_id: formData.scope_id,
      });
      setServerPreview(res);
    } catch (err: any) {
      showToast(err.message || t('templates.editor.serverPreviewFailed', 'Server preview failed'), 'error');
    } finally {
      setVerifyingServer(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();

    const cleanMap = (src?: Partial<Record<TemplateLocaleCode, string>>) => {
      const out: Partial<Record<TemplateLocaleCode, string>> = {};
      if (!src) return out;
      TEMPLATE_LOCALES.forEach(({ code }) => {
        const val = src[code];
        if (typeof val === 'string' && val.trim()) {
          out[code] = val.trim();
        }
      });
      return out;
    };

    const nameI18n = cleanMap(formData.name_i18n);
    const subjectI18n = cleanMap(formData.subject_i18n);
    const bodyI18n = cleanMap(formData.body_i18n);

    const pickMaster = (map: Partial<Record<TemplateLocaleCode, string>>) =>
      map.en || map.bn || map.ar || map.ur || '';

    const masterName = pickMaster(nameI18n);
    const masterSubject = pickMaster(subjectI18n);
    const masterBody = pickMaster(bodyI18n);

    if (!masterName || !masterBody) {
      showToast(
        t(
          'templates.editor.requiredLocaleError',
          'Please provide a template name and message body in at least one language.'
        ),
        'error'
      );
      return;
    }

    const overridesI18n: Partial<Record<TemplateLocaleCode, Record<string, string>>> = {};
    TEMPLATE_LOCALES.forEach(({ code }) => {
      const chMap = formData.channel_overrides_i18n?.[code];
      if (!chMap) return;
      const cleaned: Record<string, string> = {};
      Object.entries(chMap).forEach(([k, v]) => {
        if (typeof v === 'string' && v.trim()) {
          cleaned[k] = v.trim();
        }
      });
      if (Object.keys(cleaned).length > 0) {
        overridesI18n[code] = cleaned;
      }
    });

    const masterOverrides =
      overridesI18n.en || overridesI18n.bn || overridesI18n.ar || overridesI18n.ur || {};

    const resolvedScope = resolveNotificationScopeByEvent(formData.event_type, formData.scope_id);

    const payload: TemplateFormData = {
      ...formData,
      name: masterName,
      name_i18n: nameI18n,
      subject: masterSubject,
      subject_i18n: subjectI18n,
      body: masterBody,
      body_i18n: bodyI18n,
      scope_id: resolvedScope.id,
      default_channels:
        formData.default_channels.length > 0 ? formData.default_channels : INITIAL_CHANNELS,
      channel_overrides: masterOverrides,
      channel_overrides_i18n: overridesI18n,
    };

    setSaving(true);
    try {
      if (template?.id) {
        await updateTemplate(template.id, payload);
      } else {
        await createTemplate(payload);
      }
      clearDraft();
      showToast(
        t('templates.editor.savedSuccess', 'Message template saved successfully'),
        'success'
      );
      onSaveSuccess?.();
    } catch (err: any) {
      showToast(
        err.message || t('templates.editor.saveFailed', 'Failed to save template'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const smsHelperLine = t(
    'templates.editor.smsStats',
    '{{chars}} chars | {{segments}} SMS segment(s) | {{encoding}}',
    {
      chars: formatNumber(smsMetrics.charCount),
      segments: formatNumber(smsMetrics.smsSegments),
      encoding: smsMetrics.isUnicode ? 'Unicode' : 'GSM-7',
    }
  );

  return (
    <DrawerContainer
      padding="none"
      className="@container space-y-6 pt-2"
      footer={
        <DrawerFooter
          onCancel={onCancel}
          onSave={() => handleSubmit()}
          isSubmitting={saving}
          cancelLabel={t('templates.editor.cancelBtn', 'Cancel')}
          saveLabel={
            template
              ? t('templates.editor.saveChanges', 'Save Template Changes')
              : t('templates.editor.createBtn', 'Create Smart Template')
          }
          showAutoSave={!template}
          autoSaveStatus={!template ? autoSaveStatus : undefined}
          lastSavedAt={!template ? lastSavedAt : undefined}
        />
      }
    >
      <form id="smart-template-editor-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Active Authoring Language Selector Bar */}
        <div className="theme-radius-card theme-bg-app p-3.5 space-y-2.5 border-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
              <GlobeIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
              <span>{t('templates.editor.languageAuthoringLabel', 'Template Language Version')}</span>
            </span>
            <span className="text-[11px] font-semibold theme-text-secondary">
              {t('templates.editor.completedLocalesCount', '{{done}} / {{total}} authored', {
                done: formatNumber(completedLocaleCount),
                total: formatNumber(TEMPLATE_LOCALES.length),
              })}
            </span>
          </div>

          <div className="grid grid-cols-2 @[460px]:grid-cols-4 gap-2">
            {TEMPLATE_LOCALES.map((loc) => {
              const isActive = activeLocale === loc.code;
              const hasContent = Boolean(formData.body_i18n?.[loc.code]?.trim());
              return (
                <button
                  key={loc.code}
                  type="button"
                  onClick={() => {
                    setActiveLocale(loc.code);
                    setServerPreview(null);
                    autocomplete.closeAutocomplete();
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border-0 ring-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-bold'
                      : 'theme-bg-surface hover:theme-bg-elevated/50 theme-text-secondary font-medium'
                  }`}
                >
                  <span className="text-xs truncate">{loc.label}</span>
                  {hasContent ? (
                    <span className="w-4 h-4 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shrink-0">
                      <CheckIcon className="w-2.5 h-2.5" />
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono opacity-60 shrink-0">{loc.short}</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] theme-text-secondary leading-relaxed">
            {t(
              'templates.editor.languageFallbackHint',
              'Author the same template in multiple languages. Empty languages automatically fall back to English when dispatched.'
            )}
          </p>
        </div>

        {/* 1. Identity & Trigger Link */}
        <DrawerSection
          icon={TemplateIcon}
          title={t('templates.editor.identitySection', 'Template Identity & Trigger Link')}
        >
          <CustomInput
            label={`${t('templates.editor.nameLabel', 'Template Name')} (${activeLocaleMeta.label})`}
            placeholder={t(
              'templates.editor.namePlaceholder',
              'e.g. Admission Welcome SMS or Daily Report Alert'
            )}
            value={localizedNameValue}
            onChange={updateLocalizedName}
            required={activeLocale === 'en' && !formData.name_i18n?.bn && !formData.name_i18n?.ar && !formData.name_i18n?.ur}
          />

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <CustomSelect
              label={t('templates.editor.scopeLabel', 'Trigger Rule / Event Scope')}
              options={eventOptions}
              value={formData.event_type}
              onChange={handleEventChange}
            />

            <CustomSelect
              label={t('templates.editor.typeLabel', 'Urgency / Badge Type')}
              options={typeOptions}
              value={formData.notification_type}
              onChange={(val: string) =>
                setFormData((prev) => ({ ...prev, notification_type: val as NotificationType }))
              }
            />
          </div>

          <CustomSelect
            label={t('templates.editor.defaultChannelsLabel', 'Preferred Default Channels')}
            icon={BellIcon}
            multiple
            options={channelDropdownOptions}
            value={defaultChannelSelectValue}
            placeholder={t('templates.editor.selectChannelsPlaceholder', 'Select default channels...')}
            onChange={handleDefaultChannelsChange}
          />

          {isSuperAdmin && (
            <div className="p-3.5 rounded-2xl theme-bg-app border-0">
              <CustomCheckbox
                checked={Boolean(formData.is_global_default)}
                onChange={(checked: boolean) =>
                  setFormData((prev) => ({ ...prev, is_global_default: checked }))
                }
                label={t(
                  'templates.editor.globalDefaultLabel',
                  'Publish as Global Default Template'
                )}
                subLabel={t(
                  'templates.editor.globalDefaultHint',
                  'Read-only for campus admins. Used automatically when a campus has not created its own template.'
                )}
                size="sm"
              />
            </div>
          )}
        </DrawerSection>

        {/* 2. Multi-Channel Content & Overrides */}
        <DrawerSection
          icon={SparklesIcon}
          title={`${t('templates.editor.channelsSection', 'Multi-Channel Content & Overrides')} · ${activeLocaleMeta.label}`}
        >
          <CustomSelect
            label={t('templates.editor.editingChannelLabel', 'Editing Channel Content')}
            options={contentLayerOptions}
            value={activeContentChannel}
            showBadge={true}
            onChange={(val: string) => {
              setActiveContentChannel(val as 'MASTER' | TriggerChannel);
              autocomplete.closeAutocomplete();
            }}
          />

          {activeContentChannel === 'MASTER' ? (
            <>
              <CustomInput
                label={t('templates.editor.subjectLabel', 'Message Subject')}
                placeholder={t(
                  'templates.editor.subjectPlaceholder',
                  'e.g. Daily Progress Report for {{student_name}}'
                )}
                value={localizedSubjectValue}
                onChange={updateLocalizedSubject}
              />

              {showKeyPalette && (
                <TagSelectorPills
                  onInsertTag={handleInsertTag}
                  scopeId={formData.scope_id}
                  eventType={formData.event_type}
                />
              )}

              <div className="space-y-1.5" dir={activeLocaleMeta.isRTL ? 'rtl' : 'ltr'}>
                <TemplateTextarea
                  ref={bodyRef}
                  label={t('templates.editor.bodyLabel', 'Message Body')}
                  headerAction={
                    <IconButton
                      type="button"
                      variant={showKeyPalette ? 'accent-soft' : 'sub'}
                      size="xs"
                      icon={SparklesIcon}
                      onClick={() => setShowKeyPalette((prev) => !prev)}
                      title={t('templates.keyPalette.title', 'DocLab Variable & Logic Palette')}
                    />
                  }
                  moduleKey="notifications"
                  namespace={`notification_template_studio_${activeLocale}`}
                  rows={6}
                  value={localizedBodyValue}
                  helperText={smsHelperLine}
                  onChange={(val: string) => {
                    updateLocalizedBody(val);
                    requestAnimationFrame(() =>
                      autocomplete.inspectCaret(val, bodyRef.current?.selectionStart)
                    );
                  }}
                  onKeyUp={() =>
                    autocomplete.inspectCaret(localizedBodyValue, bodyRef.current?.selectionStart)
                  }
                  onKeyDown={(e) => autocomplete.handleKeyDown(e, bodyRef.current)}
                  placeholder={t(
                    'templates.editor.bodyPlaceholder',
                    'Assalamu Alaikum {{guardian_name}}, ... Type {{ or { for DocLab Keys'
                  )}
                  required={activeLocale === 'en' && !formData.body_i18n?.bn && !formData.body_i18n?.ar && !formData.body_i18n?.ur}
                />

                <MergeTokenAutocompletePopover
                  isOpen={autocomplete.isOpen}
                  suggestions={autocomplete.suggestions}
                  selectedIndex={autocomplete.selectedIndex}
                  onSelect={(item) => autocomplete.applySuggestion(item, bodyRef.current)}
                />
              </div>
            </>
          ) : (
            <div className="space-y-2" dir={activeLocaleMeta.isRTL ? 'rtl' : 'ltr'}>
              {showKeyPalette && (
                <TagSelectorPills
                  onInsertTag={handleInsertTag}
                  scopeId={formData.scope_id}
                  eventType={formData.event_type}
                />
              )}

              <TemplateTextarea
                ref={overrideRef}
                label={t('templates.editor.overrideChannelLabel', '{{channel}} Override Content', {
                  channel: t(`triggers.channels.${activeContentChannel}`, activeContentChannel),
                })}
                headerAction={
                  <IconButton
                    type="button"
                    variant={showKeyPalette ? 'accent-soft' : 'sub'}
                    size="xs"
                    icon={SparklesIcon}
                    onClick={() => setShowKeyPalette((prev) => !prev)}
                    title={t('templates.keyPalette.title', 'DocLab Variable & Logic Palette')}
                  />
                }
                moduleKey="notifications"
                namespace={`notification_template_studio_overrides_${activeLocale}`}
                rows={5}
                value={localizedOverrides?.[activeContentChannel] || ''}
                helperText={t(
                  'templates.editor.overrideHint',
                  'Leave channel override empty to inherit automatically from Master Content.'
                )}
                onChange={(val: string) => {
                  updateActiveTextValue(val);
                  requestAnimationFrame(() =>
                    autocomplete.inspectCaret(val, overrideRef.current?.selectionStart)
                  );
                }}
                onKeyUp={() =>
                  autocomplete.inspectCaret(
                    localizedOverrides?.[activeContentChannel] || '',
                    overrideRef.current?.selectionStart
                  )
                }
                onKeyDown={(e) => autocomplete.handleKeyDown(e, overrideRef.current)}
                placeholder={t(
                  'templates.editor.overridePlaceholder',
                  '{{channel}} custom text... Type { for DocLab Keys',
                  { channel: t(`triggers.channels.${activeContentChannel}`, activeContentChannel) }
                )}
              />

              <MergeTokenAutocompletePopover
                isOpen={autocomplete.isOpen}
                suggestions={autocomplete.suggestions}
                selectedIndex={autocomplete.selectedIndex}
                onSelect={(item) => autocomplete.applySuggestion(item, overrideRef.current)}
              />
            </div>
          )}
        </DrawerSection>

        {/* 3. Live DocLab Merge Preview */}
        <DrawerSection
          icon={EyeIcon}
          title={t('templates.editor.previewSection', 'Live DocLab Merge Preview')}
          badge={`${activeLocaleMeta.short} · ${
            activeContentChannel === 'MASTER'
              ? t('templates.editor.masterTab', 'Master Content')
              : t(`triggers.channels.${activeContentChannel}`, activeContentChannel)
          }`}
        >
          <div
            dir={activeLocaleMeta.isRTL ? 'rtl' : 'ltr'}
            className="theme-radius-card theme-bg-app p-4 space-y-2.5 border-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-accent">
                {t('templates.editor.samplePreview', 'Instant Sample Merge')}
              </span>
            </div>

            {liveMergedSubject && (
              <div className="text-xs font-bold theme-text-primary">{liveMergedSubject}</div>
            )}

            <div className="text-xs theme-text-primary whitespace-pre-wrap leading-relaxed theme-radius-md theme-bg-surface p-3.5">
              {liveMergedBody || '--'}
            </div>

            {serverPreview?.channel_previews?.[
              activeContentChannel === 'MASTER' ? 'SMS' : activeContentChannel
            ] && (
              <div className="pt-1 space-y-1">
                <span className="text-[10px] font-semibold theme-text-secondary block">
                  {t('templates.editor.serverVerifiedOutput', 'Server Verified Output ({{channel}}):', {
                    channel:
                      activeContentChannel === 'MASTER'
                        ? t('triggers.channels.SMS', 'SMS')
                        : t(`triggers.channels.${activeContentChannel}`, activeContentChannel),
                  })}
                </span>
                <div className="text-[11px] theme-text-primary theme-radius-md bg-[var(--accent-main)]/10 p-3 whitespace-pre-wrap">
                  {
                    serverPreview.channel_previews[
                      activeContentChannel === 'MASTER' ? 'SMS' : activeContentChannel
                    ].body
                  }
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[10px] font-mono theme-text-secondary">
                {smsHelperLine}
              </span>
              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                icon={RefreshIcon}
                loading={verifyingServer}
                onClick={handleServerVerify}
              >
                {verifyingServer
                  ? t('templates.editor.verifying', 'Verifying...')
                  : t('templates.editor.serverVerify', 'Server Render Verify')}
              </CustomButton>
            </div>
          </div>
        </DrawerSection>
      </form>
    </DrawerContainer>
  );
}
