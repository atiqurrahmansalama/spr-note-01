export interface BranchRecord {
  id: number | string;
  institution?: number | string | null;
  branch_name?: string;
  branch_name_i18n?: Record<string, string>;
  name?: string;
  branch_code?: string;
  code?: string;
  branch_type?: string;
  in_charge_staff?: number | string | null;
  in_charge_name?: string;
  contact_phone?: string;
  contact_email?: string;
  address?: string;
  district?: string;
  city?: string;
  division?: string;
  capacity?: number | null;
  total_students?: number;
  total_classes?: number;
  total_sections?: number;
  total_staff?: number;
  is_active?: boolean;
}

export interface BranchFormData {
  institution: number | string;
  branch_name: string;
  branch_name_i18n: Record<string, string>;
  branch_code: string;
  branch_type: string;
  in_charge_staff: number | string;
  contact_phone: string;
  contact_email: string;
  address: string;
  address_i18n?: Record<string, string>;
  district: string;
  division: string;
  maps_location_query: string;
  is_active: boolean;
}

export interface BranchFormProps {
  branch?: BranchRecord | null;
  editingBranch?: BranchRecord | null;
  onSaved?: () => void;
  onCancel?: () => void;
}

export interface BranchManagementViewProps {
  hideHeader?: boolean;
  hideMetrics?: boolean;
  isEmbedded?: boolean;
}
