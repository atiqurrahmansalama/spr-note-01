import React, { useState, useEffect } from 'react';
import {
  BuildingOfficeIcon,
  AcademicCapIcon,
  DepartmentIcon,
  PlusIcon,
  MinusIcon,
  UsersIcon,
  CheckCircleIcon,
  CopyIcon,
  RefreshIcon,
  GlobeIcon,
  LocationIcon,
  PrintIcon,
  LockClosedIcon,
} from '../../../../components/ui/Icons';
import CustomInput from '../../../../components/ui/CustomInput';
import CustomSelect from '../../../../components/ui/CustomSelect';
import CustomButton from '../../../../components/ui/CustomButton';
import Stepper from '../../../../components/ui/Stepper';
import DocumentFilePicker from '../../../../components/ui/DocumentFilePicker';
import AddressPickerInput from '../../../../components/ui/AddressPickerInput';
import { registerInstitution, getInstitutionCategories } from '../../../../api/institutions';
import {
  getTenantLoginUrl,
  getPublicPortalUrl,
} from '../../../../utils/tenantUrlUtils';
import { useToast } from '../../../../context/ToastContext';
import { useTenant } from '../../../../context/TenantContext';
import { DrawerContainer } from '../../../../components/layout';
import { useTranslation } from '../../../../i18n';
import {
  normalizeLocalizedValue,
  getLocalizedValue,
  hasAnyLanguageContent,
} from '../../../../i18n/localizedEntity';
import '../../../admin/onboarding/locales';

export const CAMPUS_STRUCTURE_QUOTA_FIELDS = [
  {
    key: 'max_institutions',
    icon: AcademicCapIcon,
    label: 'Academy Structure',
    singularName: 'Academy',
    inputLabel: 'Total Allowed Academies',
    inputPlaceholder: 'e.g. 5',
    singleDescription: 'Single academy mode',
    multiDescription: (count) => `Total ${count} campuses permitted`,
  },
  {
    key: 'max_branches',
    icon: BuildingOfficeIcon,
    label: 'Branch Structure',
    singularName: 'Branch',
    inputLabel: 'Total Allowed Branches',
    inputPlaceholder: 'e.g. 3',
    singleDescription: 'Single branch mode',
    multiDescription: (count) => `Total ${count} branches permitted`,
  },
  {
    key: 'max_departments',
    icon: DepartmentIcon,
    label: 'Department Structure',
    singularName: 'Department',
    inputLabel: 'Total Allowed Departments',
    inputPlaceholder: 'e.g. 4',
    singleDescription: 'Single department mode',
    multiDescription: (count) => `Total ${count} departments permitted`,
  },
];

/**
 * CampusStructureQuotaGroup
 * Enterprise responsive module component for configuring single vs. multi-capacity limits
 * for Academies, Branches, and Departments in Onboarding and Institution Edit drawers.
 */
export function CampusStructureQuotaGroup({
  values = {},
  onChange,
  title = 'Campus Structure & Quota Capacity',
  subtitle = 'Configure single vs. multi-capacity limits for academies, branches, and departments',
}) {
  const handleSingleSelect = (key) => {
    onChange?.(key, 1);
  };

  const handleMultiSelect = (key) => {
    const currentVal = Number(values[key]) || 1;
    const nextVal = currentVal > 1 ? currentVal : 2;
    onChange?.(key, nextVal);
  };

  const handleNumberChange = (key, rawVal) => {
    const parsed = parseInt(rawVal, 10);
    const validVal = isNaN(parsed) ? 2 : Math.max(2, Math.min(99, parsed));
    onChange?.(key, validVal);
  };

  return (
    <div className="space-y-3 pt-1 w-full @container">
      {/* Streamlined Section Header (Borderless) */}
      <div className="flex items-center gap-2.5 pb-1">
        <div className="w-8 h-8 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
          <BuildingOfficeIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate">{title}</h4>
          {subtitle && (
            <p className="text-[11px] theme-text-secondary line-clamp-1">{subtitle}</p>
          )}
        </div>
      </div>

      {/* Borderless Soft-Surface Quota Rows */}
      <div className="space-y-2.5 w-full">
        {CAMPUS_STRUCTURE_QUOTA_FIELDS.map((field) => {
          const val = Number(values[field.key]) || 1;
          const isSingle = val <= 1;
          const Icon = field.icon;

          return (
            <div
              key={field.key}
              className={`p-3.5 rounded-2xl transition-all duration-200 border-0 ${
                !isSingle
                  ? 'bg-[var(--accent-main)]/10 dark:bg-[var(--accent-main)]/15'
                  : 'theme-bg-app hover:theme-bg-elevated/40'
              }`}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h5
                      className="text-xs @[480px]:text-sm font-bold theme-text-primary truncate"
                      title={field.label}
                    >
                      {field.label}
                    </h5>
                    <p className="text-[11px] theme-text-secondary truncate mt-0.5">
                      {isSingle ? field.singleDescription : field.multiDescription(val)}
                    </p>
                  </div>
                </div>

                {/* Borderless Segmented Switcher (Single vs Multi) */}
                <div className="flex p-1 rounded-xl theme-bg-surface shrink-0 border-0 shadow-2xs gap-0.5">
                  <button
                    type="button"
                    onClick={() => handleSingleSelect(field.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs transition cursor-pointer select-none text-center border-0 ${
                      isSingle
                        ? 'theme-bg-accent theme-accent-text shadow-xs font-bold'
                        : 'theme-text-secondary hover:theme-text-primary font-medium'
                    }`}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMultiSelect(field.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs transition cursor-pointer select-none text-center border-0 ${
                      !isSingle
                        ? 'theme-bg-accent theme-accent-text shadow-xs font-bold'
                        : 'theme-text-secondary hover:theme-text-primary font-medium'
                    }`}
                  >
                    Multi
                  </button>
                </div>
              </div>

              {!isSingle && (
                <div className="mt-3 pt-2.5 flex items-center justify-between gap-3 animate-fade-in">
                  <span className="text-xs font-medium theme-text-secondary truncate">
                    {field.inputLabel}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleNumberChange(field.key, val - 1)}
                      disabled={val <= 2}
                      className="w-8 h-8 rounded-xl theme-bg-surface flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition shrink-0 border-0 shadow-2xs"
                      title="Decrease limit"
                    >
                      <MinusIcon className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-20">
                      <CustomInput
                        type="number"
                        min="2"
                        max="99"
                        value={val}
                        onChange={(newVal) => handleNumberChange(field.key, newVal)}
                        placeholder={field.inputPlaceholder}
                        size="sm"
                        stepper={false}
                        className="text-center font-mono font-bold text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNumberChange(field.key, val + 1)}
                      disabled={val >= 99}
                      className="w-8 h-8 rounded-xl theme-bg-surface flex items-center justify-center theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition shrink-0 border-0 shadow-2xs"
                      title="Increase limit"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FALLBACK_INSTITUTION_TYPES = [
  { value: 'MADRASA', label: 'Madrasa / Maktab' },
  { value: 'SCHOOL', label: 'General School' },
  { value: 'COLLEGE', label: 'College / Higher Secondary' },
  { value: 'COACHING', label: 'Coaching / Academy' },
  { value: 'OTHER', label: 'Other Educational Institution' },
];

const createInitialOnboardingForm = () => ({
  // Step 1: Basic details with MultiLang name
  name: '',
  name_i18n: { en: '', bn: '', ar: '', ur: '' },
  bangla_name: '',
  institution_type: 'MADRASA',
  eiin_or_reg_no: '',
  phone: '',
  email: '',

  // Step 2: Branding & MultiLang Structured Address + Coordinates
  slug: '',
  logo_data: '',
  logo_name: '',
  logo_size: '',
  division: 'Dhaka',
  district: 'Dhaka',
  upazila_thana: 'Uttara',
  post_code: '',
  street_address: '',
  street_address_i18n: { en: '', bn: '', ar: '', ur: '' },
  address_i18n: { en: '', bn: '', ar: '', ur: '' },
  latitude: null,
  longitude: null,
  map_place_id: '',

  // Step 3: Admin (with MultiLang full name) & Presets
  admin_name: '',
  admin_name_i18n: { en: '', bn: '', ar: '', ur: '' },
  admin_phone: '',
  admin_email: '',
  admin_password: '',
  preset_type: 'BOTH',
});

export default function InstitutionOnboardingForm({ onSuccess, onCancel, isEmbedded = false }) {
  const { t, language } = useTranslation('onboarding');
  const { showToast } = useToast();
  const { switchInstitution } = useTenant();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [categories, setCategories] = useState([]);
  const [completedResult, setCompletedResult] = useState(null);

  useEffect(() => {
    async function loadCats() {
      try {
        const data = await getInstitutionCategories();
        if (data && data.length > 0) {
          setCategories(data.map((c) => ({ value: c.code, label: c.name })));
        }
      } catch (err) {
        console.warn('Could not load categories in InstitutionOnboardingForm:', err);
      }
    }
    loadCats();
  }, []);

  const [formData, setFormData] = useState(createInitialOnboardingForm);

  const generateSlug = (name) => {
    const clean = String(name || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    return clean || `inst-${Date.now().toString().slice(-6)}`;
  };

  const handleLocalizedAcademyNameChange = (val) => {
    const localized = normalizeLocalizedValue(val, language);
    const primaryName =
      localized.en || getLocalizedValue(localized, language) || '';
    const bnName = localized.bn || '';

    setFormData((prev) => {
      const slugSource = localized.en || primaryName;
      const shouldUpdateSlug =
        prev.slug === '' || prev.slug === generateSlug(prev.name);
      return {
        ...prev,
        name: primaryName,
        name_i18n: localized,
        bangla_name: bnName,
        slug:
          shouldUpdateSlug && /^[a-z0-9\s-]+$/i.test(slugSource)
            ? generateSlug(slugSource)
            : prev.slug,
      };
    });
    if (errors.name) setErrors((prev) => ({ ...prev, name: null }));
  };

  const handleLocalizedAdminNameChange = (val) => {
    const localized = normalizeLocalizedValue(val, language);
    const primaryAdmin =
      localized.en || getLocalizedValue(localized, language) || '';
    setFormData((prev) => ({
      ...prev,
      admin_name: primaryAdmin,
      admin_name_i18n: localized,
    }));
    if (errors.admin_name) setErrors((prev) => ({ ...prev, admin_name: null }));
  };

  const validateStep = (currentStep) => {
    const errs = {};
    if (currentStep === 1) {
      if (!hasAnyLanguageContent(formData.name_i18n) && !formData.name.trim()) {
        errs.name = t('validation.nameRequired', 'Academy name is required in at least one language.');
      }
      if (!formData.phone.trim()) {
        errs.phone = t('validation.phoneRequired', 'Official contact phone is required.');
      }
      if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        errs.email = t('validation.emailInvalid', 'Please provide a valid email address.');
      }
    } else if (currentStep === 2) {
      if (!formData.slug.trim()) {
        errs.slug = t('validation.slugRequired', 'Portal URL slug identifier is required.');
      }
      if (!formData.division) {
        errs.division = t('validation.divisionRequired', 'Division selection is required.');
      }
      if (!formData.district) {
        errs.district = t('validation.districtRequired', 'District selection is required.');
      }
    } else if (currentStep === 3) {
      if (!hasAnyLanguageContent(formData.admin_name_i18n) && !formData.admin_name.trim()) {
        errs.admin_name = t('validation.adminNameRequired', 'Administrator full name is required.');
      }
      if (!formData.admin_phone.trim()) {
        errs.admin_phone = t('validation.adminPhoneRequired', 'Administrator phone number is required.');
      }
      if (!formData.admin_password || formData.admin_password.length < 6) {
        errs.admin_password = t('validation.adminPasswordMin', 'Password must be at least 6 characters.');
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(3, prev + 1));
    }
  };

  const handleBack = () => {
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!validateStep(3)) return;

    try {
      setIsSubmitting(true);
      setErrors({});

      const fullAddressParts = [
        formData.street_address,
        formData.upazila_thana,
        formData.district,
        formData.division,
      ].filter(Boolean);
      const combinedAddress = fullAddressParts.join(', ');

      const payload = {
        ...formData,
        address: combinedAddress,
        address_i18n: formData.street_address_i18n || formData.address_i18n || {},
      };

      const response = await registerInstitution(payload);
      showToast(t('completed.toastSuccess', 'Academy onboarded successfully!'), 'success');
      if (response?.institution?.id && switchInstitution) {
        switchInstitution(String(response.institution.id));
      }
      setCompletedResult({
        institution: response?.institution || {
          name: formData.name,
          slug: formData.slug,
        },
        admin_user: response?.admin_user || {
          name: formData.admin_name,
          phone_number: formData.admin_phone,
          email: formData.admin_email,
        },
      });
      if (onSuccess) onSuccess(response);
    } catch (err) {
      console.error('[Onboarding Error]:', err);
      const serverErrors = err.response?.data || (typeof err.data === 'object' ? err.data : {});
      if (typeof serverErrors === 'object' && Object.keys(serverErrors).length > 0) {
        const mappedErrors = {};
        Object.entries(serverErrors).forEach(([key, val]) => {
          mappedErrors[key] = Array.isArray(val) ? val.join(' ') : String(val);
        });
        setErrors(mappedErrors);

        if (mappedErrors.name || mappedErrors.phone || mappedErrors.institution_type || mappedErrors.eiin_or_reg_no || mappedErrors.email) {
          setStep(1);
        } else if (mappedErrors.slug || mappedErrors.division || mappedErrors.district || mappedErrors.upazila_thana || mappedErrors.street_address || mappedErrors.logo_data || mappedErrors.logo_url) {
          setStep(2);
        } else if (mappedErrors.admin_name || mappedErrors.admin_phone || mappedErrors.admin_email || mappedErrors.admin_password || mappedErrors.preset_type) {
          setStep(3);
        }

        const firstKey = Object.keys(mappedErrors)[0];
        const readableMsg =
          mappedErrors.non_field_errors ||
          mappedErrors.error ||
          mappedErrors.detail ||
          `${firstKey ? firstKey.replace(/_/g, ' ') + ': ' : ''}${mappedErrors[firstKey]}`;
        showToast(readableMsg, 'error');
      } else {
        showToast(err.message || 'Server error during onboarding. Please try again.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartAnother = () => {
    setCompletedResult(null);
    setStep(1);
    setErrors({});
    setFormData(createInitialOnboardingForm());
  };

  if (completedResult) {
    const inst = completedResult.institution || {};
    const admin = completedResult.admin_user || {};
    const academyId = inst.id ? String(inst.id) : '';
    const academySlug = inst.slug || formData.slug;
    const loginUrl = getTenantLoginUrl(inst);
    const portalUrl = getPublicPortalUrl(inst);

    const handoverLinks = [
      {
        id: 'login',
        title: 'Admin Login Link',
        description: 'Share securely with the root academy administrator',
        icon: LockClosedIcon,
        url: loginUrl,
        copiedMsg: 'Admin login link copied!',
      },
      {
        id: 'portal',
        title: 'Public Academy Portal Link',
        description: 'Official public web portal for guardians and visitors',
        icon: GlobeIcon,
        url: portalUrl,
        copiedMsg: 'Public portal link copied!',
      },
    ];

    const copyHandoverKit = () => {
      const kit = [
        `=== OFFICIAL ACADEMY HANDOVER SLIP ===`,
        `Academy: ${inst.name || formData.name}`,
        ...(academyId ? [`Academy ID: ${academyId}`] : []),
        `Portal Slug: ${academySlug}`,
        `Official Phone: ${formData.phone || '—'}`,
        `Admin Name: ${admin.name || formData.admin_name}`,
        `Admin Phone: ${admin.phone_number || formData.admin_phone}`,
        ...(admin.email || formData.admin_email
          ? [`Admin Email: ${admin.email || formData.admin_email}`]
          : []),
        `Admin Login Link: ${loginUrl}`,
        `Public Portal Link: ${portalUrl}`,
      ].join('\n');
      navigator.clipboard.writeText(kit);
      showToast(t('completed.kitCopied', 'Complete admin handover slip copied!'), 'success');
    };

    const printHandoverSlip = () => {
      const w = window.open('', '_blank', 'width=720,height=680');
      if (!w) {
        copyHandoverKit();
        return;
      }
      const logoMarkup = formData.logo_data
        ? `<img src="${formData.logo_data}" alt="Logo" style="width:52px;height:52px;object-fit:contain;border-radius:12px;" />`
        : '';
      w.document.write(`
        <!doctype html>
        <html>
          <head>
            <title>Academy Handover Slip - ${inst.name || formData.name}</title>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #111827; }
              .slip { max-width: 620px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 18px; padding: 28px; }
              .header { display: flex; align-items: center; gap: 14px; border-bottom: 1px dashed #d1d5db; padding-bottom: 18px; margin-bottom: 18px; }
              .badge { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #059669; }
              h1 { font-size: 20px; margin: 4px 0 0; }
              .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
              .cell { background: #f9fafb; padding: 12px 14px; border-radius: 12px; }
              .label { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; font-weight: 700; }
              .val { font-size: 13px; font-weight: 700; margin-top: 4px; word-break: break-word; }
              .mono { font-family: monospace; font-size: 12px; }
              .link-box { background: #f3f4f6; padding: 12px 14px; border-radius: 12px; margin-bottom: 10px; }
              .url { font-family: monospace; font-size: 11px; color: #2563eb; margin-top: 4px; word-break: break-all; }
              .foot { font-size: 11px; color: #6b7280; margin-top: 18px; text-align: center; }
            </style>
          </head>
          <body>
            <div class="slip">
              <div class="header">
                ${logoMarkup}
                <div>
                  <div class="badge">Official Onboarding Handover Slip</div>
                  <h1>${inst.name || formData.name}</h1>
                </div>
              </div>
              <div class="grid">
                ${academyId ? `<div class="cell" style="grid-column:span 2"><div class="label">Academy ID</div><div class="val mono">${academyId}</div></div>` : ''}
                <div class="cell"><div class="label">Portal Slug</div><div class="val mono">${academySlug}</div></div>
                <div class="cell"><div class="label">Official Phone</div><div class="val">${formData.phone || '—'}</div></div>
                <div class="cell"><div class="label">Root Administrator</div><div class="val">${admin.name || formData.admin_name}</div></div>
                <div class="cell"><div class="label">Admin Login Phone</div><div class="val mono">${admin.phone_number || formData.admin_phone}</div></div>
                ${admin.email || formData.admin_email ? `<div class="cell" style="grid-column:span 2"><div class="label">Admin Email</div><div class="val">${admin.email || formData.admin_email}</div></div>` : ''}
              </div>
              <div class="link-box">
                <div class="label">Admin Login Link</div>
                <div class="url">${loginUrl}</div>
              </div>
              <div class="link-box">
                <div class="label">Public Academy Portal Link</div>
                <div class="url">${portalUrl}</div>
              </div>
              <div class="foot">Generated on ${new Date().toLocaleDateString()} • Keep credentials confidential</div>
            </div>
            <script>window.onload = function(){ window.print(); };</script>
          </body>
        </html>
      `);
      w.document.close();
    };

    return (
      <DrawerContainer padding={isEmbedded ? 'none' : 'normal'} spacing="normal">
        <div className="@container max-w-2xl mx-auto w-full space-y-5 py-2 text-left rtl:text-right">
          {/* Official Handover Slip Card */}
          <div className="p-5 @[540px]:p-6 rounded-3xl theme-bg-app border-0 space-y-5 shadow-xs">
            {/* Slip Header Bar */}
            <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {formData.logo_data ? (
                  <div className="w-13 h-13 rounded-2xl theme-bg-surface flex items-center justify-center shrink-0 overflow-hidden p-1.5 shadow-2xs">
                    <img
                      src={formData.logo_data}
                      alt={inst.name || formData.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircleIcon className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <CheckCircleIcon className="w-3 h-3" />
                    {t('completed.badge', 'Official Handover Slip')}
                  </span>
                  <h3 className="text-lg font-black theme-text-primary truncate">
                    {inst.name || formData.name}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <CustomButton
                  variant="surface"
                  size="sm"
                  icon={PrintIcon}
                  onClick={printHandoverSlip}
                >
                  Print Slip
                </CustomButton>
                <CustomButton
                  variant="primary"
                  size="sm"
                  icon={CopyIcon}
                  onClick={copyHandoverKit}
                >
                  {t('actions.copyKit', 'Copy Slip')}
                </CustomButton>
              </div>
            </div>

            {/* Academy ID Highlight Banner + Metadata Grid */}
            <div className="space-y-3">
              {academyId && (
                <div className="p-3.5 rounded-2xl theme-bg-surface border-0 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                      Academy ID
                    </span>
                    <span className="text-xs @[480px]:text-sm font-mono font-extrabold theme-text-primary block truncate select-all">
                      {academyId}
                    </span>
                  </div>
                  <CustomButton
                    variant="sub"
                    size="xs"
                    icon={CopyIcon}
                    onClick={() => {
                      navigator.clipboard.writeText(academyId);
                      showToast('Academy ID copied!', 'success');
                    }}
                  >
                    Copy ID
                  </CustomButton>
                </div>
              )}

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                    Portal Slug
                  </span>
                  <span className="text-xs font-extrabold font-mono theme-accent block truncate">
                    {academySlug}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                    {t('fields.officialPhone', 'Official Phone')}
                  </span>
                  <span className="text-xs font-extrabold font-mono theme-text-primary block">
                    {formData.phone || '—'}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                    {t('fields.adminName', 'Root Administrator')}
                  </span>
                  <span className="text-xs font-extrabold theme-text-primary block truncate">
                    {admin.name || formData.admin_name}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                    {t('fields.adminPhone', 'Admin Login Phone')}
                  </span>
                  <span className="text-xs font-extrabold font-mono theme-text-primary block">
                    {admin.phone_number || formData.admin_phone}
                  </span>
                </div>

                {(admin.email || formData.admin_email) && (
                  <div className="p-3.5 rounded-2xl theme-bg-surface border-0 space-y-0.5 @[480px]:col-span-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                      {t('fields.adminEmail', 'Admin Email')}
                    </span>
                    <span className="text-xs font-bold theme-text-primary block truncate">
                      {admin.email || formData.admin_email}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Clean Copy Link Action Cards (Zero raw URL text walls) */}
            <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
              {handoverLinks.map((lnk) => {
                const LinkIcon = lnk.icon;
                return (
                  <div
                    key={lnk.id}
                    className={`p-4 rounded-2xl border-0 flex items-center justify-between gap-3 ${
                      lnk.id === 'login'
                        ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
                        : 'theme-bg-surface'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          lnk.id === 'login'
                            ? 'theme-bg-accent theme-accent-text'
                            : 'theme-bg-app theme-accent'
                        }`}
                      >
                        <LinkIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold theme-text-primary truncate">
                          {lnk.title}
                        </div>
                        <div className="text-[11px] theme-text-secondary truncate mt-0.5">
                          {lnk.description}
                        </div>
                      </div>
                    </div>

                    <CustomButton
                      variant={lnk.id === 'login' ? 'primary' : 'sub'}
                      size="xs"
                      icon={CopyIcon}
                      className="shrink-0"
                      onClick={() => {
                        navigator.clipboard.writeText(lnk.url);
                        showToast(lnk.copiedMsg, 'success');
                      }}
                    >
                      {t('actions.copyLink', 'Copy Link')}
                    </CustomButton>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <CustomButton
              variant="sub"
              size="sm"
              icon={RefreshIcon}
              onClick={handleStartAnother}
            >
              {t('actions.onboardAnother', 'Onboard Another Academy')}
            </CustomButton>
            {onCancel && !isEmbedded && (
              <CustomButton variant="primary" size="sm" onClick={onCancel}>
                {t('actions.done', 'Done')}
              </CustomButton>
            )}
          </div>
        </div>
      </DrawerContainer>
    );
  }

  return (
    <DrawerContainer padding={isEmbedded ? 'none' : 'normal'} spacing="normal">
      <div className="@container w-full space-y-6 text-left rtl:text-right">
        {/* Stepper Progress Surface (Borderless) */}
        <div className="p-4 rounded-2xl theme-bg-app border-0 shrink-0 max-w-2xl mx-auto w-full">
          <Stepper
            steps={[
              {
                id: 1,
                label: t('steps.identityTitle', 'Identity & Contact'),
                description: t('steps.identityDesc', 'Academy Details'),
              },
              {
                id: 2,
                label: t('steps.locationTitle', 'Brand & Location'),
                description: t('steps.locationDesc', 'Portal Slug & Map'),
              },
              {
                id: 3,
                label: t('steps.adminTitle', 'Admin & Access'),
                description: t('steps.adminDesc', 'Credentials & Setup'),
              },
            ]}
            currentStep={step}
            onStepClick={(stepNum) => {
              if (stepNum < step) setStep(stepNum);
            }}
            clickable={true}
          />
        </div>

        {/* Form Body */}
        <div className="flex-1 w-full max-w-2xl mx-auto">
          {/* STEP 1: Institutional Identity & Official Contact */}
          {step === 1 && (
            <div className="space-y-6 animate-fade-in">
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-1">
                  <div className="w-6 h-6 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
                    <BuildingOfficeIcon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                    {t('sections.identity', 'Institutional Identity')}
                  </span>
                </div>

                {/* Multi-Language Academy Name (EN, BN, AR, UR) */}
                <CustomInput
                  multiLanguage={true}
                  label={t('fields.academyName', 'Academy Name')}
                  required
                  value={formData.name_i18n}
                  onChange={handleLocalizedAcademyNameChange}
                  placeholder={t('fields.academyNamePlaceholder', 'e.g. Darul Ulum Islamic Academy')}
                  error={errors.name}
                />

                {/* Academy Type & Registration Number */}
                <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                  <CustomSelect
                    label={t('fields.academyType', 'Academy Type')}
                    value={formData.institution_type}
                    onChange={(val) => setFormData({ ...formData, institution_type: val })}
                    options={categories.length > 0 ? categories : FALLBACK_INSTITUTION_TYPES}
                    icon={BuildingOfficeIcon}
                    required
                  />

                  <CustomInput
                    label={t('fields.regNo', 'Govt. Reg. / EIIN No.')}
                    value={formData.eiin_or_reg_no}
                    onChange={(val) => setFormData({ ...formData, eiin_or_reg_no: val })}
                    placeholder={t('fields.regNoPlaceholder', 'e.g. 132456')}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-1">
                  <div className="w-6 h-6 rounded-lg theme-bg-app theme-text-secondary flex items-center justify-center shrink-0">
                    <GlobeIcon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                    {t('sections.contact', 'Official Contact Channels')}
                  </span>
                </div>

                <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                  <CustomInput
                    type="phone"
                    label={t('fields.officialPhone', 'Official Phone')}
                    required
                    value={formData.phone}
                    onChange={(val) => {
                      setFormData({ ...formData, phone: val });
                      if (errors.phone) setErrors((prev) => ({ ...prev, phone: null }));
                    }}
                    placeholder={t('fields.officialPhonePlaceholder', 'e.g. 01712345678')}
                    error={errors.phone}
                  />

                  <CustomInput
                    type="email"
                    label={t('fields.officialEmail', 'Official Email')}
                    value={formData.email}
                    onChange={(val) => {
                      setFormData({ ...formData, email: val });
                      if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                    }}
                    placeholder={t('fields.officialEmailPlaceholder', 'e.g. info@academy.edu')}
                    error={errors.email}
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Portal Identity & MultiLang Campus Location */}
          {step === 2 && (
            <div className="space-y-6 animate-fade-in">
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-1">
                  <div className="w-6 h-6 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
                    <GlobeIcon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                    {t('sections.portal', 'Portal & Visual Identity')}
                  </span>
                </div>

                <CustomInput
                  label={t('fields.tenantSlug', 'Unique Portal Slug')}
                  required
                  prefix="app/"
                  value={formData.slug}
                  onChange={(val) => {
                    setFormData({
                      ...formData,
                      slug: String(val || '').toLowerCase().replace(/[^a-z0-9-]/g, ''),
                    });
                    if (errors.slug) setErrors((prev) => ({ ...prev, slug: null }));
                  }}
                  placeholder={t('fields.tenantSlugPlaceholder', 'e.g. darul-ulum')}
                  error={errors.slug}
                />

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider">
                    {t('fields.logoLabel', 'Academy Logo')}
                  </label>
                  <DocumentFilePicker
                    label={t('fields.logoUpload', 'Click to Upload Academy Logo')}
                    subLabel={t('fields.logoSubLabel', 'SVG, PNG, JPG, WebP (Max 5MB)')}
                    accept="image/*,.svg"
                    enableCrop={true}
                    cropOnSelect={true}
                    defaultAspect="square"
                    viewerTitle={t('fields.logoLabel', 'Academy Logo')}
                    fileUrl={formData.logo_data}
                    fileName={formData.logo_name || (formData.logo_data ? 'Academy Logo' : '')}
                    fileSize={formData.logo_size}
                    onChange={(fileData) =>
                      setFormData((prev) => ({
                        ...prev,
                        logo_data: fileData.url,
                        logo_name: fileData.name,
                        logo_size: fileData.size,
                      }))
                    }
                    onRemove={() =>
                      setFormData((prev) => ({
                        ...prev,
                        logo_data: '',
                        logo_name: '',
                        logo_size: '',
                      }))
                    }
                  />
                </div>
              </div>

              {/* Campus Address with Multi-Language Street & Map Pinpoint */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2 pb-1">
                  <div className="w-6 h-6 rounded-lg theme-bg-app theme-text-secondary flex items-center justify-center shrink-0">
                    <LocationIcon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                    {t('sections.location', 'Campus Address & Coordinates')}
                  </span>
                </div>

                <AddressPickerInput
                  multiLanguageStreet={true}
                  value={{
                    division: formData.division,
                    district: formData.district,
                    upazila: formData.upazila_thana,
                    post_code: formData.post_code,
                    street_address: formData.street_address,
                    street_address_i18n: formData.street_address_i18n,
                    latitude: formData.latitude,
                    longitude: formData.longitude,
                    map_place_id: formData.map_place_id,
                  }}
                  onChange={(addr) => {
                    setFormData((prev) => ({
                      ...prev,
                      division: addr.division || '',
                      district: addr.district || '',
                      upazila_thana: addr.upazila || addr.upazila_thana || '',
                      post_code: addr.post_code || '',
                      street_address: addr.street_address || '',
                      street_address_i18n: addr.street_address_i18n || prev.street_address_i18n,
                      address_i18n: addr.street_address_i18n || prev.address_i18n,
                      latitude: addr.latitude ?? prev.latitude,
                      longitude: addr.longitude ?? prev.longitude,
                      map_place_id: addr.map_place_id ?? prev.map_place_id,
                    }));
                  }}
                  required
                />
              </div>
            </div>
          )}

          {/* STEP 3: Root Admin (MultiLang Full Name) & Initial Curriculum Preset */}
          {step === 3 && (
            <div className="space-y-6 animate-fade-in">
              <div className="p-4 rounded-2xl theme-bg-app border-0 text-xs theme-text-primary flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--accent-main)]/15 flex items-center justify-center theme-accent shrink-0 border-0">
                  <UsersIcon className="w-4.5 h-4.5" />
                </div>
                <div>
                  <p className="font-bold text-xs theme-text-primary">
                    {t('sections.adminBannerTitle', 'Root Institutional Admin Credentials')}
                  </p>
                  <p className="text-[11px] theme-text-secondary mt-0.5 leading-relaxed">
                    {t(
                      'sections.adminBannerDesc',
                      'This administrator receives full institutional authority to configure departments, academic years, staff rosters, and permissions.'
                    )}
                  </p>
                </div>
              </div>

              {/* MultiLang Admin Name */}
              <CustomInput
                multiLanguage={true}
                label={t('fields.adminName', 'Admin Full Name')}
                required
                value={formData.admin_name_i18n}
                onChange={handleLocalizedAdminNameChange}
                placeholder={t('fields.adminNamePlaceholder', 'e.g. Maulana Shamsul Haque')}
                error={errors.admin_name}
              />

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
                <CustomInput
                  type="phone"
                  label={t('fields.adminPhone', 'Admin Phone')}
                  required
                  value={formData.admin_phone}
                  onChange={(val) => {
                    setFormData({ ...formData, admin_phone: val });
                    if (errors.admin_phone) setErrors((prev) => ({ ...prev, admin_phone: null }));
                  }}
                  placeholder={t('fields.adminPhonePlaceholder', 'e.g. 01812345678')}
                  error={errors.admin_phone}
                />

                <CustomInput
                  type="email"
                  label={t('fields.adminEmail', 'Admin Email')}
                  value={formData.admin_email}
                  onChange={(val) => {
                    setFormData({ ...formData, admin_email: val });
                    if (errors.admin_email) setErrors((prev) => ({ ...prev, admin_email: null }));
                  }}
                  placeholder={t('fields.adminEmailPlaceholder', 'admin@academy.edu')}
                  error={errors.admin_email}
                />
              </div>

              <CustomInput
                type="password"
                label={t('fields.adminPassword', 'Admin Login Password')}
                required
                value={formData.admin_password}
                onChange={(val) => {
                  setFormData({ ...formData, admin_password: val });
                  if (errors.admin_password) setErrors((prev) => ({ ...prev, admin_password: null }));
                }}
                placeholder="••••••••"
                error={errors.admin_password}
              />
            </div>
          )}
        </div>

        {/* Borderless Footer Navigation Bar */}
        <div className="flex items-center justify-between gap-3 pt-3 max-w-2xl mx-auto w-full select-none border-0">
          <CustomButton
            type="button"
            variant="sub"
            size="sm"
            onClick={step === 1 ? onCancel : handleBack}
            disabled={isSubmitting}
          >
            {step === 1 ? t('actions.cancel', 'Cancel') : t('actions.back', 'Back')}
          </CustomButton>

          {step < 3 ? (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleNext}
            >
              {t('actions.continue', 'Continue')}
            </CustomButton>
          ) : (
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={CheckCircleIcon}
              loading={isSubmitting}
              loadingText={t('actions.submitting', 'Creating Academy...')}
              onClick={handleSubmit}
            >
              {t('actions.complete', 'Complete Academy Onboarding')}
            </CustomButton>
          )}
        </div>
      </div>
    </DrawerContainer>
  );
}
