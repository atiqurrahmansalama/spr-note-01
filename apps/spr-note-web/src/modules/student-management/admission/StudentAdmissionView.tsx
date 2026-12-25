import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import FullAdmissionWizard from './FullAdmissionWizard';
import QuickAdmissionForm from './QuickAdmissionForm';
import AdmissionSuccessModal from './AdmissionSuccessModal';
import AdmissionInviteDrawerForm from './AdmissionInviteDrawerForm';
import AdmissionQRCodeCardModal from './AdmissionQRCodeCardModal';
import OnlineCampaignsTab from './components/OnlineCampaignsTab';
import SubmittedAdmissionsTab, { type SubmittedAdmissionRecord } from './components/SubmittedAdmissionsTab';
import {
  AcademicCapIcon,
  ChecklistIcon,
  CloseIcon,
  DocumentTextIcon,
  EditIcon,
  PlusIcon,
  QrCodeIcon,
  SparklesIcon,
} from '@/components/ui/Icons';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
import { PageContainer } from '@/components/layout';
import AccessDeniedView from '@/components/common/AccessDeniedView';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { getPublicAdmissionUrl } from '@/utils/tenantUrlUtils';
import { fetchWithAuth } from '@/utils/authService';
import { admissionSettingsStore, students as studentStore } from '@/utils/localStore';
import {
  deleteAdmissionToken,
  getAdmissionTokens,
  toggleAdmissionTokenActive,
} from '@/api/admissions';
import { getApprovalDetail, getApprovalSummary } from '@/api/approvals';
import { ApprovalQueuePanel } from '@/modules/approvals/components/ApprovalQueuePanel';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { createInitialFullAdmissionData } from './full-wizard/constants';
import { useStudentAdmissionTranslation } from './locales';

export default function StudentAdmissionView() {
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { activeTenantId, currentInstitution } = useTenant() as any;
  const { isSectionEnabled } = useFeatureControl() as any;
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, language, isRTL, formatNumber } = useStudentAdmissionTranslation();

  const isAdmissionModuleEnabled =
    isSectionEnabled('student_admission') && isSectionEnabled('nav_student_management');
  const canUseQuick =
    isSectionEnabled('student_admission_quick') && isSectionEnabled('student_quick_admission');
  const canUseFull = isSectionEnabled('student_admission_full');
  const canUseOnlineQr = isSectionEnabled('student_admission_online_qr');
  const canUseApprovals = isSectionEnabled('student_admission_pending_approvals');
  const canEditStudent = isSectionEnabled('student_roster_edit_student');
  const canUseSubmissions =
    isAdmissionModuleEnabled && (canUseQuick || canUseFull || canUseOnlineQr || canUseApprovals);

  const editId =
    searchParams.get('edit') || searchParams.get('student_id') || searchParams.get('id');
  const editApplicationId = searchParams.get('edit_application');
  const rawUrlTab = searchParams.get('tab');

  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);

  const loadApprovalCount = useCallback(async () => {
    try {
      const summary = await getApprovalSummary();
      setPendingApprovalsCount(summary?.by_domain?.STUDENT_ADMISSION ?? 0);
    } catch {}
  }, []);

  useEffect(() => {
    loadApprovalCount();
    window.addEventListener('spr_approvals_updated', loadApprovalCount);
    return () => window.removeEventListener('spr_approvals_updated', loadApprovalCount);
  }, [loadApprovalCount, rawUrlTab]);

  const activeTab = useMemo(() => {
    if (rawUrlTab === 'submissions' && canUseSubmissions) return 'submissions';
    if (rawUrlTab === 'approvals' && canUseApprovals) return 'approvals';
    if (rawUrlTab === 'online_qr' && canUseOnlineQr) return 'online_qr';
    if (rawUrlTab === 'quick' && canUseQuick) return 'quick';
    if (rawUrlTab === 'direct' && canUseFull) return 'direct';

    if ((editId || editApplicationId) && canUseFull) return 'direct';
    if (editId && canUseQuick) return 'quick';
    if (canUseQuick) return 'quick';
    if (canUseFull) return 'direct';
    if (canUseSubmissions) return 'submissions';
    if (canUseOnlineQr) return 'online_qr';
    if (canUseApprovals) return 'approvals';
    return '';
  }, [rawUrlTab, editId, editApplicationId, canUseQuick, canUseFull, canUseSubmissions, canUseOnlineQr, canUseApprovals]);

  const tabsList = useMemo(() => {
    const list: Array<{ id: string; label: string; icon: any }> = [];
    if (canUseQuick) {
      list.push({ id: 'quick', label: t('host.quickTab', 'Quick Admission'), icon: SparklesIcon });
    }
    if (canUseFull) {
      list.push({
        id: 'direct',
        label: t('host.fullTab', 'Full Institutional Form'),
        icon: AcademicCapIcon,
      });
    }
    if (canUseSubmissions) {
      list.push({
        id: 'submissions',
        label: t('host.submissionsTab', 'Submitted Forms'),
        icon: DocumentTextIcon,
      });
    }
    if (canUseOnlineQr) {
      list.push({
        id: 'online_qr',
        label: t('host.onlineQrTab', 'Online QR & Link Admission'),
        icon: QrCodeIcon,
      });
    }
    if (canUseApprovals) {
      const baseLabel = t('host.approvalsTab', 'Pending Approvals');
      list.push({
        id: 'approvals',
        label:
          pendingApprovalsCount > 0 ? `${baseLabel} (${formatNumber(pendingApprovalsCount)})` : baseLabel,
        icon: ChecklistIcon,
      });
    }
    return list;
  }, [
    canUseQuick,
    canUseFull,
    canUseSubmissions,
    canUseOnlineQr,
    canUseApprovals,
    pendingApprovalsCount,
    t,
    formatNumber,
  ]);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [admittedStudent, setAdmittedStudent] = useState<any>(null);
  const [editingStudent, setEditingStudent] = useState<any>(null);
  const [editingApplication, setEditingApplication] = useState<any>(null);
  const [loadingEditData, setLoadingEditData] = useState(false);

  const ongoingYear = admissionSettingsStore.getActiveAdmissionYear(activeTenantId);

  const [tokens, setTokens] = useState<any[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [selectedTokenForQR, setSelectedTokenForQR] = useState<any>(null);

  const loadTokens = useCallback(async () => {
    try {
      setLoadingTokens(true);
      const data = await getAdmissionTokens();
      setTokens(Array.isArray(data) ? data : data?.results || []);
    } catch (err) {
      console.error('Failed to load admission tokens:', err);
    } finally {
      setLoadingTokens(false);
    }
  }, []);

  const [sharedData, setSharedData] = useState<any>(() => ({
    ...createInitialFullAdmissionData(null, ongoingYear?.name || '2026-2027'),
    is_editing: Boolean(editId),
    edit_student_id: editId || null,
    student_type: editId ? 'EXISTING' : 'NEW',
    name: searchParams.get('name') || '',
    name_i18n: searchParams.get('name') ? { en: searchParams.get('name') } : {},
    department: searchParams.get('dept') || searchParams.get('department') || '',
    student_class: searchParams.get('class') || searchParams.get('student_class') || '',
    student_section: searchParams.get('section') || searchParams.get('student_section') || '',
  }));

  useEffect(() => {
    if (!editId) {
      setEditingStudent(null);
      return;
    }

    let isMounted = true;
    setLoadingEditData(true);

    const hydrateDict = (rawI18n: any, scalarFallback?: string) =>
      rawI18n && typeof rawI18n === 'object' && Object.keys(rawI18n).length > 0
        ? rawI18n
        : scalarFallback
        ? { en: scalarFallback }
        : {};

    const applyStudentData = (stu: any) => {
      if (!isMounted || !stu) return;
      setEditingStudent(stu);

      const g =
        stu.guardian_detail ||
        (Array.isArray(stu.guardians) && stu.guardians[0]) ||
        stu.details ||
        {};
      const a = stu.academic_detail || {};
      const pAddr = stu.present_address || {};
      const permAddr = stu.permanent_address || {};

      setSharedData((prev: any) => ({
        ...prev,
        is_editing: true,
        edit_student_id: stu.id,
        student_type: 'EXISTING',
        name:
          stu.name_en ||
          stu.name ||
          (stu.name_i18n && typeof stu.name_i18n === 'object'
            ? stu.name_i18n.en || Object.values(stu.name_i18n)[0]
            : '') ||
          prev.name ||
          '',
        bangla_name:
          stu.bangla_name ||
          (stu.name_i18n && typeof stu.name_i18n === 'object' ? stu.name_i18n.bn : '') ||
          stu.details?.name_bn ||
          '',
        name_i18n:
          stu.name_i18n && typeof stu.name_i18n === 'object' && Object.keys(stu.name_i18n).length > 0
            ? stu.name_i18n
            : { en: stu.name_en || stu.name || '', bn: stu.bangla_name || stu.details?.name_bn || '' },
        student_id_card_number: stu.student_id_card_number || stu.uniq_id || '',
        uniq_id: stu.uniq_id || stu.student_id_card_number || '',
        gender: stu.gender || 'MALE',
        dob: stu.dob || stu.details?.date_of_birth || '',
        blood_group: stu.blood_group || stu.details?.blood_group || '',
        email: stu.email || '',
        birth_certificate_no: stu.birth_certificate_no || '',
        nid_no: stu.nid_no || '',
        session_year: a.session_year || stu.session_year || ongoingYear?.name || '2026-2027',
        department: stu.department || a.department || stu.department_id || prev.department || '',
        student_class:
          stu.student_class != null
            ? String(typeof stu.student_class === 'object' ? stu.student_class?.id : stu.student_class)
            : a.student_class != null
            ? String(typeof a.student_class === 'object' ? a.student_class?.id : a.student_class)
            : prev.student_class || '',
        student_section:
          stu.student_section != null
            ? String(typeof stu.student_section === 'object' ? stu.student_section?.id : stu.student_section)
            : stu.section != null
            ? String(typeof stu.section === 'object' ? stu.section?.id : stu.section)
            : stu.student_group != null
            ? String(typeof stu.student_group === 'object' ? stu.student_group?.id : stu.student_group)
            : a.student_section != null
            ? String(a.student_section)
            : prev.student_section || '',
        education_status: stu.education_status || stu.student_class_name || prev.education_status || '',
        roll_number: stu.roll_number != null ? stu.roll_number : '',
        admission_date:
          stu.admission_date ||
          a.admission_date ||
          prev.admission_date ||
          new Date().toISOString().split('T')[0],
        target_status: stu.target_status || 'NON_RESIDENTIAL',
        branch_id: stu.branch || '',
        photo: stu.photo || '',
        previous_school_name: a.previous_school_name || '',
        previous_school_name_i18n: hydrateDict(a.previous_school_name_i18n, a.previous_school_name),
        previous_school_address: a.previous_school_address || '',
        previous_school_address_i18n: hydrateDict(
          a.previous_school_address_i18n,
          a.previous_school_address
        ),
        previous_class: a.previous_class || '',
        previous_class_i18n: hydrateDict(a.previous_class_i18n, a.previous_class),
        previous_grade: a.previous_grade || '',
        previous_average: a.previous_average || '',
        previous_passing_year: a.previous_passing_year || '',
        previous_roll_number: a.previous_roll_number || '',
        previous_study_details: a.previous_study_details || '',
        previous_study_details_i18n: hydrateDict(a.previous_study_details_i18n, a.previous_study_details),
        tc_number: a.tc_number || '',
        father_name: g.father_name || stu.details?.father_name || stu.father_name || '',
        father_name_i18n: hydrateDict(
          g.father_name_i18n,
          g.father_name || stu.details?.father_name || stu.father_name
        ),
        father_phone: g.father_phone || stu.details?.father_phone || '',
        father_occupation: g.father_occupation || stu.details?.father_occupation || '',
        father_occupation_i18n: hydrateDict(
          g.father_occupation_i18n,
          g.father_occupation || stu.details?.father_occupation
        ),
        mother_name: g.mother_name || stu.details?.mother_name || '',
        mother_name_i18n: hydrateDict(g.mother_name_i18n, g.mother_name || stu.details?.mother_name),
        mother_phone: g.mother_phone || '',
        mother_occupation: g.mother_occupation || '',
        mother_occupation_i18n: hydrateDict(g.mother_occupation_i18n, g.mother_occupation),
        primary_guardian_name:
          g.primary_guardian_name || stu.details?.guardian_name || stu.guardian_name || '',
        primary_guardian_name_i18n: hydrateDict(
          g.primary_guardian_name_i18n,
          g.primary_guardian_name || stu.details?.guardian_name || stu.guardian_name
        ),
        guardian_phone:
          g.primary_guardian_phone ||
          g.guardian_phone ||
          stu.guardian_phone ||
          stu.details?.guardian_phone ||
          stu.details?.emergency_phone ||
          stu.details?.father_phone ||
          prev.guardian_phone ||
          '',
        guardian_relation: g.guardian_relation || stu.details?.guardian_relation || 'Father',
        guardian_relation_i18n: hydrateDict(g.guardian_relation_i18n, g.guardian_relation),
        primary_guardian_email: g.primary_guardian_email || g.guardian_email || '',
        guardian_nid: g.guardian_nid || '',
        emergency_contact_phone:
          g.emergency_contact_phone || stu.details?.emergency_phone || '',
        street_address: pAddr.street_address || pAddr.address_line1 || '',
        street_address_i18n: hydrateDict(
          pAddr.street_address_i18n,
          pAddr.street_address || pAddr.address_line1
        ),
        post_code: pAddr.post_code || '',
        thana_or_upazila: pAddr.thana_or_upazila || pAddr.thana || '',
        district: pAddr.district || '',
        division: pAddr.division || '',
        perm_street: permAddr.street_address || permAddr.address_line1 || '',
        perm_street_i18n: hydrateDict(
          permAddr.street_address_i18n,
          permAddr.street_address || permAddr.address_line1
        ),
        perm_post_code: permAddr.post_code || '',
        perm_thana: permAddr.thana_or_upazila || permAddr.thana || '',
        perm_district: permAddr.district || '',
        perm_division: permAddr.division || '',
        initial_documents: Array.isArray(stu.documents)
          ? stu.documents.map((doc: any) => ({
              id: doc.id,
              title: doc.title || doc.doc_type || 'Document',
              file_url: doc.file || doc.file_url || '',
              file_name: doc.title || 'document',
              doc_type: doc.doc_type || '',
            }))
          : [],
      }));
    };

    fetchWithAuth(`/api/v1/students/${editId}/full-profile/`)
      .then((res) => (res.ok ? res.json() : null))
      .then((stu) => {
        if (stu) {
          applyStudentData(stu);
        } else {
          return fetchWithAuth(`/api/v1/students/${editId}/`)
            .then((res2) => (res2.ok ? res2.json() : null))
            .then((stu2) => {
              if (stu2) {
                applyStudentData(stu2);
              } else {
                const localStu = (studentStore.getAll() || []).find(
                  (s: any) => String(s.id) === String(editId)
                );
                if (localStu) applyStudentData(localStu);
              }
            });
        }
      })
      .catch(() => {
        const localStu = (studentStore.getAll() || []).find(
          (s: any) => String(s.id) === String(editId)
        );
        if (localStu) applyStudentData(localStu);
      })
      .finally(() => {
        if (isMounted) setLoadingEditData(false);
      });

    return () => {
      isMounted = false;
    };
  }, [editId]);

  useEffect(() => {
    if (!editApplicationId) {
      setEditingApplication(null);
      return;
    }

    let isMounted = true;
    setLoadingEditData(true);

    const hydrateDict = (rawI18n: any, scalarFallback?: string) =>
      rawI18n && typeof rawI18n === 'object' && Object.keys(rawI18n).length > 0
        ? rawI18n
        : scalarFallback
        ? { en: scalarFallback }
        : {};

    getApprovalDetail(editApplicationId)
      .then((reqData: any) => {
        if (!isMounted || !reqData) return;
        setEditingApplication(reqData);
        const p = reqData.payload || {};
        const acad = p.academic_data || {};
        const g = p.guardian || p.guardian_data || {};
        const pAddr = p.present_address || p.present_address_data || {};
        const permAddr = p.permanent_address || p.permanent_address_data || {};
        const attachments = Array.isArray(reqData.attachments) ? reqData.attachments : [];
        const photoAtt = attachments.find((a: any) => a.attachment_kind === 'PHOTO');
        const docAtts = attachments.filter((a: any) => a.attachment_kind !== 'PHOTO');

        setSharedData((prev: any) => ({
          ...createInitialFullAdmissionData(null, ongoingYear?.name || '2026-2027'),
          is_editing: true,
          edit_application_id: reqData.id,
          edit_student_id: null,
          tracking_code: reqData.tracking_code,
          student_type: 'NEW',
          name: p.name || p.name_en || reqData.applicant_name || '',
          bangla_name: p.bangla_name || '',
          name_i18n: hydrateDict(p.name_i18n, p.name || p.name_en || reqData.applicant_name),
          student_id_card_number: p.student_id_card_number || '',
          gender: p.gender || 'MALE',
          dob: p.dob || '',
          blood_group: p.blood_group || '',
          email: p.email || '',
          birth_certificate_no: p.birth_certificate_no || '',
          nid_no: p.nid_no || '',
          branch_id: p.branch_id || p.branch || prev.branch_id || '',
          target_status: p.target_status || 'NON_RESIDENTIAL',
          photo: photoAtt?.file_url || reqData.summary_meta?.photo_url || '',
          session_year: p.session_year || acad.session_year || ongoingYear?.name || '2026-2027',
          admission_date:
            acad.admission_date || p.admission_date || new Date().toISOString().split('T')[0],
          student_class: p.student_class_id || p.student_class || '',
          student_section: p.section_id || p.student_section || '',
          education_status: p.education_status || p.class_name || p.target_class_name || '',
          roll_number: p.roll_number || '',
          previous_school_name: acad.previous_school_name || '',
          previous_school_name_i18n: hydrateDict(
            acad.previous_school_name_i18n,
            acad.previous_school_name
          ),
          previous_school_address: acad.previous_school_address || '',
          previous_school_address_i18n: hydrateDict(
            acad.previous_school_address_i18n,
            acad.previous_school_address
          ),
          previous_class: acad.previous_class || '',
          previous_class_i18n: hydrateDict(acad.previous_class_i18n, acad.previous_class),
          previous_roll_number: acad.previous_roll_number || '',
          previous_grade: acad.previous_grade || '',
          previous_average: acad.previous_average || '',
          previous_result: acad.previous_result || '',
          previous_passing_year: acad.previous_passing_year || '',
          previous_study_details: acad.previous_study_details || '',
          previous_study_details_i18n: hydrateDict(
            acad.previous_study_details_i18n,
            acad.previous_study_details
          ),
          tc_number: acad.tc_number || '',
          father_name: g.father_name || '',
          father_name_i18n: hydrateDict(g.father_name_i18n, g.father_name),
          father_phone: g.father_phone || '',
          father_occupation: g.father_occupation || '',
          father_occupation_i18n: hydrateDict(g.father_occupation_i18n, g.father_occupation),
          mother_name: g.mother_name || '',
          mother_name_i18n: hydrateDict(g.mother_name_i18n, g.mother_name),
          mother_phone: g.mother_phone || '',
          mother_occupation: g.mother_occupation || '',
          mother_occupation_i18n: hydrateDict(g.mother_occupation_i18n, g.mother_occupation),
          primary_guardian_name: g.primary_guardian_name || p.primary_guardian_name || '',
          primary_guardian_name_i18n: hydrateDict(
            g.primary_guardian_name_i18n,
            g.primary_guardian_name || p.primary_guardian_name
          ),
          guardian_phone:
            g.primary_guardian_phone || p.primary_guardian_phone || reqData.phone_number || '',
          guardian_relation: g.guardian_relation || 'Father',
          guardian_relation_i18n: hydrateDict(g.guardian_relation_i18n, g.guardian_relation),
          primary_guardian_email: g.primary_guardian_email || g.guardian_email || '',
          guardian_nid: g.guardian_nid || '',
          emergency_contact_phone: g.emergency_contact_phone || '',
          street_address: pAddr.street_address || '',
          street_address_i18n: hydrateDict(pAddr.street_address_i18n, pAddr.street_address),
          post_code: pAddr.post_code || pAddr.postal_code || '',
          thana_or_upazila: pAddr.thana_or_upazila || '',
          district: pAddr.district || '',
          division: pAddr.division || '',
          perm_street: permAddr.perm_street || permAddr.street_address || '',
          perm_street_i18n: hydrateDict(
            permAddr.street_address_i18n,
            permAddr.perm_street || permAddr.street_address
          ),
          perm_post_code: permAddr.perm_post_code || permAddr.post_code || permAddr.postal_code || '',
          perm_thana: permAddr.perm_thana || permAddr.thana_or_upazila || '',
          perm_district: permAddr.perm_district || permAddr.district || '',
          perm_division: permAddr.perm_division || permAddr.division || '',
          initial_documents: docAtts.map((att: any) => ({
            id: att.id,
            title: att.title || att.doc_type || 'Document',
            file_url: att.file_url || att.file || '',
            file_name: att.title || 'document',
            doc_type: att.doc_type || '',
          })),
        }));
      })
      .catch((err) => {
        console.error('Failed to load application details for editing:', err);
        showToast(
          t('messages.applicationLoadError', 'Failed to load submitted application details.'),
          'error'
        );
      })
      .finally(() => {
        if (isMounted) setLoadingEditData(false);
      });

    return () => {
      isMounted = false;
    };
  }, [editApplicationId]);

  useEffect(() => {
    const classParam = searchParams.get('class');
    if (classParam) {
      fetchWithAuth('/api/v1/classes/')
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          const list = Array.isArray(data) ? data : data.results || [];
          const found = list.find(
            (c: any) => String(c.id) === String(classParam) || c.name === classParam
          );
          if (found) {
            setSharedData((prev: any) => ({ ...prev, education_status: found.name }));
          }
        })
        .catch(() => {});
    }
  }, [searchParams]);

  useEffect(() => {
    if (activeTab === 'online_qr') {
      loadTokens();
    }
  }, [activeTab, loadTokens]);

  const handleTabChange = (nextTabId: string) => {
    setAdmittedStudent(null);
    setShowSuccessModal(false);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', nextTabId);
      return next;
    });
  };

  useDrawerRegistration(
    'admission_campaign',
    () => ({
      title: t('inviteDrawer.drawerCreateTitle', 'Create Online Admission QR & Link'),
      category: t('host.onlineQrTab', 'Online QR & Link Admission'),
      width: 580,
      content: (
        <AdmissionInviteDrawerForm
          onSuccess={() => {
            loadTokens();
            closeDrawer();
          }}
        />
      ),
    }),
    [loadTokens, closeDrawer, t]
  );

  const handleOpenCreateDrawer = () => openDrawer('admission_campaign');

  const handleToggleActive = async (tokenItem: any) => {
    try {
      const res = await toggleAdmissionTokenActive(tokenItem.id);
      showToast(res.message || 'Status updated successfully', 'success');
      loadTokens();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update token status', 'error');
    }
  };

  const handleDeleteToken = async (tokenItem: any) => {
    if (!window.confirm(`Delete admission campaign "${tokenItem.title}"?`)) return;
    try {
      await deleteAdmissionToken(tokenItem.id);
      showToast('Admission campaign deleted', 'success');
      loadTokens();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete token', 'error');
    }
  };

  const handleCopyLink = (tokenItem: any) => {
    const url = getPublicAdmissionUrl(currentInstitution, tokenItem.token);
    navigator.clipboard.writeText(url);
    showToast(t('host.linkCopied', 'Public admission link copied to clipboard'), 'success');
  };

  const handleReset = () => {
    setAdmittedStudent(null);
    setEditingStudent(null);
    setEditingApplication(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('edit');
      next.delete('student_id');
      next.delete('id');
      next.delete('edit_application');
      return next;
    });
    setSharedData(createInitialFullAdmissionData(null, ongoingYear?.name || '2026-2027'));
  };

  const handleEditSubmission = useCallback(
    (item: SubmittedAdmissionRecord) => {
      setAdmittedStudent(null);
      setShowSuccessModal(false);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'direct');
        next.delete('edit');
        next.delete('student_id');
        next.delete('id');
        next.delete('edit_application');
        if (item.student_id) {
          next.set('edit', String(item.student_id));
        } else if (item.approval_request_id) {
          next.set('edit_application', String(item.approval_request_id));
        }
        return next;
      });
    },
    [setSearchParams]
  );

  const handleClose = (studentToHighlight?: any) => {
    const returnTo = searchParams.get('returnTo');
    const targetStudent = studentToHighlight || admittedStudent || editingStudent;
    if (returnTo) {
      const delimiter = returnTo.includes('?') ? '&' : '?';
      const redirectParams = new URLSearchParams();
      const nameVal = targetStudent?.name_en || targetStudent?.name || '';
      const idVal = targetStudent?.id || '';
      const deptVal = targetStudent?.department || targetStudent?.department_id || '';
      const classVal = targetStudent?.student_class || targetStudent?.class_id || '';
      const secVal =
        targetStudent?.student_section ||
        (typeof targetStudent?.section === 'object' ? targetStudent?.section?.id : targetStudent?.section) ||
        targetStudent?.section_id ||
        '';
      const groupVal =
        targetStudent?.group_name || targetStudent?.section_name || targetStudent?.sub || '';

      if (nameVal) redirectParams.set('selectedStudentName', nameVal);
      if (idVal) redirectParams.set('selectedStudentId', String(idVal));
      if (deptVal) redirectParams.set('dept', String(deptVal));
      if (classVal) redirectParams.set('class', String(classVal));
      if (secVal) redirectParams.set('section', String(secVal));
      if (groupVal) redirectParams.set('group', String(groupVal));

      navigate(
        redirectParams.toString() ? `${returnTo}${delimiter}${redirectParams.toString()}` : returnTo,
        { replace: true }
      );
      return;
    }
    navigate(targetStudent?.id ? `/groups-students?highlight=${targetStudent.id}` : '/groups-students');
  };

  if (!isAdmissionModuleEnabled) {
    return (
      <AccessDeniedView
        sectionKey="student_admission"
        title="Student Admission Restricted"
        message="Student Admission & Registration has been disabled by your institution administrator."
      />
    );
  }

  if (editId && !canEditStudent) {
    return (
      <AccessDeniedView
        sectionKey="student_roster_edit_student"
        title="Student Edit Access Restricted"
        message="Editing student profiles has been disabled by your institution administrator."
      />
    );
  }

  if (!canUseQuick && !canUseFull && !canUseOnlineQr && !canUseApprovals) {
    return (
      <AccessDeniedView
        sectionKey="student_admission"
        title="All Admission Channels Restricted"
        message="All student admission channels have been disabled by your institution administrator."
      />
    );
  }

  if (rawUrlTab === 'quick' && !canUseQuick) {
    return (
      <AccessDeniedView
        sectionKey="student_admission_quick"
        title="Quick Admission Restricted"
        message="Quick Student Admission has been disabled by your institution administrator."
      />
    );
  }
  if (rawUrlTab === 'direct' && !canUseFull) {
    return (
      <AccessDeniedView
        sectionKey="student_admission_full"
        title="Full Admission Wizard Restricted"
        message="The Full Admission Wizard has been disabled by your institution administrator."
      />
    );
  }
  if (rawUrlTab === 'online_qr' && !canUseOnlineQr) {
    return (
      <AccessDeniedView
        sectionKey="student_admission_online_qr"
        title="Online QR & Link Admission Restricted"
        message="Online QR Code and public link admission channels have been disabled by your institution administrator."
      />
    );
  }
  if (rawUrlTab === 'approvals' && !canUseApprovals) {
    return (
      <AccessDeniedView
        sectionKey="student_admission_pending_approvals"
        title="Admission Approvals Restricted"
        message="Student admission approvals queue has been disabled by your institution administrator."
      />
    );
  }

  const editingStudentDisplayName = editingStudent
    ? getLocalizedValue(editingStudent.name_i18n, language) ||
      editingStudent.name_en ||
      editingStudent.name
    : editingApplication
    ? getLocalizedValue(editingApplication.payload?.name_i18n, language) ||
      editingApplication.applicant_name ||
      editingApplication.payload?.name
    : '';

  return (
    <PageContainer size={activeTab === 'quick' ? 'medium' : 'wide'}>
      <div dir={isRTL ? 'rtl' : 'ltr'} className="space-y-4">
        {(editingStudent || editingApplication) &&
          activeTab !== 'online_qr' &&
          activeTab !== 'submissions' && (
            <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--accent-main)]/15 border-0 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl theme-bg-accent theme-accent-text flex items-center justify-center shrink-0">
                  <EditIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <span className="text-xs theme-text-secondary">
                    {editingApplication
                      ? t('host.editingApplicationBanner', 'Editing Submitted Application:')
                      : t('host.editingBanner', 'Editing Student Profile:')}{' '}
                    <span className="font-bold theme-text-primary">{editingStudentDisplayName}</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg theme-bg-surface border-0">
                    {editingStudent
                      ? editingStudent.uniq_id || `ID: ${editingStudent.id}`
                      : editingApplication?.tracking_code}
                  </span>
                </div>
              </div>

              <CustomButton
                type="button"
                variant="secondary"
                size="xs"
                icon={CloseIcon}
                onClick={handleReset}
              >
                {t('common.cancel', 'Cancel')}
              </CustomButton>
            </div>
          )}

        <TabSwitcher
          activeTab={activeTab}
          onChange={handleTabChange}
          tabs={tabsList}
          rightContent={
            activeTab === 'online_qr' ? (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={handleOpenCreateDrawer}
              >
                {t('host.generateQrBtn', 'Generate Link & QR')}
              </CustomButton>
            ) : null
          }
        />

        {activeTab === 'quick' && (
          <div className="pt-2">
            {admittedStudent ? (
              <div className="p-8 rounded-3xl theme-bg-surface border-0 shadow-md max-w-xl mx-auto text-center space-y-5 animate-zoom-in">
                <AdmissionSuccessModal
                  student={admittedStudent}
                  isEditing={Boolean(editingStudent || sharedData?.is_editing)}
                  onReset={handleReset}
                  onClose={handleClose}
                />
              </div>
            ) : (
              <QuickAdmissionForm
                onCancel={() => {
                  const returnTo = searchParams.get('returnTo');
                  if (returnTo) navigate(returnTo, { replace: true });
                  else handleClose();
                }}
                onSuccess={(stu) => {
                  const returnTo = searchParams.get('returnTo');
                  if (returnTo) handleClose(stu);
                  else setAdmittedStudent(stu);
                }}
                sharedData={sharedData}
                setSharedData={setSharedData}
                editingStudent={editingStudent}
              />
            )}
          </div>
        )}

        {activeTab === 'direct' && (
          <div className="pt-2">
            {loadingEditData ? (
              <div className="p-12 rounded-3xl theme-bg-surface border-0 shadow-xs flex justify-center">
                <div className="w-8 h-8 rounded-full border-2 border-t-transparent theme-accent animate-spin" />
              </div>
            ) : admittedStudent ? (
              <div className="p-8 rounded-3xl theme-bg-surface border-0 shadow-md max-w-xl mx-auto text-center space-y-5 animate-zoom-in">
                <AdmissionSuccessModal
                  student={admittedStudent}
                  isEditing={Boolean(editingStudent || sharedData?.is_editing || editId)}
                  onReset={handleReset}
                  onClose={handleClose}
                />
              </div>
            ) : (
              <FullAdmissionWizard
                onCancel={handleClose}
                onSuccess={(stu) => {
                  const returnTo = searchParams.get('returnTo');
                  if (returnTo) handleClose(stu);
                  else setAdmittedStudent(stu);
                }}
                sharedData={sharedData}
                setSharedData={setSharedData}
                isEditing={Boolean(
                  editingStudent || editingApplication || sharedData?.is_editing || editId || editApplicationId
                )}
                editStudentId={editId || editingStudent?.id || sharedData?.edit_student_id}
                editApplicationId={
                  editApplicationId || editingApplication?.id || sharedData?.edit_application_id
                }
              />
            )}
          </div>
        )}

        {activeTab === 'submissions' && (
          <SubmittedAdmissionsTab onEditSubmission={handleEditSubmission} />
        )}

        {activeTab === 'online_qr' && (
          <OnlineCampaignsTab
            loadingTokens={loadingTokens}
            tokens={tokens}
            onOpenCreateDrawer={handleOpenCreateDrawer}
            onSelectTokenForQR={setSelectedTokenForQR}
            onCopyLink={handleCopyLink}
            onToggleActive={handleToggleActive}
            onDeleteToken={handleDeleteToken}
          />
        )}

        {activeTab === 'approvals' && (
          <div className="pt-2 border-0">
            <ApprovalQueuePanel domain="STUDENT_ADMISSION" />
          </div>
        )}

        {selectedTokenForQR && (
          <AdmissionQRCodeCardModal
            isOpen={Boolean(selectedTokenForQR)}
            onClose={() => setSelectedTokenForQR(null)}
            tokenData={selectedTokenForQR}
          />
        )}
      </div>
    </PageContainer>
  );
}
