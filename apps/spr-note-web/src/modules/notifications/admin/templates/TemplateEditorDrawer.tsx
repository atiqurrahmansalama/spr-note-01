import React, { useEffect, useMemo, useRef, useState } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import TemplateTextarea from '@/components/ui/TemplateTextarea';
import {
  TemplateIcon,
  SparklesIcon,
  EyeIcon,
  RefreshIcon,
  BellIcon,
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
  TemplatePreviewResponse,
  TriggerChannel,
} from '../../types';

export interface TemplateEditorDrawerProps {
  template?: NotificationTemplate | null;
  onSaveSuccess?: () => void;
  onCancel?: () => void;
}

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

const DEFAULT_CHANNEL_DROPDOWN_OPTIONS = [
  { value: 'ALL', label: 'All Channels' },
  ...CHANNEL_SELECT_OPTIONS,
];

const INITIAL_CHANNELS: TriggerChannel[] = ['IN_APP', 'SMS'];

/**
 * Clean, Enterprise TemplateEditorDrawer
 * Reuses DrawerSection, DrawerContainer, DrawerFooter, CustomInput, CustomSelect,
 * TemplateTextarea, and CustomButton cleanly.
 */
export default function TemplateEditorDrawer({
  template,
  onSaveSuccess,
  onCancel,
}: TemplateEditorDrawerProps) {
  const { showToast } = useToast();
  const { t, formatNumber } = useNotificationsAdminTranslation();

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const overrideRef = useRef<HTMLTextAreaElement>(null);

  const initialScope = useMemo(
    () => resolveNotificationScopeByEvent(template?.event_type || 'CUSTOM', template?.scope_id),
    [template]
  );

  const [formData, setFormData] = useState<TemplateFormData>({
    name: template?.name || '',
    event_type: (template?.event_type || 'CUSTOM') as EventType,
    scope_id: template?.scope_id || initialScope.id,
    subject: template?.subject || '',
    body: template?.body || '',
    available_tags: template?.available_tags || [],
    default_channels:
      Array.isArray(template?.default_channels) && template.default_channels.length > 0
        ? template.default_channels
        : INITIAL_CHANNELS,
    channel_overrides: template?.channel_overrides || {},
    notification_type: (template?.notification_type || 'INFO') as NotificationType,
    is_quick_action: Boolean(template?.is_quick_action),
  });

  const [activeContentChannel, setActiveContentChannel] = useState<'MASTER' | TriggerChannel>('MASTER');
  const [showKeyPalette, setShowKeyPalette] = useState<boolean>(false);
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
      const resolvedScope = resolveNotificationScopeByEvent(
        template.event_type,
        template.scope_id
      );
      setFormData({
        name: template.name || '',
        event_type: template.event_type || 'CUSTOM',
        scope_id: template.scope_id || resolvedScope.id,
        subject: template.subject || '',
        body: template.body || '',
        available_tags: template.available_tags || [],
        default_channels:
          Array.isArray(template.default_channels) && template.default_channels.length > 0
            ? template.default_channels
            : INITIAL_CHANNELS,
        channel_overrides: template.channel_overrides || {},
        notification_type: template.notification_type || 'INFO',
        is_quick_action: Boolean(template.is_quick_action),
      });
    }
  }, [template]);

  const eventOptions = useMemo(
    () => [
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
      { value: 'STAFF_LEAVE_ACTION', label: 'Staff Leave Notice' },
      { value: 'GENERAL_BROADCAST', label: 'General Broadcast Announcement' },
      { value: 'INSTITUTIONAL_ANNOUNCEMENT', label: 'Institutional Announcement' },
      { value: 'CUSTOM', label: 'Custom Template' },
    ],
    [t]
  );

  const typeOptions = useMemo(
    () => [
      { value: 'INFO', label: 'Informational (INFO)' },
      { value: 'SUCCESS', label: 'Positive / Receipt (SUCCESS)' },
      { value: 'WARNING', label: 'Reminder / Warning (WARNING)' },
      { value: 'ALERT', label: 'Urgent Alert (ALERT)' },
    ],
    []
  );

  const contentLayerOptions = useMemo(
    () => [
      {
        value: 'MASTER',
        label: t('templates.editor.masterTab', 'Master Content'),
      },
      ...CHANNEL_SELECT_OPTIONS.map((ch) => {
        const hasOverride = Boolean(formData.channel_overrides?.[ch.value]?.trim());
        return {
          value: ch.value,
          label: `${ch.label} Override`,
          badge: hasOverride ? 'Customized' : undefined,
        };
      }),
    ],
    [formData.channel_overrides, t]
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
      ? formData.body
      : formData.channel_overrides?.[activeContentChannel] || '';

  const updateActiveTextValue = (nextValue: string) => {
    if (activeContentChannel === 'MASTER') {
      setFormData((prev) => ({ ...prev, body: nextValue }));
    } else {
      setFormData((prev) => ({
        ...prev,
        channel_overrides: {
          ...(prev.channel_overrides || {}),
          [activeContentChannel]: nextValue,
        },
      }));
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
      ? formData.body
      : formData.channel_overrides?.[activeContentChannel] || formData.body;

  const liveMergedSubject = useMemo(
    () => mergeNotificationTemplate(formData.subject || '', SAMPLE_PREVIEW_CONTEXT),
    [formData.subject]
  );

  const liveMergedBody = useMemo(
    () => mergeNotificationTemplate(activePreviewSource || '', SAMPLE_PREVIEW_CONTEXT),
    [activePreviewSource]
  );

  const smsMetrics = useMemo(
    () => computeSmsMetrics(liveMergedBody || formData.body),
    [liveMergedBody, formData.body]
  );

  const handleServerVerify = async () => {
    if (!formData.body.trim()) return;
    setVerifyingServer(true);
    try {
      const cleanedOverrides: Record<string, string> = {};
      Object.entries(formData.channel_overrides || {}).forEach(([k, v]) => {
        if (typeof v === 'string' && v.trim()) {
          cleanedOverrides[k] = v;
        }
      });
      const res = await previewNotificationTemplate({
        subject: formData.subject,
        body: formData.body,
        channel_overrides: cleanedOverrides,
        scope_id: formData.scope_id,
      });
      setServerPreview(res);
    } catch (err: any) {
      showToast(err.message || 'Server preview failed', 'error');
    } finally {
      setVerifyingServer(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.body.trim()) {
      showToast(
        t('templates.editor.requiredError', 'Template name and master message body are required'),
        'error'
      );
      return;
    }

    const cleanedOverrides: Record<string, string> = {};
    Object.entries(formData.channel_overrides || {}).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) {
        cleanedOverrides[k] = v;
      }
    });

    const resolvedScope = resolveNotificationScopeByEvent(formData.event_type, formData.scope_id);

    const payload: TemplateFormData = {
      ...formData,
      scope_id: resolvedScope.id,
      default_channels:
        formData.default_channels.length > 0 ? formData.default_channels : INITIAL_CHANNELS,
      channel_overrides: cleanedOverrides,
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
      onSubmit={handleSubmit}
      className="@container space-y-6 pt-2"
      footer={
        <DrawerFooter
          onCancel={onCancel}
          isLoading={saving}
          submitText={
            template
              ? t('templates.editor.saveChanges', 'Save Template Changes')
              : t('templates.editor.createBtn', 'Create Smart Template')
          }
          autoSaveStatus={!template ? autoSaveStatus : undefined}
          lastSavedAt={!template ? lastSavedAt : undefined}
        />
      }
    >
      {/* 1. Identity & Channels */}
      <DrawerSection
        icon={TemplateIcon}
        title={t('templates.editor.identitySection', 'Template Identity & Channels')}
      >
        <CustomInput
          label={t('templates.editor.nameLabel', 'Template Name')}
          placeholder={t('templates.editor.namePlaceholder', 'e.g. Student Absent Guardian SMS')}
          value={formData.name}
          onChange={(val: string) => setFormData((prev) => ({ ...prev, name: val }))}
          required
        />

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
          <CustomSelect
            label="Event Trigger"
            options={eventOptions}
            value={formData.event_type}
            searchable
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
          options={DEFAULT_CHANNEL_DROPDOWN_OPTIONS}
          value={defaultChannelSelectValue}
          placeholder="Select default channels..."
          onChange={handleDefaultChannelsChange}
        />
      </DrawerSection>

      {/* 2. Multi-Channel Content & Overrides */}
      <DrawerSection
        icon={SparklesIcon}
        title={t('templates.editor.channelsSection', 'Multi-Channel Content & Overrides')}
      >
        <CustomSelect
          label="Editing Channel"
          options={contentLayerOptions}
          value={activeContentChannel}
          showBadge={false}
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
                'e.g. Official Notice for {{student.name}}'
              )}
              value={formData.subject}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, subject: val }))}
            />

            {showKeyPalette && (
              <TagSelectorPills
                onInsertTag={handleInsertTag}
                scopeId={formData.scope_id}
                eventType={formData.event_type}
              />
            )}

            <div className="space-y-1.5">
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
                namespace="notification_template_studio"
                rows={6}
                value={formData.body}
                helperText={smsHelperLine}
                onChange={(val: string) => {
                  setFormData((prev) => ({ ...prev, body: val }));
                  requestAnimationFrame(() =>
                    autocomplete.inspectCaret(val, bodyRef.current?.selectionStart)
                  );
                }}
                onKeyUp={() =>
                  autocomplete.inspectCaret(formData.body, bodyRef.current?.selectionStart)
                }
                onKeyDown={(e) => autocomplete.handleKeyDown(e, bodyRef.current)}
                placeholder={t(
                  'templates.editor.bodyPlaceholder',
                  'Assalamu Alaikum {{guardian.name}}, ... Type {{ or { for DocLab Keys'
                )}
                required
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
          <div className="space-y-2">
            {showKeyPalette && (
              <TagSelectorPills
                onInsertTag={handleInsertTag}
                scopeId={formData.scope_id}
                eventType={formData.event_type}
              />
            )}

            <TemplateTextarea
              ref={overrideRef}
              label={`${activeContentChannel} Override Content`}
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
              namespace="notification_template_studio_overrides"
              rows={5}
              value={formData.channel_overrides?.[activeContentChannel] || ''}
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
                  formData.channel_overrides?.[activeContentChannel] || '',
                  overrideRef.current?.selectionStart
                )
              }
              onKeyDown={(e) => autocomplete.handleKeyDown(e, overrideRef.current)}
              placeholder={t(
                'templates.editor.overridePlaceholder',
                '{{channel}} custom text... Type { for DocLab Keys',
                { channel: activeContentChannel }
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
        badge={activeContentChannel}
      >
        <div className="rounded-3xl theme-bg-app p-4 space-y-2.5 border-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider theme-accent">
              {t('templates.editor.samplePreview', 'Instant Sample Merge')}
            </span>
          </div>

          {liveMergedSubject && (
            <div className="text-xs font-bold theme-text-primary">{liveMergedSubject}</div>
          )}

          <div className="text-xs theme-text-primary whitespace-pre-wrap leading-relaxed rounded-2xl theme-bg-surface p-3.5">
            {liveMergedBody || '--'}
          </div>

          {serverPreview?.channel_previews?.[
            activeContentChannel === 'MASTER' ? 'SMS' : activeContentChannel
          ] && (
            <div className="pt-1 space-y-1">
              <span className="text-[10px] font-semibold theme-text-secondary block">
                Server Verified Output (
                {activeContentChannel === 'MASTER' ? 'SMS' : activeContentChannel}):
              </span>
              <div className="text-[11px] theme-text-primary rounded-2xl bg-[var(--accent-main)]/10 p-3 whitespace-pre-wrap">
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
    </DrawerContainer>
  );
}
