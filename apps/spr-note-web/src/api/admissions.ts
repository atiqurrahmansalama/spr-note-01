import { fetchWithAuth } from '../utils/authService';
import { API_BASE_URL } from '../config/api';
import {
  buildQueryString,
  extractApiErrorMessage,
  type ApiQueryParams,
} from './apiUtils';

/**
 * Enterprise Admission Campaigns & Public Application API
 */

export interface AdmissionTokenPayload {
  title?: string;
  target_class?: string | number | null;
  target_group?: string | number | null;
  session_year?: string;
  max_uses?: number;
  expires_at?: string | null;
  [key: string]: unknown;
}

export interface NextRegistrationNumberParams {
  session_year?: string;
  admission_date?: string;
}

// ==========================================
// 1. INSTITUTIONAL ADMISSION TOKENS & QR
// ==========================================

export const getAdmissionTokens = async (): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/admissions/tokens/');
  if (!response.ok) {
    throw new Error(`Failed to fetch admission tokens (Status: ${response.status})`);
  }
  const data = await response.json();
  return data.results || data;
};

export const createAdmissionToken = async (payload: AdmissionTokenPayload): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/admissions/tokens/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create admission token'));
  }
  return await response.json();
};

export const updateAdmissionToken = async (
  id: string | number,
  payload: AdmissionTokenPayload
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/admissions/tokens/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update admission token'));
  }
  return await response.json();
};

export const toggleAdmissionTokenActive = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/admissions/tokens/${id}/toggle-active/`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error(`Failed to toggle token active status (Status: ${response.status})`);
  }
  return await response.json();
};

export const deleteAdmissionToken = async (id: string | number): Promise<boolean> => {
  const response = await fetchWithAuth(`/api/v1/admissions/tokens/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete admission token (Status: ${response.status})`);
  }
  return true;
};

// ==========================================
// 2. PUBLIC ADMISSION VERIFICATION & APPLY
// ==========================================

export const verifyPublicAdmissionToken = async (token: string): Promise<any> => {
  const targetUrl = API_BASE_URL
    ? `${API_BASE_URL}/api/v1/public/admission/verify/?token=${encodeURIComponent(token)}`
    : `/api/v1/public/admission/verify/?token=${encodeURIComponent(token)}`;

  const response = await fetch(targetUrl);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Invalid or expired admission link'));
  }
  return await response.json();
};

export const submitOnlineAdmission = async (payload: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/admissions/apply/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to submit online admission'));
  }
  return await response.json();
};

// ==========================================
// 3. SUBMITTED ADMISSION APPLICATIONS REGISTRY
// ==========================================

export const getSubmittedAdmissions = async (params: ApiQueryParams = {}): Promise<any[]> => {
  const qs = buildQueryString(params, { skipAll: false });
  const response = await fetchWithAuth(`/api/v1/students/admission-submissions/${qs}`);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to load submitted admission applications'));
  }
  const data = await response.json();
  return Array.isArray(data) ? data : data?.results || [];
};

export const updateAdmissionApplication = async (
  approvalRequestId: string | number,
  payload: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(
    `/api/v1/approvals/${encodeURIComponent(String(approvalRequestId))}/update-application/`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update admission application'));
  }
  return await response.json();
};

export const getNextRegistrationNumber = async (
  params: NextRegistrationNumberParams = {}
): Promise<any | null> => {
  const qs = buildQueryString(
    {
      session_year: params.session_year,
      admission_date: params.admission_date,
    },
    { skipAll: false }
  );
  const response = await fetchWithAuth(`/api/v1/students/next-registration-number/${qs}`);
  if (!response.ok) {
    return null;
  }
  return await response.json();
};
