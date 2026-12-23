import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import TemplateTextarea from '@/components/ui/TemplateTextarea';
import ReusableDateTimePicker from '@/components/common/ReusableDateTimePicker';
import {
  SendIcon,
  RadioTowerIcon,
  CalendarIcon,
  ClockIcon,
  TrashIcon,
  SparklesIcon,
} from '@/components/ui/Icons';
import BroadcastAudienceSelector from './BroadcastAudienceSelector';
import BroadcastChannelSelector from './BroadcastChannelSelector';
import BroadcastPreviewCard from './BroadcastPreviewCard';
import TagSelectorPills from '../templates/TagSelectorPills';
import MergeTokenAutocompletePopover from '../templates/MergeTokenAutocompletePopover';
import { useMergeTokenAutocomplete } from '../templates/useMergeTokenAutocomplete';
import {
  cancelScheduledNotificationJob,
  executeScheduledNotificationJobNow,
  getScheduledNotificationJobs,
  getTemplates,
  sendManualBroadcast,
} from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import { useNotificationsAdminTranslation } from '../../locales';
import type {
  ManualBroadcastPayload,
  NotificationTemplate,
  NotificationType,
  ScheduledNotificationJob,
} from '../../types';

const NOTIFICATION_TYPE_OPTIONS = [
  { value: 'INFO', label: 'Standard Information (INFO)' },
  { value: 'SUCCESS', label: 'Verified / Success Notice (SUCCESS)' },
  { value: 'WARNING', label: 'Important Reminder (WARNING)' },
  { value: 'ALERT', label: 'Urgent Emergency Alert (ALERT)' },
];

export default function ManualBroadcastTab() {
  const { showToast } = useToast();
  const { t, formatNumber, formatDate } = useNotificationsAdminTranslation();
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [scheduledJobs, setScheduledJobs] = useState<ScheduledNotificationJob[]>([]);
  const [showKeyPalette, setShowKeyPalette] = useState<boolean>(false);

  const [payload, setPayload] = useState<ManualBroadcastPayload>({
    target_audience: 'ALL',
    department_id: '',
    class_id: '',
    section_id: '',
    student_ids: [],
    staff_ids: [],
    template_id: null,
    scope_id: 'general_broadcast',
    channels: ['IN_APP', 'SMS'],
    title: 'Institutional Announcement',
    message: '',
    notification_type: 'INFO',
    action_url: '',
    scheduled_for: '',
  });

  const [sending, setSending] = useState<boolean>(false);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);

  const loadAuxData = useCallback(async () => {
    try {
      const [tplList, jobsList] = await Promise.all([
        getTemplates(),
        getScheduledNotificationJobs().catch(() => []),
      ]);
      setTemplates(tplList);
      setScheduledJobs(jobsList);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    loadAuxData();
  }, [loadAuxData]);

  const templateOptions = useMemo(
    () => [
      {
        value: '',
        label: t(
          'broadcast.templateLoaderPlaceholder',
          'Compose from scratch or pick a DocLab template...'
        ),
      },
      ...templates.map((tpl) => ({
        value: tpl.id,
        label: `${tpl.name} (${tpl.event_type.replace(/_/g, ' ')})`,
      })),
    ],
    [templates, t]
  );

  const handleSelectTemplate = (templateId: string) => {
    if (!templateId) {
      setPayload((prev) => ({ ...prev, template_id: null }));
      return;
    }
    const found = templates.find((tpl) => tpl.id === templateId);
    if (!found) return;
    setPayload((prev) => ({
      ...prev,
      template_id: found.id,
      scope_id: found.scope_id || prev.scope_id,
      title: found.subject || found.name || prev.title,
      message: found.body || prev.message,
      notification_type: found.notification_type || prev.notification_type,
      channels:
        Array.isArray(found.default_channels) && found.default_channels.length > 0
          ? found.default_channels
          : prev.channels,
      channel_overrides: found.channel_overrides || prev.channel_overrides,
    }));
  };

  const autocomplete = useMergeTokenAutocomplete({
    value: payload.message,
    onChange: (nextVal) => setPayload((prev) => ({ ...prev, message: nextVal })),
    scopeId: payload.scope_id,
  });

  const handleInsertTag = (tagToken: string) => {
    const el = messageRef.current;
    if (!el) {
      setPayload((prev) => ({
        ...prev,
        message: prev.message ? `${prev.message} ${tagToken}` : tagToken,
      }));
      return;
    }
    const start = el.selectionStart ?? payload.message.length;
    const end = el.selectionEnd ?? payload.message.length;
    const nextMsg =
      payload.message.substring(0, start) + tagToken + payload.message.substring(end);
    setPayload((prev) => ({ ...prev, message: nextMsg }));
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tagToken.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!payload.title.trim() || !payload.message.trim()) {
      showToast(
        t('broadcast.requiredError', 'Please provide both announcement title and message body'),
        'warning'
      );
      return;
    }
    if (payload.channels.length === 0) {
      showToast('Please select at least one dispatch channel', 'warning');
      return;
    }

    setSending(true);
    try {
      const submitPayload: ManualBroadcastPayload = {
        ...payload,
        scheduled_for: payload.scheduled_for
          ? new Date(payload.scheduled_for).toISOString()
          : null,
      };
      const res = await sendManualBroadcast(submitPayload);
      if (submitPayload.scheduled_for) {
        showToast(
          res.message || t('broadcast.scheduleSuccess', 'Broadcast job scheduled successfully'),
          'success'
        );
      } else {
        showToast(
          res.message || t('broadcast.dispatchSuccess', 'Broadcast dispatched across active channels'),
          'success'
        );
      }

      setPayload((prev) => ({
        ...prev,
        message: '',
        scheduled_for: '',
      }));
      loadAuxData();
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
    } catch (err: any) {
      showToast(err.message || 'Failed to dispatch broadcast', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleRunJobNow = async (jobId: string) => {
    setBusyJobId(jobId);
    try {
      await executeScheduledNotificationJobNow(jobId);
      showToast('Scheduled broadcast executed', 'success');
      loadAuxData();
      window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
    } catch (err: any) {
      showToast(err.message || 'Failed to execute job', 'error');
    } finally {
      setBusyJobId(null);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    setBusyJobId(jobId);
    try {
      await cancelScheduledNotificationJob(jobId);
      showToast('Scheduled job cancelled', 'success');
      loadAuxData();
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel job', 'error');
    } finally {
      setBusyJobId(null);
    }
  };

  return (
    <div className="@container space-y-6 animate-fade-in text-start">
      {/* Top Banner Guide */}
      <div className="p-5 rounded-3xl border-0 theme-bg-surface flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <RadioTowerIcon className="w-5 h-5 theme-accent shrink-0" />
            <h3 className="text-sm @[580px]:text-base font-bold theme-text-primary">
              {t('broadcast.title', 'Targeted Multi-Channel Broadcast')}
            </h3>
          </div>
          <p className="text-xs theme-text-secondary leading-relaxed max-w-2xl">
            {t(
              'broadcast.subtitle',
              'Send personalized announcements using DocLab smart templates to specific departments, classes, sections, students, or staff.'
            )}
          </p>
        </div>
      </div>

      <form onSubmit={handleSend} className="space-y-6">
        {/* Step 1: Audience */}
        <div className="p-5 rounded-3xl border-0 theme-bg-surface shadow-xs">
          <BroadcastAudienceSelector
            selectedAudience={payload.target_audience}
            selectedDepartmentId={payload.department_id || ''}
            selectedClassId={payload.class_id || ''}
            selectedSectionId={payload.section_id || ''}
            selectedStudentIds={payload.student_ids || []}
            selectedStaffIds={payload.staff_ids || []}
            onAudienceChange={(aud) => setPayload((prev) => ({ ...prev, target_audience: aud }))}
            onDepartmentChange={(deptId) =>
              setPayload((prev) => ({ ...prev, department_id: deptId }))
            }
            onClassChange={(clsId) => setPayload((prev) => ({ ...prev, class_id: clsId }))}
            onSectionChange={(secId) => setPayload((prev) => ({ ...prev, section_id: secId }))}
            onStudentIdsChange={(ids) => setPayload((prev) => ({ ...prev, student_ids: ids }))}
            onStaffIdsChange={(ids) => setPayload((prev) => ({ ...prev, staff_ids: ids }))}
          />
        </div>

        {/* Step 2: Channels */}
        <div className="p-5 rounded-3xl border-0 theme-bg-surface shadow-xs">
          <BroadcastChannelSelector
            selectedChannels={payload.channels}
            onChangeChannels={(chs) => setPayload((prev) => ({ ...prev, channels: chs }))}
          />
        </div>

        {/* Step 3: Content Composition & Live Preview */}
        <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-6">
          <div className="@[920px]:col-span-7 p-5 rounded-3xl border-0 theme-bg-surface space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary">
                3. {t('broadcast.bodyLabel', 'Announcement Body (Supports DocLab {{tags}})')}
              </label>

              <CustomButton
                type="button"
                variant="sub"
                size="xs"
                icon={SparklesIcon}
                onClick={() => setShowKeyPalette((prev) => !prev)}
              >
                {t('templates.keyPalette.title', 'DocLab Variable & Logic Palette')}
              </CustomButton>
            </div>

            {showKeyPalette && (
              <TagSelectorPills
                onInsertTag={handleInsertTag}
                scopeId={payload.scope_id}
                compact
              />
            )}

            <CustomSelect
              label={t('broadcast.templateLoader', 'Load from Smart Template (Optional)')}
              options={templateOptions}
              value={payload.template_id || ''}
              onChange={handleSelectTemplate}
            />

            <CustomInput
              label={t('broadcast.subjectLabel', 'Notification Subject / Heading')}
              placeholder={t(
                'broadcast.subjectPlaceholder',
                'e.g. Campus Holiday Notice for {{institution.name}}'
              )}
              value={payload.title}
              onChange={(val: string) => setPayload((prev) => ({ ...prev, title: val }))}
              required
            />

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
              <CustomSelect
                label={t('broadcast.urgencyLabel', 'Notice Urgency / Badge')}
                options={NOTIFICATION_TYPE_OPTIONS}
                value={payload.notification_type || 'INFO'}
                onChange={(val: string) =>
                  setPayload((prev) => ({
                    ...prev,
                    notification_type: val as NotificationType,
                  }))
                }
              />

              <CustomInput
                label={t('broadcast.actionUrlLabel', 'Action Link / URL (Optional)')}
                placeholder={t('broadcast.actionUrlPlaceholder', 'e.g. /academy/routines')}
                value={payload.action_url || ''}
                onChange={(val: string) =>
                  setPayload((prev) => ({ ...prev, action_url: val }))
                }
              />
            </div>

            <div className="space-y-1.5">
              <TemplateTextarea
                ref={messageRef}
                label={t('broadcast.bodyLabel', 'Announcement Body (Supports DocLab {{tags}})')}
                moduleKey="notifications"
                namespace="notification_broadcast_body"
                rows={6}
                value={payload.message}
                onChange={(val: string) => {
                  setPayload((prev) => ({ ...prev, message: val }));
                  requestAnimationFrame(() =>
                    autocomplete.inspectCaret(val, messageRef.current?.selectionStart)
                  );
                }}
                onKeyUp={() =>
                  autocomplete.inspectCaret(payload.message, messageRef.current?.selectionStart)
                }
                onKeyDown={(e) => autocomplete.handleKeyDown(e, messageRef.current)}
                placeholder={t(
                  'broadcast.bodyPlaceholder',
                  'Type your announcement or insert {{student.name}}, {{guardian.name}}...'
                )}
                required
              />
              <MergeTokenAutocompletePopover
                isOpen={autocomplete.isOpen}
                suggestions={autocomplete.suggestions}
                selectedIndex={autocomplete.selectedIndex}
                onSelect={(item) => autocomplete.applySuggestion(item, messageRef.current)}
              />
            </div>

            {/* Optional Schedule Field */}
            <div className="p-3.5 rounded-2xl theme-bg-app grid grid-cols-1 @[480px]:grid-cols-2 items-center gap-3">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
                <div>
                  <span className="text-xs font-semibold theme-text-primary block">
                    {t('broadcast.scheduleLabel', 'Schedule Dispatch Time (Optional)')}
                  </span>
                  <span className="text-[10px] theme-text-secondary">
                    {t('broadcast.scheduleHint', 'Leave empty to dispatch immediately')}
                  </span>
                </div>
              </div>
              <ReusableDateTimePicker
                size="sm"
                value={payload.scheduled_for || ''}
                onChange={(val: string) =>
                  setPayload((prev) => ({ ...prev, scheduled_for: val }))
                }
              />
            </div>
          </div>

          <div className="@[920px]:col-span-5 space-y-4">
            <BroadcastPreviewCard payload={payload} />

            <CustomButton
              type="submit"
              variant="primary"
              size="lg"
              icon={payload.scheduled_for ? ClockIcon : SendIcon}
              loading={sending}
              className="w-full justify-center"
            >
              {payload.scheduled_for
                ? t('broadcast.scheduleBtn', 'Schedule Broadcast Job')
                : t('broadcast.dispatchBtn', 'Dispatch Broadcast Now')}
            </CustomButton>
          </div>
        </div>
      </form>

      {/* Scheduled Broadcast Queue */}
      <div className="p-5 rounded-3xl border-0 theme-bg-surface shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClockIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('broadcast.queueTitle', 'Scheduled Broadcast Queue')}
            </h4>
          </div>
          <span className="text-[11px] font-semibold theme-text-secondary">
            {formatNumber(scheduledJobs.length)}
          </span>
        </div>

        {scheduledJobs.length === 0 ? (
          <p className="text-xs theme-text-secondary py-4 text-center rounded-2xl theme-bg-app">
            {t('broadcast.queueEmpty', 'No pending or recent scheduled broadcasts.')}
          </p>
        ) : (
          <div className="space-y-2">
            {scheduledJobs.slice(0, 8).map((job) => (
              <div
                key={job.id}
                className="p-3.5 rounded-2xl theme-bg-app flex flex-col @[580px]:flex-row @[580px]:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold theme-text-primary truncate">
                      {job.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent">
                      {job.status_display || job.status}
                    </span>
                  </div>
                  <p className="text-[11px] theme-text-secondary truncate">
                    {formatDate(job.scheduled_for)} Ã‚Â· {(job.channels || []).join(', ')} Ã‚Â·{' '}
                    {formatNumber(job.dispatched_count || 0)}/{formatNumber(job.total_recipients || 0)}
                  </p>
                </div>

                {job.status === 'PENDING' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <CustomButton
                      type="button"
                      variant="primary"
                      size="xs"
                      icon={SendIcon}
                      loading={busyJobId === job.id}
                      onClick={() => handleRunJobNow(job.id)}
                    >
                      {t('broadcast.runNow', 'Run Now')}
                    </CustomButton>
                    <CustomButton
                      type="button"
                      variant="sub"
                      size="xs"
                      icon={TrashIcon}
                      loading={busyJobId === job.id}
                      onClick={() => handleCancelJob(job.id)}
                    >
                      {t('broadcast.cancelJob', 'Cancel')}
                    </CustomButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
