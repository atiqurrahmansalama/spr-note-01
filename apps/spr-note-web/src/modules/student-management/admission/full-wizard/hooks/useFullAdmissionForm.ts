import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchWithAuth } from '@/utils/authService';
import { useToast } from '@/context/ToastContext';
import { getBranches, getDepartments } from '@/api/academy';
import {
  academicYearsStore,
  admissionSettingsStore,
  classAdmissionRequirementsStore,
  getAcademicYearStatus,
  getBranchDisplayName,
  students as studentStore,
} from '@/utils/localStore';
import { calculateAge, validateBDPhone, validateBRN, validateEmail, validateNID } from '@/utils/inputValidators';
import { readJSON, writeJSON } from '@/stores/coreStore';
import { useTenant } from '@/context/TenantContext';
import { useAcademicSession } from '@/context/AcademicSessionContext';
import { useFormAutoSave } from '@/hooks';
import { getNextRegistrationNumber, updateAdmissionApplication } from '@/api/admissions';
import type { MediaCropSaveResult } from '@/components/ui/MediaViewerModal';
import {
  normalizeLocalizedValue,
  type LocalizedFieldInput,
  type LocalizedValue,
} from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from '../../locales';
import {
  buildLocalizedSubmissionPair,
  createInitialFullAdmissionData,
  DEFAULT_REQUIRED_DOCUMENTS,
  extractPrimaryText,
  hydrateI18nField,
} from '../constants';
import type {
  AdmissionClassOption,
  AdmissionIdentityDocType,
  AdmissionStudentType,
  AdmissionValidationIssue,
  BranchItem,
  EffectiveAdmissionPolicy,
  ExistingStudentRecord,
  FullAdmissionFormData,
  FullAdmissionWizardProps,
  GuardianLookupResponse,
  StudentDocumentItem,
} from '../types';

export function useFullAdmissionForm(props: FullAdmissionWizardProps) {
  const {
    onSuccess,
    sharedData: propSharedData,
    setSharedData: propSetSharedData,
    tokenMeta = null,
    token = null,
    isEditing: propIsEditing = false,
    editStudentId: propEditStudentId = null,
    editApplicationId: propEditApplicationId = null,
  } = props;

  const { showToast } = useToast();
  const { t, language } = useStudentAdmissionTranslation();
  const { activeTenantId } = useTenant();
  const { academicYears } = useAcademicSession();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [classes, setClasses] = useState<AdmissionClassOption[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [nextRegistrationNumber, setNextRegistrationNumber] = useState<string>('');
  const [focusFieldKey, setFocusFieldKey] = useState<string | null>(null);

  const [admissionSettings, setAdmissionSettings] = useState<any>(() =>
    admissionSettingsStore.getSettings(activeTenantId)
  );

  useEffect(() => {
    setAdmissionSettings(admissionSettingsStore.getSettings(activeTenantId));
    const handleSettingsUpdate = () => {
      setAdmissionSettings(admissionSettingsStore.getSettings(activeTenantId));
    };
    window.addEventListener('spr_admission_settings_updated', handleSettingsUpdate);
    window.addEventListener('spr_tenant_changed', handleSettingsUpdate);
    return () => {
      window.removeEventListener('spr_admission_settings_updated', handleSettingsUpdate);
      window.removeEventListener('spr_tenant_changed', handleSettingsUpdate);
    };
  }, [activeTenantId]);

  const allowedAdmissionYears = useMemo(
    () => admissionSettingsStore.getAllowedAdmissionYears(activeTenantId),
    [activeTenantId, academicYears, admissionSettings]
  );

  const ongoingAdmissionYear = useMemo(
    () => admissionSettingsStore.getActiveAdmissionYear(activeTenantId),
    [activeTenantId, academicYears, admissionSettings]
  );

  const configuredPreviousClasses = useMemo(
    () => admissionSettingsStore.getPreviousClasses(activeTenantId),
    [activeTenantId, admissionSettings]
  );

  const sessionOptions = useMemo(() => {
    const list =
      allowedAdmissionYears && allowedAdmissionYears.length > 0
        ? allowedAdmissionYears
        : academicYears;
    if (!list || list.length === 0) {
      return [{ label: '2026-2027 (Current Session)', value: '2026-2027' }];
    }
    return list.map((ay: any) => {
      const status = getAcademicYearStatus(ay.startDate, ay.endDate);
      const isOngoingTarget =
        String(ay.id) === String(ongoingAdmissionYear?.id) ||
        String(ay.name) === String(ongoingAdmissionYear?.name);
      const statusTag = isOngoingTarget
        ? ' (Ongoing Admissions)'
        : status === 'ACTIVE'
        ? ' (Active)'
        : status === 'UPCOMING'
        ? ' (Upcoming)'
        : ' (Completed)';
      return {
        label: `${ay.name}${statusTag}`,
        value: ay.name,
        startDate: ay.startDate,
        endDate: ay.endDate,
        status,
        isOngoing: isOngoingTarget,
      };
    });
  }, [allowedAdmissionYears, academicYears, ongoingAdmissionYear]);

  const [internalSharedData, setInternalSharedData] = useState<FullAdmissionFormData>(() =>
    createInitialFullAdmissionData(tokenMeta, ongoingAdmissionYear?.name || '2026-2027')
  );

  const sharedData = (propSharedData || internalSharedData) as FullAdmissionFormData;
  const setSharedData = (propSetSharedData ||
    setInternalSharedData) as React.Dispatch<React.SetStateAction<FullAdmissionFormData>>;

  const editApplicationId = propEditApplicationId || sharedData?.edit_application_id || null;
  const editStudentId = propEditStudentId || sharedData?.edit_student_id || null;
  const isEditing = Boolean(
    propIsEditing || editStudentId || editApplicationId || sharedData?.is_editing
  );
  const [submitAttempted, setSubmitAttempted] = useState<boolean>(false);

  const storageKey = token
    ? `adm_wizard_pub_${token}`
    : `adm_wizard_${activeTenantId || 'default'}`;
  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData: sharedData,
    setFormData: setSharedData,
    storageKey,
    enabled: !token && !isEditing,
  });

  // Load campus branches
  useEffect(() => {
    let isMounted = true;
    getBranches()
      .then((data: any) => {
        if (!isMounted) return;
        const list: BranchItem[] = Array.isArray(data) ? data : data?.results || [];
        setBranches(list);
        const allowedList = admissionSettingsStore.getAllowedAdmissionBranches(activeTenantId, list);
        if (allowedList.length > 0 && !sharedData.branch_id) {
          setSharedData((prev) => ({ ...prev, branch_id: allowedList[0].id }));
        }
      })
      .catch((err: unknown) => console.warn('Failed to load branches:', err));
    getDepartments({ page_size: 500, all: true })
      .then((data: any) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : data?.results || [];
        setDepartments(list);
      })
      .catch((err: unknown) => console.warn('Failed to load departments:', err));
    return () => {
      isMounted = false;
    };
  }, [activeTenantId]);

  // Fetch read-only Registration Number preview (YEAR + 4-digit serial e.g. 20260001)
  useEffect(() => {
    if (isEditing || token) return;
    let isMounted = true;
    getNextRegistrationNumber({
      session_year: sharedData.session_year,
      admission_date: sharedData.admission_date,
    })
      .then((res: any) => {
        if (isMounted && res?.registration_number) {
          setNextRegistrationNumber(String(res.registration_number));
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [activeTenantId, isEditing, token, sharedData.session_year, sharedData.admission_date]);

  const allowedDepartments = useMemo(() => {
    return admissionSettingsStore.getAllowedAdmissionDepartments(
      activeTenantId,
      sharedData.branch_id,
      departments
    );
  }, [activeTenantId, sharedData.branch_id, departments, admissionSettings]);

  const registrationNumberDisplay = useMemo(() => {
    if (isEditing) {
      return (
        sharedData.student_id_card_number ||
        sharedData.uniq_id ||
        sharedData.tracking_code ||
        ''
      );
    }
    if (nextRegistrationNumber) return nextRegistrationNumber;
    const yearMatch = String(sharedData.session_year || sharedData.admission_date || '').match(
      /(19|20)\d{2}/
    );
    const fallbackYear = yearMatch ? yearMatch[0] : String(new Date().getFullYear());
    return `${fallbackYear}0001`;
  }, [
    isEditing,
    nextRegistrationNumber,
    sharedData.student_id_card_number,
    sharedData.uniq_id,
    sharedData.tracking_code,
    sharedData.session_year,
    sharedData.admission_date,
  ]);

  const branchOptions = useMemo(() => {
    const allowed = admissionSettingsStore.getAllowedAdmissionBranches(activeTenantId, branches);
    return allowed.map((b: BranchItem) => ({
      label: getBranchDisplayName(b),
      value: b.id,
    }));
  }, [branches, activeTenantId, admissionSettings]);

  // Existing student search & linking
  const [studentType, setStudentType] = useState<AdmissionStudentType>(
    isEditing ? 'EXISTING' : sharedData?.student_type || 'NEW'
  );
  const [existingStudentQuery, setExistingStudentQuery] = useState<string>('');
  const [existingStudentResults, setExistingStudentResults] = useState<ExistingStudentRecord[]>([]);
  const [isSearchingExisting, setIsSearchingExisting] = useState<boolean>(false);
  const [selectedExistingStudent, setSelectedExistingStudent] =
    useState<ExistingStudentRecord | null>(null);

  useEffect(() => {
    if (isEditing) {
      setStudentType('EXISTING');
    } else if (sharedData?.student_type) {
      setStudentType(sharedData.student_type);
    }
  }, [isEditing, sharedData?.student_type]);

  const handleStudentTypeChange = useCallback(
    (type: AdmissionStudentType) => {
      setStudentType(type);
      setSharedData((prev) => ({ ...prev, student_type: type }));
      if (type === 'NEW') {
        setSelectedExistingStudent(null);
        setExistingStudentQuery('');
        setExistingStudentResults([]);
      }
    },
    [setSharedData]
  );

  useEffect(() => {
    if (studentType !== 'EXISTING' || !existingStudentQuery || existingStudentQuery.trim().length < 2) {
      setExistingStudentResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setIsSearchingExisting(true);
      fetchWithAuth(`/api/v1/students/?search=${encodeURIComponent(existingStudentQuery.trim())}`)
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          const list = Array.isArray(data) ? data : data?.results || [];
          setExistingStudentResults(list);
        })
        .catch(() => setExistingStudentResults([]))
        .finally(() => setIsSearchingExisting(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [existingStudentQuery, studentType]);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    sharedData.photo ? String(sharedData.photo) : null
  );
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!photoFile && sharedData.photo && !photoPreview) {
      setPhotoPreview(String(sharedData.photo));
    }
  }, [sharedData.photo, photoFile, photoPreview]);

  const handleSelectExistingStudent = useCallback(
    (stu: ExistingStudentRecord) => {
      if (!stu) return;
      setSelectedExistingStudent(stu);
      setExistingStudentResults([]);
      setExistingStudentQuery(
        `${stu.name_en || stu.name || ''} (Roll: ${stu.roll_number || '--'})`
      );

      const g =
        stu.guardian_detail ||
        (Array.isArray(stu.guardians) && stu.guardians.length > 0 ? stu.guardians[0] : null) ||
        stu.details ||
        {};
      const pAddr = stu.present_address || {};
      const permAddr = stu.permanent_address || {};
      const acad = stu.academic_detail || {};

      const nameI18n = hydrateI18nField(
        stu.name_i18n,
        stu.name_en || stu.name || '',
        stu.bangla_name || stu.details?.name_bn || ''
      );

      setSharedData((prev) => ({
        ...prev,
        student_type: 'EXISTING',
        existing_student_id: stu.id,
        name: extractPrimaryText(nameI18n, prev.name as string),
        bangla_name: nameI18n.bn || stu.bangla_name || prev.bangla_name,
        name_i18n: nameI18n,
        gender: stu.gender || prev.gender,
        dob: stu.dob || stu.details?.date_of_birth || prev.dob,
        blood_group: stu.blood_group || stu.details?.blood_group || prev.blood_group,
        email: stu.email || prev.email || '',
        birth_certificate_no: stu.birth_certificate_no || prev.birth_certificate_no,
        nid_no: stu.nid_no || prev.nid_no,
        target_status: stu.target_status || prev.target_status || 'NON_RESIDENTIAL',
        branch_id: stu.branch?.id || stu.branch || prev.branch_id,
        father_name: g.father_name || prev.father_name,
        father_name_i18n: hydrateI18nField(g.father_name_i18n, g.father_name || prev.father_name),
        father_phone: g.father_phone || prev.father_phone,
        father_occupation: g.father_occupation || prev.father_occupation,
        father_occupation_i18n: hydrateI18nField(
          g.father_occupation_i18n,
          g.father_occupation || prev.father_occupation
        ),
        mother_name: g.mother_name || prev.mother_name,
        mother_name_i18n: hydrateI18nField(g.mother_name_i18n, g.mother_name || prev.mother_name),
        mother_phone: g.mother_phone || prev.mother_phone,
        mother_occupation: g.mother_occupation || prev.mother_occupation,
        mother_occupation_i18n: hydrateI18nField(
          g.mother_occupation_i18n,
          g.mother_occupation || prev.mother_occupation
        ),
        primary_guardian_name:
          g.primary_guardian_name || g.guardian_name || prev.primary_guardian_name,
        primary_guardian_name_i18n: hydrateI18nField(
          g.primary_guardian_name_i18n,
          g.primary_guardian_name || g.guardian_name || prev.primary_guardian_name
        ),
        guardian_phone: g.primary_guardian_phone || g.guardian_phone || prev.guardian_phone,
        primary_guardian_email:
          g.primary_guardian_email || g.guardian_email || prev.primary_guardian_email || '',
        guardian_relation: g.guardian_relation || prev.guardian_relation || 'Father',
        guardian_relation_i18n: hydrateI18nField(
          g.guardian_relation_i18n,
          g.guardian_relation || prev.guardian_relation || 'Father'
        ),
        guardian_nid: g.guardian_nid || prev.guardian_nid,
        emergency_contact_phone:
          g.emergency_contact_phone || stu.details?.emergency_phone || prev.emergency_contact_phone,
        street_address: pAddr.street_address || pAddr.street || prev.street_address,
        street_address_i18n: hydrateI18nField(
          pAddr.street_address_i18n,
          pAddr.street_address || pAddr.street || prev.street_address
        ),
        post_code: pAddr.post_code || prev.post_code,
        thana_or_upazila: pAddr.upazila || pAddr.thana_or_upazila || prev.thana_or_upazila,
        district: pAddr.district || prev.district,
        division: pAddr.division || prev.division,
        perm_street: permAddr.street_address || permAddr.street || prev.perm_street,
        perm_street_i18n: hydrateI18nField(
          permAddr.street_address_i18n,
          permAddr.street_address || permAddr.street || prev.perm_street
        ),
        perm_post_code: permAddr.post_code || prev.perm_post_code,
        perm_thana: permAddr.upazila || permAddr.thana_or_upazila || prev.perm_thana,
        perm_district: permAddr.district || prev.perm_district,
        perm_division: permAddr.division || prev.perm_division,
        previous_school_name:
          acad.previous_school_name || stu.institution_name || prev.previous_school_name,
        previous_school_name_i18n: hydrateI18nField(
          acad.previous_school_name_i18n,
          acad.previous_school_name || stu.institution_name || prev.previous_school_name
        ),
        previous_class: stu.education_status || stu.student_class_name || prev.previous_class,
      }));

      if (stu.photo_url || stu.photo || stu.details?.photo) {
        setPhotoPreview(stu.photo_url || stu.photo || stu.details?.photo || null);
      }

      const displayName = extractPrimaryText(nameI18n, stu.name_en || stu.name || '');
      showToast(
        t('messages.existingLoaded', `Loaded details for ${displayName}`, { name: displayName }),
        'success'
      );
    },
    [setSharedData, showToast, t]
  );

  const handleClearExistingStudent = useCallback(() => {
    setSelectedExistingStudent(null);
    setExistingStudentQuery('');
    setExistingStudentResults([]);
    showToast(t('messages.existingCleared', 'Existing student selection cleared'), 'info');
  }, [showToast, t]);

  const effectivePolicy: EffectiveAdmissionPolicy = useMemo(() => {
    return admissionSettingsStore.getEffectivePolicyForBranch(
      activeTenantId,
      sharedData.branch_id || tokenMeta?.branch_id
    );
  }, [activeTenantId, admissionSettings, sharedData.branch_id, tokenMeta]);

  useEffect(() => {
    if (effectivePolicy.isMaleOnly && sharedData.gender !== 'MALE') {
      setSharedData((prev) => ({ ...prev, gender: 'MALE' }));
    } else if (effectivePolicy.isFemaleOnly && sharedData.gender !== 'FEMALE') {
      setSharedData((prev) => ({ ...prev, gender: 'FEMALE' }));
    }
  }, [effectivePolicy, sharedData.gender, setSharedData]);

  const selectedAcademicYear = useMemo(() => {
    if (!sharedData.session_year) return ongoingAdmissionYear;
    const found = academicYears.find(
      (ay: any) => String(ay.name).toLowerCase() === String(sharedData.session_year).toLowerCase()
    );
    return found || ongoingAdmissionYear;
  }, [academicYears, sharedData.session_year, ongoingAdmissionYear]);

  useEffect(() => {
    if (!sharedData.session_year && ongoingAdmissionYear?.name) {
      setSharedData((prev) => ({ ...prev, session_year: ongoingAdmissionYear.name }));
    }
  }, [ongoingAdmissionYear, sharedData.session_year, setSharedData]);

  const [identityDocType, setIdentityDocType] = useState<AdmissionIdentityDocType>(() =>
    sharedData.nid_no ? 'NID' : 'BRN'
  );
  const [studentDocuments, setStudentDocuments] =
    useState<StudentDocumentItem[]>(DEFAULT_REQUIRED_DOCUMENTS);
  const [sameAddress, setSameAddress] = useState<boolean>(true);
  const [lookupResults, setLookupResults] = useState<GuardianLookupResponse | null>(null);
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);

  // Required docs sync + hydrate existing edit documents
  useEffect(() => {
    const requiredTitles: string[] = classAdmissionRequirementsStore.getRequiredDocsForClass(
      activeTenantId,
      sharedData.student_class,
      sharedData.education_status
    );
    const hydratedInitial: StudentDocumentItem[] = Array.isArray(sharedData.initial_documents)
      ? sharedData.initial_documents
      : [];

    setStudentDocuments((prevDocs) => {
      const existing = Array.isArray(prevDocs) ? prevDocs : [];
      const mergedPool = [...existing];
      hydratedInitial.forEach((initDoc) => {
        if (
          initDoc &&
          initDoc.file_url &&
          !mergedPool.some((d) => d.title === initDoc.title && d.file_url)
        ) {
          const idx = mergedPool.findIndex((d) => d.title === initDoc.title);
          if (idx >= 0) {
            mergedPool[idx] = { ...mergedPool[idx], ...initDoc };
          } else {
            mergedPool.push(initDoc);
          }
        }
      });

      const requiredDocs: StudentDocumentItem[] = requiredTitles.map((title, idx) => {
        const found = mergedPool.find((d) => d.title === title);
        if (found) return { ...found, is_required: true };
        return {
          id: `doc_req_${idx}_${title.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 15)}`,
          title,
          is_required: true,
          file_url: '',
          file_name: '',
          file_size: '',
        };
      });
      const customDocs = mergedPool.filter(
        (d) => !requiredTitles.includes(d.title) && !d.is_required
      );
      return [...requiredDocs, ...customDocs];
    });
  }, [activeTenantId, sharedData.student_class, sharedData.education_status, sharedData.initial_documents]);

  // Classes list load
  useEffect(() => {
    if (tokenMeta && Array.isArray(tokenMeta.available_classes) && tokenMeta.available_classes.length > 0) {
      setClasses(
        tokenMeta.available_classes.map((c) => ({
          label: c.name,
          value: c.id,
          name: c.name,
        }))
      );
      if (tokenMeta.target_class_id && !sharedData.student_class) {
        setSharedData((prev) => ({
          ...prev,
          student_class: tokenMeta.target_class_id || '',
          education_status: tokenMeta.target_class_name || prev.education_status,
        }));
      }
      return;
    }

    fetchWithAuth('/api/v1/classes/')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.results || [];
        setClasses(list.map((c: any) => ({ label: c.name, value: c.id, name: c.name })));
      })
      .catch((err) => console.error('Failed to load classes', err));
  }, [tokenMeta]);

  // Guardian sibling lookup
  useEffect(() => {
    const phone = sharedData?.guardian_phone || '';
    const digitsOnly = phone.replace(/[^\d]/g, '');
    if (digitsOnly.length === 11) {
      setLookupLoading(true);
      fetchWithAuth(`/api/v1/students/guardian-lookup/?phone=${digitsOnly}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: GuardianLookupResponse | null) => {
          setLookupResults(data && data.guardian ? data : null);
        })
        .catch(() => setLookupResults(null))
        .finally(() => setLookupLoading(false));
    } else {
      setLookupResults(null);
    }
  }, [sharedData.guardian_phone]);

  const handleAutoFillGuardian = useCallback(() => {
    if (!lookupResults || !lookupResults.guardian) return;
    const g = lookupResults.guardian;
    setSharedData((prev) => ({
      ...prev,
      father_name: g.father_name || prev.father_name,
      father_name_i18n: hydrateI18nField(g.father_name_i18n, g.father_name || prev.father_name),
      father_phone: g.father_phone || prev.father_phone,
      father_occupation: g.father_occupation || prev.father_occupation,
      father_occupation_i18n: hydrateI18nField(
        g.father_occupation_i18n,
        g.father_occupation || prev.father_occupation
      ),
      mother_name: g.mother_name || prev.mother_name,
      mother_name_i18n: hydrateI18nField(g.mother_name_i18n, g.mother_name || prev.mother_name),
      mother_phone: g.mother_phone || prev.mother_phone,
      mother_occupation: g.mother_occupation || prev.mother_occupation,
      mother_occupation_i18n: hydrateI18nField(
        g.mother_occupation_i18n,
        g.mother_occupation || prev.mother_occupation
      ),
      primary_guardian_name: g.primary_guardian_name || prev.primary_guardian_name,
      primary_guardian_name_i18n: hydrateI18nField(
        g.primary_guardian_name_i18n,
        g.primary_guardian_name || prev.primary_guardian_name
      ),
      guardian_relation: g.guardian_relation || prev.guardian_relation || 'Father',
      guardian_relation_i18n: hydrateI18nField(
        g.guardian_relation_i18n,
        g.guardian_relation || prev.guardian_relation
      ),
      primary_guardian_email: g.primary_guardian_email || g.guardian_email || prev.primary_guardian_email || '',
      guardian_nid: g.guardian_nid || prev.guardian_nid,
      emergency_contact_phone: g.emergency_contact_phone || prev.emergency_contact_phone,
    }));
    showToast(t('messages.guardianAutoFilled', 'Guardian information auto-filled successfully'), 'success');
  }, [lookupResults, setSharedData, showToast, t]);

  const handleChange = useCallback(
    (field: keyof FullAdmissionFormData, val: any) => {
      setSharedData((prev) => ({ ...prev, [field]: val }));
    },
    [setSharedData]
  );

  const handleLocalizedChange = useCallback(
    (scalarKey: keyof FullAdmissionFormData, i18nKey: keyof FullAdmissionFormData, rawVal: LocalizedFieldInput) => {
      const normalized = normalizeLocalizedValue(rawVal, language);
      const primaryText = extractPrimaryText(normalized);
      setSharedData((prev) => {
        const next: FullAdmissionFormData = {
          ...prev,
          [scalarKey]: primaryText,
          [i18nKey]: normalized,
        };
        if (scalarKey === 'name') {
          next.bangla_name = normalized.bn || '';
        }
        return next;
      });
    },
    [language, setSharedData]
  );

  const handleIdentityNumberChange = useCallback(
    (val: string) => {
      if (identityDocType === 'BRN') {
        setSharedData((prev) => ({ ...prev, birth_certificate_no: val, nid_no: '' }));
      } else {
        setSharedData((prev) => ({ ...prev, nid_no: val, birth_certificate_no: '' }));
      }
    },
    [identityDocType, setSharedData]
  );

  const handleIdentityTypeSwitch = useCallback(
    (type: AdmissionIdentityDocType) => {
      setIdentityDocType(type);
      setSharedData((prev) => {
        const existingVal = prev.birth_certificate_no || prev.nid_no || '';
        return type === 'BRN'
          ? { ...prev, birth_certificate_no: existingVal, nid_no: '' }
          : { ...prev, nid_no: existingVal, birth_certificate_no: '' };
      });
    },
    [setSharedData]
  );

  const handlePhotoSelect = useCallback(
    (file: File | null) => {
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) {
        showToast(t('messages.photoSizeWarning', 'Photo must be less than 3MB'), 'warning');
        return;
      }
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
      showToast(t('messages.photoSelected', 'Photo selected successfully'), 'success');
    },
    [showToast, t]
  );

  const handlePhotoCropped = useCallback(
    (result: MediaCropSaveResult) => {
      if (!result) return;
      setPhotoFile(result.file);
      setPhotoPreview(result.url);
      showToast(t('messages.photoSelected', 'Photo updated successfully'), 'success');
    },
    [showToast, t]
  );

  const handleRemovePhoto = useCallback(() => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setSharedData((prev) => ({ ...prev, photo: '' }));
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  }, [setSharedData]);

  const handleAddressClone = useCallback(
    (checked: boolean) => {
      setSameAddress(checked);
      if (checked) {
        setSharedData((prev) => ({
          ...prev,
          perm_street: prev.street_address,
          perm_street_i18n: prev.street_address_i18n,
          perm_post_code: prev.post_code,
          perm_thana: prev.thana_or_upazila,
          perm_district: prev.district,
          perm_division: prev.division,
          perm_latitude: prev.latitude,
          perm_longitude: prev.longitude,
          perm_map_place_id: prev.map_place_id,
        }));
      }
    },
    [setSharedData]
  );

  const selectedClassObj = useMemo(() => {
    return classes.find((c) => String(c.value) === String(sharedData.student_class)) || null;
  }, [classes, sharedData.student_class]);

  // Single-source-of-truth validation checked across all steps on Final Step (no per-step guards)
  const validationIssues: AdmissionValidationIssue[] = useMemo(() => {
    const issues: AdmissionValidationIssue[] = [];
    const stepLabels = {
      1: t('steps.profilePhoto', 'Identity & Campus'),
      2: t('steps.academic', 'Academic'),
      3: t('steps.guardianAddress', 'Guardian & Address'),
      4: t('steps.feePlan', 'Fee Plan & Billing'),
      5: t('steps.vaultReview', 'Vault & Review'),
    };

    const nameI18n = hydrateI18nField(
      sharedData.name_i18n && Object.keys(sharedData.name_i18n).length > 0
        ? sharedData.name_i18n
        : sharedData.name,
      typeof sharedData.name === 'string' ? sharedData.name : '',
      sharedData.bangla_name
    );
    if (!String(nameI18n.en || '').trim()) {
      issues.push({
        id: 'name',
        fieldKey: 'name',
        step: 1,
        stepLabel: stepLabels[1],
        fieldLabel: t('step1.studentFullName', 'Student Full Name'),
        message: t(
          'messages.nameEnglishRequired',
          'Student Full Name must include English text'
        ),
      });
    }

    if (identityDocType === 'BRN' && sharedData.birth_certificate_no) {
      if (!validateBRN(sharedData.birth_certificate_no)) {
        issues.push({
          id: 'brn',
          fieldKey: 'identity_number',
          step: 1,
          stepLabel: stepLabels[1],
          fieldLabel: t('step1.brnLabel', 'Birth Registration Number (BRN)'),
          message: t('messages.brnInvalid', 'Birth Certificate Number must be exactly 17 digits'),
        });
      }
    }

    if (identityDocType === 'NID' && sharedData.nid_no) {
      if (!validateNID(sharedData.nid_no)) {
        issues.push({
          id: 'nid',
          fieldKey: 'identity_number',
          step: 1,
          stepLabel: stepLabels[1],
          fieldLabel: t('step1.nidLabel', 'National ID Number (NID)'),
          message: t('messages.nidInvalid', 'National ID (NID) must be 10, 13, or 17 digits'),
        });
      }
    }

    if (!sharedData.session_year || !String(sharedData.session_year).trim()) {
      issues.push({
        id: 'session_year',
        fieldKey: 'session_year',
        step: 2,
        stepLabel: stepLabels[2],
        fieldLabel: t('step2.sessionYear', 'Academic Session Year'),
        message: t('messages.sessionRequired', 'Academic Session Year is required'),
      });
    }

    if (!sharedData.student_class && !sharedData.education_status) {
      issues.push({
        id: 'student_class',
        fieldKey: 'student_class',
        step: 2,
        stepLabel: stepLabels[2],
        fieldLabel: t('step2.enrollingClass', 'Enrolling Class'),
        message: t('messages.classRequired', 'Please select an Institutional Class'),
      });
    }

    if (!sharedData.guardian_phone || !String(sharedData.guardian_phone).trim()) {
      issues.push({
        id: 'guardian_phone_req',
        fieldKey: 'guardian_phone',
        step: 3,
        stepLabel: stepLabels[3],
        fieldLabel: t('step3.guardianPhone', 'Primary Guardian Phone'),
        message: t('messages.guardianPhoneRequired', 'Primary Guardian Phone is required'),
      });
    } else if (!validateBDPhone(sharedData.guardian_phone)) {
      issues.push({
        id: 'guardian_phone_fmt',
        fieldKey: 'guardian_phone',
        step: 3,
        stepLabel: stepLabels[3],
        fieldLabel: t('step3.guardianPhone', 'Primary Guardian Phone'),
        message: t('messages.guardianPhoneInvalid', 'Guardian Phone must be a valid 11-digit mobile'),
      });
    }

    const trimmedStudentEmail = String(sharedData.email || '').trim().toLowerCase();
    const trimmedGuardianEmail = String(sharedData.primary_guardian_email || '').trim().toLowerCase();

    if (trimmedStudentEmail && !validateEmail(trimmedStudentEmail)) {
      issues.push({
        id: 'student_email_fmt',
        fieldKey: 'email',
        step: 1,
        stepLabel: stepLabels[1],
        fieldLabel: t('step1.studentEmail', 'Student Email'),
        message: t('messages.studentEmailInvalid', 'Please enter a valid student email address'),
      });
    }

    if (trimmedGuardianEmail && !validateEmail(trimmedGuardianEmail)) {
      issues.push({
        id: 'guardian_email_fmt',
        fieldKey: 'primary_guardian_email',
        step: 3,
        stepLabel: stepLabels[3],
        fieldLabel: t('step3.guardianEmail', 'Primary Guardian Email'),
        message: t('messages.guardianEmailInvalid', 'Please enter a valid primary guardian email address'),
      });
    }

    if (
      trimmedStudentEmail &&
      trimmedGuardianEmail &&
      trimmedStudentEmail === trimmedGuardianEmail
    ) {
      issues.push({
        id: 'duplicate_student_guardian_email',
        fieldKey: 'primary_guardian_email',
        step: 3,
        stepLabel: stepLabels[3],
        fieldLabel: t('step3.guardianEmail', 'Primary Guardian Email'),
        message: t(
          'messages.emailsMustDiffer',
          'Student email and Guardian email must be different to create separate accounts'
        ),
      });
    }

    if (!sharedData.guardian_relation || !String(sharedData.guardian_relation).trim()) {
      issues.push({
        id: 'guardian_relation',
        fieldKey: 'guardian_relation',
        step: 3,
        stepLabel: stepLabels[3],
        fieldLabel: t('step3.guardianRelation', 'Guardian Relation'),
        message: t('messages.relationRequired', 'Relation to Student is required'),
      });
    }

    const fatherNameI18n = hydrateI18nField(sharedData.father_name_i18n, sharedData.father_name);
    if (!String(fatherNameI18n.en || '').trim()) {
      issues.push({
        id: 'father_name',
        fieldKey: 'father_name',
        step: 3,
        stepLabel: stepLabels[3],
        fieldLabel: t('step3.fatherName', 'Father Name'),
        message: t('messages.fatherNameEnglishRequired', 'Father Name must include English text'),
      });
    }

    if (effectivePolicy.motherNameVisible !== false) {
      const motherNameI18n = hydrateI18nField(sharedData.mother_name_i18n, sharedData.mother_name);
      if (!String(motherNameI18n.en || '').trim()) {
        issues.push({
          id: 'mother_name',
          fieldKey: 'mother_name',
          step: 3,
          stepLabel: stepLabels[3],
          fieldLabel: t('step3.motherName', 'Mother Name'),
          message: t('messages.motherNameEnglishRequired', 'Mother Name must include English text'),
        });
      }
    }

    const missingDocs = (studentDocuments || []).filter((doc) => doc.is_required && !doc.file_url);
    missingDocs.forEach((doc, idx) => {
      issues.push({
        id: `doc_${idx}_${doc.title}`,
        fieldKey: 'documents_vault',
        step: 5,
        stepLabel: stepLabels[5],
        fieldLabel: doc.title,
        message: t('messages.missingSingleDocument', 'Required document file is not attached yet'),
      });
    });

    return issues;
  }, [identityDocType, sharedData, studentDocuments, effectivePolicy.motherNameVisible, t]);

  const focusIssueField = useCallback((issue: AdmissionValidationIssue) => {
    setCurrentStep(issue.step);
    setFocusFieldKey(issue.fieldKey);
  }, []);

  const nextStep = useCallback(() => {
    setCurrentStep((prev) => Math.min(prev + 1, 5));
  }, []);

  const prevStep = useCallback(() => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  }, []);

  const handleSubmit = useCallback(async () => {
    setSubmitAttempted(true);
    if (validationIssues.length > 0) {
      setCurrentStep(5);
      showToast(
        t('messages.validationBlocked', 'Please resolve the highlighted issues before submitting.'),
        'warning'
      );
      return;
    }

    setLoading(true);

    const namePair = buildLocalizedSubmissionPair(
      sharedData.name_i18n && Object.keys(sharedData.name_i18n).length > 0
        ? sharedData.name_i18n
        : sharedData.name,
      typeof sharedData.name === 'string' ? sharedData.name : '',
      sharedData.bangla_name
    );

    const presentStreetPair = buildLocalizedSubmissionPair(
      sharedData.street_address_i18n,
      sharedData.street_address
    );
    const permStreetPair = buildLocalizedSubmissionPair(
      sharedData.perm_street_i18n,
      sharedData.perm_street
    );

    const presentAddressData = {
      address_type: 'PRESENT',
      street_address: presentStreetPair.scalar,
      street_address_i18n: presentStreetPair.i18n,
      post_code: sharedData.post_code || '',
      postal_code: sharedData.post_code || '',
      thana_or_upazila: sharedData.thana_or_upazila || '',
      district: sharedData.district || '',
      division: sharedData.division || '',
      latitude: sharedData.latitude != null ? sharedData.latitude : null,
      longitude: sharedData.longitude != null ? sharedData.longitude : null,
      map_place_id: sharedData.map_place_id || '',
    };

    const permanentAddressData = sameAddress
      ? { ...presentAddressData, address_type: 'PERMANENT' }
      : {
          address_type: 'PERMANENT',
          street_address: permStreetPair.scalar,
          street_address_i18n: permStreetPair.i18n,
          post_code: sharedData.perm_post_code || '',
          postal_code: sharedData.perm_post_code || '',
          thana_or_upazila: sharedData.perm_thana || '',
          district: sharedData.perm_district || '',
          division: sharedData.perm_division || '',
          latitude: sharedData.perm_latitude != null ? sharedData.perm_latitude : null,
          longitude: sharedData.perm_longitude != null ? sharedData.perm_longitude : null,
          map_place_id: sharedData.perm_map_place_id || '',
        };

    const prevSchoolNamePair = buildLocalizedSubmissionPair(
      sharedData.previous_school_name_i18n,
      sharedData.previous_school_name
    );
    const prevSchoolAddrPair = buildLocalizedSubmissionPair(
      sharedData.previous_school_address_i18n,
      sharedData.previous_school_address
    );
    const prevClassPair = buildLocalizedSubmissionPair(
      sharedData.previous_class_i18n,
      sharedData.previous_class
    );
    const prevDetailsPair = buildLocalizedSubmissionPair(
      sharedData.previous_study_details_i18n,
      sharedData.previous_study_details
    );

    const academicData = {
      session_year: sharedData.session_year || '2026-2027',
      admission_date: sharedData.admission_date || new Date().toISOString().split('T')[0],
      previous_school_name: prevSchoolNamePair.scalar,
      previous_school_name_i18n: prevSchoolNamePair.i18n,
      previous_school_address: prevSchoolAddrPair.scalar,
      previous_school_address_i18n: prevSchoolAddrPair.i18n,
      previous_class: prevClassPair.scalar,
      previous_class_i18n: prevClassPair.i18n,
      previous_roll_number: sharedData.previous_roll_number || '',
      previous_grade: sharedData.previous_grade || '',
      previous_average: sharedData.previous_average || '',
      previous_result:
        sharedData.previous_grade && sharedData.previous_average
          ? `${sharedData.previous_grade} (${sharedData.previous_average})`
          : sharedData.previous_grade ||
            sharedData.previous_average ||
            sharedData.previous_result ||
            '',
      previous_passing_year: sharedData.previous_passing_year || '',
      previous_study_details: prevDetailsPair.scalar,
      previous_study_details_i18n: prevDetailsPair.i18n,
      tc_number: sharedData.tc_number || '',
    };

    const fatherNamePair = buildLocalizedSubmissionPair(
      sharedData.father_name_i18n,
      sharedData.father_name
    );
    const fatherOccPair = buildLocalizedSubmissionPair(
      sharedData.father_occupation_i18n,
      sharedData.father_occupation
    );
    const motherNamePair = buildLocalizedSubmissionPair(
      sharedData.mother_name_i18n,
      sharedData.mother_name
    );
    const motherOccPair = buildLocalizedSubmissionPair(
      sharedData.mother_occupation_i18n,
      sharedData.mother_occupation
    );
    const primaryGuardianPair = buildLocalizedSubmissionPair(
      sharedData.primary_guardian_name_i18n,
      sharedData.primary_guardian_name || fatherNamePair.scalar || 'Guardian'
    );
    const guardianRelationPair = buildLocalizedSubmissionPair(
      sharedData.guardian_relation_i18n,
      sharedData.guardian_relation || 'Father'
    );

    const guardianData = {
      father_name: fatherNamePair.scalar,
      father_name_i18n: fatherNamePair.i18n,
      father_phone: sharedData.father_phone || '',
      father_occupation: fatherOccPair.scalar,
      father_occupation_i18n: fatherOccPair.i18n,
      mother_name: motherNamePair.scalar,
      mother_name_i18n: motherNamePair.i18n,
      mother_phone: sharedData.mother_phone || '',
      mother_occupation: motherOccPair.scalar,
      mother_occupation_i18n: motherOccPair.i18n,
      primary_guardian_name: primaryGuardianPair.scalar || 'Guardian',
      primary_guardian_name_i18n: primaryGuardianPair.i18n,
      primary_guardian_phone: sharedData.guardian_phone || '',
      primary_guardian_email: (sharedData.primary_guardian_email || '').trim().toLowerCase() || null,
      guardian_relation: guardianRelationPair.scalar || 'Father',
      guardian_relation_i18n: guardianRelationPair.i18n,
      guardian_nid: sharedData.guardian_nid || '',
      emergency_contact_phone: sharedData.emergency_contact_phone || '',
    };

    const payload: Record<string, any> = {
      name: namePair.scalar,
      name_en: namePair.scalar,
      bangla_name: namePair.i18n.bn || sharedData.bangla_name || '',
      name_i18n: namePair.i18n,
      student_id_card_number: isEditing ? sharedData.student_id_card_number || null : null,
      gender: sharedData.gender || 'MALE',
      dob: sharedData.dob || null,
      blood_group: sharedData.blood_group || null,
      email: (sharedData.email || '').trim().toLowerCase() || null,
      birth_certificate_no: sharedData.birth_certificate_no || '',
      nid_no: sharedData.nid_no || '',
      latitude: sharedData.latitude != null ? sharedData.latitude : null,
      longitude: sharedData.longitude != null ? sharedData.longitude : null,
      map_place_id: sharedData.map_place_id || '',
      admission_mode: 'FULL',
      status: sharedData.status || 'ACTIVE',
      target_status: sharedData.target_status || 'NON_RESIDENTIAL',
      branch: sharedData.branch_id || (branches[0] ? branches[0].id : null),
      student_class: sharedData.student_class || null,
      section: sharedData.student_section || null,
      student_section: sharedData.student_section || null,
      education_status: selectedClassObj ? selectedClassObj.name : sharedData.education_status || '',
      present_address_data: presentAddressData,
      permanent_address_data: permanentAddressData,
      academic_data: academicData,
      guardian_data: guardianData,
      fee_plan_items: Array.isArray(sharedData.fee_plan_items)
        ? sharedData.fee_plan_items.map((item) => ({
            fee_head: item.fee_head,
            standard_amount: Number(item.standard_amount || 0),
            agreed_amount: Number(item.agreed_amount || 0),
            discount_amount: Number(item.discount_amount || 0),
            is_enabled: Boolean(item.is_enabled),
            remarks: item.remarks || '',
          }))
        : [],
      fee_plan_notes: sharedData.fee_plan_notes || '',
    };

    if (token) {
      payload.admission_token = token;
      payload.token = token;
    }

    const missingDocs = (studentDocuments || []).filter((doc) => doc.is_required && !doc.file_url);
    if (missingDocs.length > 0) {
      showToast(
        `${t('messages.missingDocuments', 'Please attach all mandatory required documents:')} ${missingDocs
          .map((d) => d.title)
          .join(', ')}`,
        'error'
      );
      setCurrentStep(5);
      setLoading(false);
      return;
    }

    const uploadAttachedDocuments = async (targetStudentId: string | number, onlyNew: boolean) => {
      if (!Array.isArray(studentDocuments)) return;
      for (const doc of studentDocuments) {
        if (!doc.file_url) continue;
        if (onlyNew && doc.id && !String(doc.id).startsWith('doc_')) continue;
        try {
          const docType = (doc.title || 'STUDENT_DOCUMENT')
            .toUpperCase()
            .replace(/\s+/g, '_')
            .slice(0, 30);
          const docFormData = new FormData();
          docFormData.append('doc_type', docType);
          docFormData.append('title', doc.title || `Document of ${namePair.scalar}`);
          if (doc.file) {
            docFormData.append('file', doc.file);
          } else if (doc.file_url.startsWith('data:')) {
            const blob = await fetch(doc.file_url).then((r) => r.blob());
            docFormData.append('file', blob, doc.file_name || 'document.pdf');
          }
          if (token) {
            docFormData.append('student_id', String(targetStudentId));
            await fetchWithAuth('/api/v1/admissions/upload-media/', {
              method: 'POST',
              body: docFormData,
            }).catch((e) => console.warn('Online media document upload warning:', e));
          } else {
            await fetchWithAuth(`/api/v1/students/${targetStudentId}/upload-document/`, {
              method: 'POST',
              body: docFormData,
            }).catch((e) => console.warn('Document upload warning:', e));
          }
        } catch (docErr) {
          console.warn('Document upload error:', docErr);
        }
      }
    };

    const uploadPhotoIfPresent = async (targetStudentId: string | number) => {
      if (!photoFile || !targetStudentId) return;
      const photoFormData = new FormData();
      photoFormData.append('photo', photoFile);
      if (token) {
        photoFormData.append('student_id', String(targetStudentId));
        await fetchWithAuth('/api/v1/admissions/upload-media/', {
          method: 'POST',
          body: photoFormData,
        }).catch((e) => console.warn('Online photo upload warning:', e));
      } else {
        await fetchWithAuth(`/api/v1/students/${targetStudentId}/full-profile/`, {
          method: 'PATCH',
          body: photoFormData,
        }).catch((e) => console.warn('Photo upload warning:', e));
      }
    };

    const uploadApprovalAttachments = async (approvalRequestId: string) => {
      if (!approvalRequestId) return;
      if (photoFile) {
        try {
          const photoForm = new FormData();
          photoForm.append('attachment_kind', 'PHOTO');
          photoForm.append('doc_type', 'STUDENT_PHOTO');
          photoForm.append('title', `Photo - ${namePair.scalar}`);
          photoForm.append('file', photoFile);
          await fetchWithAuth(`/api/v1/approvals/${approvalRequestId}/upload-attachment/`, {
            method: 'POST',
            body: photoForm,
          }).catch((e) => console.warn('Approval photo upload warning:', e));
        } catch (err) {
          console.warn('Approval photo upload error:', err);
        }
      }

      if (Array.isArray(studentDocuments)) {
        for (const doc of studentDocuments) {
          if (!doc.file_url) continue;
          try {
            const docType = (doc.title || 'STUDENT_DOCUMENT')
              .toUpperCase()
              .replace(/\s+/g, '_')
              .slice(0, 30);
            const docForm = new FormData();
            docForm.append('attachment_kind', 'DOCUMENT');
            docForm.append('doc_type', docType);
            docForm.append('title', doc.title || `Document of ${namePair.scalar}`);
            if (doc.file) {
              docForm.append('file', doc.file);
            } else if (doc.file_url.startsWith('data:')) {
              const blob = await fetch(doc.file_url).then((r) => r.blob());
              docForm.append('file', blob, doc.file_name || 'document.pdf');
            }
            await fetchWithAuth(`/api/v1/approvals/${approvalRequestId}/upload-attachment/`, {
              method: 'POST',
              body: docForm,
            }).catch((e) => console.warn('Approval document upload warning:', e));
          } catch (docErr) {
            console.warn('Approval document upload error:', docErr);
          }
        }
      }
    };

    try {
      if (editApplicationId) {
        const updatedApp = await updateAdmissionApplication(editApplicationId, {
          ...payload,
          resubmit: true,
        });
        await uploadApprovalAttachments(editApplicationId);
        showToast(
          t('messages.applicationUpdated', 'Submitted admission application updated successfully'),
          'success'
        );
        clearDraft();
        window.dispatchEvent(new CustomEvent('spr_approvals_updated'));
        window.dispatchEvent(new CustomEvent('spr_admissions_updated'));
        onSuccess?.({
          ...updatedApp,
          approval_status: updatedApp?.approval_status || 'PENDING',
          approval_request_id: editApplicationId,
          tracking_code: updatedApp?.tracking_code || sharedData.tracking_code,
          student_id_card_number:
            updatedApp?.student_id_card_number || sharedData.student_id_card_number,
          name: namePair.scalar,
          name_i18n: namePair.i18n,
          bangla_name: namePair.i18n.bn || sharedData.bangla_name || '',
        });
        setLoading(false);
        return;
      }

      if (isEditing || sharedData.is_editing || editStudentId) {
        const studentIdToUpdate = editStudentId || sharedData.edit_student_id;
        if (!studentIdToUpdate) {
          showToast(t('messages.missingEditId', 'Cannot update student: Student ID is missing.'), 'error');
          setLoading(false);
          return;
        }

        const editRes = await fetchWithAuth(`/api/v1/students/${studentIdToUpdate}/full-profile/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!editRes.ok) {
          const errorData = await editRes.json().catch(() => ({}));
          let errorMsg = 'Failed to update student profile. Please review inputs.';
          if (errorData && typeof errorData === 'object') {
            if (typeof errorData.detail === 'string') errorMsg = errorData.detail;
            else if (typeof errorData.message === 'string') errorMsg = errorData.message;
            else {
              const firstVal = Object.values(errorData)[0];
              if (typeof firstVal === 'string') errorMsg = firstVal;
              else if (Array.isArray(firstVal) && firstVal.length > 0) errorMsg = String(firstVal[0]);
            }
          }
          showToast(errorMsg, 'error');
          setLoading(false);
          return;
        }

        const resData = await editRes.json().catch(() => ({ id: studentIdToUpdate }));
        const studentId = resData.id || studentIdToUpdate;

        await uploadPhotoIfPresent(studentId);
        await uploadAttachedDocuments(studentId, true);

        showToast(t('messages.updateSuccess', 'Student profile updated successfully'), 'success');
        const profileRes = await fetchWithAuth(`/api/v1/students/${studentId}/full-profile/`).catch(
          () => null
        );
        const fullData = profileRes && profileRes.ok ? await profileRes.json() : resData;
        const enrichedData = {
          ...fullData,
          id: String(studentId),
          uniq_id:
            fullData.uniq_id ||
            resData?.uniq_id ||
            sharedData.uniq_id ||
            sharedData.student_id_card_number,
          name: namePair.scalar,
          name_en: namePair.scalar,
          bangla_name: namePair.i18n.bn || sharedData.bangla_name || '',
          name_i18n: namePair.i18n,
          student_class: sharedData.student_class || fullData.student_class,
          student_class_name:
            fullData.student_class_name || selectedClassObj?.name || sharedData.education_status,
          education_status:
            fullData.education_status || selectedClassObj?.name || sharedData.education_status,
          class_name:
            fullData.student_class_name || selectedClassObj?.name || sharedData.education_status,
          student_section: sharedData.student_section || fullData.student_section,
          section_name: fullData.section_name || sharedData.section_name,
        };

        try {
          studentStore.update(String(studentId), enrichedData);
          const cacheKey = `spr_students_cache_${activeTenantId}`;
          const cached = readJSON(cacheKey, []);
          writeJSON(
            cacheKey,
            cached.map((s: any) => (String(s.id) === String(studentId) ? { ...s, ...enrichedData } : s))
          );
        } catch {}

        clearDraft();
        window.dispatchEvent(new CustomEvent('spr_students_updated'));
        window.dispatchEvent(new CustomEvent('spr_admissions_updated'));
        window.dispatchEvent(new CustomEvent('spr_student_updated', { detail: enrichedData }));

        onSuccess?.(enrichedData);
        setLoading(false);
        return;
      }

      // Standard New Student Admission or Public Token Admission
      const endpointUrl = token ? '/api/v1/admissions/apply/' : '/api/v1/students/admission/';
      const res = await fetchWithAuth(endpointUrl, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        let errorMsg = 'Failed to enroll student. Please review inputs.';
        if (errorData && typeof errorData === 'object') {
          if (typeof errorData.detail === 'string') errorMsg = errorData.detail;
          else if (typeof errorData.message === 'string') errorMsg = errorData.message;
          else if (typeof errorData.error === 'string') errorMsg = errorData.error;
          else if (Array.isArray(errorData.non_field_errors) && errorData.non_field_errors.length > 0) {
            errorMsg = errorData.non_field_errors[0];
          } else {
            for (const [k, v] of Object.entries(errorData)) {
              if (typeof v === 'string') {
                errorMsg = `${k}: ${v}`;
                break;
              } else if (Array.isArray(v) && v.length > 0) {
                errorMsg = typeof v[0] === 'string' ? `${k}: ${v[0]}` : JSON.stringify(v[0]);
                break;
              } else if (typeof v === 'object' && v !== null) {
                const subVal = Object.values(v)[0];
                if (Array.isArray(subVal) && subVal.length > 0) {
                  errorMsg = `${k}: ${subVal[0]}`;
                  break;
                }
              }
            }
          }
        }
        showToast(errorMsg, 'error');
        setLoading(false);
        return;
      }

      const resData = await res.json();

      // Pending Approval Route (Online Admission with auto_enroll = false)
      if (resData.approval_status === 'PENDING' && resData.approval_request_id) {
        await uploadApprovalAttachments(resData.approval_request_id);
        showToast(
          t(
            'messages.pendingApprovalSuccess',
            'Application submitted for administrative review and approval.'
          ),
          'success'
        );
        clearDraft();
        window.dispatchEvent(new CustomEvent('spr_approvals_updated'));
        onSuccess?.({
          ...(resData.receipt || {}),
          approval_status: 'PENDING',
          approval_request_id: resData.approval_request_id,
          tracking_code: resData.tracking_code,
          name: namePair.scalar,
          name_i18n: namePair.i18n,
          bangla_name: namePair.i18n.bn || sharedData.bangla_name || '',
        });
        setLoading(false);
        return;
      }

      const studentId = resData.student_id || resData.id || resData.receipt?.student_id;

      await uploadPhotoIfPresent(studentId);
      await uploadAttachedDocuments(studentId, false);

      showToast(t('messages.enrollSuccess', 'Student successfully enrolled & registered'), 'success');
      clearDraft();

      try {
        studentStore.add({
          ...(resData.receipt || resData),
          id: String(studentId),
          name: namePair.scalar,
          name_i18n: namePair.i18n,
          label: namePair.scalar,
          sub: selectedClassObj?.name || sharedData.education_status || '',
        });
      } catch {}

      window.dispatchEvent(new CustomEvent('spr_students_updated'));
      window.dispatchEvent(new CustomEvent('spr_admissions_updated'));
      window.dispatchEvent(new CustomEvent('spr_student_admitted', { detail: resData }));

      if (onSuccess) {
        const baseReceipt = resData.receipt || resData;
        if (token) {
          onSuccess({
            ...baseReceipt,
            id: studentId,
            name_i18n: baseReceipt.name_i18n || namePair.i18n,
            education_status:
              baseReceipt.education_status || selectedClassObj?.name || sharedData.education_status,
            class_name:
              baseReceipt.class_name || selectedClassObj?.name || sharedData.education_status,
            provisioned_accounts:
              resData.provisioned_accounts || baseReceipt.provisioned_accounts || undefined,
          });
        } else {
          const profileRes = await fetchWithAuth(`/api/v1/students/${studentId}/full-profile/`);
          const fullData = profileRes.ok ? await profileRes.json() : baseReceipt;
          onSuccess({
            ...fullData,
            student_class_name:
              fullData.student_class_name || selectedClassObj?.name || sharedData.education_status,
            education_status:
              fullData.education_status || selectedClassObj?.name || sharedData.education_status,
            class_name:
              fullData.student_class_name || selectedClassObj?.name || sharedData.education_status,
            provisioned_accounts:
              resData.provisioned_accounts ||
              fullData.provisioned_accounts ||
              baseReceipt.provisioned_accounts ||
              undefined,
          });
        }
      }
    } catch (err) {
      console.error('Enrollment error:', err);
      showToast(
        t('messages.networkError', 'Network connection failed during admission. Please retry.'),
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [
    activeTenantId,
    branches,
    clearDraft,
    editApplicationId,
    editStudentId,
    isEditing,
    onSuccess,
    photoFile,
    sameAddress,
    selectedClassObj,
    sharedData,
    showToast,
    studentDocuments,
    t,
    token,
    validationIssues,
  ]);

  const computedAge = useMemo(
    () => (sharedData.dob ? calculateAge(sharedData.dob) : ''),
    [sharedData.dob]
  );

  return {
    currentStep,
    setCurrentStep,
    loading,
    sharedData,
    setSharedData,
    isEditing,
    studentType,
    handleStudentTypeChange,
    existingStudentQuery,
    setExistingStudentQuery,
    existingStudentResults,
    isSearchingExisting,
    selectedExistingStudent,
    handleSelectExistingStudent,
    handleClearExistingStudent,
    branches,
    branchOptions,
    allowedDepartments,
    registrationNumberDisplay,
    classes,
    setClasses,
    selectedClassObj,
    sessionOptions,
    academicYears,
    ongoingAdmissionYear,
    selectedAcademicYear,
    configuredPreviousClasses,
    effectivePolicy,
    identityDocType,
    handleIdentityTypeSwitch,
    handleIdentityNumberChange,
    photoInputRef,
    photoPreview,
    photoFileName: photoFile?.name || 'student-photo.jpg',
    handlePhotoSelect,
    handlePhotoCropped,
    handleRemovePhoto,
    studentDocuments,
    setStudentDocuments,
    sameAddress,
    handleAddressClone,
    lookupLoading,
    lookupResults,
    handleAutoFillGuardian,
    handleChange,
    handleLocalizedChange,
    nextStep,
    prevStep,
    handleSubmit,
    validationIssues,
    submitAttempted,
    focusFieldKey,
    setFocusFieldKey,
    focusIssueField,
    autoSaveStatus,
    lastSavedAt,
    computedAge,
  };
}
