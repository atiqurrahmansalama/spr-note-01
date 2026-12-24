import { fetchWithAuth } from '@/utils/authService';
import type {
  HelpdeskAssignee,
  HelpdeskSummary,
  HelpdeskTicket,
  HelpdeskTicketFormPayload,
  HelpdeskTicketMessage,
  HelpdeskTicketStatus,
} from '@/modules/helpdesk/types';

const BASE_URL = '/api/v1/helpdesk/tickets';

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (!res.ok) {
    let errText = fallbackMsg;
    try {
      const data = await res.json();
      errText = data?.detail || data?.error || data?.message || errText;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errText);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface HelpdeskListParams {
  status?: string;
  category?: string;
  priority?: string;
  assigned_to?: string;
  search?: string;
}

export async function getHelpdeskTickets(
  params: HelpdeskListParams = {}
): Promise<HelpdeskTicket[]> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.priority && params.priority !== 'ALL') qs.set('priority', params.priority);
  if (params.assigned_to && params.assigned_to !== 'ALL') qs.set('assigned_to', params.assigned_to);
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetchWithAuth(`${BASE_URL}/${suffix}`);
  const data = await parseJsonOrThrow<HelpdeskTicket[] | { results: HelpdeskTicket[] }>(
    res,
    'Failed to load helpdesk tickets'
  );
  return Array.isArray(data) ? data : data?.results || [];
}

export async function getHelpdeskTicket(id: string): Promise<HelpdeskTicket> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/`);
  return parseJsonOrThrow<HelpdeskTicket>(res, 'Failed to load ticket details');
}

export async function getHelpdeskSummary(): Promise<HelpdeskSummary> {
  const res = await fetchWithAuth(`${BASE_URL}/summary/`);
  return parseJsonOrThrow<HelpdeskSummary>(res, 'Failed to load ticket summary');
}

export async function getHelpdeskAssignees(): Promise<HelpdeskAssignee[]> {
  const res = await fetchWithAuth(`${BASE_URL}/assignees/`);
  return parseJsonOrThrow<HelpdeskAssignee[]>(res, 'Failed to load staff assignees');
}

export async function createHelpdeskTicket(
  payload: HelpdeskTicketFormPayload
): Promise<HelpdeskTicket> {
  const res = await fetchWithAuth(`${BASE_URL}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<HelpdeskTicket>(res, 'Failed to create ticket');
}

export async function updateHelpdeskTicket(
  id: string,
  payload: Partial<HelpdeskTicketFormPayload> & {
    status?: HelpdeskTicketStatus;
    resolution_notes?: string;
  }
): Promise<HelpdeskTicket> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<HelpdeskTicket>(res, 'Failed to update ticket');
}

export async function transitionHelpdeskTicket(
  id: string,
  status: HelpdeskTicketStatus,
  resolution_notes?: string
): Promise<HelpdeskTicket> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/transition/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, resolution_notes }),
  });
  return parseJsonOrThrow<HelpdeskTicket>(res, 'Failed to update ticket status');
}

export async function postTicketMessage(
  ticketId: string,
  message: string,
  is_internal_note = false
): Promise<HelpdeskTicketMessage> {
  const res = await fetchWithAuth(`${BASE_URL}/${ticketId}/messages/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, is_internal_note }),
  });
  return parseJsonOrThrow<HelpdeskTicketMessage>(res, 'Failed to post reply');
}

export async function deleteHelpdeskTicket(id: string): Promise<void> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow<void>(res, 'Failed to delete ticket');
}
