import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  DocumentTextIcon,
  PlusIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import TabSwitcher from '@/components/ui/TabSwitcher';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useDrawerRegistration, useRightSidebar } from '@/context/RightSidebarContext';
import { fetchWithAuth } from '@/utils/authService';
import {
  deleteStaffOnboardingToken,
  getStaffOnboardingTokens,
  toggleStaffOnboardingTokenActive,
} from '@/api/staffOnboarding';
import { getApprovalSummary } from '@/api/approvals';
import { ApprovalQueuePanel } from '@/modules/approvals';
import {
  QuickStaffOnboardingForm,
  StaffInviteDrawerForm,
  StaffOnboardingLinksPanel,
  StaffOnboardingSuccess,
  StaffOnboardingWizard,
  StaffQRCodeCardModal,
  SubmittedStaffOnboardingsTab,
  type SubmittedStaffRecord,
} from './';
import { useStaffTranslation } from '../locales';
import type { StaffOnboardingPayload } from '../types';

type StaffOnboardingTabId = 'quick' | 'direct' | 'submissions' | 'online_qr' | 'approvals';

export const StaffOnboardingView: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { t } = useStaffTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawUrlTab = searchParams.get('tab');
  const editStaffId = searchParams.get('edit');
  const editApplicationId = searchParams.get('edit_application');

  const activeTab: StaffOnboardingTabId = useMemo(() => {
    if (rawUrlTab === 'approvals') return 'approvals';
    if (rawUrlTab === 'online_qr') return 'online_qr';
    if (rawUrlTab === 'submissions') return 'submissions';
    if (rawUrlTab === 'direct' || rawUrlTab === 'wizard') return 'direct';
    return 'quick';
  }, [rawUrlTab]);

  // Ensure URL tab parameter defaults cleanly to 'quick'
  useEffect(() => {
    if (!searchParams.get('tab')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'quick');
          return next;
        },
        { replace: true }
      );
    }
  }, [searchParams, setSearchParams]);

  const [sharedDraft, setSharedDraft] = useState<Partial<StaffOnboardingPayload>>({});
  const [editSeedData, setEditSeedData] = useState<Partial<StaffOnboardingPayload> | null>(null);
  const [loadingEditRecord, setLoadingEditRecord] = useState(false);
  const [onboardedStaff, setOnboardedStaff] = useState<any>(null);

  // Approvals & QR Tokens State
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [tokens, setTokens] = useState<any[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [selectedTokenForQR, setSelectedTokenForQR] = useState<any>(null);

  const loadApprovalCount = useCallback(async () => {
    try {
      const summary = await getApprovalSummary();
      const count = summary?.by_domain?.STAFF_ONBOARDING ?? 0;
      setPendingApprovalsCount(count);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    loadApprovalCount();
  }, [loadApprovalCount, activeTab]);

  // Load StaffProfile or ApprovalRequest when opening in Edit mode
  useEffect(() => {
    if (!editStaffId && !editApplicationId) {
      setEditSeedData(null);
      return;
    }

    let cancelled = false;
    setLoadingEditRecord(true);
    setOnboardedStaff(null);

    const loadRecord = async () => {
      try {
        if (editStaffId) {
          const res = await fetchWithAuth(`/api/v1/staff/${editStaffId}/`);
          if (!res.ok) throw new Error('Failed to load staff profile');
          const staff = await res.json();
          if (cancelled) return;
          setEditSeedData({
            edit_staff_id: String(staff.id || editStaffId),
            user_id: staff.user || '',
            employee_id: staff.employee_id || '',
            name: staff.user_name || staff.name || '',
            name_en: staff.user_name || staff.name || '',
            bangla_name: staff.bangla_name || '',
            name_i18n: {
              en: staff.user_name || staff.name || '',
              ...(staff.bangla_name ? { bn: staff.bangla_name } : {}),
            },
            phone_number: staff.user_phone || staff.phone_number || '',
            email: staff.user_email || staff.email || '',
            photo_url: staff.photo_url || staff.user_avatar || staff.avatar_url || '',
            staff_type: staff.staff_type || 'TEACHING',
            designation: staff.designation || '',
            rank_order: staff.rank_order ?? 99,
            department: staff.department ? String(staff.department) : '',
            employment_status: staff.employment_status || 'PERMANENT',
            joining_date: staff.joining_date || '',
            nid_no: staff.nid_no || '',
            blood_group: staff.blood_group || '',
            marital_status: staff.marital_status || '',
            nationality: staff.nationality || 'Bangladeshi',
            emergency_contact_name: staff.emergency_contact_name || '',
            emergency_contact_name_i18n: staff.emergency_contact_name
              ? { en: staff.emergency_contact_name }
              : {},
            emergency_contact: staff.emergency_contact || '',
            emergency_contact_relation: staff.emergency_contact_relation || '',
            address: staff.address || '',
            division: staff.division || '',
            district: staff.district || '',
            upazila_thana: staff.upazila_thana || '',
            postal_code: staff.postal_code || '',
            salary_type: staff.salary_type || 'MONTHLY_FIXED',
            base_salary: Number(staff.base_salary) || 0,
            bank_name: staff.bank_name || '',
            bank_account_no: staff.bank_account_no || '',
            bank_accounts:
              staff.bank_name || staff.bank_account_no
                ? [
                    {
                      id: 'bank_0',
                      bank_name: staff.bank_name || '',
                      account_no: staff.bank_account_no || '',
                    },
                  ]
                : [{ id: 'bank_0', bank_name: '', account_no: '' }],
            mobile_banking_no: staff.mobile_banking_no || '',
            mobile_banking_accounts: staff.mobile_banking_no
              ? [{ id: 'mfs_0', number: staff.mobile_banking_no, note: '' }]
              : [{ id: 'mfs_0', number: '', note: '' }],
            highest_degree: staff.teacher_detail?.highest_degree || '',
            specialization: staff.teacher_detail?.specialization || '',
            max_daily_periods: staff.teacher_detail?.max_daily_periods || 4,
          });
        } else if (editApplicationId) {
          const res = await fetchWithAuth(`/api/v1/approvals/${editApplicationId}/`);
          if (!res.ok) throw new Error('Failed to load onboarding application');
          const appr = await res.json();
          if (cancelled) return;
          const payload = appr?.payload || {};
          setEditSeedData({
            ...payload,
            edit_application_id: String(appr.id || editApplicationId),
            tracking_code: appr.tracking_code || '',
            name: payload.name || appr.applicant_name || '',
            name_en: payload.name_en || payload.name || appr.applicant_name || '',
            phone_number: payload.phone_number || appr.phone_number || '',
            email: payload.email || appr.email || '',
            photo_url: payload.photo_url || appr.summary_meta?.photo_url || '',
            department: payload.department ? String(payload.department) : '',
          });
        }
      } catch (err: any) {
        if (!cancelled) {
          showToast(
            err?.message || t('failedLoadEditRecord', 'Unable to load form record for editing'),
            'error'
          );
        }
      } finally {
        if (!cancelled) setLoadingEditRecord(false);
      }
    };

    loadRecord();
    return () => {
      cancelled = true;
    };
  }, [editStaffId, editApplicationId, showToast, t]);

  const tabsList = useMemo(
    () => [
      {
        id: 'quick',
        label: t('quickOnboardingTab', 'Quick Onboarding'),
        icon: SparklesIcon,
      },
      {
        id: 'direct',
        label: t('directOnboardingTab', 'Full Onboarding Wizard'),
        icon: TeacherIcon,
      },
      {
        id: 'submissions',
        label: t('submittedFormsTab', 'Submitted Forms'),
        icon: DocumentTextIcon,
      },
      {
        id: 'online_qr',
        label: t('onlineQrTab', 'Online Onboarding'),
        icon: QrCodeIcon,
      },
      {
        id: 'approvals',
        label:
          pendingApprovalsCount > 0
            ? `${t('approvalsTab', 'Pending Approvals')} (${pendingApprovalsCount})`
            : t('approvalsTab', 'Pending Approvals'),
        icon: ShieldCheckIcon,
      },
    ],
    [t, pendingApprovalsCount]
  );

  const loadTokens = useCallback(async () => {
    setLoadingTokens(true);
    try {
      const data = await getStaffOnboardingTokens();
      setTokens(Array.isArray(data) ? data : data.results || []);
    } catch (err) {
      console.error('Failed to load staff onboarding tokens', err);
    } finally {
      setLoadingTokens(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'online_qr') {
      loadTokens();
    }
  }, [activeTab, loadTokens]);

  const handleTabChange = (tabId: string) => {
    if (tabId !== activeTab) {
      setOnboardedStaff(null);
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabId);
      if (tabId !== 'direct') {
        next.delete('edit');
        next.delete('edit_application');
      }
      return next;
    });
  };

  const handleEditSubmission = useCallback(
    (item: SubmittedStaffRecord) => {
      setOnboardedStaff(null);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'direct');
        if (item.staff_id) {
          next.set('edit', String(item.staff_id));
          next.delete('edit_application');
        } else if (item.approval_request_id) {
          next.set('edit_application', String(item.approval_request_id));
          next.delete('edit');
        }
        return next;
      });
    },
    [setSearchParams]
  );

  const handleCancelEdit = useCallback(() => {
    setEditSeedData(null);
    setOnboardedStaff(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('edit');
      next.delete('edit_application');
      next.set('tab', 'submissions');
      return next;
    });
  }, [setSearchParams]);

  const handleToggleActive = async (tokenItem: any) => {
    try {
      const res = await toggleStaffOnboardingTokenActive(tokenItem.id);
      showToast(
        res.message || t('statusUpdatedToast', 'Status updated successfully'),
        'success'
      );
      loadTokens();
    } catch (err: any) {
      showToast(
        err?.message || t('failedUpdateStatusToast', 'Failed to update token status'),
        'error'
      );
    }
  };

  const handleDeleteToken = async (tokenItem: any) => {
    const confirmMsg = t(
      'confirmDeleteToken',
      'Are you sure you want to delete the onboarding link "{{title}}"?',
      { title: tokenItem.title }
    );
    if (!window.confirm(confirmMsg)) {
      return;
    }
    try {
      await deleteStaffOnboardingToken(tokenItem.id);
      showToast(t('tokenDeletedToast', 'Staff onboarding campaign deleted'), 'success');
      loadTokens();
    } catch (err: any) {
      showToast(
        err?.message || t('failedDeleteTokenToast', 'Failed to delete token'),
        'error'
      );
    }
  };

  const handleCopyLink = (token: string) => {
    const url = `${window.location.origin}/staff-onboard?token=${token}`;
    navigator.clipboard.writeText(url);
    showToast(t('linkCopiedToast', 'Onboarding link copied to clipboard!'), 'success');
  };

  const handleOnboardingCompleted = useCallback(
    (result: any) => {
      if (editStaffId || editApplicationId) {
        setEditSeedData(null);
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.delete('edit');
          next.delete('edit_application');
          next.set('tab', 'submissions');
          return next;
        });
        return;
      }
      setOnboardedStaff(result);
      setSharedDraft({});
    },
    [editApplicationId, editStaffId, setSearchParams]
  );

  const handleResetSuccess = useCallback(() => {
    setOnboardedStaff(null);
    setSharedDraft({});
  }, []);

  const handleCloseInviteDrawer = useCallback(() => {
    closeDrawer();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('drawer');
      next.delete('mode');
      next.delete('tokenId');
      return next;
    });
  }, [closeDrawer, setSearchParams]);

  // Register Right Sidebar Drawer for Creating & Editing Onboarding Invite Links
  useDrawerRegistration(
    'staff_onboarding_invite',
    (params) => {
      const mode = params.get('mode') || 'add';
      const tokenId = params.get('tokenId');
      const foundToken = tokenId
        ? tokens.find((item) => String(item.id) === String(tokenId)) || null
        : null;

      return {
        title:
          mode === 'edit' && foundToken
            ? t('drawerEditInviteTitle', 'Edit Onboarding Invite')
            : t('drawerCreateInviteTitle', 'Create Onboarding Invite'),
        category: t('onlineQrTab', 'Online Onboarding'),
        size: 'md' as const,
        content: (
          <StaffInviteDrawerForm
            key={`staff-invite-${mode}-${tokenId || 'new'}`}
            tokenData={foundToken}
            onCancel={handleCloseInviteDrawer}
            onSuccess={() => {
              loadTokens();
              handleCloseInviteDrawer();
            }}
          />
        ),
      };
    },
    [tokens, handleCloseInviteDrawer, loadTokens, t]
  );

  const handleOpenInviteDrawer = useCallback(
    (tokenItem?: any) => {
      if (tokenItem?.id) {
        openDrawer('staff_onboarding_invite', { mode: 'edit', tokenId: String(tokenItem.id) });
      } else {
        openDrawer('staff_onboarding_invite', { mode: 'add' });
      }
    },
    [openDrawer]
  );

  const isEditingMode = Boolean(editStaffId || editApplicationId);
  const wizardKey = isEditingMode
    ? `staff-wizard-edit-${editStaffId || editApplicationId}`
    : 'staff-wizard-new';

  return (
    <PageContainer size={activeTab === 'quick' ? 'medium' : 'wide'} className="pb-12 sm:pb-16">
      {/* Mode Tab Switcher with Built-in Inline Action Button */}
      <TabSwitcher
        tabs={tabsList}
        activeTab={activeTab}
        onChange={handleTabChange}
        inlineAction={{
          label: t('createInviteBtn', 'New Invite'),
          icon: PlusIcon,
          onClick: () => handleOpenInviteDrawer(),
        }}
      />

      {/* TAB 1: Quick Staff Onboarding */}
      {activeTab === 'quick' && (
        <div className="pt-2 border-0">
          {onboardedStaff ? (
            <StaffOnboardingSuccess
              result={onboardedStaff}
              onReset={handleResetSuccess}
            />
          ) : (
            <QuickStaffOnboardingForm
              initialData={sharedDraft}
              onFormDataChange={setSharedDraft}
              onCompleted={handleOnboardingCompleted}
              onCancel={() => navigate('/staff/roster')}
            />
          )}
        </div>
      )}

      {/* TAB 2: Direct Full-Page 5-Step Onboarding Wizard */}
      {activeTab === 'direct' && (
        <div className="pt-2 border-0 space-y-4">
          {isEditingMode && (
            <div className="theme-bg-surface rounded-2xl px-4 py-3 shadow-xs border-0 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs font-semibold theme-text-primary">
                <span className="theme-accent font-bold">
                  {editStaffId
                    ? t('editingStaffRecordLabel', 'Editing Staff Profile')
                    : t('editingApplicationLabel', 'Editing Submitted Onboarding Form')}
                </span>
                {editSeedData?.name ? ` — ${editSeedData.name}` : ''}
              </div>
              <CustomButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={handleCancelEdit}
              >
                {t('cancelEditBtn', 'Back to Submitted Forms')}
              </CustomButton>
            </div>
          )}

          {onboardedStaff ? (
            <StaffOnboardingSuccess
              result={onboardedStaff}
              onReset={handleResetSuccess}
            />
          ) : isEditingMode && (loadingEditRecord || !editSeedData) ? (
            <div className="theme-bg-surface rounded-3xl p-8 text-center text-xs theme-text-secondary border-0 shadow-xs">
              {t('loadingEditRecord', 'Loading onboarding record for editing...')}
            </div>
          ) : (
            <StaffOnboardingWizard
              key={wizardKey}
              initialData={isEditingMode ? editSeedData || {} : sharedDraft}
              onFormDataChange={isEditingMode ? undefined : setSharedDraft}
              onCompleted={handleOnboardingCompleted}
              onCancel={isEditingMode ? handleCancelEdit : () => navigate('/staff/roster')}
            />
          )}
        </div>
      )}

      {/* TAB 3: Submitted Forms History & Direct Edit */}
      {activeTab === 'submissions' && (
        <div className="pt-2 border-0">
          <SubmittedStaffOnboardingsTab onEditSubmission={handleEditSubmission} />
        </div>
      )}

      {/* TAB 4: Online Links & QR Codes */}
      {activeTab === 'online_qr' && (
        <div className="pt-2 border-0">
          <StaffOnboardingLinksPanel
            tokens={tokens}
            loading={loadingTokens}
            onCreateNew={() => handleOpenInviteDrawer()}
            onEditToken={(tokenItem) => handleOpenInviteDrawer(tokenItem)}
            onViewQr={setSelectedTokenForQR}
            onCopyLink={handleCopyLink}
            onToggleActive={handleToggleActive}
            onDeleteToken={handleDeleteToken}
          />
        </div>
      )}

      {/* TAB 5: Pending Approvals Queue */}
      {activeTab === 'approvals' && (
        <div className="pt-2 border-0">
          <ApprovalQueuePanel domain="STAFF_ONBOARDING" />
        </div>
      )}

      <StaffQRCodeCardModal
        isOpen={Boolean(selectedTokenForQR)}
        tokenData={selectedTokenForQR}
        onClose={() => setSelectedTokenForQR(null)}
      />
    </PageContainer>
  );
};

export default StaffOnboardingView;
