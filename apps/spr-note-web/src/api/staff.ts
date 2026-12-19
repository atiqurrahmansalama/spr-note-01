import { fetchWithAuth } from '../utils/authService';
import {
  buildQueryString,
  extractApiErrorMessage,
  type ApiQueryParams,
} from './apiUtils';

/**
 * Enterprise Multi-Tenant Teacher & Staff API Service Client
 * Fully integrated with Tenant Scoping & Silent JWT Refresh.
 */

export interface StaffMetrics {
  total_staff: number;
  teaching_staff: number;
  general_staff: number;
  active_staff: number;
  permanent_staff: number;
  on_leave_today: number;
}

export const extractErrorMessage = (err: unknown): string =>
  extractApiErrorMessage(err, 'Validation failed. Please check form inputs.');

// ==========================================
// 1. STAFF DIRECTORY & PROFILES
// ==========================================

export const getStaffList = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params, {
    rename: { type: 'staff_type', status: 'employment_status' },
  });
  const response = await fetchWithAuth(`/api/v1/staff/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch staff directory (Status: ${response.status})`);
  }
  return await response.json();
};

export const getStaffMetrics = async (): Promise<StaffMetrics> => {
  try {
    const response = await fetchWithAuth('/api/v1/staff/metrics/');
    if (response.ok) {
      return await response.json();
    }
  } catch (err) {
    console.warn('[staff.ts] Metrics fetch error, returning fallback:', err);
  }
  return {
    total_staff: 0,
    teaching_staff: 0,
    general_staff: 0,
    active_staff: 0,
    permanent_staff: 0,
    on_leave_today: 0,
  };
};

export const getStaffDetail = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to load staff profile details (Status: ${response.status})`);
  }
  return await response.json();
};

export const createStaff = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorMessage(err));
  }
  return await response.json();
};

export const updateStaff = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorMessage(err));
  }
  return await response.json();
};

export const deleteStaff = async (id: string | number): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorMessage(err));
  }
  return response.status === 204 ? { status: 'success' } : await response.json();
};

export const inviteStaff = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/invite/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorMessage(err));
  }
  return await response.json();
};

// ==========================================
// 2. TEACHER ACADEMIC ASSIGNMENTS
// ==========================================

export const getTeacherAssignments = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params, { skipAll: false });
  const response = await fetchWithAuth(`/api/v1/staff/teachers/${qs}`);
  if (!response.ok) {
    throw new Error('Failed to load teacher class assignments');
  }
  return await response.json();
};

export const assignTeacherClass = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/teachers/assign-class/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to assign class to teacher'));
  }
  return await response.json();
};

export const getMyAssignedClasses = async (): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/teachers/my-classes/');
  if (!response.ok) {
    throw new Error('Failed to fetch assigned classes');
  }
  return await response.json();
};

export const deleteTeacherAssignment = async (
  id: string | number
): Promise<{ status: string }> => {
  const response = await fetchWithAuth(`/api/v1/staff/teachers/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw new Error('Failed to remove class assignment');
  }
  return { status: 'success' };
};

// ==========================================
// 3. GENERAL STAFF DUTIES
// ==========================================

export const getStaffDuties = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/staff/general/duties/${qs}`);
  if (!response.ok) {
    throw new Error('Failed to load staff duties');
  }
  return await response.json();
};

export const assignGeneralDuty = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/general/duties/assign-duty/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to assign operational duty'));
  }
  return await response.json();
};

export const deleteGeneralDuty = async (id: string | number): Promise<{ status: string }> => {
  const response = await fetchWithAuth(`/api/v1/staff/general/duties/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw new Error('Failed to remove duty');
  }
  return { status: 'success' };
};

// ==========================================
// 4. ATTENDANCE & PUNCHES
// ==========================================

export const getStaffAttendance = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/staff/attendance/${qs}`);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to fetch staff attendance sheet'));
  }
  return await response.json();
};

export const bulkPunchAttendance = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/attendance/bulk-punch/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to save attendance punches'));
  }
  return await response.json();
};

export const getMonthlyAttendanceSummary = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params, { skipAll: false });
  const response = await fetchWithAuth(`/api/v1/staff/attendance/monthly-summary/${qs}`);
  if (!response.ok) {
    throw new Error('Failed to load monthly attendance summary');
  }
  return await response.json();
};

// ==========================================
// 5. LEAVE DESK & APPROVALS
// ==========================================

export const getLeaveRequests = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/staff/leaves/${qs}`);
  if (!response.ok) {
    throw new Error('Failed to fetch leave requests');
  }
  return await response.json();
};

export const applyLeave = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/staff/leaves/apply/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to submit leave application'));
  }
  return await response.json();
};

export const actionLeaveRequest = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/staff/leaves/${id}/action/`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update leave status'));
  }
  return await response.json();
};

export interface SaveSingleStaffAttendancePayload {
  id?: string | number | null;
  staff: string | number;
  date: string;
  status: string;
  in_time?: string | null;
  out_time?: string | null;
  remarks?: string;
}

/**
 * Create or update a single staff attendance entry (supports staff self-marking & single overrides).
 */
export const saveSingleStaffAttendance = async (
  data: SaveSingleStaffAttendancePayload
): Promise<any> => {
  const { id, ...body } = data;
  const endpoint = id ? `/api/v1/staff/attendance/${id}/` : '/api/v1/staff/attendance/';
  const response = await fetchWithAuth(endpoint, {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to save staff attendance record'));
  }
  return await response.json();
};
