import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { CheckIcon, SearchIcon, UserIcon, UsersIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import type {
  ChatDirectoryMember,
  ConversationType,
  CreateConversationPayload,
} from '../types';
import { useCommunicationsTranslation } from '../locales';

export interface NewConversationDrawerProps {
  members: ChatDirectoryMember[];
  onCreate: (payload: CreateConversationPayload) => Promise<void>;
  onClose: () => void;
}

export const NewConversationDrawer: React.FC<NewConversationDrawerProps> = ({
  members,
  onCreate,
  onClose,
}) => {
  const { t } = useCommunicationsTranslation();
  const { showToast } = useToast();

  const [convType, setConvType] = useState<ConversationType>('DIRECT');
  const [groupTitle, setGroupTitle] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.user_type.toLowerCase().includes(q)
    );
  }, [members, search]);

  const toggleMember = (id: string) => {
    if (convType === 'DIRECT') {
      setSelectedIds([id]);
    } else {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      showToast(t('requiredMemberError', 'Select at least one member.'), 'warning');
      return;
    }
    if (convType === 'GROUP' && !groupTitle.trim()) {
      showToast(t('requiredGroupTitleError', 'Please enter a group name.'), 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        type: convType,
        title: convType === 'GROUP' ? groupTitle.trim() : undefined,
        member_ids: selectedIds,
      });
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Failed to start conversation', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none">
      <form onSubmit={handleSubmit} className="@container space-y-4 pt-2 text-start">
        <SegmentedSwitch<ConversationType>
          size="sm"
          fullWidth
          value={convType}
          onChange={(next) => {
            setConvType(next);
            if (next === 'DIRECT' && selectedIds.length > 1) {
              setSelectedIds(selectedIds.slice(0, 1));
            }
          }}
          options={[
            { value: 'DIRECT', label: t('directChatType', 'Direct Message'), icon: UserIcon },
            { value: 'GROUP', label: t('groupChatType', 'Group Channel'), icon: UsersIcon },
          ]}
        />

        {convType === 'GROUP' && (
          <CustomInput
            label={t('groupNameLabel', 'Group Name')}
            value={groupTitle}
            onChange={(val: string) => setGroupTitle(String(val ?? ''))}
            placeholder={t('groupNamePlaceholder', 'e.g. Teachers Coordination, Hostel Desk')}
            required
          />
        )}

        <CustomInput
          value={search}
          onChange={(val: string) => setSearch(String(val ?? ''))}
          placeholder={t('searchMembersPlaceholder', 'Search staff or teachers...')}
          icon={SearchIcon}
          size="sm"
          clearable
        />

        <div className="space-y-1.5 max-h-[380px] overflow-y-auto pe-1">
          {filteredMembers.length === 0 ? (
            <div className="py-8 text-center text-xs theme-text-secondary rounded-2xl theme-bg-surface">
              {t('noMembersFound', 'No active staff members found in this campus.')}
            </div>
          ) : (
            filteredMembers.map((member) => {
              const isSelected = selectedIds.includes(member.id);
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => toggleMember(member.id)}
                  className={`w-full p-3 rounded-2xl border-0 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                      : 'theme-bg-surface hover:theme-bg-elevated/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold theme-text-primary truncate">
                      {member.name}
                    </div>
                    <div className="text-[11px] theme-text-secondary truncate">
                      {member.user_type || member.email}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-0 ${
                      isSelected ? 'theme-bg-accent theme-accent-text' : 'theme-bg-app'
                    }`}
                  >
                    {isSelected && <CheckIcon className="w-3 h-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('cancelBtn', 'Cancel')}
          </CustomButton>
          <CustomButton
            type="submit"
            variant="primary"
            size="sm"
            loading={submitting}
            disabled={selectedIds.length === 0}
          >
            {t('startChatBtn', 'Start Conversation')}
          </CustomButton>
        </div>
      </form>
    </DrawerContainer>
  );
};
