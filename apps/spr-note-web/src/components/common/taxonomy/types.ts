import type React from 'react';

export interface TaxonomyTypeOption {
  value: string;
  label: string;
  badge?: string;
  tag?: string;
  [key: string]: any;
}

export interface TaxonomyExtraField {
  name: string;
  label: string;
  header?: string;
  tableHeader?: string;
  type?: string;
  defaultValue?: any;
  placeholder?: string;
  description?: string;
  options?: TaxonomyTypeOption[];
  multiple?: boolean;
  searchable?: boolean;
  allowAll?: boolean;
  allLabel?: string;
  allValue?: string;
  hideInTable?: boolean;
  renderBadge?: (val: any, item: TaxonomyItem) => React.ReactNode;
}

export interface TaxonomyItem {
  id: string | number;
  name: string;
  name_i18n?: Record<string, string>;
  code?: string;
  type?: string;
  description?: string;
  description_i18n?: Record<string, string>;
  order?: number;
  is_active?: boolean;
  [key: string]: any;
}

export interface TaxonomyDetailDrawerProps {
  item: TaxonomyItem | null;
  itemTypeName?: string;
  typeOptions?: TaxonomyTypeOption[] | null;
  typeLabel?: string;
  hideStatus?: boolean;
  extraFields?: TaxonomyExtraField[] | null;
  onEdit: (item: TaxonomyItem) => void;
  onClose: () => void;
}

export interface TaxonomyDrawerFormProps {
  initialData?: TaxonomyItem | null;
  itemTypeName?: string;
  typeOptions?: TaxonomyTypeOption[] | null;
  typeLabel?: string;
  hideStatus?: boolean;
  multiLanguage?: boolean;
  defaultOrder?: number;
  extraFields?: TaxonomyExtraField[] | null;
  onManageTypes?: ((action?: any) => void) | boolean | null;
  onSave?: (payload: Record<string, any>) => Promise<void> | void;
  onCancel?: () => void;
}

export interface CompactTaxonomyManagerProps {
  title?: string;
  description?: string;
  fetchItems?: (params?: Record<string, any>) => Promise<TaxonomyItem[]>;
  createItem?: (payload: Record<string, any>) => Promise<any>;
  updateItem?: (id: string | number | undefined, payload: Record<string, any>) => Promise<any>;
  deleteItem?: (id: string | number) => Promise<any>;
  itemTypeName?: string;
  typeOptions?: TaxonomyTypeOption[] | null;
  typeLabel?: string;
  hideStatus?: boolean;
  multiLanguage?: boolean;
  refreshEvents?: string[];
  extraFields?: TaxonomyExtraField[] | null;
  onManageTypes?: ((action?: any) => void) | boolean | null;
  headerExtra?: React.ReactNode;
  hideCountBadge?: boolean;
  customDrawerForm?: React.ComponentType<TaxonomyDrawerFormProps> | null;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}
