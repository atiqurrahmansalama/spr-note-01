import type { LocalizedFieldInput, LocalizedValue } from '@/i18n/localizedEntity';

export type AdmissionStudentType = 'NEW' | 'EXISTING';
export type AdmissionIdentityDocType = 'BRN' | 'NID';
export type ResidentialStatusValue = 'NON_RESIDENTIAL' | 'RESIDENTIAL' | 'DAY_CARE';
export type StudentGenderValue = 'MALE' | 'FEMALE' | 'OTHER';

export interface StudentDocumentItem {
  id: string | number;
  title: string;
  is_required?: boolean;
  file?: File | null;
  file_url?: string;
  file_name?: string;
  file_size?: string;
  doc_type?: string;
}

export interface FullAdmissionFormData {
  // Mode / Linking
  is_editing?: boolean;
  edit_student_id?: string | number | null;
  student_type: AdmissionStudentType;
  existing_student_id: string | number | null;
  branch_id: string | number;
  target_status: ResidentialStatusValue;

  // Step 1: Identity
  name: string | LocalizedFieldInput;
  bangla_name: string;
  name_i18n: LocalizedValue;
  student_id_card_number?: string;
  uniq_id?: string;
  gender: StudentGenderValue;
  dob: string;
  blood_group: string;
  email?: string;
  birth_certificate_no: string;
  nid_no: string;
  photo?: string;

  // Step 2: Academic Placement & Background
  student_class: string | number;
  student_section?: string | number;
  department?: string | number;
  education_status: string;
  section_name?: string;
  roll_number?: string | number;
  session_year: string;
  admission_date: string;

  previous_school_name: string;
  previous_school_name_i18n: LocalizedValue;
  previous_school_address: string;
  previous_school_address_i18n: LocalizedValue;
  previous_class: string;
  previous_class_i18n: LocalizedValue;
  previous_roll_number?: string;
  previous_grade: string;
  previous_average: string;
  previous_result: string;
  previous_passing_year: string;
  previous_study_details: string;
  previous_study_details_i18n: LocalizedValue;
  tc_number: string;

  // Step 3: Guardian & Parents
  primary_guardian_name: string;
  primary_guardian_name_i18n: LocalizedValue;
  guardian_phone: string;
  primary_guardian_email?: string;
  guardian_relation: string;
  guardian_relation_i18n: LocalizedValue;
  guardian_nid: string;
  emergency_contact_phone: string;

  father_name: string;
  father_name_i18n: LocalizedValue;
  father_phone: string;
  father_occupation: string;
  father_occupation_i18n: LocalizedValue;

  mother_name: string;
  mother_name_i18n: LocalizedValue;
  mother_phone: string;
  mother_occupation: string;
  mother_occupation_i18n: LocalizedValue;

  // Step 3: Dual Addresses
  street_address: string;
  street_address_i18n: LocalizedValue;
  post_code: string;
  thana_or_upazila: string;
  district: string;
  division: string;
  latitude: number | null;
  longitude: number | null;
  map_place_id: string;

  perm_street: string;
  perm_street_i18n: LocalizedValue;
  perm_post_code: string;
  perm_thana: string;
  perm_district: string;
  perm_division: string;
  perm_latitude: number | null;
  perm_longitude: number | null;
  perm_map_place_id: string;

  // Step 4: Fee Plan & Billing Agreement
  fee_plan_items?: AdmissionFeePlanItem[];
  fee_plan_notes?: string;

  [key: string]: any;
}

export interface AdmissionFeePlanItem {
  fee_head: string | number;
  fee_head_name: string;
  fee_head_name_bn?: string;
  fee_head_code?: string;
  frequency?: string;
  standard_amount: number;
  agreed_amount: number;
  discount_amount: number;
  is_enabled: boolean;
  remarks?: string;
}

export interface AdmissionTokenMeta {
  institution_id?: string | number;
  institution_name?: string;
  institution_bangla_name?: string;
  branch_id?: string | number;
  target_class_id?: string | number;
  target_class_name?: string;
  session_year?: string;
  title?: string;
  available_classes?: Array<{ id: string | number; name: string }>;
}

export interface AdmissionValidationIssue {
  id: string;
  fieldKey: string;
  step: 1 | 2 | 3 | 4 | 5;
  stepLabel: string;
  fieldLabel: string;
  message: string;
}

export interface FullAdmissionWizardProps {
  onCancel?: () => void;
  onSuccess?: (enrolledStudent: Record<string, any>) => void;
  sharedData?: Partial<FullAdmissionFormData>;
  setSharedData?: React.Dispatch<React.SetStateAction<FullAdmissionFormData>>;
  isPublicOnlineMode?: boolean;
  tokenMeta?: AdmissionTokenMeta | null;
  token?: string | null;
  isEditing?: boolean;
  editStudentId?: string | number | null;
  editApplicationId?: string | null;
}

export interface ExistingStudentRecord {
  id: string | number;
  uniq_id?: string;
  roll_number?: string | number;
  name?: string;
  name_en?: string;
  bangla_name?: string;
  name_i18n?: LocalizedValue;
  student_class?: any;
  student_class_name?: string;
  education_status?: string;
  gender?: StudentGenderValue;
  dob?: string;
  blood_group?: string;
  email?: string;
  birth_certificate_no?: string;
  nid_no?: string;
  target_status?: ResidentialStatusValue;
  branch?: any;
  photo?: string;
  photo_url?: string;
  guardians?: any[];
  guardian_detail?: Record<string, any>;
  academic_detail?: Record<string, any>;
  details?: Record<string, any>;
  present_address?: Record<string, any>;
  permanent_address?: Record<string, any>;
  institution_name?: string;
}

export interface GuardianLookupResponse {
  siblings: Array<{
    id: string | number;
    name: string;
    name_i18n?: LocalizedValue;
    roll?: string | number;
    group_name?: string;
  }>;
  guardian: {
    father_name?: string;
    father_name_i18n?: LocalizedValue;
    father_phone?: string;
    father_occupation?: string;
    father_occupation_i18n?: LocalizedValue;
    mother_name?: string;
    mother_name_i18n?: LocalizedValue;
    mother_phone?: string;
    mother_occupation?: string;
    mother_occupation_i18n?: LocalizedValue;
    primary_guardian_name?: string;
    primary_guardian_name_i18n?: LocalizedValue;
    primary_guardian_phone?: string;
    primary_guardian_email?: string;
    guardian_email?: string;
    guardian_relation?: string;
    guardian_relation_i18n?: LocalizedValue;
    guardian_nid?: string;
    emergency_contact_phone?: string;
  } | null;
}

export interface BranchItem {
  id: string | number;
  name?: string;
  branch_code?: string;
  code?: string;
  [key: string]: any;
}

export interface AdmissionClassOption {
  label: string;
  value: string | number;
  name: string;
}

export interface EffectiveAdmissionPolicy {
  isMaleOnly?: boolean;
  isFemaleOnly?: boolean;
  motherNameVisible?: boolean;
  motherPhoneVisible?: boolean;
  emergencyPhoneVisible?: boolean;
  [key: string]: any;
}
