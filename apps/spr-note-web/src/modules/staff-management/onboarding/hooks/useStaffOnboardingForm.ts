import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { useFormAutoSave } from '@/hooks';
import type { MediaCropSaveResult } from '@/components/ui/MediaViewerModal';
import { useStaffRanks } from '../../hooks';
import {
  calculateAge,
  validateBDPhone,
  validateEmail,
  validateNID,
} from '@/utils/inputValidators';
import { compressImageFile } from '@/utils/imageCompressor';
import { getDepartments } from '@/api/academy';
import {
  getNextStaffEmployeeId,
  submitStaffOnboarding,
  updateStaffOnboardingApplication,
  updateStaffProfileRecord,
} from '@/api/staffOnboarding';
import {
  getLocalizedValue,
  hasAnyLanguageContent,
  normalizeLocalizedValue,
} from '@/i18n/localizedEntity';
import { useStaffTranslation } from '../../locales';
import { buildInitialStaffPayload, normalizeStaffDate } from '../utils/candidateIdentity';
import type { StaffOnboardingPayload, StaffValidationIssue } from '../../types';

export { buildInitialStaffPayload };

interface UseStaffOnboardingFormProps {
  initialData?: Partial<StaffOnboardingPayload> | Record<string, any>;
  tokenMeta?: any;
  isPublic?: boolean;
  isQuickMode?: boolean;
  onCompleted?: (result: any) => void;
  onFormDataChange?: (data: StaffOnboardingPayload) => void;
}

export function useStaffOnboardingForm({
  initialData = {},
  tokenMeta = null,
  isPublic = false,
  isQuickMode = false,
  onCompleted,
  onFormDataChange,
}: UseStaffOnboardingFormProps) {
  const { showToast } = useToast();
  const { activeTenantId } = useTenant();
  const { t } = useStaffTranslation();
  const photoInputRef = useRef<HTMLInputElement>(null);

  const editStaffId = String(initialData?.edit_staff_id || '').trim();
  const editApplicationId = String(initialData?.edit_application_id || '').trim();
  const isEditing = Boolean(editStaffId || editApplicationId);

  const showPayroll = !isPublic || Boolean(tokenMeta?.include_payroll);

  // Clean 5-Step Full Wizard (4 steps if public invite has include_payroll=false)
  const wizardSteps = useMemo(
    () =>
      showPayroll
        ? [
            { id: 1, label: t('stepPersonal', 'Identity & Bio') },
            { id: 2, label: t('stepRoleQualifications', 'Role & Qualifications') },
            { id: 3, label: t('stepAddressOnly', 'Address & Emergency') },
            { id: 4, label: t('stepPayrollOnly', 'Payroll & Compensation') },
            { id: 5, label: t('stepVaultReview', 'Vault & Review') },
          ]
        : [
            { id: 1, label: t('stepPersonal', 'Identity & Bio') },
            { id: 2, label: t('stepRoleQualifications', 'Role & Qualifications') },
            { id: 3, label: t('stepAddressOnly', 'Address & Emergency') },
            { id: 4, label: t('stepVaultReview', 'Vault & Review') },
          ],
    [showPayroll, t]
  );

  const [currentStep, setCurrentStep] = useState(1);
  const { ranksList } = useStaffRanks(activeTenantId);
  const [departmentsList, setDepartmentsList] = useState<any[]>(() =>
    Array.isArray(tokenMeta?.departments) ? tokenMeta.departments : []
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sameAsPresent, setSameAsPresent] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [focusFieldKey, setFocusFieldKey] = useState<string | null>(null);
  const [photoFileName, setPhotoFileName] = useState('staff-photo.jpg');
  const [nextEmployeeId, setNextEmployeeId] = useState('');

  const [formData, setFormData] = useState<StaffOnboardingPayload>(() =>
    buildInitialStaffPayload(initialData, tokenMeta)
  );

  // Load departments once so both Step 2 selector and Step 4 Review display exact department names
  useEffect(() => {
    if (Array.isArray(tokenMeta?.departments)) {
      setDepartmentsList(tokenMeta.departments);
      return;
    }
    let isMounted = true;
    getDepartments({ page_size: 500, all: true })
      .then((data: any) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : data?.results || [];
        setDepartmentsList(list);
      })
      .catch((err) => console.warn('Failed to load departments in staff wizard:', err));
    return () => {
      isMounted = false;
    };
  }, [tokenMeta, activeTenantId]);

  const storageKey = useMemo(
    () =>
      `spr_staff_onboarding_wizard_draft_${activeTenantId || 'global'}_${
        tokenMeta?.token ? 'tok' : 'admin'
      }`,
    [activeTenantId, tokenMeta?.token]
  );

  const hasSeededInitial = Boolean(
    initialData?.name || initialData?.phone_number || initialData?.email || isEditing
  );

  const { status: autoSaveStatus, lastSavedAt, clearDraft } = useFormAutoSave({
    formData,
    setFormData,
    storageKey,
    enabled: !isPublic && !isEditing,
    autoRestore: !hasSeededInitial,
  });

  // Fetch auto-generated next Employee ID preview when creating in institutional mode
  useEffect(() => {
    if (isPublic || isEditing || formData.employee_id) return;
    let cancelled = false;
    getNextStaffEmployeeId(formData.staff_type || 'TEACHING')
      .then((res) => {
        if (!cancelled && res?.employee_id) {
          setNextEmployeeId(String(res.employee_id));
        }
      })
      .catch(() => {
        // Non-blocking preview fetch
      });
    return () => {
      cancelled = true;
    };
  }, [isPublic, isEditing, formData.staff_type, formData.employee_id]);

  const employeeIdDisplay = useMemo(() => {
    if (formData.employee_id) return String(formData.employee_id);
    if (formData.tracking_code) return String(formData.tracking_code);
    return nextEmployeeId;
  }, [formData.employee_id, formData.tracking_code, nextEmployeeId]);

  const computedAge = useMemo(() => {
    if (!formData.dob) return '';
    return calculateAge(formData.dob) || '';
  }, [formData.dob]);

  useEffect(() => {
    onFormDataChange?.(formData);
  }, [formData, onFormDataChange]);

  // Sync authenticated candidate metadata (e.g., from Google OAuth) into blank profile fields
  useEffect(() => {
    if (!initialData || typeof initialData !== 'object') return;
    setFormData((prev) => {
      const next = { ...prev };
      let changed = false;

      if (initialData.user_id && !prev.user_id) {
        next.user_id = initialData.user_id;
        changed = true;
      }
      if (initialData.name && !prev.name) {
        next.name = initialData.name;
        next.name_en = prev.name_en || initialData.name;
        next.name_i18n = {
          ...(prev.name_i18n || {}),
          en: prev.name_i18n?.en || initialData.name,
        };
        changed = true;
      }
      if (initialData.email && !prev.email) {
        next.email = initialData.email;
        changed = true;
      }
      if (initialData.phone_number && !prev.phone_number) {
        next.phone_number = initialData.phone_number;
        changed = true;
      }
      if (initialData.photo_url && !prev.photo_url) {
        next.photo_url = initialData.photo_url;
        changed = true;
      }

      return changed ? next : prev;
    });
  }, [
    initialData?.user_id,
    initialData?.name,
    initialData?.email,
    initialData?.phone_number,
    initialData?.photo_url,
  ]);

  // Field-level Validation (strictly enforces English name)
  const validateField = useCallback(
    (field: string, value: any): string => {
      let err = '';
      if (field === 'name') {
        const resolved =
          typeof value === 'object' && value !== null
            ? String(value.en || '').trim()
            : String(value || '').trim();
        if (!resolved) {
          err = t('validationNameEnglishRequired', 'English full name is required');
        } else if (resolved.length < 2) {
          err = t('validationNameMin', 'Name must be at least 2 characters');
        }
      } else if (field === 'phone_number') {
        const trimmed = value ? String(value).trim() : '';
        if (!trimmed) {
          if (!isQuickMode && !editStaffId) {
            err = t('validationPhoneRequired', 'Primary mobile phone number is required');
          }
        } else if (!validateBDPhone(trimmed)) {
          err = t('validationPhoneInvalid', 'Invalid mobile number (e.g. 017XXXXXXXX)');
        }
      } else if (field === 'email') {
        const trimmed = value ? String(value).trim() : '';
        if (!trimmed) {
          if (!isQuickMode && !editStaffId) {
            err = t('validationEmailRequired', 'Email address is required');
          }
        } else if (!validateEmail(trimmed)) {
          err = t('validationEmailInvalid', 'Invalid email address format');
        }
      } else if (field === 'department') {
        if (isQuickMode && (!value || !String(value).trim())) {
          err = t('validationDepartmentRequired', 'Department is required');
        }
      } else if (field === 'nid_no') {
        if (value && String(value).trim() && !validateNID(value)) {
          err = t('validationNidInvalid', 'NID must be 10, 13, or 17 digits');
        }
      } else if (field === 'emergency_contact') {
        if (value && String(value).trim() && !validateBDPhone(value)) {
          err = t('validationEmergencyPhone', 'Invalid emergency phone number');
        }
      } else if (field === 'mobile_banking_no') {
        if (value && String(value).trim() && !validateBDPhone(value)) {
          err = t('validationMobileBanking', 'Invalid mobile banking number');
        }
      } else if (field === 'designation') {
        if (!value || !String(value).trim()) {
          err = t('validationDesignationRequired', 'Position or designation is required');
        }
      }
      return err;
    },
    [isQuickMode, t]
  );

  // Full-form validation issues mapped accurately to the 4 wizard steps
  const validationIssues = useMemo<StaffValidationIssue[]>(() => {
    const issues: StaffValidationIssue[] = [];

    const englishName = String(
      formData.name_i18n?.en || formData.name_en || formData.name || ''
    ).trim();
    if (!englishName) {
      issues.push({
        fieldKey: 'name',
        step: 1,
        label: t('fullName', 'Full Name'),
        message: t('validationNameEnglishRequired', 'English full name is required'),
      });
    } else if (englishName.length < 2) {
      issues.push({
        fieldKey: 'name',
        step: 1,
        label: t('fullName', 'Full Name'),
        message: t('validationNameMin', 'Name must be at least 2 characters'),
      });
    }

    const phoneErr = validateField('phone_number', formData.phone_number);
    if (phoneErr) {
      issues.push({
        fieldKey: 'phone_number',
        step: 1,
        label: t('phoneNumber', 'Primary Phone Number'),
        message: phoneErr,
      });
    }

    const emailErr = validateField('email', formData.email);
    if (emailErr) {
      issues.push({
        fieldKey: 'email',
        step: 1,
        label: t('emailAddress', 'Email Address'),
        message: emailErr,
      });
    }

    const nidErr = validateField('nid_no', formData.nid_no);
    if (nidErr) {
      issues.push({
        fieldKey: 'nid_no',
        step: 1,
        label: t('nidNumber', 'National ID (NID)'),
        message: nidErr,
      });
    }

    const emergencyErr = validateField('emergency_contact', formData.emergency_contact);
    if (emergencyErr) {
      issues.push({
        fieldKey: 'emergency_contact',
        step: 3,
        label: t('emergencyContact', 'Emergency Contact Phone'),
        message: emergencyErr,
      });
    }

    if (!isPublic) {
      const desigErr = validateField('designation', formData.designation);
      if (desigErr) {
        issues.push({
          fieldKey: 'designation',
          step: 2,
          label: t('designation', 'Designation'),
          message: desigErr,
        });
      }
    }

    if (showPayroll) {
      const mfsList = Array.isArray(formData.mobile_banking_accounts)
        ? formData.mobile_banking_accounts
        : [];
      const firstInvalidMfs = mfsList.find(
        (m) => m?.number && String(m.number).trim() && !validateBDPhone(m.number)
      );
      const mbTarget = firstInvalidMfs ? firstInvalidMfs.number : formData.mobile_banking_no;
      const mbErr = validateField('mobile_banking_no', mbTarget);
      if (mbErr) {
        issues.push({
          fieldKey: 'mobile_banking_no',
          step: 4,
          label: t('mobileBanking', 'Mobile Banking Account'),
          message: mbErr,
        });
      }
    }

    const cvDoc = (formData.documents || []).find(
      (d) =>
        d.is_required ||
        d.id === 'staff_doc_req_cv' ||
        /resume|bio-data|\bcv\b/i.test(String(d.title || ''))
    );
    const hasCvFile = Boolean(cvDoc?.file_url || cvDoc?.url || formData.cv_url);
    if (!hasCvFile && !editStaffId) {
      issues.push({
        fieldKey: 'documents_vault',
        step: showPayroll ? 5 : 4,
        label: t('cvMandatoryTitle', 'Resume / Bio-Data (CV)'),
        message: t('validationCvRequired', 'Mandatory Resume / Bio-Data (CV) file is required'),
      });
    }

    return issues;
  }, [
    formData.name,
    formData.name_en,
    formData.name_i18n,
    formData.phone_number,
    formData.email,
    formData.nid_no,
    formData.emergency_contact,
    formData.designation,
    formData.mobile_banking_no,
    formData.mobile_banking_accounts,
    formData.documents,
    formData.cv_url,
    isPublic,
    showPayroll,
    t,
    validateField,
  ]);

  const focusIssueField = useCallback((issue: StaffValidationIssue) => {
    setCurrentStep(issue.step);
    setFocusFieldKey(issue.fieldKey);
  }, []);

  const handleChange = useCallback(
    (field: keyof StaffOnboardingPayload, valOrEvent: any) => {
      const value =
        typeof valOrEvent === 'object' &&
        valOrEvent !== null &&
        'target' in valOrEvent &&
        !(
          typeof valOrEvent.en === 'string' ||
          typeof valOrEvent.bn === 'string' ||
          typeof valOrEvent.ar === 'string' ||
          typeof valOrEvent.ur === 'string'
        )
          ? valOrEvent.target.value
          : valOrEvent;

      if (field === 'name') {
        const localizedMap = normalizeLocalizedValue(value);
        const primaryName =
          getLocalizedValue(localizedMap, 'en') ||
          (typeof value === 'string' ? value : '') ||
          '';
        const bnName = typeof localizedMap.bn === 'string' ? localizedMap.bn : '';

        setFormData((prev) => ({
          ...prev,
          name: primaryName,
          name_en: primaryName,
          bangla_name: bnName,
          name_i18n: localizedMap,
        }));

        const fieldErr = validateField(
          'name',
          hasAnyLanguageContent(localizedMap) ? localizedMap : primaryName
        );
        setErrors((prev) => ({ ...prev, name: fieldErr }));
        return;
      }

      if ((field === 'phone_number' || field === 'email') && !isEditing) {
        setFormData((prev) => ({
          ...prev,
          user_id: '',
          [field]: value,
        }));
        const fieldErr = validateField(field as string, value);
        setErrors((prev) => ({ ...prev, [field]: fieldErr }));
        return;
      }

      if (field === 'emergency_contact_name') {
        const localizedMap = normalizeLocalizedValue(value);
        const primaryContactName =
          getLocalizedValue(localizedMap, 'en') ||
          (typeof value === 'string' ? value : '') ||
          '';
        setFormData((prev) => ({
          ...prev,
          emergency_contact_name: primaryContactName,
          emergency_contact_name_i18n: localizedMap,
        }));
        return;
      }

      if (field === 'experience_details') {
        const localizedMap = normalizeLocalizedValue(value);
        const primaryExp =
          getLocalizedValue(localizedMap, 'en') ||
          (typeof value === 'string' ? value : '') ||
          '';
        setFormData((prev) => ({
          ...prev,
          experience_details: primaryExp,
          experience_details_i18n: localizedMap,
        }));
        return;
      }

      if (field === 'bank_accounts') {
        const list = Array.isArray(value) ? value : [];
        const primaryBank = list.find((b: any) => b?.bank_name || b?.account_no) || list[0] || {};
        setFormData((prev) => ({
          ...prev,
          bank_accounts: list,
          bank_name: String(primaryBank.bank_name || '').trim(),
          bank_account_no: String(primaryBank.account_no || '').trim(),
        }));
        return;
      }

      if (field === 'mobile_banking_accounts') {
        const list = Array.isArray(value) ? value : [];
        const primaryMfs = list.find((m: any) => m?.number) || list[0] || {};
        const primaryNum = String(primaryMfs.number || '').trim();
        const firstInvalid = list.find(
          (m: any) => m?.number && String(m.number).trim() && !validateBDPhone(m.number)
        );
        const mfsErr = firstInvalid
          ? validateField('mobile_banking_no', firstInvalid.number)
          : '';
        setFormData((prev) => ({
          ...prev,
          mobile_banking_accounts: list,
          mobile_banking_no: primaryNum,
        }));
        setErrors((prev) => ({ ...prev, mobile_banking_no: mfsErr }));
        return;
      }

      if (field === 'documents') {
        const docs = Array.isArray(value) ? value : [];
        const cvRow = docs.find(
          (d: any) =>
            d?.id === 'staff_doc_req_cv' ||
            d?.is_required ||
            /resume|bio-data|\bcv\b/i.test(String(d?.title || ''))
        );
        setFormData((prev) => ({
          ...prev,
          documents: docs,
          cv_url: cvRow ? cvRow.file_url || cvRow.url || '' : prev.cv_url,
          cv_name: cvRow ? cvRow.file_name || '' : prev.cv_name,
          cv_size: cvRow ? cvRow.file_size || '' : prev.cv_size,
        }));
        return;
      }

      setFormData((prev) => ({
        ...prev,
        [field]: value,
      }));

      const fieldErr = validateField(field as string, value);
      setErrors((prev) => ({ ...prev, [field]: fieldErr }));
    },
    [isEditing, validateField]
  );

  // Unified Photo Select Handler supporting both File Input & Drag-and-Drop
  const handlePhotoSelect = useCallback(
    async (file: File | null) => {
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) {
        showToast(t('photoMaxSizeToast', 'Photo must be smaller than 3MB'), 'error');
        return;
      }
      setPhotoFileName(file.name || 'staff-photo.jpg');

      try {
        const compressed = await compressImageFile(file, {
          maxWidth: 1200,
          maxHeight: 1200,
          quality: 0.85,
        });
        const reader = new FileReader();
        reader.onload = () => {
          setFormData((prev) => ({ ...prev, photo_url: String(reader.result) }));
          showToast(t('photoUploadedToast', 'Photo uploaded successfully'), 'success');
        };
        reader.readAsDataURL(compressed);
      } catch {
        const reader = new FileReader();
        reader.onload = () => {
          setFormData((prev) => ({ ...prev, photo_url: String(reader.result) }));
          showToast(t('photoUploadedToast', 'Photo uploaded successfully'), 'success');
        };
        reader.readAsDataURL(file);
      }
    },
    [showToast, t]
  );

  const handlePhotoChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      handlePhotoSelect(e.target.files?.[0] || null);
    },
    [handlePhotoSelect]
  );

  const handlePhotoCropped = useCallback(
    (result: MediaCropSaveResult) => {
      if (!result?.url) return;
      setFormData((prev) => ({ ...prev, photo_url: result.url }));
      if (result.name) {
        setPhotoFileName(result.name);
      }
      showToast(t('photoUpdatedToast', 'Photo updated'), 'success');
    },
    [showToast, t]
  );

  const handleRemovePhoto = useCallback(() => {
    setFormData((prev) => ({ ...prev, photo_url: '' }));
    if (photoInputRef.current) photoInputRef.current.value = '';
  }, []);

  // Quick validation helper reused by Quick Staff Onboarding
  const validateSteps = useCallback(
    (stepsToCheck: number[]): boolean => {
      const newErrors: Record<string, string> = {};

      if (stepsToCheck.includes(1)) {
        const nameErr = validateField(
          'name',
          formData.name_i18n && hasAnyLanguageContent(formData.name_i18n)
            ? formData.name_i18n
            : formData.name
        );
        if (nameErr) newErrors.name = nameErr;

        const phoneErr = validateField('phone_number', formData.phone_number);
        if (phoneErr) newErrors.phone_number = phoneErr;

        const emailErr = validateField('email', formData.email);
        if (emailErr) newErrors.email = emailErr;
      }

      if (stepsToCheck.includes(2)) {
        if (isQuickMode) {
          const deptErr = validateField('department', formData.department);
          if (deptErr) newErrors.department = deptErr;
        } else if (!isPublic && !formData.department && !formData.designation) {
          const desigErr = validateField('designation', formData.designation);
          if (desigErr) newErrors.designation = desigErr;
        }
      }

      setErrors(newErrors);
      if (Object.keys(newErrors).length > 0) {
        showToast(
          t('fixHighlightedFieldsToast', 'Please correct the highlighted fields before proceeding'),
          'error'
        );
        return false;
      }
      return true;
    },
    [formData, isPublic, isQuickMode, showToast, t, validateField]
  );

  // Free step navigation across Steps 1-4 (all required validation shown together on Step 4 Review)
  const handleNextStep = useCallback(() => {
    setCurrentStep((prev) => Math.min(prev + 1, wizardSteps.length));
  }, [wizardSteps.length]);

  const handlePrevStep = useCallback(() => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  }, []);

  const buildSubmissionPayload = useCallback(() => {
    const localizedMap = normalizeLocalizedValue(formData.name_i18n || formData.name);
    const primaryName = (
      getLocalizedValue(localizedMap, 'en') ||
      formData.name ||
      ''
    ).trim();
    const bnName = String(localizedMap.bn || formData.bangla_name || '').trim();

    const tokenAllowedDesignation =
      Array.isArray(tokenMeta?.allowed_designations) && tokenMeta.allowed_designations.length > 0
        ? tokenMeta.allowed_designations[0]
        : null;

    const resolvedDesignation =
      tokenAllowedDesignation ||
      tokenMeta?.designation ||
      formData.designation ||
      '';

    return {
      ...formData,
      designation: resolvedDesignation,
      name: primaryName,
      name_en: primaryName,
      bangla_name: bnName,
      name_i18n: {
        ...localizedMap,
        ...(primaryName && !localizedMap.en ? { en: primaryName } : {}),
        ...(bnName ? { bn: bnName } : {}),
      },
      email: String(formData.email || '').trim(),
      user_id: formData.user_id || null,
      department: formData.department ? String(formData.department) : null,
      dob: normalizeStaffDate(formData.dob),
      joining_date:
        normalizeStaffDate(formData.joining_date) || new Date().toISOString().split('T')[0],
      permanent_address: sameAsPresent ? formData.address : formData.permanent_address,
      permanent_division: sameAsPresent ? formData.division : formData.permanent_division,
      permanent_district: sameAsPresent ? formData.district : formData.permanent_district,
      permanent_upazila_thana: sameAsPresent
        ? formData.upazila_thana
        : formData.permanent_upazila_thana,
      emergency_contact_name: (
        getLocalizedValue(formData.emergency_contact_name_i18n, 'en') ||
        formData.emergency_contact_name ||
        ''
      ).trim(),
      emergency_contact_name_i18n: normalizeLocalizedValue(
        formData.emergency_contact_name_i18n || formData.emergency_contact_name
      ),
      emergency_contact_relation: String(formData.emergency_contact_relation || '').trim(),
      experience_details: (
        getLocalizedValue(formData.experience_details_i18n, 'en') ||
        formData.experience_details ||
        ''
      ).trim(),
      experience_details_i18n: normalizeLocalizedValue(
        formData.experience_details_i18n || formData.experience_details
      ),
      bank_accounts: (formData.bank_accounts || []).filter(
        (b) => b?.bank_name?.trim() || b?.account_no?.trim()
      ),
      mobile_banking_accounts: (formData.mobile_banking_accounts || []).filter(
        (m) => m?.number?.trim() || m?.note?.trim()
      ),
      salary_structure_items: (formData.salary_structure_items || [])
        .filter((item) => item?.pay_head && item?.is_active)
        .map((item) => ({
          pay_head: item.pay_head,
          calculation_type: item.calculation_type,
          amount_or_percent: Number(item.amount_or_percent || 0),
          is_active: true,
        })),
    };
  }, [formData, sameAsPresent, tokenMeta]);

  const applyServerFieldErrors = useCallback(
    (err: any) => {
      if (
        err?.fieldErrors &&
        typeof err.fieldErrors === 'object' &&
        Object.keys(err.fieldErrors).length > 0
      ) {
        setErrors((prev) => ({
          ...prev,
          ...err.fieldErrors,
        }));
        if (
          err.fieldErrors.phone_number ||
          err.fieldErrors.email ||
          err.fieldErrors.name ||
          err.fieldErrors.nid_no
        ) {
          setCurrentStep(1);
        } else if (
          err.fieldErrors.department ||
          err.fieldErrors.designation ||
          err.fieldErrors.staff_type
        ) {
          setCurrentStep(2);
        } else if (err.fieldErrors.emergency_contact) {
          setCurrentStep(3);
        } else if (
          err.fieldErrors.mobile_banking_no ||
          err.fieldErrors.bank_account_no ||
          err.fieldErrors.base_salary
        ) {
          setCurrentStep(showPayroll ? 4 : 3);
        }
        const hasSpecificFieldErrors = Object.keys(err.fieldErrors).some(
          (k) => !['error', 'non_field_errors', 'detail', 'message'].includes(k)
        );
        if (hasSpecificFieldErrors) {
          showToast(t('checkFormErrorsToast', 'Please check the highlighted fields below.'), 'error');
          return true;
        }
      }
      return false;
    },
    [showToast, t]
  );

  // Full Wizard submit: validates entire form and shows aggregated issues on Step 4 Review
  const handleSubmit = useCallback(async () => {
    setSubmitAttempted(true);
    if (validationIssues.length > 0) {
      const issueErrors: Record<string, string> = {};
      validationIssues.forEach((iss) => {
        issueErrors[iss.fieldKey] = iss.message;
      });
      setErrors((prev) => ({ ...prev, ...issueErrors }));
      setCurrentStep(wizardSteps.length);
      showToast(
        t('fixHighlightedFieldsToast', 'Please resolve the highlighted issues before submitting.'),
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildSubmissionPayload();
      let result: any;

      if (editStaffId) {
        const staffUpdateBody: Record<string, any> = {
          name: payload.name,
          name_bn: payload.bangla_name || '',
          phone_number: payload.phone_number,
          email: payload.email,
          photo_url: payload.photo_url || '',
          gender: payload.gender || 'MALE',
          dob: payload.dob || null,
          staff_type: payload.staff_type,
          designation: payload.designation,
          rank_order: Number(payload.rank_order) || 99,
          department: payload.department,
          employment_status: payload.employment_status,
          joining_date: payload.joining_date,
          is_active: (formData as any).is_active !== undefined ? Boolean((formData as any).is_active) : true,
          nid_no: payload.nid_no || '',
          blood_group: payload.blood_group || '',
          marital_status: payload.marital_status || '',
          nationality: payload.nationality || '',
          emergency_contact_name: payload.emergency_contact_name || '',
          emergency_contact: payload.emergency_contact || '',
          emergency_contact_relation: payload.emergency_contact_relation || '',
          address: payload.address || '',
          division: payload.division || '',
          district: payload.district || '',
          upazila_thana: payload.upazila_thana || '',
          postal_code: payload.postal_code || '',
          salary_type: payload.salary_type || 'MONTHLY_FIXED',
          base_salary: Number(payload.base_salary) || 0,
          bank_name: payload.bank_name || '',
          bank_account_no: payload.bank_account_no || '',
          mobile_banking_no: payload.mobile_banking_no || '',
        };
        if (payload.staff_type === 'TEACHING') {
          staffUpdateBody.teacher_detail = {
            highest_degree: payload.highest_degree || '',
            specialization: payload.specialization || '',
            max_daily_periods: Number(payload.max_daily_periods) || 4,
          };
        } else {
          staffUpdateBody.general_detail = {
            shift_type: payload.shift_type || 'MORNING',
          };
        }
        const updatedStaff = await updateStaffProfileRecord(editStaffId, staffUpdateBody);
        result = {
          status: 'updated',
          staff: updatedStaff,
        };
        showToast(t('staffUpdatedToast', 'Staff profile updated successfully!'), 'success');
      } else if (editApplicationId) {
        result = await updateStaffOnboardingApplication(editApplicationId, payload, {
          resubmit: true,
        });
        showToast(
          t('applicationUpdatedToast', 'Onboarding application updated successfully!'),
          'success'
        );
      } else {
        result = await submitStaffOnboarding(payload);
        clearDraft();
        const isPending =
          result?.status === 'pending' ||
          result?.approval_status === 'PENDING' ||
          result?.staff?.is_pending_review;
        showToast(
          isPending
            ? t(
                'applicationSubmittedToast',
                'Application submitted successfully and is pending review!'
              )
            : t('onboardingCompletedToast', 'Staff profile onboarded successfully!'),
          'success'
        );
      }

      window.dispatchEvent(new CustomEvent('spr_staff_updated'));
      window.dispatchEvent(new CustomEvent('spr_staff_submissions_updated'));

      onCompleted?.(result);
    } catch (err: any) {
      console.error('Failed to submit staff onboarding:', err);
      if (applyServerFieldErrors(err)) return;
      showToast(
        err?.message || t('onboardingFailedToast', 'Failed to complete staff onboarding'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [
    applyServerFieldErrors,
    buildSubmissionPayload,
    clearDraft,
    editApplicationId,
    editStaffId,
    onCompleted,
    showToast,
    t,
    validationIssues,
    wizardSteps.length,
  ]);

  const handleQuickSubmit = useCallback(async () => {
    if (!validateSteps([1, 2])) return;
    setIsSubmitting(true);
    try {
      const payload = {
        ...buildSubmissionPayload(),
        onboarding_mode: 'QUICK',
      };
      const result = await submitStaffOnboarding(payload);
      const isPending =
        result?.status === 'pending' ||
        result?.approval_status === 'PENDING' ||
        result?.staff?.is_pending_review;
      showToast(
        isPending
          ? t(
              'applicationSubmittedToast',
              'Application submitted successfully and is pending review!'
            )
          : t('onboardingCompletedToast', 'Staff profile onboarded successfully!'),
        'success'
      );
      window.dispatchEvent(new CustomEvent('spr_staff_updated'));
      window.dispatchEvent(new CustomEvent('spr_staff_submissions_updated'));
      onCompleted?.(result);
    } catch (err: any) {
      console.error('Failed quick staff onboarding:', err);
      if (applyServerFieldErrors(err)) return;
      showToast(
        err?.message || t('onboardingFailedToast', 'Failed to complete staff onboarding'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [applyServerFieldErrors, buildSubmissionPayload, onCompleted, showToast, t, validateSteps]);

  const resetForm = useCallback(() => {
    clearDraft();
    setFormData(buildInitialStaffPayload({}, tokenMeta));
    setErrors({});
    setSubmitAttempted(false);
    setFocusFieldKey(null);
    setCurrentStep(1);
  }, [clearDraft, tokenMeta]);

  return {
    wizardSteps,
    currentStep,
    setCurrentStep,
    ranksList,
    departmentsList,
    formData,
    setFormData,
    errors,
    isSubmitting,
    isEditing,
    employeeIdDisplay,
    computedAge,
    sameAsPresent,
    setSameAsPresent,
    photoInputRef,
    photoFileName,
    handleChange,
    handlePhotoSelect,
    handlePhotoChange,
    handlePhotoCropped,
    handleRemovePhoto,
    handleNextStep,
    handlePrevStep,
    handleSubmit,
    handleQuickSubmit,
    resetForm,
    showPayroll,
    validationIssues,
    submitAttempted,
    focusFieldKey,
    setFocusFieldKey,
    focusIssueField,
    autoSaveStatus,
    lastSavedAt,
  };
}
