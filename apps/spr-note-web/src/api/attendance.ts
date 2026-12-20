import apiClient from './axios';
import type { ApiQueryParams } from './apiUtils';

/**
 * Attendance Session / Period Slots API Services
 */
export const getAttendanceSlots = async (params: ApiQueryParams = {}): Promise<any> => {
  const res = await apiClient.get('/api/v1/attendance/slots/', { params });
  return res.data;
};

export const createAttendanceSlot = async (data: Record<string, unknown>): Promise<any> => {
  const res = await apiClient.post('/api/v1/attendance/slots/', data);
  return res.data;
};

export const updateAttendanceSlot = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const res = await apiClient.patch(`/api/v1/attendance/slots/${id}/`, data);
  return res.data;
};

export const deleteAttendanceSlot = async (id: string | number): Promise<any> => {
  const res = await apiClient.delete(`/api/v1/attendance/slots/${id}/`);
  return res.data;
};

/**
 * Student Attendance & Roll Call API Services
 */
export const getStudentAttendance = async (params: ApiQueryParams = {}): Promise<any> => {
  const res = await apiClient.get('/api/v1/attendance/students/', {
    params: { ...params, _t: Date.now() },
  });
  return res.data;
};

export const bulkMarkStudentAttendance = async (data: Record<string, unknown>): Promise<any> => {
  const res = await apiClient.post('/api/v1/attendance/students/bulk-mark/', data);
  return res.data;
};

export const getStudentAttendanceSummary = async (params: ApiQueryParams = {}): Promise<any> => {
  const res = await apiClient.get('/api/v1/attendance/students/daily-summary/', { params });
  return res.data;
};

export const getMonthlyAttendanceMatrix = async (params: ApiQueryParams = {}): Promise<any> => {
  const res = await apiClient.get('/api/v1/attendance/students/monthly-matrix/', {
    params: { ...params, _t: Date.now() },
  });
  return res.data;
};

export const getTeacherAttendanceMatrix = async (
  params: ApiQueryParams = {},
  routineAssignments: Array<Record<string, unknown>> = []
): Promise<any> => {
  if (Array.isArray(routineAssignments) && routineAssignments.length > 0) {
    const res = await apiClient.post('/api/v1/attendance/students/teacher-monthly-matrix/', {
      ...params,
      routine_assignments: routineAssignments,
    });
    return res.data;
  }
  const res = await apiClient.get('/api/v1/attendance/students/teacher-monthly-matrix/', {
    params: { ...params, _t: Date.now() },
  });
  return res.data;
};

/**
 * Attendance Policy & Weekend Settings API Services
 */
export const getAttendancePolicy = async (): Promise<any> => {
  const res = await apiClient.get('/api/v1/attendance/policy/');
  return res.data;
};

export const updateAttendancePolicy = async (data: Record<string, unknown>): Promise<any> => {
  const res = await apiClient.post('/api/v1/attendance/policy/', data);
  return res.data;
};

/**
 * Campus Gate Entry & Exit Log Services
 */
export const getGateEntryExitLogs = async (params: ApiQueryParams = {}): Promise<any> => {
  const res = await apiClient.get('/api/v1/attendance/gate-logs/', {
    params: { ...params, _t: Date.now() },
  });
  return res.data;
};

export const logGatePunch = async (data: Record<string, unknown>): Promise<any> => {
  const res = await apiClient.post('/api/v1/attendance/gate-logs/log-punch/', data);
  return res.data;
};

export const deleteGateEntryExitLog = async (id: string | number): Promise<any> => {
  const res = await apiClient.delete(`/api/v1/attendance/gate-logs/${id}/`);
  return res.data;
};
