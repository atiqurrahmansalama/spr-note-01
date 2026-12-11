import { fetchWithAuth } from '@/utils/authService';
import type {
  GuardianCommunicationRecord,
  GuardianCredentialResetPayload,
  GuardianFormPayload,
  GuardianKpis,
  GuardianRecord,
} from '@/modules/guardian-management/types';

/**
 * Normalizes paginated or plain list API responses into an array.
 */
function unwrapListResponse<T>(payload: any): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.results)) return payload.results;
  return [];
}

export async function getGuardianList(params: Record<string, string> = {}): Promise<GuardianRecord[]> {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val && val !== 'ALL') {
      query.append(key, val);
    }
  });
  const qs = query.toString() ? `?${query.toString()}` : '';
  const response = await fetchWithAuth(`/api/v1/guardians/${qs}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch guardian directory (${response.status})`);
  }
  const data = await response.json();
  return unwrapListResponse<GuardianRecord>(data);
}

export async function getGuardianKpis(): Promise<GuardianKpis> {
  try {
    const response = await fetchWithAuth('/api/v1/guardians/kpis/');
    if (response.ok) {
      return await response.json();
    }
  } catch {
    // Graceful zero-state fallback
  }
  return {
    total_guardians: 0,
    active_portal: 0,
    disabled_portal: 0,
    multi_ward_guardians: 0,
    total_linked_students: 0,
    total_communications: 0,
  };
}

export async function getGuardianDetail(id: string | number): Promise<GuardianRecord> {
  const response = await fetchWithAuth(`/api/v1/guardians/${id}/`);
  if (!response.ok) {
    throw new Error(`Failed to load guardian profile (${response.status})`);
  }
  return await response.json();
}

export async function createGuardianProfile(payload: GuardianFormPayload): Promise<GuardianRecord> {
  const response = await fetchWithAuth('/api/v1/guardians/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || err?.phone_number || err?.name_en || 'Failed to create guardian record.');
  }
  return await response.json();
}

export async function updateGuardianProfile(
  id: string | number,
  payload: Partial<GuardianFormPayload>
): Promise<GuardianRecord> {
  const response = await fetchWithAuth(`/api/v1/guardians/${id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || err?.phone_number || err?.email || 'Failed to update guardian profile.');
  }
  return await response.json();
}

export async function deleteGuardianProfile(id: string | number, hard = false): Promise<void> {
  const response = await fetchWithAuth(`/api/v1/guardians/${id}/${hard ? '?hard=true' : ''}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete guardian record (${response.status})`);
  }
}

export async function linkGuardianWard(
  guardianId: number | string,
  studentId: number | string,
  relation = 'Father'
): Promise<GuardianRecord> {
  const response = await fetchWithAuth(`/api/v1/guardians/${guardianId}/link-ward/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ student_id: studentId, relation }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.student_id || err?.detail || 'Failed to link student.');
  }
  return await response.json();
}

export async function unlinkGuardianWard(
  guardianId: number | string,
  studentId: number | string
): Promise<GuardianRecord> {
  const response = await fetchWithAuth(`/api/v1/guardians/${guardianId}/unlink-ward/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ student_id: studentId }),
  });
  if (!response.ok) {
    throw new Error('Failed to unlink student from guardian.');
  }
  return await response.json();
}

export async function mergeGuardianFamilies(
  primaryGuardianId: number | string,
  duplicateGuardianIds: (number | string)[]
): Promise<{ merged_profiles: number; moved_wards: number; primary_guardian: GuardianRecord }> {
  const response = await fetchWithAuth('/api/v1/guardians/merge-families/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      primary_guardian_id: primaryGuardianId,
      duplicate_guardian_ids: duplicateGuardianIds,
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || 'Failed to merge duplicate family accounts.');
  }
  return await response.json();
}

export async function toggleGuardianPortal(
  guardianId: number | string,
  enabled: boolean
): Promise<GuardianRecord> {
  const response = await fetchWithAuth(`/api/v1/guardians/${guardianId}/toggle-portal/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) {
    throw new Error('Failed to update portal status.');
  }
  return await response.json();
}

export async function resetGuardianCredentials(
  guardianId: number | string
): Promise<GuardianCredentialResetPayload> {
  const response = await fetchWithAuth(`/api/v1/guardians/${guardianId}/reset-credentials/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || 'Failed to reset portal credentials.');
  }
  return await response.json();
}

export async function triggerAdmissionAccountsBackfill(dryRun = false): Promise<any> {
  const response = await fetchWithAuth('/api/v1/guardians/backfill-accounts/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dry_run: dryRun }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || 'Failed to sync admission user accounts.');
  }
  return await response.json();
}

export async function getGuardianCommunications(
  guardianId: number | string
): Promise<GuardianCommunicationRecord[]> {
  const response = await fetchWithAuth(`/api/v1/guardians/${guardianId}/communications/`);
  if (!response.ok) return [];
  const data = await response.json();
  return unwrapListResponse<GuardianCommunicationRecord>(data);
}

export async function createGuardianCommunication(
  guardianId: number | string,
  payload: {
    student?: number | string | null;
    channel: string;
    subject: string;
    notes?: string;
    outcome?: string;
    follow_up_date?: string | null;
  }
): Promise<GuardianCommunicationRecord> {
  const response = await fetchWithAuth(`/api/v1/guardians/${guardianId}/communications/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.subject || err?.detail || 'Failed to save communication entry.');
  }
  return await response.json();
}

export async function getCommunicationsFeed(params: {
  channel?: string;
  search?: string;
} = {}): Promise<GuardianCommunicationRecord[]> {
  const query = new URLSearchParams();
  if (params.channel && params.channel !== 'ALL') query.append('channel', params.channel);
  if (params.search) query.append('search', params.search);
  const qs = query.toString() ? `?${query.toString()}` : '';
  const response = await fetchWithAuth(`/api/v1/guardians/communications-feed/${qs}`);
  if (!response.ok) return [];
  const data = await response.json();
  return unwrapListResponse<GuardianCommunicationRecord>(data);
}
