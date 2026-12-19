import React, { useState, useEffect } from 'react';
import { DrawerContainer } from '@repo/ui';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import { ClassSelect, GroupSelect } from '@/components/selectors';
import { ChecklistIcon } from '@/components/ui/Icons';
import type {
  CreateHeadcountSessionPayload,
  HeadcountClassOption,
  HeadcountGroupOption,
} from '../types';

export interface NewInspectionDrawerProps {
  classes: HeadcountClassOption[];
  groups: HeadcountGroupOption[];
  creating: boolean;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  onCreate: (payload: CreateHeadcountSessionPayload) => Promise<boolean>;
  onClose: () => void;
}

export default function NewInspectionDrawer({
  classes,
  groups,
  creating,
  t,
  onCreate,
  onClose,
}: NewInspectionDrawerProps): React.JSX.Element {
  const [title, setTitle] = useState<string>(
    t('defaultSessionTitle', "Night Mutala'a Roll Call")
  );
  const [classId, setClassId] = useState<string>(() =>
    classes.length > 0 ? String(classes[0].id) : ''
  );
  const [groupId, setGroupId] = useState<string>('ALL');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (!classId && classes.length > 0) {
      setClassId(String(classes[0].id));
    }
  }, [classId, classes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreate({
      title,
      classId,
      groupId,
      notes,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-5 text-start pt-1">
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 theme-text-primary font-bold text-xs uppercase tracking-wider">
            <ChecklistIcon className="w-4 h-4 theme-accent shrink-0" />
            <span>{t('newDrawerTitle', 'Start Headcount Inspection')}</span>
          </div>

          <CustomInput
            type="text"
            label={t('fieldSessionTitle', 'Session Title')}
            value={title}
            onChange={(val) => setTitle(String(val ?? ''))}
            placeholder={t(
              'fieldSessionTitlePlaceholder',
              "e.g. Night Mutala'a Inspection, Dormitory Check"
            )}
            required={true}
            fullWidth
          />

          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-3 items-end">
            <ClassSelect
              label={t('fieldTargetClass', 'Target Class / Grade')}
              value={classId}
              onChange={(val: string) => {
                setClassId(val);
                setGroupId('ALL');
              }}
              classes={classes}
              allowAll={false}
              required={true}
            />

            <GroupSelect
              label={t('fieldGroupOptional', 'Group (Optional)')}
              value={groupId === 'ALL' ? '' : groupId}
              onChange={(val: string) => setGroupId(val || 'ALL')}
              classId={classId}
              groups={groups}
              allLabel={t('allGroupsInClass', 'All Groups in Class')}
            />
          </div>

          <CustomInput
            type="textarea"
            label={t('fieldNotes', 'Notes / Objectives')}
            value={notes}
            onChange={(val) => setNotes(String(val ?? ''))}
            placeholder={t('fieldNotesPlaceholder', 'Optional inspection notes...')}
            rows={3}
            fullWidth
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
            {t('cancelBtn', 'Cancel')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" size="sm" loading={creating}>
            {creating
              ? t('startingBtn', 'Starting...')
              : t('beginInspectionBtn', 'Begin Inspection')}
          </CustomButton>
        </div>
      </form>
    </DrawerContainer>
  );
}
