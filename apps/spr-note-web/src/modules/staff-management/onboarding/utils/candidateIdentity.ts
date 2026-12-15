/**
 * Candidate & Staff onboarding identity helpers.
 * Single pure module used by PublicStaffOnboardingView, useStaffOnboardingForm (Quick & Full Wizard),
 * and unit tests — zero DOM or framework runtime dependencies.
 */

export type StaffLocalizedNameMap = Partial<Record<'en' | 'bn' | 'ar' | 'ur', string>> & Record<string, string | undefined>;

export interface CandidateInitialData {
  user_id?: string | number;
  name: string;
  name_en: string;
  name_i18n?: StaffLocalizedNameMap;
  email: string;
  phone_number: string;
  photo_url: string;
}

/**
 * Normalizes any date input (YYYY-MM-DD, DD/MM/YYYY, Date-parsable string, or blank)
 * to strict YYYY-MM-DD for DRF DateField compatibility, returning null when blank.
 */
export function normalizeStaffDate(rawDate: unknown): string | null {
  if (rawDate === null || rawDate === undefined) return null;
  const trimmed = String(rawDate).trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return null;
}

/**
 * Strips auto-generated placeholder phone prefixes (e.g. Google OAuth `g_...` or `user_...`)
 * so onboarding candidates are prompted to provide their authentic mobile number.
 */
export function sanitizeOnboardingPhone(rawPhone?: string | null): string {
  if (!rawPhone || typeof rawPhone !== "string") return "";
  const trimmed = rawPhone.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("g_") || lower.startsWith("user_") || lower.startsWith("staff_")) {
    return "";
  }
  return trimmed;
}

/**
 * Splits a full display name into first_name and last_name expected by Django RegisterSerializer.
 */
export function splitCandidateFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const normalized = (fullName || "").trim().replace(/\s+/g, " ");
  if (!normalized) {
    return { firstName: "Faculty", lastName: "Candidate" };
  }
  const parts = normalized.split(" ");
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

/**
 * Maps an authenticated user object (from AuthContext or localStore) into
 * clean initialData props for StaffOnboardingWizard.
 */
export function buildCandidateInitialData(user: any): CandidateInitialData | undefined {
  if (!user || typeof user !== "object") return undefined;

  const composedName = (
    user.name ||
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    ""
  ).trim();

  return {
    user_id: user.id ?? user.user_id,
    name: composedName,
    name_en: composedName,
    email: typeof user.email === "string" ? user.email.trim() : "",
    phone_number: sanitizeOnboardingPhone(user.phone_number),
    photo_url:
      typeof user.avatar_url === "string"
        ? user.avatar_url
        : typeof user.photo_url === "string"
          ? user.photo_url
          : "",
  };
}

/**
 * Ensures mandatory Resume / Bio-Data (CV) row is always present inside documents vault.
 */
export function ensureMandatoryStaffDocuments(
  rawDocs: any[] = [],
  legacyCvUrl = '',
  legacyCvName = '',
  legacyCvSize = ''
) {
  const list = Array.isArray(rawDocs) ? rawDocs : [];
  const normalized = list.map((d: any, idx: number) => ({
    id: d?.id || `staff_doc_${idx}`,
    title: d?.title || '',
    is_required: Boolean(d?.is_required),
    file_url: d?.file_url || d?.url || '',
    file_name: d?.file_name || '',
    file_size: d?.file_size || '',
  }));

  const isCvMatch = (d: any) =>
    d.id === 'staff_doc_req_cv' || /resume|bio-data|\bcv\b/i.test(String(d.title || ''));

  const hasCvRow = normalized.some(isCvMatch);
  if (hasCvRow) {
    return normalized.map((d: any) =>
      isCvMatch(d)
        ? {
            ...d,
            id: d.id || 'staff_doc_req_cv',
            title: d.title || 'Resume / Bio-Data (CV)',
            is_required: true,
            file_url: d.file_url || legacyCvUrl || '',
            file_name: d.file_name || legacyCvName || '',
            file_size: d.file_size || legacyCvSize || '',
          }
        : d
    );
  }

  return [
    {
      id: 'staff_doc_req_cv',
      title: 'Resume / Bio-Data (CV)',
      is_required: true,
      file_url: legacyCvUrl || '',
      file_name: legacyCvName || '',
      file_size: legacyCvSize || '',
    },
    ...normalized,
  ];
}

/**
 * Builds canonical onboarding form payload merging optional draft values and token metadata.
 * Reused by both Quick Staff Onboarding and Full Onboarding Wizard to guarantee draft continuity.
 */
export function buildInitialStaffPayload(
  initialData: Record<string, any> = {},
  tokenMeta: any = null
) {
  const initialPrimaryName =
    typeof initialData.name === 'object' && initialData.name !== null
      ? String(
          initialData.name.en ||
            Object.values(initialData.name).find((v) => typeof v === 'string' && v.trim()) ||
            ''
        )
      : String(initialData.name || '');

  const rawI18n =
    initialData.name_i18n && typeof initialData.name_i18n === 'object'
      ? initialData.name_i18n
      : typeof initialData.name === 'object' && initialData.name !== null
        ? initialData.name
        : {};

  const initialBanglaName = String(initialData.bangla_name || rawI18n.bn || '');
  const resolvedI18n: StaffLocalizedNameMap = {
    ...rawI18n,
    ...(initialPrimaryName && !rawI18n.en ? { en: initialPrimaryName } : {}),
    ...(initialBanglaName && !rawI18n.bn ? { bn: initialBanglaName } : {}),
  };

  return {
    token: tokenMeta?.token || initialData.token || "",
    user_id: initialData.user_id || "",
    edit_staff_id: initialData.edit_staff_id || "",
    edit_application_id: initialData.edit_application_id || "",
    employee_id: initialData.employee_id || "",
    tracking_code: initialData.tracking_code || "",
    name: initialPrimaryName,
    name_en: initialData.name_en || initialPrimaryName,
    bangla_name: initialBanglaName,
    name_i18n: resolvedI18n,
    email: initialData.email || "",
    phone_number: sanitizeOnboardingPhone(initialData.phone_number),
    gender: initialData.gender || "MALE",
    dob: initialData.dob || "",
    nid_no: initialData.nid_no || "",
    blood_group: initialData.blood_group || "",
    marital_status: initialData.marital_status || "",
    nationality: initialData.nationality || "Bangladeshi",
    emergency_contact_name: initialData.emergency_contact_name || "",
    emergency_contact_name_i18n:
      initialData.emergency_contact_name_i18n &&
      typeof initialData.emergency_contact_name_i18n === 'object'
        ? initialData.emergency_contact_name_i18n
        : initialData.emergency_contact_name
          ? { en: String(initialData.emergency_contact_name) }
          : {},
    emergency_contact: initialData.emergency_contact || "",
    emergency_contact_relation: initialData.emergency_contact_relation || "",
    photo_url: initialData.photo_url || "",

    // Role & Hierarchy
    staff_type:
      (Array.isArray(tokenMeta?.allowed_staff_types) && tokenMeta.allowed_staff_types.length > 0
        ? tokenMeta.allowed_staff_types[0]
        : tokenMeta?.staff_type) ||
      initialData.staff_type ||
      "TEACHING",
    designation:
      tokenMeta?.designation ||
      (Array.isArray(tokenMeta?.allowed_designations) && tokenMeta.allowed_designations.length === 1
        ? tokenMeta.allowed_designations[0]
        : '') ||
      initialData.designation ||
      "",
    rank_order: tokenMeta?.rank_order || initialData.rank_order || 99,
    department:
      (Array.isArray(tokenMeta?.allowed_departments) && tokenMeta.allowed_departments.length === 1
        ? tokenMeta.allowed_departments[0]
        : tokenMeta?.department_id) ||
      initialData.department ||
      "",
    employment_status: initialData.employment_status || "PERMANENT",
    joining_date: initialData.joining_date || new Date().toISOString().split("T")[0],

    // Academic & Qualifications
    highest_degree: initialData.highest_degree || initialData.teacher_detail?.highest_degree || "",
    specialization: initialData.specialization || initialData.teacher_detail?.specialization || "",
    experience_details: initialData.experience_details || "",
    experience_details_i18n:
      initialData.experience_details_i18n &&
      typeof initialData.experience_details_i18n === 'object'
        ? initialData.experience_details_i18n
        : initialData.experience_details
          ? { en: String(initialData.experience_details) }
          : {},
    max_daily_periods: initialData.max_daily_periods || initialData.teacher_detail?.max_daily_periods || 4,

    // Documents (Ensure mandatory Resume / Bio-Data (CV) slot exists inside MultiDocumentManager)
    cv_url: initialData.cv_url || "",
    cv_name: initialData.cv_name || "",
    cv_size: initialData.cv_size || "",
    documents: ensureMandatoryStaffDocuments(
      Array.isArray(initialData.documents)
        ? initialData.documents
        : Array.isArray(initialData.certificates)
          ? initialData.certificates
          : [],
      initialData.cv_url || '',
      initialData.cv_name || '',
      initialData.cv_size || ''
    ),

    // Address
    address: initialData.address || "",
    division: initialData.division || "",
    district: initialData.district || "",
    upazila_thana: initialData.upazila_thana || "",
    postal_code: initialData.postal_code || "",
    permanent_address: initialData.permanent_address || "",
    permanent_division: initialData.permanent_division || "",
    permanent_district: initialData.permanent_district || "",
    permanent_upazila_thana: initialData.permanent_upazila_thana || "",

    // Payroll & Banking
    expected_salary_type: initialData.expected_salary_type || initialData.salary_type || "MONTHLY_FIXED",
    expected_salary: Number(initialData.expected_salary) || 0,
    salary_type: initialData.salary_type || "MONTHLY_FIXED",
    base_salary: initialData.base_salary || 0,
    medical_allowance: initialData.medical_allowance || 0,
    house_rent: initialData.house_rent || 0,
    bank_name: initialData.bank_name || "",
    bank_account_no: initialData.bank_account_no || "",
    bank_accounts:
      Array.isArray(initialData.bank_accounts) && initialData.bank_accounts.length > 0
        ? initialData.bank_accounts.map((b: any, i: number) => ({
            id: b?.id || `bank_${i}`,
            bank_name: b?.bank_name || '',
            account_no: b?.account_no || '',
          }))
        : [
            {
              id: 'bank_0',
              bank_name: initialData.bank_name || '',
              account_no: initialData.bank_account_no || '',
            },
          ],
    mobile_banking_no: initialData.mobile_banking_no || "",
    mobile_banking_accounts:
      Array.isArray(initialData.mobile_banking_accounts) &&
      initialData.mobile_banking_accounts.length > 0
        ? initialData.mobile_banking_accounts.map((m: any, i: number) => ({
            id: m?.id || `mfs_${i}`,
            number: m?.number || '',
            note: m?.note || '',
          }))
        : [
            {
              id: 'mfs_0',
              number: initialData.mobile_banking_no || '',
              note: '',
            },
          ],
    shift_type: initialData.shift_type || initialData.general_detail?.shift_type || "MORNING",
  };
}
