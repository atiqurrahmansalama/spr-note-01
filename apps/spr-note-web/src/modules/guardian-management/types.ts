import type { LocalizedFieldInput, LocalizedValue } from '@/i18n/localizedEntity';

export interface GuardianWardSummary {
  id: number | string;
  uniq_id: string;
  student_id_card_number?: string;
  name: string;
  name_en?: string;
  bangla_name?: string;
  name_i18n?: LocalizedValue;
  department_id?: number | string | null;
  department_name?: string;
  class_id?: number | string | null;
  class_name?: string;
  section_id?: number | string | null;
  section_name?: string;
  branch_id?: string;
  branch_name?: string;
  roll_number?: number | null;
  status?: string;
  admission_mode?: 'FULL' | 'QUICK' | string;
  relation?: string;
  father_name?: string;
  mother_name?: string;
}

export interface GuardianFinanceSummary {
  total_payable: string;
  total_paid: string;
  total_due: string;
  unpaid_invoices: number;
}

export interface GuardianRecord {
  id: number;
  guardian_code: string;
  user_id?: number;
  institution?: string | number | null;
  name_en: string;
  name_bn?: string | null;
  name_i18n?: LocalizedValue;
  occupation?: string | null;
  occupation_i18n?: LocalizedValue;
  nid_no?: string | null;
  relation_default?: string;
  phone_number?: string;
  email?: string | null;
  alternate_phone?: string | null;
  emergency_contact_phone?: string | null;
  address?: string | null;
  address_i18n?: LocalizedValue;
  notes?: string | null;
  portal_enabled: boolean;
  is_active: boolean;
  is_user_active?: boolean;
  is_deleted?: boolean;
  last_login?: string | null;
  has_usable_password?: boolean;
  wards_count: number;
  wards: GuardianWardSummary[];
  finance_summary?: GuardianFinanceSummary | null;
  communications_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
  initial_credentials?: {
    login_id: string;
    phone_number: string;
    email?: string;
    initial_password?: string | null;
  };
}

export interface GuardianKpis {
  total_guardians: number;
  active_portal: number;
  disabled_portal: number;
  multi_ward_guardians: number;
  total_linked_students: number;
  total_communications: number;
}

export interface GuardianCredentialResetPayload {
  guardian_id: number;
  guardian_code: string;
  name: string;
  login_id: string;
  phone_number: string;
  email?: string;
  new_password: string;
}

export type GuardianCommunicationChannel = 'CALL' | 'PTM' | 'NOTICE' | 'SMS' | 'EMAIL' | 'VISIT';

export interface GuardianCommunicationRecord {
  id: number;
  institution?: string;
  guardian: number;
  guardian_name?: string;
  student?: number | null;
  student_name?: string;
  student_uniq_id?: string;
  channel: GuardianCommunicationChannel;
  subject: string;
  notes?: string;
  outcome?: string;
  follow_up_date?: string | null;
  logged_by?: number | null;
  logged_by_name?: string;
  created_at: string;
}

export interface GuardianFormPayload {
  name_en: string;
  name_bn?: string;
  name_i18n?: LocalizedFieldInput;
  occupation?: string;
  occupation_i18n?: LocalizedFieldInput;
  nid_no?: string;
  relation_default?: string;
  phone_number?: string;
  email?: string;
  alternate_phone?: string;
  emergency_contact_phone?: string;
  address?: string;
  address_i18n?: LocalizedFieldInput;
  notes?: string;
  portal_enabled?: boolean;
  student_ids?: (number | string)[];
}

export interface GuardianDirectoryFilterState {
  search: string;
  portal_status: string;
  ward_filter: string;
  department_id: string;
  class_id: string;
}
