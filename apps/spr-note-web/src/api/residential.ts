import { fetchWithAuth } from '../utils/authService';
import {
  buildQueryString,
  extractApiErrorMessage,
  type ApiQueryParams,
} from './apiUtils';

/**
 * Enterprise Residential Quarters & Dormitory API Client
 */

// ==========================================
// 1. RESIDENTIAL BUILDINGS
// ==========================================

export const getResidentialBuildings = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/academy/residential-buildings/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch residential buildings (Status: ${response.status})`);
  }
  return await response.json();
};

export const createResidentialBuilding = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/academy/residential-buildings/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create building'));
  }
  return await response.json();
};

export const updateResidentialBuilding = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/residential-buildings/${id}/`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update building'));
  }
  return await response.json();
};

export const deleteResidentialBuilding = async (id: string | number): Promise<boolean> => {
  const response = await fetchWithAuth(`/api/v1/academy/residential-buildings/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete building (Status: ${response.status})`);
  }
  return true;
};

// ==========================================
// 2. DORMITORY ROOMS
// ==========================================

export const getDormitoryRooms = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/academy/dormitory-rooms/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch dormitory rooms (Status: ${response.status})`);
  }
  return await response.json();
};

export const createDormitoryRoom = async (data: Record<string, unknown>): Promise<any> => {
  const response = await fetchWithAuth('/api/v1/academy/dormitory-rooms/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to create room'));
  }
  return await response.json();
};

export const updateDormitoryRoom = async (
  id: string | number,
  data: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/dormitory-rooms/${id}/`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update room'));
  }
  return await response.json();
};

export const deleteDormitoryRoom = async (id: string | number): Promise<boolean> => {
  const response = await fetchWithAuth(`/api/v1/academy/dormitory-rooms/${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete room (Status: ${response.status})`);
  }
  return true;
};

// ==========================================
// 3. BED ALLOCATIONS
// ==========================================

export const getBedAllocations = async (params: ApiQueryParams = {}): Promise<any> => {
  const qs = buildQueryString(params);
  const response = await fetchWithAuth(`/api/v1/academy/bed-allocations/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch bed allocations (Status: ${response.status})`);
  }
  return await response.json();
};

export const assignBed = async (
  bedId: string | number,
  payload: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/bed-allocations/${bedId}/assign/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to assign bed'));
  }
  return await response.json();
};

export const unassignBed = async (
  bedId: string | number,
  payload: Record<string, unknown> = {}
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/bed-allocations/${bedId}/unassign/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to unassign bed'));
  }
  return await response.json();
};

export const updateBedAllocation = async (
  bedId: string | number,
  payload: Record<string, unknown>
): Promise<any> => {
  const response = await fetchWithAuth(`/api/v1/academy/bed-allocations/${bedId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(err, 'Failed to update bed allocation'));
  }
  return await response.json();
};
