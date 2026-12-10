import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import IconButton from '@/components/ui/IconButton';
import TemplateTextarea from '@/components/ui/TemplateTextarea';
import {
  SendIcon,
  SparklesIcon,
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RefreshIcon,
  ClockIcon,
  EyeIcon,
} from '@/components/ui/Icons';
import TagSelectorPills from '../templates/TagSelectorPills';
import MergeTokenAutocompletePopover from '../templates/MergeTokenAutocompletePopover';
import { useMergeTokenAutocomplete } from '../templates/useMergeTokenAutocomplete';
import {
  getTemplates,
  sendQuickNotification,
} from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useNotificationsAdminTranslation } from '../../locales';
import {
  resolveNotificationScopeByEvent,
  SAMPLE_PREVIEW_CONTEXT,
} from '../../utils/notificationScopeRegistry';
import {
  computeSmsMetrics,
  mergeNotificationTemplate,
} from '../../utils/templateMergeAdapter';
import type {
  NotificationTemplate,
  NotificationType,
  QuickNotificationPreviewItem,
  TriggerChannel,
} from '../../types';

export interface QuickNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  scopeId?: string;
  eventType?: string;
  title?: string;
  studentIds?: number[];
  staffIds?: number[];
  customRecipients?: Record<string, any>[];
  extraContext?: Record<string, any>;
  defaultChannels?: TriggerChannel[];
  defaultTemplateId?: string | null;
  notificationType?: NotificationType;
  actionUrl?: string;
  onSuccess?: (result: { status: string; message?: string; dispatched_count?: number }) => void;
}

const ALL_CONCRETE_CHANNELS: TriggerChannel[] = [
  'IN_APP',
  'SMS',
  'WHATSAPP',
  'EMAIL',
  'TELEGRAM',
];

const CHANNEL_SELECT_OPTIONS = [
  { value: 'ALL', label: 'All Channels' },
  { value: 'IN_APP', label: 'In-App Bell' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'TELEGRAM', label: 'Telegram' },
];

/**
 * Reusable One-Click DocLab Smart Notification Modal.
 * Reuses project CustomSelect (multi-select channels + template picker), CustomInput,
 * TemplateTextarea, IconButton, and CustomButton across Attendance, Directory, and Hifz Progress.
 */
export default function QuickNotificationModal({
  isOpen,
  onClose,
  scopeId = 'student_absent',
  eventType,
  title,
  studentIds = [],
  staffIds = [],
  customRecipients = [],
  extraContext = {},
  defaultChannels,
  defaultTemplateId = null,
  notificationType = 'INFO',
  actionUrl = '',
  onSuccess,
}: QuickNotificationModalProps) {
  const { showToast } = useToast();
  const { t, formatNumber } = useNotificationsAdminTranslation();
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const scopeBlueprint = useMemo(
    () => resolveNotificationScopeByEvent(eventType, scopeId),
    [eventType, scopeId]
  );

  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [channels, setChannels] = useState<TriggerChannel[]>(defaultChannels || ['IN_APP', 'SMS']);
  const [scheduledFor, setScheduledFor] = useState<string>('');
  const [showKeyPalette, setShowKeyPalette] = useState<boolean>(false);

  const [previews, setPreviews] = useState<QuickNotificationPreviewItem[]>([]);
  const [previewIdx, setPreviewIdx] = useState<number>(0);
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(false);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);

  const recipientTotalCount = useMemo(() => {
    const sCount = Array.isArray(studentIds) ? studentIds.length : 0;
    const stCount = Array.isArray(staffIds) ? staffIds.length : 0;
    const cCount = Array.isArray(customRecipients) ? customRecipients.length : 0;
    return sCount + stCount + cCount;
  }, [studentIds, staffIds, customRecipients]);

  const applyTemplateSelection = useCallback(
    (tpl: NotificationTemplate | undefined) => {
      if (!tpl) return;
      setSelectedTemplateId(tpl.id);
      setSubject(tpl.subject || tpl.name || '');
      setBody(tpl.body || '');
      if (!defaultChannels && Array.isArray(tpl.default_channels) && tpl.default_channels.length > 0) {
        setChannels(tpl.default_channels);
      }
    },
    [defaultChannels]
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingTemplates(true);

    getTemplates()
      .then((list) => {
        if (!active) return;
        setTemplates(list);

        const matched =
          (defaultTemplateId && list.find((tpl) => tpl.id === defaultTemplateId)) ||
          list.find((tpl) => tpl.scope_id === scopeId && tpl.is_quick_action) ||
          list.find((tpl) => tpl.scope_id === scopeId) ||
          list.find((tpl) => tpl.event_type === (eventType || scopeBlueprint.eventType)) ||
          list[0];

        if (matched) {
          applyTemplateSelection(matched);
        } else {
          setSubject(scopeBlueprint.name);
          setBody('Assalamu Alaikum {{guardian.name}}, notice regarding {{student.name}}.');
        }
      })
      .catch(() => {
        if (active) {
          setSubject(scopeBlueprint.name);
          setBody('Assalamu Alaikum {{guardian.name}}, notice regarding {{student.name}}.');
        }
      })
      .finally(() => {
        if (active) setLoadingTemplates(false);
      });

    return () => {
      active = false;
    };
  }, [
    isOpen,
    defaultTemplateId,
    scopeId,
    eventType,
    scopeBlueprint,
    applyTemplateSelection,
  ]);

  const fetchDryRunPreview = useCallback(async () => {
    if (!isOpen || !body.trim() || recipientTotalCount === 0) {
      setPreviews([]);
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await sendQuickNotification({
        scope_id: scopeBlueprint.id,
        event_type: eventType || scopeBlueprint.eventType,
        template_id: selectedTemplateId || null,
        channels,
        student_ids: studentIds,
        staff_ids: staffIds,
        custom_recipients: customRecipients,
        subject,
        body,
        extra_context: extraContext,
        notification_type: notificationType,
        action_url: actionUrl,
        dry_run: true,
      });
      setPreviews(Array.isArray(res.previews) ? res.previews : []);
      setPreviewIdx(0);
    } catch {
      // Keep client-side fallback preview smoothly if offline or rate-limited
    } finally {
      setLoadingPreview(false);
    }
  }, [
    isOpen,
    body,
    subject,
    recipientTotalCount,
    scopeBlueprint,
    eventType,
    selectedTemplateId,
    channels,
    studentIds,
    staffIds,
    customRecipients,
    extraContext,
    notificationType,
    actionUrl,
  ]);

  useEffect(() => {
    if (!isOpen || !body.trim() || recipientTotalCount === 0) return;
    const timer = setTimeout(() => {
      fetchDryRunPreview();
    }, 350);
    return () => clearTimeout(timer);
  }, [isOpen, body, subject, selectedTemplateId, recipientTotalCount]);

  const templateOptions = useMemo(() => {
    const sorted = [...templates].sort((a, b) => {
      const aMatch = a.scope_id === scopeId || a.event_type === scopeBlueprint.eventType ? 1 : 0;
      const bMatch = b.scope_id === scopeId || b.event_type === scopeBlueprint.eventType ? 1 : 0;
      return bMatch - aMatch;
    });

    return [
      { value: '', label: t('quickSend.noTemplateFallback', 'Custom Quick Message') },
      ...sorted.map((tpl) => ({
        value: tpl.id,
        label: tpl.name,
      })),
    ];
  }, [templates, scopeId, scopeBlueprint, t]);

  const autocomplete = useMergeTokenAutocomplete({
    value: body,
    onChange: setBody,
    scopeId: scopeBlueprint.id,
    eventType: eventType || scopeBlueprint.eventType,
    liveContext: { ...SAMPLE_PREVIEW_CONTEXT, ...extraContext },
  });

  const handleInsertTag = (token: string) => {
    const el = bodyRef.current;
    if (!el) {
      setBody((prev) => (prev ? `${prev} ${token}` : token));
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.substring(0, start) + token + body.substring(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const activeServerPreview = previews[previewIdx] || null;
  const localMergedSubject = useMemo(
    () => mergeNotificationTemplate(subject, { ...SAMPLE_PREVIEW_CONTEXT, ...extraContext }),
    [subject, extraContext]
  );
  const localMergedBody = useMemo(
    () => mergeNotificationTemplate(body, { ...SAMPLE_PREVIEW_CONTEXT, ...extraContext }),
    [body, extraContext]
  );

  const displayedPreviewSubject =
    activeServerPreview?.rendered_subject || localMergedSubject;
  const displayedPreviewBody =
    activeServerPreview?.rendered_body || localMergedBody;
  const smsStats = useMemo(
    () => computeSmsMetrics(displayedPreviewBody || body),
    [displayedPreviewBody, body]
  );

  const handleDispatch = async () => {
    if (recipientTotalCount === 0) {
      showToast(
        t('quickSend.noRecipientsWarning', 'No valid recipients selected for notification.'),
        'warning'
      );
      return;
    }
    if (channels.length === 0) {
      showToast('Please select at least one delivery channel.', 'warning');
      return;
    }
    if (!body.trim()) return;

    setSending(true);
    try {
      const res = await sendQuickNotification({
        scope_id: scopeBlueprint.id,
        event_type: eventType || scopeBlueprint.eventType,
        template_id: selectedTemplateId || null,
        channels,
        student_ids: studentIds,
        staff_ids: staffIds,
        custom_recipients: customRecipients,
        subject,
        body,
        extra_context: extraContext,
        notification_type: notificationType,
        action_url: actionUrl,
        scheduled_for: scheduledFor ? new Date(scheduledFor).toISOString() : null,
        dry_run: false,
      });

      showToast(
        res.message ||
          t(
            'quickSend.sentSummary',
            'Dispatched {{dispatched}} message(s) across selected channels.',
            { dispatched: formatNumber(res.dispatched_count || recipientTotalCount) }
          ),
        'success'
      );
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
      onSuccess?.(res);
      onClose();
    } catch (err: any) {
      showToast(err.message || t('quickSend.sendFailed', 'Failed to dispatch quick notification'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title || t('quickSend.modalTitle', 'One-Click Smart Notification')}
      subtitle={`${scopeBlueprint.name} Ã‚Â· ${t('quickSend.recipientsBadge', '{{count}} Recipient(s)', {
        count: formatNumber(recipientTotalCount),
      })}`}
      icon={SparklesIcon}
      size="3xl"
      footer={
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-[11px] font-mono theme-text-secondary">
            {formatNumber(smsStats.charCount)} chars Ã‚Â· {formatNumber(smsStats.smsSegments)} SMS
          </span>

          <div className="flex items-center gap-2">
            <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
              Cancel
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={scheduledFor ? ClockIcon : SendIcon}
              loading={sending}
              disabled={recipientTotalCount === 0 || !body.trim() || channels.length === 0 || loadingTemplates}
              onClick={handleDispatch}
            >
              {scheduledFor
                ? t('quickSend.scheduleLater', 'Schedule Dispatch')
                : t('quickSend.sendNow', 'Send Now ({{count}})', {
                    count: formatNumber(recipientTotalCount),
                  })}
            </CustomButton>
          </div>
        </div>
      }
    >
      <div className="@container space-y-5">
        {recipientTotalCount === 0 && (
          <div className="p-3.5 rounded-2xl theme-bg-app text-xs font-semibold theme-accent">
            {t(
              'quickSend.noRecipientsWarning',
              'No valid recipients selected for notification.'
            )}
          </div>
        )}

        {/* Template & Delivery Channels Dropdown Row */}
        <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-4">
          <CustomSelect
            label={t('quickSend.templateLabel', 'Select Smart Template')}
            options={templateOptions}
            value={selectedTemplateId}
            searchable
            onChange={(val: string) => {
              if (!val) {
                setSelectedTemplateId('');
                return;
              }
              const found = templates.find((tpl) => tpl.id === val);
              applyTemplateSelection(found);
            }}
          />

          <CustomSelect
            label={t('quickSend.channelsLabel', 'Delivery Channels')}
            icon={BellIcon}
            multiple
            options={CHANNEL_SELECT_OPTIONS}
            value={
              ALL_CONCRETE_CHANNELS.every((c) => channels.includes(c)) ? ['ALL'] : channels
            }
            placeholder="Select delivery channels..."
            onChange={(nextValues: string[]) => {
              const list = Array.isArray(nextValues) ? nextValues : [];
              setChannels(
                list.includes('ALL')
                  ? [...ALL_CONCRETE_CHANNELS]
                  : (list as TriggerChannel[])
              );
            }}
          />
        </div>

        {/* Editor + Preview Split */}
        <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-5">
          {/* Left: Subject, Key Palette toggle & Message */}
          <div className="@[760px]:col-span-7 space-y-3.5">
            <CustomInput
              label={t('quickSend.subjectLabel', 'Subject')}
              value={subject}
              onChange={(val: string) => setSubject(val)}
            />

            <div className="space-y-2">
              {showKeyPalette && (
                <TagSelectorPills
                  onInsertTag={handleInsertTag}
                  scopeId={scopeBlueprint.id}
                  eventType={eventType || scopeBlueprint.eventType}
                  compact
                />
              )}

              <TemplateTextarea
                ref={bodyRef}
                label={t('quickSend.bodyLabel', 'Message (DocLab Dynamic Keys Supported)')}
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
                namespace="quick_notification_messages"
                rows={6}
                value={body}
                placeholder={t(
                  'quickSend.bodyPlaceholder',
                  'Type your message... Type {{ or { for DocLab Keys'
                )}
                onChange={(val: string) => {
                  setBody(val);
                  requestAnimationFrame(() =>
                    autocomplete.inspectCaret(val, bodyRef.current?.selectionStart)
                  );
                }}
                onKeyUp={() =>
                  autocomplete.inspectCaret(body, bodyRef.current?.selectionStart)
                }
                onKeyDown={(e) => autocomplete.handleKeyDown(e, bodyRef.current)}
              />

              <MergeTokenAutocompletePopover
                isOpen={autocomplete.isOpen}
                suggestions={autocomplete.suggestions}
                selectedIndex={autocomplete.selectedIndex}
                onSelect={(item) => autocomplete.applySuggestion(item, bodyRef.current)}
              />
            </div>

            <CustomInput
              label={t('broadcast.scheduleLabel', 'Schedule Dispatch Time (Optional)')}
              type="datetime-local"
              size="sm"
              value={scheduledFor}
              onChange={(val: string) => setScheduledFor(val)}
              helperText={t('broadcast.scheduleHint', 'Leave empty to dispatch immediately')}
            />
          </div>

          {/* Right: Real Recipient Merged Preview Pager */}
          <div className="@[760px]:col-span-5 rounded-3xl theme-bg-app p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <EyeIcon className="w-4 h-4 theme-accent shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider theme-text-primary truncate">
                    {t('quickSend.previewHeader', 'Live Personalized Preview')}
                  </span>
                </div>
                <IconButton
                  type="button"
                  variant="card"
                  size="xs"
                  icon={RefreshIcon}
                  onClick={fetchDryRunPreview}
                  loading={loadingPreview}
                  title={t('quickSend.refreshPreview', 'Refresh Preview')}
                />
              </div>

              {previews.length > 0 && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl theme-bg-surface text-[11px]">
                  <div className="min-w-0">
                    <span className="font-bold theme-text-primary block truncate">
                      {activeServerPreview?.recipient_name || 'Recipient'}
                    </span>
                    <span className="text-[10px] theme-text-secondary block truncate">
                      {activeServerPreview?.recipient_identifier || 'Ã¢â‚¬â€'}
                    </span>
                  </div>

                  {previews.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <IconButton
                        type="button"
                        variant="app"
                        size="xs"
                        icon={ChevronLeftIcon}
                        disabled={previewIdx === 0}
                        onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                      />
                      <span className="text-[10px] font-mono px-1 theme-text-secondary">
                        {formatNumber(previewIdx + 1)}/{formatNumber(previews.length)}
                      </span>
                      <IconButton
                        type="button"
                        variant="app"
                        size="xs"
                        icon={ChevronRightIcon}
                        disabled={previewIdx >= previews.length - 1}
                        onClick={() => setPreviewIdx((i) => Math.min(previews.length - 1, i + 1))}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="p-3.5 rounded-2xl theme-bg-surface space-y-2">
                {displayedPreviewSubject && (
                  <div className="text-xs font-bold theme-text-primary">
                    {displayedPreviewSubject}
                  </div>
                )}
                <div className="text-xs theme-text-primary whitespace-pre-wrap leading-relaxed">
                  {displayedPreviewBody || 'Ã¢â‚¬â€'}
                </div>
              </div>
            </div>

            {activeServerPreview === null && (
              <p className="text-[10px] theme-text-secondary">
                {t(
                  'broadcast.previewSampleNote',
                  'Rendered live with sample recipient profile via DocLab Engine'
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
