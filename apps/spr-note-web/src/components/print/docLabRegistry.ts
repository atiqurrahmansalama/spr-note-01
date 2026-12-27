/**
 * SPR Note DocLab — Universal Dynamic Scope & Token Registry
 * ----------------------------------------------------------
 * Single Source of Truth allowing any domain module (Finance, Admission,
 * Attendance, Staff, Examinations, Daily Classroom) to self-register its
 * printable document scope, placeholder tokens, and starter HTML template
 * WITHOUT editing DocLab core files.
 */

import type { DocumentScopeDefinition, KeyTaxonomyItem } from './keyLibrary/types';
import { getDocLabTenantId } from './docxStorage';

export interface RegisteredDocLabScope extends DocumentScopeDefinition {
  /** Optional rich token metadata (labels, categories, examples) */
  tokens?: KeyTaxonomyItem[];
  /** Optional ready-to-edit starter template HTML when a campus has no saved template yet */
  starterTemplateHtml?: string;
}

const dynamicScopeMap = new Map<string, RegisteredDocLabScope>();

/**
 * Registers or updates a domain module's DocLab scope dynamically.
 */
export function registerDocLabScope(definition: RegisteredDocLabScope): void {
  if (!definition?.id) return;
  const canonicalId = String(definition.id).trim();
  if (!canonicalId) return;
  dynamicScopeMap.set(canonicalId, {
    ...definition,
    id: canonicalId,
    requiredKeys: definition.requiredKeys || [],
    recommendedKeys: definition.recommendedKeys || [],
    defaultKeys: definition.defaultKeys || definition.requiredKeys || [],
  });
}

/**
 * Returns all dynamically registered module scopes.
 */
export function getRegisteredDocLabScopes(): RegisteredDocLabScope[] {
  return Array.from(dynamicScopeMap.values());
}

/**
 * Retrieves a dynamically registered scope by ID.
 */
export function getRegisteredDocLabScope(scopeId?: string | null): RegisteredDocLabScope | undefined {
  if (!scopeId) return undefined;
  return dynamicScopeMap.get(String(scopeId).trim());
}

/**
 * Tenant-isolated sessionStorage key for forwarding user-selected print records to DocLab Studio.
 */
export function getDocLabScopeSessionKey(scopeId: string, tenantId?: string | null): string {
  const safeScope = String(scopeId || 'general_document').trim();
  return `spr_doclab_scope_data_${getDocLabTenantId(tenantId)}_${safeScope}`;
}

/**
 * Stores live data records strictly scoped to the active tenant before opening DocLab Studio.
 */
export function writeDocLabScopeSessionData(
  scopeId: string,
  records: Array<Record<string, any>>,
  tenantId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(getDocLabScopeSessionKey(scopeId, tenantId), JSON.stringify(records));
  } catch (err) {
    console.warn('[DocLab] Failed to stage scope data in sessionStorage:', err);
  }
}

/**
 * Reads staged DocLab data records strictly scoped to the active tenant.
 */
export function readDocLabScopeSessionData(
  scopeId: string,
  tenantId?: string | null
): Array<Record<string, any>> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      sessionStorage.getItem(getDocLabScopeSessionKey(scopeId, tenantId)) ||
      (getDocLabTenantId(tenantId) === 'default'
        ? sessionStorage.getItem(`spr_doclab_scope_data_${scopeId}`)
        : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}
