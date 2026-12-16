import { fetchWithAuth } from '../utils/authService';

/**
 * Enterprise Tenant Taxonomies API Client
 * Facilitates two-way live sync between local browser storage and central Django cloud database.
 */

export interface FetchTaxonomiesResult {
  success: boolean;
  taxonomies: Record<string, unknown>;
}

export interface BulkSyncTaxonomiesResult {
  success: boolean;
  data?: unknown;
}

export type TaxonomyTenantId = string | number | null | undefined;

async function bulkSyncTaxonomiesImpl(
  arg1: TaxonomyTenantId | Record<string, unknown>,
  arg2?: Record<string, unknown> | TaxonomyTenantId
): Promise<BulkSyncTaxonomiesResult> {
  const isSwapped = typeof arg1 === 'object' && arg1 !== null;
  const tenantId = (isSwapped ? arg2 : arg1) as TaxonomyTenantId;
  const taxonomiesPayload = (isSwapped ? arg1 : arg2) as Record<string, unknown>;

  try {
    const url =
      tenantId && String(tenantId) !== 'default'
        ? `/api/tenant-taxonomies/bulk-sync/?tenant_id=${tenantId}`
        : '/api/tenant-taxonomies/bulk-sync/';
    const res = await fetchWithAuth(url, {
      method: 'POST',
      body: JSON.stringify({ taxonomies: taxonomiesPayload || {} }),
    });
    if (!res.ok) return { success: false };
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      console.warn('[TaxonomiesApi] Unexpected HTML response from:', url);
      return { success: false };
    }
    const data = await res.json();
    return { success: true, data };
  } catch (err) {
    console.warn('[TaxonomiesApi] Bulk sync failed:', err);
    return { success: false };
  }
}

export const taxonomiesApi = {
  fetchTaxonomies: async (tenantId?: TaxonomyTenantId): Promise<FetchTaxonomiesResult> => {
    try {
      const url =
        tenantId && String(tenantId) !== 'default'
          ? `/api/tenant-taxonomies/?tenant_id=${tenantId}`
          : '/api/tenant-taxonomies/';
      const res = await fetchWithAuth(url);
      if (!res.ok) return { success: false, taxonomies: {} };
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        console.warn('[TaxonomiesApi] Unexpected HTML response from:', url);
        return { success: false, taxonomies: {} };
      }
      const data = await res.json();
      return { success: true, taxonomies: data.taxonomies || {} };
    } catch (err) {
      console.warn('[TaxonomiesApi] Fetch failed:', err);
      return { success: false, taxonomies: {} };
    }
  },

  bulkSyncTaxonomies: bulkSyncTaxonomiesImpl as {
    (tenantId: TaxonomyTenantId, taxonomiesPayload: Record<string, unknown>): Promise<BulkSyncTaxonomiesResult>;
    (taxonomiesPayload: Record<string, unknown>, tenantId?: TaxonomyTenantId): Promise<BulkSyncTaxonomiesResult>;
  },
};
