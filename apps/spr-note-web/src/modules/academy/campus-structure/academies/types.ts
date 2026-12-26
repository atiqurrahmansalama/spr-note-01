import type React from 'react';

export interface LocalizedMap {
  en?: string;
  bn?: string;
  ar?: string;
  ur?: string;
  [key: string]: string | undefined;
}

export interface InstitutionCategoryRecord {
  id?: string | number;
  code: string;
  label_en?: string;
  name?: string;
  label?: string;
  [key: string]: any;
}

export interface InstitutionCategoryOption {
  value: string;
  label: string;
}

export interface InstitutionRecord {
  id: string | number;
  name: string;
  bangla_name?: string;
  name_local?: string;
  slug?: string;
  code?: string;
  institution_type?: string;
  eiin_or_reg_no?: string;
  established_date?: string | null;
  phone?: string;
  email?: string;
  address?: string;
  street_address?: string;
  division?: string;
  district?: string;
  upazila_thana?: string;
  post_code?: string;
  latitude?: number | null;
  longitude?: number | null;
  logo_url?: string;
  logo_data?: string;
  logo_name?: string;
  logo_size?: string;
  is_verified?: boolean;
  is_active?: boolean;
  total_students?: number;
  total_staff?: number;
  total_branches_count?: number;
  max_institutions?: number;
  max_branches?: number;
  max_departments?: number;
  [key: string]: any;
}

export interface InstitutionEditFormData {
  name: string;
  bangla_name: string;
  institution_type: string;
  eiin_or_reg_no: string;
  established_date?: string;
  phone: string;
  email: string;
  division: string;
  district: string;
  upazila_thana: string;
  post_code: string;
  street_address: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  logo_data: string;
  logo_name: string;
  logo_size: string;
  max_institutions: number;
  max_branches: number;
  max_departments: number;
}

export interface InstitutionEditFormProps {
  institution?: InstitutionRecord | null;
  onSuccess?: (updated?: any) => void;
  onCancel?: () => void;
  showStructureQuotas?: boolean;
}

export interface InstitutionListViewProps {
  hideHeader?: boolean;
  hideMetrics?: boolean;
  isEmbedded?: boolean;
  showStructureQuotas?: boolean;
}

export interface DecommissionAcademyModalProps {
  institution: InstitutionRecord | null;
  isOpen: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: (adminPassword: string) => void | Promise<void>;
}

export type CampusQuotaKey = 'max_institutions' | 'max_branches' | 'max_departments';

export interface CampusQuotaFieldDef {
  key: CampusQuotaKey;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  singularName: string;
  inputLabel: string;
  inputPlaceholder: string;
  singleDescription: string;
  multiDescription: (count: number) => string;
}

export interface CampusStructureQuotaGroupProps {
  values?: Partial<Record<CampusQuotaKey, number>>;
  onChange?: (key: CampusQuotaKey, value: number) => void;
  title?: string;
  subtitle?: string;
}

export interface InstitutionOnboardingFormData {
  name: string;
  name_i18n: LocalizedMap;
  bangla_name: string;
  institution_type: string;
  eiin_or_reg_no: string;
  established_date?: string;
  phone: string;
  email: string;
  slug: string;
  logo_data: string;
  logo_name: string;
  logo_size: string;
  division: string;
  district: string;
  upazila_thana: string;
  post_code: string;
  street_address: string;
  street_address_i18n: LocalizedMap;
  address_i18n: LocalizedMap;
  latitude: number | null;
  longitude: number | null;
  map_place_id: string;
  admin_name: string;
  admin_name_i18n: LocalizedMap;
  admin_phone: string;
  admin_email: string;
  admin_password: string;
  preset_type: string;
}

export interface InstitutionOnboardingResult {
  institution: {
    id?: string | number;
    name?: string;
    slug?: string;
    [key: string]: any;
  };
  admin_user: {
    name?: string;
    phone_number?: string;
    email?: string;
    [key: string]: any;
  };
}

export interface InstitutionOnboardingFormProps {
  onSuccess?: (response?: any) => void;
  onCancel?: () => void;
  isEmbedded?: boolean;
}
