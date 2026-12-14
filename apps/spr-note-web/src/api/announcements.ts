import { fetchWithAuth } from '@/utils/authService';
import type {
  AcademyAnnouncement,
  AnnouncementFormPayload,
  AnnouncementSummary,
  AnnouncementTargetingMetadata,
} from '@/modules/announcements/types';

export interface GetAnnouncementsParams {
  status?: string;
  category?: string;
  priority?: string;
  audience?: string;
  search?: string;
}

const BASE_ENDPOINT = '/api/v1/helpdesk/announcements/';

export async function getAnnouncements(
  params: GetAnnouncementsParams = {}
): Promise<AcademyAnnouncement[]> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.category && params.category !== 'ALL') query.set('category', params.category);
  if (params.priority && params.priority !== 'ALL') query.set('priority', params.priority);
  if (params.audience && params.audience !== 'ALL') query.set('audience', params.audience);
  if (params.search?.trim()) query.set('search', params.search.trim());

  const qs = query.toString() ? `?${query.toString()}` : '';
  const response = await fetchWithAuth(`${BASE_ENDPOINT}${qs}`);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || err?.error || `Failed to load announcements (${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : data?.results || [];
}

export async function getAnnouncementSummary(): Promise<AnnouncementSummary> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}summary/`);
  if (!response.ok) {
    return {
      active_count: 0,
      pinned_count: 0,
      urgent_count: 0,
      draft_count: 0,
      archived_count: 0,
    };
  }
  return response.json();
}

export async function createAnnouncement(
  payload: AnnouncementFormPayload
): Promise<AcademyAnnouncement> {
  const response = await fetchWithAuth(BASE_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || err?.error || 'Failed to publish announcement');
  }
  return response.json();
}

export async function updateAnnouncement(
  id: string,
  payload: Partial<AnnouncementFormPayload>
): Promise<AcademyAnnouncement> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || err?.error || 'Failed to update announcement');
  }
  return response.json();
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}${id}/`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.detail || err?.error || 'Failed to delete announcement');
  }
}

export async function togglePinAnnouncement(id: string): Promise<AcademyAnnouncement> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}${id}/toggle-pin/`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to update pin status');
  }
  return response.json();
}

export async function toggleArchiveAnnouncement(id: string): Promise<AcademyAnnouncement> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}${id}/toggle-archive/`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to update archive status');
  }
  return response.json();
}

export async function getAnnouncementTargetingMetadata(): Promise<AnnouncementTargetingMetadata> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}targeting-metadata/`);
  if (!response.ok) {
    return {
      target_categories: [{ value: 'ALL', label: 'All Campus (Everyone)', i18n_key: 'targetCatAll' }],
      audience_groups: [],
      roles: [],
      departments: [],
      classes: [],
      sections: [],
    };
  }
  return response.json();
}

export async function togglePublishAnnouncement(id: string): Promise<AcademyAnnouncement> {
  const response = await fetchWithAuth(`${BASE_ENDPOINT}${id}/toggle-publish/`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to update publish status');
  }
  return response.json();
}
