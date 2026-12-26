export interface AcademyCategory {
  id?: string | number;
  name: string;
  code: string;
  description?: string;
  order?: number;
  is_active?: boolean;
}

export interface AcademyProfileFormData {
  id?: string | number;
  name: string;
  name_i18n?: Record<string, string>;
  bangla_name: string;
  slug: string;
  institution_type: string;
  eiin_or_reg_no: string;
  established_date?: string | null;
  logo_url: string;
  logo_data: string;
  phone: string;
  email: string;
  address: string;
  address_i18n?: Record<string, string>;
  street_address: string;
  district: string;
  division: string;
  upazila_thana: string;
  postal_code: string;
  post_code: string;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcademyProfileViewProps {
  isEmbedded?: boolean;
}
