import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import FilterBox from '@/components/ui/FilterBox';
import DataTable, { type Column } from '@/components/ui/DataTable';
import Pagination from '@/components/ui/Pagination';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import DrawerContainer from '@/components/layout/DrawerContainer';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { MessageSquareIcon, PlusIcon, RefreshIcon, SearchIcon } from '@/components/ui/Icons';
import {
  createGuardianCommunication,
  getCommunicationsFeed,
  getGuardianList,
} from '@/api/guardians';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useToast } from '@/context/ToastContext';
import { useGuardianTranslation } from '../locales';
import type {
  GuardianCommunicationChannel,
  GuardianCommunicationRecord,
  GuardianRecord,
} from '../types';

const CHANNEL_OPTIONS = [
  { value: 'ALL', label: 'All Channels' },
  { value: 'CALL', label: 'Phone Call' },
  { value: 'PTM', label: 'Parent-Teacher Meeting (PTM)' },
  { value: 'NOTICE', label: 'Official Notice' },
  { value: 'VISIT', label: 'Campus Visit' },
  { value: 'SMS', label: 'SMS' },
  { value: 'EMAIL', label: 'Email' },
];

interface NewCommDrawerProps {
  guardians: GuardianRecord[];
  onSaved: () => void;
  onClose: () => void;
}

const NewCommunicationDrawer: React.FC<NewCommDrawerProps> = ({
  guardians,
  onSaved,
  onClose,
}) => {
  const { t } = useGuardianTranslation();
  const { showToast } = useToast();
  const [guardianId, setGuardianId] = useState<string>('');
  const [channel, setChannel] = useState<GuardianCommunicationChannel>('CALL');
  const [subject, setSubject] = useState('');
  const [outcome, setOutcome] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const guardianOptions = useMemo(
    () =>
      guardians.map((g) => ({
        value: String(g.id),
        label: `${g.name_en || g.name_bn || 'Guardian'} (${g.phone_number || g.guardian_code})`,
      })),
    [guardians]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardianId || !subject.trim()) {
      showToast('Select a guardian and enter a subject.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await createGuardianCommunication(guardianId, {
        channel,
        subject: subject.trim(),
        outcome: outcome.trim(),
        follow_up_date: followUpDate || null,
        notes: notes.trim(),
      });
      showToast('Communication log recorded.', 'success');
      onSaved();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save log.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none">
      <form onSubmit={handleSubmit} className="@container space-y-5 pt-2 pb-8">
        <CustomSelect
          label={t('colGuardian', 'Guardian')}
          options={guardianOptions}
          value={guardianId}
          onChange={setGuardianId}
          searchable={false}
          required
        />

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
          <CustomSelect
            label={t('channelLabel', 'Channel')}
            options={CHANNEL_OPTIONS.filter((c) => c.value !== 'ALL')}
            value={channel}
            onChange={(val: string) => setChannel(val as GuardianCommunicationChannel)}
          />
          <ReusableCalendar
            label={t('followUpLabel', 'Follow-Up Date')}
            selectedDate={followUpDate}
            onSelectDate={setFollowUpDate}
          />
        </div>

        <CustomInput
          label={t('subjectLabel', 'Subject / Topic')}
          value={subject}
          onChange={setSubject}
          required
        />

        <CustomInput
          label={t('outcomeLabel', 'Outcome / Decision')}
          value={outcome}
          onChange={setOutcome}
        />

        <CustomInput
          type="textarea"
          label={t('notesTextLabel', 'Discussion Notes')}
          value={notes}
          onChange={setNotes}
        />

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('cancel', 'Cancel')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" size="sm" isLoading={submitting}>
            {t('saveLog', 'Save Communication Log')}
          </CustomButton>
        </div>
      </form>
    </DrawerContainer>
  );
};

/**
 * Institution-wide Guardian Communication & PTM Log Hub.
 */
export const GuardianCommunicationsView: React.FC = () => {
  const navigate = useNavigate();
  const { t, formatDate } = useGuardianTranslation();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();

  const [logs, setLogs] = useState<GuardianCommunicationRecord[]>([]);
  const [guardians, setGuardians] = useState<GuardianRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const [feed, grdList] = await Promise.all([
        getCommunicationsFeed({ channel, search }),
        getGuardianList(),
      ]);
      setLogs(feed);
      setGuardians(grdList);
    } finally {
      setLoading(false);
    }
  }, [channel, search]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return logs.slice(start, start + pageSize);
  }, [logs, currentPage, pageSize]);

  const openNewDrawer = () => {
    openRightSidebar({
      title: t('newCommLog', '+ Log Interaction'),
      size: 'md',
      drawerKey: 'guardian-comm-new',
      content: (
        <NewCommunicationDrawer
          key={`comm-new-${guardians.length}`}
          guardians={guardians}
          onClose={closeRightSidebar}
          onSaved={() => {
            closeRightSidebar();
            loadFeed();
          }}
        />
      ),
    });
  };

  const columns: Column<GuardianCommunicationRecord>[] = [
    {
      key: 'channel',
      header: t('channelLabel', 'Channel'),
      render: (item) => (
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold theme-bg-accent-soft theme-accent">
          {item.channel}
        </span>
      ),
    },
    {
      key: 'guardian',
      header: t('colGuardian', 'Guardian'),
      render: (item) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/guardians/${item.guardian}`);
          }}
          className="text-xs sm:text-sm font-bold theme-text-primary hover:theme-accent cursor-pointer bg-transparent border-0 text-left"
        >
          {item.guardian_name || `Guardian #${item.guardian}`}
        </button>
      ),
    },
    {
      key: 'subject',
      header: t('subjectLabel', 'Subject / Topic'),
      render: (item) => (
        <div className="max-w-sm">
          <p className="text-xs font-bold theme-text-primary truncate">{item.subject}</p>
          {item.notes && <p className="text-[11px] theme-text-secondary truncate">{item.notes}</p>}
        </div>
      ),
    },
    {
      key: 'outcome',
      header: t('outcomeLabel', 'Outcome / Decision'),
      render: (item) => (
        <span className="text-xs theme-text-secondary">{item.outcome || '--'}</span>
      ),
    },
    {
      key: 'created_at',
      header: t('followUpLabel', 'Logged / Follow-Up'),
      render: (item) => (
        <div className="text-xs theme-text-secondary">
          <p className="font-mono">{formatDate(item.created_at)}</p>
          {item.follow_up_date && (
            <p className="text-[10px] theme-accent font-semibold">
              Follow-up: {item.follow_up_date}
            </p>
          )}
        </div>
      ),
    },
  ];

  return (
    <PageContainer className="@container space-y-5">
      <PageHeader
        icon={MessageSquareIcon}
        title={t('communicationsTitle', 'Guardian Communications & PTM Log')}
        subtitle={t('communicationsSubtitle', 'Track phone calls, parent-teacher meetings, campus visits, and follow-up actions across all families.')}
        actions={
          <CustomButton type="button" variant="primary" size="sm" icon={PlusIcon} onClick={openNewDrawer}>
            {t('newCommLog', '+ Log Interaction')}
          </CustomButton>
        }
      />

      <FilterBox
        collapsible={false}
        hasActiveFilters={Boolean(search.trim() || channel !== 'ALL')}
        activeFilterCount={(search.trim() ? 1 : 0) + (channel !== 'ALL' ? 1 : 0)}
        onReset={() => {
          setSearch('');
          setChannel('ALL');
        }}
        footerActions={
          <CustomButton type="button" variant="ghost" size="xs" icon={RefreshIcon} onClick={loadFeed}>
            Refresh
          </CustomButton>
        }
        primaryRow={
          <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-3 w-full">
            <div className="@[520px]:col-span-2">
              <CustomInput
                type="search"
                icon={SearchIcon}
                placeholder={t('searchPlaceholder', 'Search guardian name, phone, email, NID, or ward ID...')}
                value={search}
                onChange={setSearch}
                clearable={true}
              />
            </div>
            <CustomSelect value={channel} onChange={setChannel} options={CHANNEL_OPTIONS} />
          </div>
        }
      />

      <DataTable
        columns={columns}
        data={paginated}
        isLoading={loading}
        emptyIcon={MessageSquareIcon}
        emptyTitle="No Communication Logs Yet"
        emptySubMessage="Log phone calls, PTM meetings, and official notices to build an auditable family communication history."
      />

      {logs.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={logs.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size: number) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
        />
      )}
    </PageContainer>
  );
};

export default GuardianCommunicationsView;
