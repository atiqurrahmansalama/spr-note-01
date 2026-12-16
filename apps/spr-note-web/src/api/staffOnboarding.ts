import { fetchWithAuth } from '../utils/authService';
import {
  buildQueryString,
  extractApiErrorMessage,
  type ApiHttpError,
} from './apiUtils';

/**
 * Enterprise Staff Onboarding Campaigns & Public Application API
 */

export interface StaffOnboardingSubmissionsFilter {
  status?: string;
  staffType?: string;
  mode?: string;
  search?: string;
}

const parseApiValidationError = async (
  response: Response,
  fallbackMsg: string
): Promise<ApiHttpError> => {
  const err = await response.json().catch(() => ({}));
  const message = extractApiErrorMessage(err, fallbackMsg);
  const apiError = new Error(message) as ApiHttpError;

  const fieldSource = err?.details && typeof err.details === 'object' ? err.details : err;
  const fieldErrors: Record<string, string> = {};
  if (fieldSource && typeof fieldSource === 'object') {
    const ignoredMetaKeys = new Set(['success', 'status_code', 'error_type', 'request_id']);
    for (const [k, v] of Object.entries(fieldSource as Record<string, unknown>)) {
      if (ignoredMetaKeys.has(k)) continue;
      if (Array.isArray(v) && v.length > 0) {
        fieldErrors[k] = String(v[0]).trim();
      } else if (typeof v === 'string') {
        fieldErrors[k] = v.trim();
      }
    }
  }
  apiError.fieldErrors = fieldErrors;
  apiError.details = fieldSource;
  return apiError;
};

// ==========================================
// 1. INSTITUTIONAL STAFF ONBOARDING TOKENS & QR
// ==========================================

export const getStaffOnboardingTokens = async (): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff-onboarding/tokens/');
  if (!response.ok) {
    throw new Error(`Failed to fetch staff onboarding tokens (Status: ${response.status})`);
  }
  const data = await response.json();
  return data.results || data;
};

export const createStaffOnboardingToken = async (
  payload: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff-onboarding/tokens/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create staff onboarding token'));
  }
  return await response.json();
};

export const updateStaffOnboardingToken = async (
  id: string | number,
  payload: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff-onboarding/tokens/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update staff onboarding token'));
  }
  return await response.json();
};

export const toggleStaffOnboardingTokenActive = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff-onboarding/tokens/${id}/toggle-active/`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error(`Failed to toggle token active status (Status: ${response.status})`);
  }
  return await response.json();
};

export const deleteStaffOnboardingToken = async (id: string | number): Promise<boolean> => {
  const response = await fetchWithAuth(`/api/v1/staff-onboarding/tokens/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete staff onboarding token (Status: ${response.status})`);
  }
  return true;
};

// ==========================================
// 2. PUBLIC STAFF TOKEN VERIFICATION & APPLY
// ==========================================

export const verifyPublicStaffToken = async (token: string): Promise<any> => {
  const endpoint = `/api/v1/public/staff-onboard/verify/?token=${encodeURIComponent(token)}`;
  const response = await fetchWithAuth(endpoint);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Invalid or expired staff invitation link'));
  }
  return await response.json();
};

export const submitStaffOnboarding = async (payload: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff-onboarding/apply/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await parseApiValidationError(response, 'Failed to submit staff onboarding application');
  }
  return await response.json();
};

export const getNextStaffEmployeeId = async (staffType = 'TEACHING'): Promise<any> => {
  const qs = buildQueryString({ staff_type: staffType }, { skipAll: false });
  const response = await fetchWithAuth(`/api/v1/staff/next-employee-id/${qs}`);
  if (!response.ok) {
    throw await parseApiValidationError(response, 'Failed to fetch next employee ID');
  }
  return await response.json();
};

export const getSubmittedStaffOnboardings = async ({
  status = 'ALL',
  staffType = 'ALL',
  mode = 'ALL',
  search = '',
}: StaffOnboardingSubmissionsFilter = {}): Promise<any> => {
  const qs = buildQueryString({
    status,
    staff_type: staffType,
    mode,
    search: search.trim(),
  });
  const response = await fetchWithAuth(`/api/v1/staff/onboarding-submissions/${qs}`);
  if (!response.ok) {
    throw await parseApiValidationError(response, 'Failed to load submitted onboarding forms');
  }
  return await response.json();
};

export const updateStaffOnboardingApplication = async (
  approvalRequestId: string | number,
  payload: Record<string, unknown>,
  { resubmit = false }: { resubmit?: boolean } = {}
): Promise<any> => {
  const body: Record<string, unknown> = { ...payload };
  if (resubmit) body.resubmit = true;
  const response = await fetchWithAuth(
    `/api/v1/approvals/${approvalRequestId}/update-application/`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
  if (!response.ok) {
    throw await parseApiValidationError(response, 'Failed to update staff onboarding application');
  }
  return await response.json();
};

export const updateStaffProfileRecord = async (
  staffId: string | number,
  payload: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff/${staffId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await parseApiValidationError(response, 'Failed to update staff profile');
  }
  return await response.json();
};
