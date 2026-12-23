/**
 * SPR Note — Staff Management Module Domain Types
 */

import type { LocalizedValue } from '@/i18n/localizedEntity';
import type {
  StaffMember,
  StaffMetrics,
  StaffRankItem,
  StaffType,
  EmploymentStatus,
  SalaryType,
} from '../../types/staff';

export type {
  StaffMember,
  StaffMetrics,
  StaffRankItem,
  StaffType,
  EmploymentStatus,
  SalaryType,
};

export interface DepartmentItem {
  id: string | number;
  name: string;
  code?: string;
}

export type StaffDisplayMode = 'table' | 'grid';

export interface StaffFilterState {
  searchQuery: string;
  roleFilter: string;
  rankFilter: string;
  deptFilter: string;
  statusFilter: string;
}

export interface StaffValidationIssue {
  fieldKey: string;
  step: number;
  label: string;
  message: string;
}

export interface StaffBankAccountItem {
  id: string;
  bank_name: string;
  account_no: string;
}

export interface StaffMobileBankingItem {
  id: string;
  number: string;
  note: string;
}

export interface StaffSalaryStructureInput {
  pay_head: string;
  pay_head_name: string;
  pay_head_name_bn?: string;
  head_type: 'EARNING' | 'DEDUCTION';
  calculation_type: 'FIXED' | 'PERCENTAGE_OF_BASIC';
  amount_or_percent: number;
  is_active: boolean;
}

export interface StaffOnboardingPayload {
  token?: string;
  user_id?: string | number;
  edit_staff_id?: string;
  edit_application_id?: string;
  employee_id?: string;
  tracking_code?: string;
  name: string;
  name_en?: string;
  bangla_name?: string;
  name_i18n?: LocalizedValue;
  email: string;
  phone_number: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  dob?: string;
  nid_no?: string;
  blood_group?: string;
  marital_status?: string;
  nationality?: string;
  emergency_contact_name?: string;
  emergency_contact_name_i18n?: LocalizedValue;
  emergency_contact?: string;
  emergency_contact_relation?: string;
  photo_url?: string;

  // Role & Department
  staff_type: StaffType;
  designation: string;
  rank_order: number;
  department?: string | number;
  employment_status: EmploymentStatus;
  joining_date: string;

  // Qualifications
  highest_degree?: string;
  specialization?: string;
  experience_details?: string;
  experience_details_i18n?: LocalizedValue;
  max_daily_periods?: number;
  cv_url?: string;
  cv_name?: string;
  cv_size?: string;
  documents?: Array<{
    id?: string;
    title: string;
    is_required?: boolean;
    url?: string;
    file_url?: string;
    file_name?: string;
    file_size?: string;
  }>;

  // Address
  address?: string;
  division?: string;
  district?: string;
  upazila_thana?: string;
  postal_code?: string;
  permanent_address?: string;
  permanent_division?: string;
  permanent_district?: string;
  permanent_upazila_thana?: string;

  // Payroll
  expected_salary_type?: SalaryType;
  expected_salary?: number;
  salary_type?: SalaryType;
  base_salary?: number;
  salary_structure_items?: StaffSalaryStructureInput[];
  medical_allowance?: number;
  house_rent?: number;
  bank_name?: string;
  bank_account_no?: string;
  bank_accounts?: StaffBankAccountItem[];
  mobile_banking_no?: string;
  mobile_banking_accounts?: StaffMobileBankingItem[];
  shift_type?: 'MORNING' | 'EVENING' | 'NIGHT' | 'ROTATIONAL';
}

export interface TeacherAssignmentItem {
  id: string | number;
  class_name?: string;
  assigned_class?: string | number;
  assigned_class_name?: string;
  role_in_class?: string;
  assigned_group?: string | number;
  group_name?: string;
  session?: string | number;
  session_name?: string;
}

export interface GeneralDutyItem {
  id: string | number;
  duty_title: string;
  duty_description?: string;
  priority?: string;
  effective_from?: string;
  effective_to?: string;
  is_active?: boolean;
}

