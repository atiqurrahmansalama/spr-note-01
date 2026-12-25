import type {
  ResidentialBuilding,
  DormitoryRoom,
  BedAllocation,
} from '@/types/residential';

export function unwrapApiList<T = any>(payload: any): T[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

export interface ResidentialCachePayload {
  buildings: ResidentialBuilding[];
  rooms: DormitoryRoom[];
  beds: BedAllocation[];
  updatedAt: string;
}

const getCacheKey = (tenantId?: string | number | null) =>
  `spr_residential_api_cache_${tenantId || 'default'}_v1`;

export function readResidentialCache(
  tenantId?: string | number | null
): ResidentialCachePayload | null {
  try {
    const raw = localStorage.getItem(getCacheKey(tenantId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      beds: Array.isArray(parsed.beds) ? parsed.beds : [],
      updatedAt: parsed.updatedAt || '',
    };
  } catch {
    return null;
  }
}

export function writeResidentialCache(
  tenantId: string | number | null | undefined,
  data: Omit<ResidentialCachePayload, 'updatedAt'>
): void {
  try {
    localStorage.setItem(
      getCacheKey(tenantId),
      JSON.stringify({
        buildings: data.buildings,
        rooms: data.rooms,
        beds: data.beds,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getBedStatusTone(status?: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'OCCUPIED':
      return 'bg-[var(--accent-main)]/15 theme-accent';
    case 'RESERVED':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400';
    case 'MAINTENANCE':
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-400';
    default:
      return 'theme-bg-app theme-text-secondary';
  }
}
