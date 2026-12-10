import React, { useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  BellIcon,
  FileTextIcon,
  SendIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  type AcademyAnnouncement,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type AnnouncementFormPayload,
  type AnnouncementPriority,
} from '../types';

export interface AnnouncementFormDrawerProps {
  initialItem?: AcademyAnnouncement | null;
  classOptions: Array<{ value: string; label: string }>;
  onSave: (payload: AnnouncementFormPayload, existingId?: string) => Promise<void>;
  onClose: () => void;
}

export const AnnouncementFormDrawer: React.FC<AnnouncementFormDrawerProps> = ({
  initialItem,
  classOptions,
  onSave,
  onClose,
}) => {
  const { showToast } = useToast();
  const { t } = useTranslation('announcements');

  const isEditing = Boolean(initialItem?.id);

  const [title, setTitle] = useState<string>(initialItem?.title || '');
  const [body, setBody] = useState<string>(initialItem?.body || '');
  const [category, setCategory] = useState<AnnouncementCategory>(
    initialItem?.category || 'GENERAL'
  );
  const [priority, setPriority] = useState<AnnouncementPriority>(
    initialItem?.priority || 'NORMAL'
  );
  const [audience, setAudience] = useState<AnnouncementAudience>(
    initialItem?.audience || 'ALL'
  );
  const [targetClass, setTargetClass] = useState<string>(
    initialItem?.target_class ? String(initialItem.target_class) : ''
  );
  const [expiresAt, setExpiresAt] = useState<string>(
    initialItem?.expires_at ? initialItem.expires_at.slice(0, 10) : ''
  );
  const [isPinned, setIsPinned] = useState<boolean>(initialItem?.is_pinned ?? false);
  const [isPublished, setIsPublished] = useState<boolean>(initialItem?.is_published ?? true);
  const [notifyInApp, setNotifyInApp] = useState<boolean>(
    initialItem?.notify_in_app ?? !isEditing
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const categoryOptions = Object.values(ANNOUNCEMENT_CATEGORIES).map((c) => ({
    value: c.value,
    label: t(c.i18nKey, c.defaultLabel),
  }));

  const priorityOptions = Object.values(ANNOUNCEMENT_PRIORITIES).map((p) => ({
    value: p.value,
    label: t(p.i18nKey, p.defaultLabel),
  }));

  const audienceOptions = Object.values(ANNOUNCEMENT_AUDIENCES).map((a) => ({
    value: a.value,
    label: t(a.i18nKey, a.defaultLabel),
  }));

  const fullClassOptions = [
    { value: '', label: t('allClasses', 'All Classes (Campus-wide)') },
    ...classOptions,
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      showToast(
        t('validationRequired', 'Please provide both a headline and notice details.'),
        'warning'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          body: body.trim(),
          category,
          priority,
          audience,
          target_class: targetClass || null,
          is_pinned: isPinned,
          is_published: isPublished,
          notify_in_app: notifyInApp,
          expires_at: expiresAt ? `${expiresAt}T23:59:59Z` : null,
        },
        initialItem?.id
      );
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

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
            {isEditing
              ? t('updateSubmit', 'Update Announcement')
              : isPublished
              ? t('publishSubmit', 'Publish Announcement')
              : t('saveDraftSubmit', 'Save Draft')}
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
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <FileTextIcon className="w-4 h-4 theme-accent" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('sectionContentHeading', 'Announcement Content')}
            </h4>
          </div>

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

          <CustomInput
            label={t('fieldBody', 'Notice Details')}
            required
            rows={6}
            autoResize
            value={body}
            onChange={(val: string) => setBody(String(val || ''))}
            placeholder={t('fieldBodyPlaceholder', 'Write the full announcement details clearly...')}
          />
        </div>

        {/* Section 2: Targeting & Classification */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2">
            <UsersIcon className="w-4 h-4 theme-accent" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('sectionTargetingHeading', 'Targeting & Classification')}
            </h4>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label={t('fieldCategory', 'Category')}
              value={category}
              onChange={(val: AnnouncementCategory) => setCategory(val || 'GENERAL')}
              options={categoryOptions}
              searchable={false}
            />
            <CustomSelect
              label={t('fieldPriority', 'Priority Level')}
              value={priority}
              onChange={(val: AnnouncementPriority) => setPriority(val || 'NORMAL')}
              options={priorityOptions}
              searchable={false}
            />
            <CustomSelect
              label={t('fieldAudience', 'Target Audience')}
              value={audience}
              onChange={(val: AnnouncementAudience) => setAudience(val || 'ALL')}
              options={audienceOptions}
              searchable={false}
            />
            <CustomSelect
              label={t('fieldTargetClass', 'Target Class')}
              value={targetClass}
              onChange={(val: string) => setTargetClass(val || '')}
              options={fullClassOptions}
              searchable
            />
          </div>

          <CustomInput
            type="date"
            label={t('fieldExpiresAt', 'Expiry Date (Optional)')}
            optional
            value={expiresAt}
            onChange={(val: string) => setExpiresAt(String(val || ''))}
          />
        </div>

        {/* Section 3: Publishing Options */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1">
            <BellIcon className="w-4 h-4 theme-accent" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('sectionPublishingHeading', 'Delivery & Visibility')}
            </h4>
          </div>

          <div className="space-y-2.5">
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

            <div className="p-3.5 rounded-2xl theme-bg-app border-0">
              <CustomCheckbox
                checked={isPublished}
                onChange={(checked: boolean) => setIsPublished(checked)}
                label={t('optionPublishNow', 'Publish immediately')}
                description={t(
                  'optionPublishNowDesc',
                  'Visible to selected target audience right away (uncheck to save as draft)'
                )}
              />
            </div>

            <div className="p-3.5 rounded-2xl theme-bg-app border-0">
              <CustomCheckbox
                checked={notifyInApp}
                onChange={(checked: boolean) => setNotifyInApp(checked)}
                label={t('optionNotifyInApp', 'Send in-app notification alert')}
                description={t(
                  'optionNotifyInAppDesc',
                  'Deliver instant in-app bell notification to matching members'
                )}
              />
            </div>
          </div>
        </div>
      </form>
    </DrawerContainer>
  );
};

export default AnnouncementFormDrawer;
