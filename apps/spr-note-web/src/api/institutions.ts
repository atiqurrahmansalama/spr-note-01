import { fetchWithAuth } from '../utils/authService';
import {
  buildQueryString,
  extractApiErrorMessage,
  type ApiHttpError,
  type ApiQueryParams,
} from './apiUtils';

/**
 * Enterprise Multi-Tenant Institutions API Client
 * Standardized on fetchWithAuth with automatic token refresh,
 * header injection (Bearer + X-Tenant-ID), and resilient error handling.
 */

export interface InstitutionMetrics {
  total_institutions: number;
  verified_institutions: number;
  total_active_students: number;
  total_staff: number;
}

export interface DeleteInstitutionPayload {
  password?: string;
  [key: string]: unknown;
}

export const getInstitutions = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/institutions/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch institutions directory (Status: ${response.status})`);
  }
  return await response.json();
};

export const getInstitutionDetails = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/institutions/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch institution details (Status: ${response.status})`);
  }
  return await response.json();
};

export const getCurrentInstitution = async (): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/institutions/current/');
  if (!response.ok) {
    throw new Error(`Failed to fetch active institution profile (Status: ${response.status})`);
  }
  return await response.json();
};

export const updateCurrentInstitution = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/institutions/current/', {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to update institution profile'));
  }
  return await response.json();
};

export const getInstitutionMetrics = async (): Promise<InstitutionMetrics> => {
  try {
    const response = await fetchWithAuth('/api/v1/institutions/metrics/');
    if (response.ok) {
      return await response.json();
    }
  } catch (err) {
    console.warn('[institutions.ts] Metrics fetch error, returning fallback zero counters:', err);
  }
  return {
    total_institutions: 0,
    verified_institutions: 0,
    total_active_students: 0,
    total_staff: 0,
  };
};

export const registerInstitution = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/institutions/register/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const err = new Error(extractApiErrorMessage(errData, 'Failed to register institution')) as ApiHttpError;
    err.response = { data: errData, status: response.status };
    throw err;
  }
  return await response.json();
};

export const createInstitution = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/institutions/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to create institution'));
  }
  return await response.json();
};

export const updateInstitution = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/institutions/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to update institution'));
  }
  return await response.json();
};

export const deleteInstitution = async (
  id: string | number,
  payload: DeleteInstitutionPayload = {}
): Promise<boolean> => {
  const response = await fetchWithAuth(`/api/v1/institutions/${id}/`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      ...(payload.password ? { 'X-Admin-Password': payload.password } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to delete institution'));
  }
  return true;
};

// ========================================================
// Dynamic Academy / Institution Categories API (SP Management)
// ========================================================

export const getInstitutionCategories = async (params: ApiQueryParams = {}): Promise<any[]> => {
  const qs = buildQueryString(params, { skipAll: false });
  const response = await fetchWithAuth(`/api/v1/institution-categories/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to load academy categories (Status: ${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : data.results || [];
};

export const createInstitutionCategory = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/institution-categories/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to create category'));
  }
  return await response.json();
};

export const updateInstitutionCategory = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/institution-categories/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to update category'));
  }
  return await response.json();
};

export const deleteInstitutionCategory = async (id: string | number): Promise<boolean> => {
  const response = await fetchWithAuth(`/api/v1/institution-categories/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errData, 'Failed to delete category'));
  }
  return true;
};
