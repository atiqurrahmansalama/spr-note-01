import {
  detectScriptLanguage,
  getLocalizedValue,
  hasAnyLanguageContent,
  normalizeLocalizedValue,
  type LocalizedFieldInput,
  type LocalizedValue,
} from '@/i18n/localizedEntity';
import type { AdmissionTokenMeta, FullAdmissionFormData, StudentDocumentItem } from './types';

function cleanLocalizedDict(input?: LocalizedValue | null, trimValues = true): LocalizedValue {
  if (!input || typeof input !== 'object') return {};
  const result: LocalizedValue = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v !== 'string') continue;
    if (trimValues) {
      if (v.trim()) result[k] = v.trim();
    } else if (v.length > 0) {
      result[k] = v;
    }
  }
  return result;
}

export const DEFAULT_RELATION_OPTIONS: string[] = [
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Uncle (Paternal)',
  'Uncle (Maternal)',
  'Aunt',
  'Grandfather',
  'Grandmother',
  'Legal Guardian',
  'Other Relative',
];

export const IDENTITY_DOC_OPTIONS = [
  { label: 'Birth Certificate', value: 'BRN' },
  { label: 'National ID', value: 'NID' },
] as const;

export const BLOOD_GROUP_OPTIONS = [
  { label: 'Unknown', value: '' },
  { label: 'A+ (Positive)', value: 'A+' },
  { label: 'A- (Negative)', value: 'A-' },
  { label: 'B+ (Positive)', value: 'B+' },
  { label: 'B- (Negative)', value: 'B-' },
  { label: 'O+ (Positive)', value: 'O+' },
  { label: 'O- (Negative)', value: 'O-' },
  { label: 'AB+', value: 'AB+' },
  { label: 'AB-', value: 'AB-' },
] as const;

export const DEFAULT_REQUIRED_DOCUMENTS: StudentDocumentItem[] = [
  {
    id: 'doc_req_0_brn',
    title: 'Birth Registration Certificate (BRN)',
    is_required: true,
    file_url: '',
    file_name: '',
    file_size: '',
  },
  {
    id: 'doc_req_1_gnid',
    title: 'Guardian National ID (NID)',
    is_required: true,
    file_url: '',
    file_name: '',
    file_size: '',
  },
];

export function extractPrimaryText(
  i18nVal?: LocalizedFieldInput | null,
  scalarFallback?: string | null
): string {
  if (typeof i18nVal === 'string') {
    return i18nVal.trim() || String(scalarFallback || '').trim();
  }
  if (i18nVal && typeof i18nVal === 'object') {
    const picked =
      getLocalizedValue(i18nVal, 'en') ||
      getLocalizedValue(i18nVal, 'bn') ||
      getLocalizedValue(i18nVal, 'ar') ||
      getLocalizedValue(i18nVal, 'ur') ||
      Object.values(i18nVal).find((v) => typeof v === 'string' && v.trim()) ||
      '';
    if (typeof picked === 'string' && picked.trim()) {
      return picked.trim();
    }
  }
  return String(scalarFallback || '').trim();
}

export function hydrateI18nField(
  rawI18n?: LocalizedFieldInput | null,
  scalarFallback?: string | null,
  banglaFallback?: string | null
): LocalizedValue {
  const normalized = normalizeLocalizedValue(rawI18n);
  const hasExistingDictContent = hasAnyLanguageContent(normalized);
  const hasExplicitEnKey =
    rawI18n !== null &&
    typeof rawI18n === 'object' &&
    Object.prototype.hasOwnProperty.call(rawI18n, 'en');
  const hasExplicitBnKey =
    rawI18n !== null &&
    typeof rawI18n === 'object' &&
    Object.prototype.hasOwnProperty.call(rawI18n, 'bn');

  // Only backfill from legacy scalar strings when the i18n dictionary has no language values yet
  // and the target key was not intentionally cleared to empty string.
  if (!hasExistingDictContent && !hasExplicitEnKey && !normalized.en && scalarFallback && scalarFallback.trim()) {
    const scriptLang = detectScriptLanguage(scalarFallback, 'en');
    if (
      !Object.prototype.hasOwnProperty.call(normalized, scriptLang) &&
      !normalized[scriptLang]
    ) {
      normalized[scriptLang] = scalarFallback.trim();
    }
  }
  if (!hasExplicitBnKey && !normalized.bn && banglaFallback && banglaFallback.trim()) {
    normalized.bn = banglaFallback.trim();
  }
  return cleanLocalizedDict(normalized, false);
}

export function buildLocalizedSubmissionPair(
  rawI18n?: LocalizedFieldInput | null,
  scalarFallback?: string | null,
  banglaFallback?: string | null
): { scalar: string; i18n: LocalizedValue } {
  const i18n = cleanLocalizedDict(hydrateI18nField(rawI18n, scalarFallback, banglaFallback), true);
  const scalar = extractPrimaryText(i18n, scalarFallback);
  if (scalar && !i18n.en) {
    i18n.en = scalar;
  }
  return { scalar, i18n };
}

export function createInitialFullAdmissionData(
  tokenMeta?: AdmissionTokenMeta | null,
  defaultSessionYear = '2026-2027'
): FullAdmissionFormData {
  return {
    student_type: 'NEW',
    existing_student_id: null,
    branch_id: tokenMeta?.branch_id || '',
    target_status: 'NON_RESIDENTIAL',

    name: '',
    bangla_name: '',
    name_i18n: {},
    gender: 'MALE',
    dob: '',
    blood_group: '',
    email: '',
    birth_certificate_no: '',
    nid_no: '',

    student_class: tokenMeta?.target_class_id || '',
    student_section: '',
    education_status: tokenMeta?.target_class_name || '',
    session_year: tokenMeta?.session_year || defaultSessionYear,
    admission_date: new Date().toISOString().split('T')[0],

    previous_school_name: '',
    previous_school_name_i18n: {},
    previous_school_address: '',
    previous_school_address_i18n: {},
    previous_class: '',
    previous_class_i18n: {},
    previous_grade: '',
    previous_average: '',
    previous_result: '',
    previous_passing_year: '',
    previous_study_details: '',
    previous_study_details_i18n: {},
    tc_number: '',

    primary_guardian_name: '',
    primary_guardian_name_i18n: {},
    guardian_phone: '',
    primary_guardian_email: '',
    guardian_relation: 'Father',
    guardian_relation_i18n: {},
    guardian_nid: '',
    emergency_contact_phone: '',

    father_name: '',
    father_name_i18n: {},
    father_phone: '',
    father_occupation: '',
    father_occupation_i18n: {},

    mother_name: '',
    mother_name_i18n: {},
    mother_phone: '',
    mother_occupation: '',
    mother_occupation_i18n: {},

    street_address: '',
    street_address_i18n: {},
    post_code: '',
    thana_or_upazila: '',
    district: '',
    division: '',
    latitude: null,
    longitude: null,
    map_place_id: '',

    perm_street: '',
    perm_street_i18n: {},
    perm_post_code: '',
    perm_thana: '',
    perm_district: '',
    perm_division: '',
    perm_latitude: null,
    perm_longitude: null,
    perm_map_place_id: '',
  };
}
