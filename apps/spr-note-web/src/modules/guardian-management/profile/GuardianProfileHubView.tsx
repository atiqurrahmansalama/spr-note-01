import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PageContainer } from '@/components/layout';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import {
  BanknotesIcon,
  ChevronLeftIcon,
  ClockIcon,
  EditIcon,
  IdentificationIcon,
  KeyIcon,
  LocationIcon,
  MailIcon,
  MessageSquareIcon,
  PhoneIcon,
  PlusIcon,
  RefreshIcon,
  ShieldCheckIcon,
  StudentIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import {
  createGuardianCommunication,
  getGuardianCommunications,
  getGuardianDetail,
  linkGuardianWard,
  resetGuardianCredentials,
  toggleGuardianPortal,
  unlinkGuardianWard,
} from '@/api/guardians';
import { fetchWithAuth } from '@/utils/authService';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useToast } from '@/context/ToastContext';
import { EntryExitLogPanel } from '@/modules/attendance/entry-exit';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { useGuardianTranslation } from '../locales';
import { GuardianDrawerForm } from '../directory/GuardianDrawerForm';
import { CredentialSlipModal } from '../directory/CredentialSlipModal';
import type {
  GuardianCommunicationChannel,
  GuardianCommunicationRecord,
  GuardianCredentialResetPayload,
  GuardianRecord,
} from '../types';

/**
 * Full 360-degree Guardian Profile Hub mirroring StaffProfileHubView:
 * Overview & Family, Linked Wards, Fees & Dues Summary, Portal Credentials, and PTM Communication Logs.
 */
export const GuardianProfileHubView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, language, formatNumber, formatDate } = useGuardianTranslation();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();
  const { showToast } = useToast();

  const [guardian, setGuardian] = useState<GuardianRecord | null>(null);
  const [comms, setComms] = useState<GuardianCommunicationRecord[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [slipPayload, setSlipPayload] = useState<GuardianCredentialResetPayload | null>(null);

  // Quick Communication Logger State
  const [commChannel, setCommChannel] = useState<GuardianCommunicationChannel>('CALL');
  const [commSubject, setCommSubject] = useState('');
  const [commOutcome, setCommOutcome] = useState('');
  const [commNotes, setCommNotes] = useState('');
  const [savingComm, setSavingComm] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [detail, commList] = await Promise.all([
        getGuardianDetail(id),
        getGuardianCommunications(id),
      ]);
      setGuardian(detail);
      setComms(commList);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load guardian profile.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetchWithAuth('/api/v1/students/?page_size=200');
        if (!res.ok) return;
        const json = await res.json();
        const rows = Array.isArray(json) ? json : json?.results || [];
        if (active) setAllStudents(rows);
      } catch {
        // Optional lookup failure
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const linkableStudentOptions = useMemo(() => {
    const linkedIds = new Set((guardian?.wards || []).map((w) => String(w.id)));
    return allStudents
      .filter((s) => !linkedIds.has(String(s.id)))
      .map((s) => ({
        value: String(s.id),
        label: `${s.name_en || s.name || 'Student'} (${s.uniq_id || s.id})`,
      }));
  }, [allStudents, guardian]);

  const openEditDrawer = () => {
    if (!guardian) return;
    openRightSidebar({
      title: t('drawerEditTitle', 'Update Guardian Profile'),
      size: 'md',
      drawerKey: `guardian-profile-edit-${guardian.id}`,
      content: (
        <GuardianDrawerForm
          key={`profile-edit-${guardian.id}`}
          guardian={guardian}
          onClose={closeRightSidebar}
          onSuccess={(updated) => {
            closeRightSidebar();
            setGuardian(updated);
            loadProfile();
          }}
        />
      ),
    });
  };

  const handleLinkStudent = async () => {
    if (!guardian || !selectedStudentId) return;
    try {
      const updated = await linkGuardianWard(
        guardian.id,
        selectedStudentId,
        guardian.relation_default || 'Father'
      );
      setGuardian(updated);
      setSelectedStudentId('');
      showToast('Student linked to guardian profile.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to link student.', 'error');
    }
  };

  const handleUnlinkStudent = async (studentId: number | string) => {
    if (!guardian) return;
    try {
      const updated = await unlinkGuardianWard(guardian.id, studentId);
      setGuardian(updated);
      showToast('Student unlinked from guardian.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to unlink student.', 'error');
    }
  };

  const handleSaveComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardian || !commSubject.trim()) return;
    setSavingComm(true);
    try {
      const created = await createGuardianCommunication(guardian.id, {
        channel: commChannel,
        subject: commSubject.trim(),
        outcome: commOutcome.trim(),
        notes: commNotes.trim(),
      });
      setComms((prev) => [created, ...prev]);
      setCommSubject('');
      setCommOutcome('');
      setCommNotes('');
      showToast('Communication entry logged.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to log interaction.', 'error');
    } finally {
      setSavingComm(false);
    }
  };

  if (loading || !guardian) {
    return (
      <PageContainer className="space-y-5">
        <div className="theme-bg-surface rounded-3xl p-8 border-0 shadow-xs text-center text-xs theme-text-secondary">
          {loading ? 'Loading guardian profile...' : 'Guardian profile not found.'}
        </div>
      </PageContainer>
    );
  }

  const displayName =
    getLocalizedValue(guardian.name_i18n, language) ||
    guardian.name_en ||
    guardian.name_bn ||
    'Guardian';
  const portalActive = Boolean(guardian.portal_enabled && guardian.is_user_active !== false);

  return (
    <PageContainer className="@container space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <CustomButton
          type="button"
          variant="ghost"
          size="sm"
          icon={ChevronLeftIcon}
          onClick={() => navigate('/guardians/roster')}
        >
          {t('backToDirectory', 'Back to Directory')}
        </CustomButton>

        <div className="flex items-center gap-2">
          <CustomButton type="button" variant="secondary" size="sm" icon={RefreshIcon} onClick={loadProfile}>
            Refresh
          </CustomButton>
          <CustomButton type="button" variant="primary" size="sm" icon={EditIcon} onClick={openEditDrawer}>
            {t('editGuardian', 'Edit Profile')}
          </CustomButton>
        </div>
      </div>

      {/* Hero Card */}
      <div className="theme-bg-surface rounded-3xl p-6 shadow-xs border-0 flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-3xl theme-bg-accent-soft theme-accent flex items-center justify-center text-xl font-black shrink-0">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-black theme-text-primary truncate">{displayName}</h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  portalActive ? 'theme-bg-success-soft theme-success' : 'theme-bg-danger-soft theme-danger'
                }`}
              >
                {portalActive ? t('portalActive', 'Portal Active') : t('portalDisabled', 'Portal Disabled')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs theme-text-secondary">
              <span className="font-mono font-bold theme-accent">{guardian.guardian_code}</span>
              <span>·</span>
              <span>{guardian.relation_default || 'Father'}</span>
              {guardian.phone_number && (
                <>
                  <span>·</span>
                  <span className="font-mono">{guardian.phone_number}</span>
                </>
              )}
              <span>·</span>
              <span>{formatNumber(guardian.wards_count)} {t('colWards', 'Linked Wards')}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            icon={KeyIcon}
            onClick={async () => {
              const creds = await resetGuardianCredentials(guardian.id);
              setSlipPayload(creds);
            }}
          >
            {t('resetPassword', 'Reset Credentials')}
          </CustomButton>
        </div>
      </div>

      <TabSwitcher
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'overview', label: t('tabOverview', 'Overview & Family'), icon: UsersIcon },
          {
            id: 'wards',
            label: `${t('tabWards', 'Linked Wards')} (${formatNumber(guardian.wards_count)})`,
            icon: StudentIcon,
          },
          { id: 'finance', label: t('tabFinance', 'Fees & Dues'), icon: BanknotesIcon },
          { id: 'portal', label: t('tabPortal', 'Portal & Credentials'), icon: ShieldCheckIcon },
          {
            id: 'communications',
            label: `${t('tabCommunications', 'PTM & Comm Logs')} (${formatNumber(comms.length)})`,
            icon: MessageSquareIcon,
          },
          {
            id: 'entry_exit',
            label: t('entryExit', 'Entry & Exit'),
            icon: ClockIcon,
          },
        ]}
      />

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-5">
          <div className="theme-bg-surface rounded-3xl p-6 shadow-xs border-0 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-2">
              <IdentificationIcon className="w-4 h-4 theme-accent" />
              {t('sectionIdentity', 'Guardian Identity & Relation')}
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between p-3 rounded-2xl theme-bg-app">
                <span className="theme-text-secondary">{t('relationLabel', 'Primary Relation')}</span>
                <span className="font-bold theme-text-primary">{guardian.relation_default || 'Father'}</span>
              </div>
              <div className="flex justify-between p-3 rounded-2xl theme-bg-app">
                <span className="theme-text-secondary">{t('occupationLabel', 'Occupation')}</span>
                <span className="font-bold theme-text-primary">
                  {getLocalizedValue(guardian.occupation_i18n, language) || guardian.occupation || '--'}
                </span>
              </div>
              <div className="flex justify-between p-3 rounded-2xl theme-bg-app">
                <span className="theme-text-secondary">{t('nidLabel', 'National ID (NID)')}</span>
                <span className="font-mono font-bold theme-text-primary">{guardian.nid_no || '--'}</span>
              </div>
            </div>
          </div>

          <div className="theme-bg-surface rounded-3xl p-6 shadow-xs border-0 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-secondary flex items-center gap-2">
              <LocationIcon className="w-4 h-4 theme-accent" />
              {t('sectionContact', 'Login & Contact Information')}
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between p-3 rounded-2xl theme-bg-app">
                <span className="theme-text-secondary flex items-center gap-1.5">
                  <PhoneIcon className="w-3.5 h-3.5 theme-accent" />
                  {t('phoneLabel', 'Primary Phone Number')}
                </span>
                <span className="font-mono font-bold theme-text-primary">{guardian.phone_number || '--'}</span>
              </div>
              <div className="flex justify-between p-3 rounded-2xl theme-bg-app">
                <span className="theme-text-secondary flex items-center gap-1.5">
                  <MailIcon className="w-3.5 h-3.5 theme-accent" />
                  {t('emailLabel', 'Email Address')}
                </span>
                <span className="font-bold theme-text-primary">{guardian.email || '--'}</span>
              </div>
              <div className="p-3 rounded-2xl theme-bg-app space-y-1">
                <span className="theme-text-secondary block">{t('addressLabel', 'Residential Address')}</span>
                <p className="font-medium theme-text-primary">
                  {getLocalizedValue(guardian.address_i18n, language) || guardian.address || '--'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Linked Wards */}
      {activeTab === 'wards' && (
        <div className="space-y-5">
          <div className="theme-bg-surface rounded-3xl p-5 shadow-xs border-0 flex flex-col @[520px]:flex-row items-stretch @[520px]:items-end gap-3">
            <div className="flex-1">
              <CustomSelect
                label={t('linkNewWard', '+ Link Student')}
                placeholder={t('selectStudentPlaceholder', 'Select student to link...')}
                options={linkableStudentOptions}
                value={selectedStudentId}
                onChange={setSelectedStudentId}
                searchable={true}
              />
            </div>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={PlusIcon}
              disabled={!selectedStudentId}
              onClick={handleLinkStudent}
            >
              {t('linkNewWard', '+ Link Student')}
            </CustomButton>
          </div>

          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-4">
            {(guardian.wards || []).map((w) => (
              <div
                key={w.id}
                className="theme-bg-surface rounded-3xl p-5 shadow-xs border-0 flex items-center justify-between gap-4"
              >
                <div
                  className="min-w-0 cursor-pointer flex-1"
                  onClick={() => navigate(`/students/${w.id}/profile`)}
                >
                  <p className="text-sm font-bold theme-text-primary truncate hover:theme-accent">
                    {getLocalizedValue(w.name_i18n, language) || w.name_en || w.name}
                  </p>
                  <p className="text-xs font-mono theme-text-secondary">
                    {w.uniq_id} · {w.class_name || '--'} {w.section_name ? `(${w.section_name})` : ''}
                  </p>
                </div>
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={TrashIcon}
                  onClick={() => handleUnlinkStudent(w.id)}
                >
                  {t('unlinkWard', 'Unlink')}
                </CustomButton>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Finance Summary */}
      {activeTab === 'finance' && (
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[780px]:grid-cols-4 gap-4">
          {[
            { label: t('totalPayable', 'Total Billed'), val: guardian.finance_summary?.total_payable || '0.00' },
            { label: t('totalPaid', 'Total Paid'), val: guardian.finance_summary?.total_paid || '0.00' },
            { label: t('totalDue', 'Outstanding Due'), val: guardian.finance_summary?.total_due || '0.00' },
            {
              label: t('unpaidInvoices', 'Unpaid Invoices'),
              val: formatNumber(guardian.finance_summary?.unpaid_invoices || 0),
            },
          ].map((stat, i) => (
            <div key={i} className="theme-bg-surface rounded-3xl p-5 shadow-xs border-0 space-y-1">
              <p className="text-xs font-semibold theme-text-secondary">{stat.label}</p>
              <p className="text-xl font-black font-mono theme-text-primary">{stat.val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab 4: Portal Access & Credentials */}
      {activeTab === 'entry_exit' && (
        <EntryExitLogPanel
          key={`guardian-entry-exit-${guardian.id}`}
          entityScope="VISITOR"
          personName={displayName}
          lockedBarcode={guardian.guardian_code}
          defaultSearchQuery={guardian.guardian_code || displayName}
          defaultRemarks="Guardian Campus Visit / Pickup"
          compact={false}
          title={t('entryExit', 'Entry & Exit')}
          subtitle="Campus gate entry, exit, pickup pass, and QR verification records for this guardian."
        />
      )}

      {/* Tab 4: Portal Access & Credentials */}
      {activeTab === 'portal' && (
        <div className="theme-bg-surface rounded-3xl p-6 shadow-xs border-0 space-y-5">
          <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold theme-text-primary">
                {t('credentialsTitle', 'Portal Credentials & Access Center')}
              </h3>
              <p className="text-xs theme-text-secondary">
                {t('loginHandleLabel', 'Login ID / Email or Phone')}:{' '}
                <span className="font-mono font-bold theme-text-primary">
                  {guardian.email || guardian.phone_number || '--'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <CustomButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const updated = await toggleGuardianPortal(guardian.id, !portalActive);
                  setGuardian(updated);
                }}
              >
                {portalActive ? t('disablePortal', 'Disable Portal') : t('enablePortal', 'Enable Portal')}
              </CustomButton>
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={KeyIcon}
                onClick={async () => {
                  const creds = await resetGuardianCredentials(guardian.id);
                  setSlipPayload(creds);
                }}
              >
                {t('resetPassword', 'Reset Credentials')}
              </CustomButton>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: PTM & Communications */}
      {activeTab === 'communications' && (
        <div className="space-y-5">
          <form onSubmit={handleSaveComm} className="theme-bg-surface rounded-3xl p-5 shadow-xs border-0 space-y-4">
            <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-4">
              <CustomSelect
                label={t('channelLabel', 'Channel')}
                value={commChannel}
                onChange={(val: string) => setCommChannel(val as GuardianCommunicationChannel)}
                options={[
                  { value: 'CALL', label: 'Phone Call' },
                  { value: 'PTM', label: 'PTM Meeting' },
                  { value: 'NOTICE', label: 'Official Notice' },
                  { value: 'VISIT', label: 'Campus Visit' },
                ]}
              />
              <CustomInput
                label={t('subjectLabel', 'Subject / Topic')}
                value={commSubject}
                onChange={setCommSubject}
                required
              />
              <CustomInput
                label={t('outcomeLabel', 'Outcome / Decision')}
                value={commOutcome}
                onChange={setCommOutcome}
              />
            </div>
            <CustomInput
              type="textarea"
              label={t('notesTextLabel', 'Discussion Notes')}
              value={commNotes}
              onChange={setNotesSafe(setCommNotes)}
            />
            <div className="flex justify-end">
              <CustomButton type="submit" variant="primary" size="sm" isLoading={savingComm}>
                {t('saveLog', 'Save Communication Log')}
              </CustomButton>
            </div>
          </form>

          <div className="space-y-3">
            {comms.length === 0 ? (
              <div className="theme-bg-surface rounded-3xl p-6 text-center text-xs theme-text-secondary border-0">
                No communication logs recorded for this guardian yet.
              </div>
            ) : (
              comms.map((log) => (
                <div key={log.id} className="theme-bg-surface rounded-2xl p-4 shadow-xs border-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold theme-bg-accent-soft theme-accent">
                      {log.channel}
                    </span>
                    <span className="text-[11px] font-mono theme-text-secondary">
                      {formatDate(log.created_at)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold theme-text-primary">{log.subject}</p>
                  {log.notes && <p className="text-xs theme-text-secondary">{log.notes}</p>}
                  {log.outcome && (
                    <p className="text-[11px] font-semibold theme-accent">Outcome: {log.outcome}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <CredentialSlipModal
        isOpen={Boolean(slipPayload)}
        credentials={slipPayload}
        onClose={() => setSlipPayload(null)}
      />
    </PageContainer>
  );
};

function setNotesSafe(setter: React.Dispatch<React.SetStateAction<string>>) {
  return (val: string) => setter(val);
}

export default GuardianProfileHubView;
