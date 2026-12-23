import React, { useMemo, useState } from 'react';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { DrawerContainer, DrawerSection } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import TemplateTextarea from '@/components/ui/TemplateTextarea';
import { InlineTimePicker } from '@repo/ui';
import {
  BellIcon,
  FileTextIcon,
  SendIcon,
  UsersIcon,
  MessageSquareIcon,
  WhatsAppIcon,
  MailIcon,
  TelegramIcon,
  CheckIcon,
} from '@/components/ui/Icons';
import { sendManualBroadcast } from '@/modules/notifications/services/notificationApi';
import type { BroadcastAudience, TriggerChannel } from '@/modules/notifications/types';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  type AcademyAnnouncement,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type AnnouncementFormPayload,
  type AnnouncementPriority,
  type AnnouncementTargetCategory,
  type TargetingOptionItem,
} from '../types';

export type SelectOptionItem = TargetingOptionItem;

export interface AnnouncementFormDrawerProps {
  initialItem?: AcademyAnnouncement | null;
  targetCategoryOptions?: SelectOptionItem[];
  audienceGroupOptions?: SelectOptionItem[];
  roleOptions?: SelectOptionItem[];
  departmentOptions?: SelectOptionItem[];
  classOptions: SelectOptionItem[];
  sectionOptions?: SelectOptionItem[];
  onSave: (payload: AnnouncementFormPayload, existingId?: string) => Promise<void>;
  onClose: () => void;
}

function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractLocalDateISO(isoStr?: string | null): string {
  if (!isoStr) return '';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return String(isoStr).slice(0, 10);
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractLocalTime24(isoStr?: string | null): string {
  if (!isoStr) return '09:00';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return '09:00';
  const h = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function inferInitialTargetCategory(item?: AcademyAnnouncement | null): AnnouncementTargetCategory {
  if (item?.target_category) return item.target_category;
  if (item?.target_role) return 'ROLE';
  if (item?.target_department) return 'DEPARTMENT';
  if (item?.target_section) return 'SECTION';
  if (item?.target_class) return 'CLASS';
  if (item?.audience && item.audience !== 'ALL') return 'AUDIENCE';
  return 'ALL';
}

export const AnnouncementFormDrawer: React.FC<AnnouncementFormDrawerProps> = ({
  initialItem,
  targetCategoryOptions = [],
  audienceGroupOptions = [],
  roleOptions = [],
  departmentOptions = [],
  classOptions,
  sectionOptions = [],
  onSave,
  onClose,
}) => {
  const { showToast } = useToast();
  const { t } = useTranslation('announcements');

  const isEditing = Boolean(initialItem?.id);
  const todayISO = useMemo(() => getTodayLocalISO(), []);

  const [title, setTitle] = useState<string>(initialItem?.title || '');
  const [body, setBody] = useState<string>(initialItem?.body || '');
  const [priority, setPriority] = useState<AnnouncementPriority>(
    initialItem?.priority || 'NORMAL'
  );
  const [category, setCategory] = useState<AnnouncementCategory>(
    initialItem?.category || 'GENERAL'
  );
  const [targetCategory, setTargetCategory] = useState<AnnouncementTargetCategory>(
    () => inferInitialTargetCategory(initialItem)
  );
  const [audience, setAudience] = useState<AnnouncementAudience>(() =>
    initialItem?.audience && initialItem.audience !== 'ALL'
      ? initialItem.audience
      : audienceGroupOptions[0]?.value || ''
  );
  const [targetRole, setTargetRole] = useState<string>(
    initialItem?.target_role ? String(initialItem.target_role) : ''
  );
  const [targetDepartment, setTargetDepartment] = useState<string>(
    initialItem?.target_department ? String(initialItem.target_department) : ''
  );
  const [targetClass, setTargetClass] = useState<string>(
    initialItem?.target_class ? String(initialItem.target_class) : ''
  );
  const [targetSection, setTargetSection] = useState<string>(
    initialItem?.target_section ? String(initialItem.target_section) : ''
  );
  const [expiresAt, setExpiresAt] = useState<string>(
    initialItem?.expires_at ? initialItem.expires_at.slice(0, 10) : ''
  );
  const [isPinned, setIsPinned] = useState<boolean>(initialItem?.is_pinned ?? false);
  const [isPublished, setIsPublished] = useState<boolean>(initialItem?.is_published ?? true);
  const [scheduleDate, setScheduleDate] = useState<string>(() =>
    extractLocalDateISO(initialItem?.scheduled_publish_at)
  );
  const [scheduleTime, setScheduleTime] = useState<string>(() =>
    extractLocalTime24(initialItem?.scheduled_publish_at)
  );
  const [notifyInApp, setNotifyInApp] = useState<boolean>(
    initialItem?.notify_in_app ?? !isEditing
  );
  const [externalChannels, setExternalChannels] = useState<TriggerChannel[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const EXTERNAL_CHANNEL_OPTIONS: Array<{
    id: TriggerChannel;
    labelKey: string;
    fallback: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'SMS', labelKey: 'channelSms', fallback: 'SMS', Icon: MessageSquareIcon },
    { id: 'WHATSAPP', labelKey: 'channelWhatsapp', fallback: 'WhatsApp', Icon: WhatsAppIcon },
    { id: 'EMAIL', labelKey: 'channelEmail', fallback: 'Email', Icon: MailIcon },
    { id: 'TELEGRAM', labelKey: 'channelTelegram', fallback: 'Telegram', Icon: TelegramIcon },
  ];

  const toggleExternalChannel = (ch: TriggerChannel) => {
    setExternalChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const priorityOptions = Object.values(ANNOUNCEMENT_PRIORITIES).map((p) => ({
    value: p.value,
    label: t(p.i18nKey, p.defaultLabel),
  }));

  const categoryOptions = Object.values(ANNOUNCEMENT_CATEGORIES).map((c) => ({
    value: c.value,
    label: t(c.i18nKey, c.defaultLabel),
  }));

  const resolvedTargetCategoryOptions = useMemo(() => {
    if (targetCategoryOptions.length > 0) {
      return targetCategoryOptions.map((tc) => ({
        value: tc.value,
        label: tc.i18n_key ? t(tc.i18n_key, tc.label) : tc.label,
      }));
    }
    return [{ value: 'ALL', label: t('targetCatAll', 'All Campus (Everyone)') }];
  }, [targetCategoryOptions, t]);

  const resolvedAudienceGroupOptions = useMemo(
    () =>
      audienceGroupOptions
        .filter((a) => a.value !== 'ALL')
        .map((a) => ({
          value: a.value,
          label: a.i18n_key ? t(a.i18n_key, a.label) : a.label,
        })),
    [audienceGroupOptions, t]
  );

  const handleTargetCategoryChange = (nextCategory: AnnouncementTargetCategory) => {
    const resolved = nextCategory || 'ALL';
    setTargetCategory(resolved);
    if (resolved === 'AUDIENCE' && (!audience || audience === 'ALL')) {
      setAudience(resolvedAudienceGroupOptions[0]?.value || '');
    }
  };

  const renderDynamicTargetControl = () => {
    switch (targetCategory) {
      case 'AUDIENCE':
        return (
          <CustomSelect
            label={t('fieldAudience', 'Target Group')}
            value={audience}
            onChange={(val: AnnouncementAudience) => setAudience(val || '')}
            options={resolvedAudienceGroupOptions}
            searchable={false}
          />
        );
      case 'ROLE':
        return (
          <CustomSelect
            label={t('fieldTargetRole', 'Target Role')}
            value={targetRole}
            onChange={(val: string) => setTargetRole(val || '')}
            options={roleOptions}
            placeholder={t('selectRolePlaceholder', 'Select role')}
            searchable
          />
        );
      case 'DEPARTMENT':
        return (
          <CustomSelect
            label={t('fieldTargetDepartment', 'Target Department')}
            value={targetDepartment}
            onChange={(val: string) => setTargetDepartment(val || '')}
            options={departmentOptions}
            placeholder={t('selectDepartmentPlaceholder', 'Select department')}
            searchable
          />
        );
      case 'CLASS':
        return (
          <CustomSelect
            label={t('fieldTargetClass', 'Target Class')}
            value={targetClass}
            onChange={(val: string) => setTargetClass(val || '')}
            options={classOptions}
            placeholder={t('selectClassPlaceholder', 'Select class')}
            searchable
          />
        );
      case 'SECTION':
        return (
          <CustomSelect
            label={t('fieldTargetSection', 'Target Section')}
            value={targetSection}
            onChange={(val: string) => setTargetSection(val || '')}
            options={sectionOptions}
            placeholder={t('selectSectionPlaceholder', 'Select section')}
            searchable
          />
        );
      default:
        return null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      showToast(
        t('validationRequired', 'Please provide both a headline and notice details.'),
        'warning'
      );
      return;
    }

    if (
      (targetCategory === 'ROLE' && !targetRole) ||
      (targetCategory === 'DEPARTMENT' && !targetDepartment) ||
      (targetCategory === 'CLASS' && !targetClass) ||
      (targetCategory === 'SECTION' && !targetSection)
    ) {
      showToast(
        t(
          'validationTargetRequired',
          'Please select a target entry for the selected target category.'
        ),
        'warning'
      );
      return;
    }

    let scheduledPublishISO: string | null = null;
    if (!isPublished && scheduleDate) {
      const timePart = scheduleTime || '09:00';
      const combined = new Date(`${scheduleDate}T${timePart}:00`);
      if (Number.isNaN(combined.getTime()) || combined.getTime() <= Date.now()) {
        showToast(
          t(
            'validationSchedulePast',
            'Scheduled publish date and time must be in the future.'
          ),
          'warning'
        );
        return;
      }
      scheduledPublishISO = combined.toISOString();
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          body: body.trim(),
          category,
          priority,
          target_category: targetCategory,
          audience:
            targetCategory === 'ALL'
              ? 'ALL'
              : targetCategory === 'AUDIENCE'
              ? audience
              : targetCategory === 'CLASS' || targetCategory === 'SECTION'
              ? 'STUDENTS'
              : 'ALL',
          target_role: targetCategory === 'ROLE' ? targetRole || null : null,
          target_department: targetCategory === 'DEPARTMENT' ? targetDepartment || null : null,
          target_class: targetCategory === 'CLASS' ? targetClass || null : null,
          target_section: targetCategory === 'SECTION' ? targetSection || null : null,
          is_pinned: isPinned,
          is_published: isPublished,
          notify_in_app: notifyInApp,
          scheduled_publish_at: scheduledPublishISO,
          expires_at: expiresAt ? `${expiresAt}T23:59:59Z` : null,
        },
        initialItem?.id
      );

      // Dispatch unified external multi-channel broadcast when publishing immediately
      if (isPublished && externalChannels.length > 0) {
        let broadcastAudience: BroadcastAudience = 'ALL';
        if (targetCategory === 'AUDIENCE') {
          if (audience === 'TEACHERS') broadcastAudience = 'TEACHERS';
          else if (audience === 'STAFF') broadcastAudience = 'STAFF';
          else if (audience === 'STUDENTS') broadcastAudience = 'STUDENTS';
        } else if (targetCategory === 'DEPARTMENT' || targetCategory === 'CLASS') {
          broadcastAudience = 'CLASS';
        } else if (targetCategory === 'SECTION') {
          broadcastAudience = 'SECTION';
        }

        try {
          await sendManualBroadcast({
            target_audience: broadcastAudience,
            department_id: targetCategory === 'DEPARTMENT' ? targetDepartment || undefined : undefined,
            class_id: targetCategory === 'CLASS' ? targetClass || undefined : undefined,
            section_id: targetCategory === 'SECTION' ? targetSection || undefined : undefined,
            channels: externalChannels,
            title: title.trim(),
            message: body.trim(),
            notification_type: priority === 'URGENT' ? 'ALERT' : priority === 'IMPORTANT' ? 'WARNING' : 'INFO',
            action_url: '/announcements',
          });
          showToast(
            t('broadcastDispatchedSuccess', 'Also dispatched via {{channels}}', {
              channels: externalChannels.join(', '),
            }),
            'success'
          );
        } catch (err: any) {
          showToast(
            err?.message || t('broadcastDispatchedFailed', 'Announcement saved, but external channel broadcast failed.'),
            'warning'
          );
        }
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitLabel = isEditing
    ? t('updateSubmit', 'Update Announcement')
    : isPublished
    ? t('publishSubmit', 'Publish Announcement')
    : scheduleDate
    ? t('scheduleSubmit', 'Schedule Announcement')
    : t('saveDraftSubmit', 'Save Draft');

  return (
    <DrawerContainer
      padding="none"
      footer={
        <div className="flex items-center justify-end gap-2.5 w-full">
          <CustomButton variant="sub" size="sm" onClick={onClose} disabled={isSubmitting}>
            {t('cancel', 'Cancel')}
          </CustomButton>
          <CustomButton
            type="submit"
            form="academy-announcement-form"
            variant="primary"
            size="sm"
            icon={SendIcon}
            loading={isSubmitting}
            loadingText={t('saving', 'Saving...')}
          >
            {submitLabel}
          </CustomButton>
        </div>
      }
    >
      <form
        id="academy-announcement-form"
        onSubmit={handleSubmit}
        className="@container space-y-6 pt-2"
      >
        {/* Section 1: Content */}
        <DrawerSection
          title={t('sectionContentHeading', 'Announcement Content')}
          icon={FileTextIcon}
          variant="streamlined"
        >
          <CustomInput
            label={t('fieldTitle', 'Announcement Headline')}
            required
            value={title}
            onChange={(val: string) => setTitle(String(val || ''))}
            placeholder={t(
              'fieldTitlePlaceholder',
              'e.g. Terminal Examination Schedule & Guidelines'
            )}
          />

          <TemplateTextarea
            label={t('fieldBody', 'Notice Details')}
            required
            rows={9}
            moduleKey="announcements"
            namespace="announcements"
            category="general"
            scopeMode="tenant"
            textareaClassName="min-h-[190px]"
            value={body}
            onChange={(val: string) => setBody(String(val || ''))}
            placeholder={t('fieldBodyPlaceholder', 'Write the full announcement details clearly...')}
          />
        </DrawerSection>

        {/* Section 2: Targeting & Classification */}
        <DrawerSection
          title={t('sectionTargetingHeading', 'Targeting & Classification')}
          icon={UsersIcon}
          variant="streamlined"
        >
          {/* Priority Level & Category always on 1 line even on small screens */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <CustomSelect
              label={t('fieldPriority', 'Priority Level')}
              value={priority}
              onChange={(val: AnnouncementPriority) => setPriority(val || 'NORMAL')}
              options={priorityOptions}
              searchable={false}
            />
            <CustomSelect
              label={t('fieldCategory', 'Category')}
              value={category}
              onChange={(val: AnnouncementCategory) => setCategory(val || 'GENERAL')}
              options={categoryOptions}
              searchable={false}
            />
          </div>

          {/* Target Category + dynamic sibling dropdown on the same 1 line */}
          <div
            className={
              targetCategory === 'ALL'
                ? 'grid grid-cols-1'
                : 'grid grid-cols-2 gap-2.5 sm:gap-3'
            }
          >
            <CustomSelect
              label={t('fieldTargetCategory', 'Target Category')}
              value={targetCategory}
              onChange={(val: AnnouncementTargetCategory) => handleTargetCategoryChange(val)}
              options={resolvedTargetCategoryOptions}
              searchable={false}
            />
            {renderDynamicTargetControl()}
          </div>

          {/* Expiry Date reusing project calendar picker */}
          <ReusableCalendar
            label={t('fieldExpiresAt', 'Expiry Date (Optional)')}
            optional
            clearable
            selectedDate={expiresAt}
            onSelectDate={(val: string) => setExpiresAt(val || '')}
            minDate={todayISO}
            placeholder={t('selectExpiryDate', 'Select expiry date')}
          />
        </DrawerSection>

        {/* Section 3: Publishing Options */}
        <DrawerSection
          title={t('sectionPublishingHeading', 'Delivery & Visibility')}
          icon={BellIcon}
          variant="streamlined"
          bodyClassName="space-y-2.5"
        >
          <div className="p-3.5 rounded-2xl theme-bg-app border-0">
            <CustomCheckbox
              checked={isPinned}
              onChange={(checked: boolean) => setIsPinned(checked)}
              label={t('optionPinTop', 'Pin to top of notice board')}
              description={t(
                'optionPinTopDesc',
                'Keep highlighted above standard announcements and on dashboards'
              )}
            />
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-3">
            <CustomCheckbox
              checked={isPublished}
              onChange={(checked: boolean) => setIsPublished(checked)}
              label={t('optionPublishNow', 'Publish immediately')}
              description={t(
                'optionPublishNowDesc',
                'Visible immediately to recipients (uncheck to schedule or save draft)'
              )}
            />

            {!isPublished && (
              <div className="pt-2 space-y-2 animate-fade-in">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <ReusableCalendar
                    label={t('fieldPublishDate', 'Publish Date')}
                    clearable
                    selectedDate={scheduleDate}
                    onSelectDate={(val: string) => setScheduleDate(val || '')}
                    minDate={todayISO}
                    placeholder={t('selectPublishDate', 'Select publish date')}
                  />
                  <InlineTimePicker
                    label={t('fieldPublishTime', 'Publish Time')}
                    value={scheduleTime}
                    onChange={(val: string) => setScheduleTime(val || '09:00')}
                    size="md"
                  />
                </div>
                <p className="text-[11px] theme-text-secondary">
                  {t(
                    'schedulePublishHint',
                    'Pick a date and time to schedule auto-publish, or leave empty to save as draft.'
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-3">
            <CustomCheckbox
              checked={notifyInApp}
              onChange={(checked: boolean) => setNotifyInApp(checked)}
              label={t('optionNotifyInApp', 'Send in-app notification alert')}
              description={t(
                'optionNotifyInAppDesc',
                'Deliver instant in-app bell notification to matching members'
              )}
            />

            {isPublished && (
              <div className="pt-2 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary block">
                  {t('externalChannelsHeading', 'Also notify via external channels (Optional)')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {EXTERNAL_CHANNEL_OPTIONS.map(({ id, labelKey, fallback, Icon }) => {
                    const isChecked = externalChannels.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleExternalChannel(id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border-0 ring-0 transition-all cursor-pointer text-start ${
                          isChecked
                            ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 theme-accent font-semibold'
                            : 'theme-bg-surface hover:theme-bg-elevated/50 theme-text-secondary'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="text-xs truncate">{t(labelKey, fallback)}</span>
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'theme-bg-accent theme-accent-text'
                              : 'theme-bg-app opacity-60'
                          }`}
                        >
                          {isChecked && <CheckIcon className="w-2.5 h-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </DrawerSection>
      </form>
    </DrawerContainer>
  );
};

export default AnnouncementFormDrawer;
