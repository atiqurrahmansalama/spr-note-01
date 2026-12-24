import { fetchWithAuth } from '@/utils/authService';
import type {
  BugReportFormPayload,
  BugReportItem,
  BugReportStatus,
  BugReportSummary,
} from '@/modules/bug-reporting/types';

const BASE_URL = '/api/v1/helpdesk/bug-reports';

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

export interface BugReportListParams {
  status?: string;
  severity?: string;
  search?: string;
}

export async function getBugReports(
  params: BugReportListParams = {}
): Promise<BugReportItem[]> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.severity && params.severity !== 'ALL') qs.set('severity', params.severity);
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetchWithAuth(`${BASE_URL}/${suffix}`);
  const data = await parseJsonOrThrow<BugReportItem[] | { results: BugReportItem[] }>(
    res,
    'Failed to load bug reports'
  );
  return Array.isArray(data) ? data : data?.results || [];
}

export async function getBugReportSummary(): Promise<BugReportSummary> {
  const res = await fetchWithAuth(`${BASE_URL}/summary/`);
  return parseJsonOrThrow<BugReportSummary>(res, 'Failed to load bug summary');
}

export async function createBugReport(payload: BugReportFormPayload): Promise<BugReportItem> {
  const res = await fetchWithAuth(`${BASE_URL}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<BugReportItem>(res, 'Failed to submit bug report');
}

export async function updateBugReport(
  id: string,
  payload: Partial<BugReportFormPayload>
): Promise<BugReportItem> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<BugReportItem>(res, 'Failed to update bug report');
}

export async function triageBugReport(
  id: string,
  status: BugReportStatus,
  admin_notes?: string
): Promise<BugReportItem> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/triage/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, admin_notes }),
  });
  return parseJsonOrThrow<BugReportItem>(res, 'Failed to update bug triage');
}

export async function deleteBugReport(id: string): Promise<void> {
  const res = await fetchWithAuth(`${BASE_URL}/${id}/`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow<void>(res, 'Failed to delete bug report');
}
