import { fetchWithAuth } from '../utils/authService';
import {
  buildQueryString,
  extractApiErrorMessage,
  type ApiQueryParams,
} from './apiUtils';

/**
 * Enterprise Academy Multi-Branch, Section & Period API Client
 */

export { extractApiErrorMessage };

export interface BranchRecord {
  id: string;
  name?: string;
  branch_type?: string;
  is_active?: boolean;
  [key: string]: unknown;
}

export interface SectionRecord {
  id: string;
  section_name?: string;
  [key: string]: unknown;
}

export interface PeriodSlotRecord {
  id: string;
  period_name?: string;
  [key: string]: unknown;
}

export interface DepartmentRecord {
  id: string;
  name?: string;
  [key: string]: unknown;
}

// ==========================================
// 1. ACADEMIC BRANCHES
// ==========================================

export const getBranches = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params, { rename: { type: 'branch_type' } });
  const response = await fetchWithAuth(`/api/v1/academy/branches/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch branches (Status: ${response.status})`);
  }
  return await response.json();
};

export const getBranchDetails = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/branches/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch branch details (Status: ${response.status})`);
  }
  return await response.json();
};

export const getBranchStats = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/branches/${id}/stats/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch branch statistics (Status: ${response.status})`);
  }
  return await response.json();
};

export const getBranchMetrics = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString({ institution: params.institution });
  const response = await fetchWithAuth(`/api/v1/academy/branches/metrics/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch branch metrics (Status: ${response.status})`);
  }
  return await response.json();
};

export const createBranch = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/academy/branches/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create branch'));
  }
  return await response.json();
};

export const updateBranch = async (id: string | number, data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/branches/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update branch'));
  }
  return await response.json();
};

export const deleteBranch = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/branches/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to delete branch'));
  }
  return await response.json().catch(() => ({ status: 'success' }));
};

// ==========================================
// 2. CLASS SECTIONS
// ==========================================

export const getSections = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params, {
    rename: { institution_id: 'institution', student_class: 'class' },
  });
  const response = await fetchWithAuth(`/api/v1/academy/sections/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch sections (Status: ${response.status})`);
  }
  return await response.json();
};

export const getSectionDetails = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/sections/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch section details (Status: ${response.status})`);
  }
  return await response.json();
};

export const getSectionMetrics = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(
    { institution: params.institution || params.institution_id },
  );
  const response = await fetchWithAuth(`/api/v1/academy/sections/metrics/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch section metrics (Status: ${response.status})`);
  }
  return await response.json();
};

export const createSection = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/academy/sections/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create section'));
  }
  return await response.json();
};

export const updateSection = async (id: string | number, data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/sections/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update section'));
  }
  return await response.json();
};

export const deleteSection = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/sections/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to delete section'));
  }
  return await response.json().catch(() => ({ status: 'success' }));
};

// ==========================================
// 3. CLASS PERIOD SLOTS & ROUTINES
// ==========================================

export const getPeriodSlots = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/academy/periods/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch period slots (Status: ${response.status})`);
  }
  return await response.json();
};

export const getPeriodSlotDetails = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/periods/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch period slot details (Status: ${response.status})`);
  }
  return await response.json();
};

export const createPeriodSlot = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/academy/periods/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create period slot'));
  }
  return await response.json();
};

export const updatePeriodSlot = async (id: string | number, data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/periods/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update period slot'));
  }
  return await response.json();
};

export const deletePeriodSlot = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/periods/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to delete period slot'));
  }
  return await response.json().catch(() => ({ status: 'success' }));
};

export const reorderPeriodSlots = async (slots: unknown): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/academy/periods/reorder/', {
    method: 'POST',
    body: JSON.stringify(slots),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to reorder period slots'));
  }
  return await response.json();
};

// ==========================================
// 4. ACADEMIC DEPARTMENTS
// ==========================================

export const getDepartments = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/departments/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch departments (Status: ${response.status})`);
  }
  return await response.json();
};

export const getDepartmentDetails = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/departments/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch department details (Status: ${response.status})`);
  }
  return await response.json();
};

export const getDepartmentMetrics = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString({ institution: params.institution });
  const response = await fetchWithAuth(`/api/v1/departments/metrics/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch department metrics (Status: ${response.status})`);
  }
  return await response.json();
};

export const createDepartment = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/departments/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create department'));
  }
  return await response.json();
};

export const updateDepartment = async (id: string | number, data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/departments/${id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update department'));
  }
  return await response.json();
};

export const deleteDepartment = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/departments/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to delete department'));
  }
  return await response.json().catch(() => ({ status: 'success' }));
};
