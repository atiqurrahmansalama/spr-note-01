/**
 * Tenant-Scoped Gate Checkpoints & External Device Scope Store
 * Manages configurable campus entry/exit checkpoints (gates) and per-device
 * module bindings (Entry & Exit, Class Attendance, Residential, Ad-hoc Headcount, Staff Attendance).
 */

export type DeviceTargetScope =
  | 'ENTRY_EXIT'
  | 'CLASS_ATTENDANCE'
  | 'RESIDENTIAL'
  | 'HEADCOUNT'
  | 'STAFF_ATTENDANCE';

export interface GateCheckpointItem {
  id: string;
  name: string;
  code: string;
  description?: string;
  isDefault?: boolean;
  isActive: boolean;
}

const DEFAULT_GATE_CHECKPOINTS: GateCheckpointItem[] = [
  { id: 'main-gate', name: 'Main Gate', code: 'MAIN', isDefault: true, isActive: true },
  { id: 'hostel-gate', name: 'Hostel Gate', code: 'HOSTEL', isDefault: true, isActive: true },
  { id: 'admin-reception', name: 'Admin Reception', code: 'RECEPT', isDefault: true, isActive: true },
  { id: 'side-gate', name: 'North / Side Gate', code: 'SIDE', isDefault: true, isActive: true },
];

function tenantSuffix(tenantId?: string | null): string {
  const clean = String(tenantId || 'default').trim();
  return clean && clean !== 'null' && clean !== 'undefined' ? clean : 'default';
}

function checkpointsStorageKey(tenantId?: string | null): string {
  return `spr_gate_checkpoints_${tenantSuffix(tenantId)}_v1`;
}

function deviceScopesStorageKey(tenantId?: string | null): string {
  return `spr_device_scopes_${tenantSuffix(tenantId)}_v1`;
}

export const gateCheckpointsStore = {
  getCheckpoints(tenantId?: string | null): GateCheckpointItem[] {
    if (typeof window === 'undefined') return DEFAULT_GATE_CHECKPOINTS;
    try {
      const raw = localStorage.getItem(checkpointsStorageKey(tenantId));
      if (!raw) return DEFAULT_GATE_CHECKPOINTS;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      return DEFAULT_GATE_CHECKPOINTS;
    } catch {
      return DEFAULT_GATE_CHECKPOINTS;
    }
  },

  saveCheckpoints(tenantId: string | null | undefined, list: GateCheckpointItem[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(checkpointsStorageKey(tenantId), JSON.stringify(list));
      window.dispatchEvent(new CustomEvent('spr_gate_checkpoints_updated'));
    } catch {
      // Ignore quota errors
    }
  },

  addCheckpoint(
    tenantId: string | null | undefined,
    payload: { name: string; code?: string; description?: string }
  ): GateCheckpointItem {
    const cleanName = payload.name.trim();
    const list = this.getCheckpoints(tenantId);
    const existing = list.find((c) => c.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      if (!existing.isActive) {
        const updated = list.map((c) => (c.id === existing.id ? { ...c, isActive: true } : c));
        this.saveCheckpoints(tenantId, updated);
      }
      return existing;
    }
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'gate';
    const created: GateCheckpointItem = {
      id: `${slug}-${Date.now()}`,
      name: cleanName,
      code: (payload.code || slug.slice(0, 8)).toUpperCase(),
      description: payload.description?.trim() || '',
      isActive: true,
    };
    this.saveCheckpoints(tenantId, [...list, created]);
    return created;
  },

  updateCheckpoint(
    tenantId: string | null | undefined,
    id: string,
    patch: Partial<GateCheckpointItem>
  ): void {
    const next = this.getCheckpoints(tenantId).map((c) =>
      c.id === id ? { ...c, ...patch } : c
    );
    this.saveCheckpoints(tenantId, next);
  },

  deleteCheckpoint(tenantId: string | null | undefined, id: string): void {
    const next = this.getCheckpoints(tenantId).filter((c) => c.id !== id);
    this.saveCheckpoints(tenantId, next.length > 0 ? next : DEFAULT_GATE_CHECKPOINTS);
  },

  getDeviceScopesMap(tenantId?: string | null): Record<string, DeviceTargetScope[]> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem(deviceScopesStorageKey(tenantId));
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  setDeviceScopes(
    tenantId: string | null | undefined,
    deviceKey: string,
    scopes: DeviceTargetScope[]
  ): void {
    if (typeof window === 'undefined' || !deviceKey) return;
    try {
      const current = this.getDeviceScopesMap(tenantId);
      current[deviceKey] = scopes.length > 0 ? scopes : ['ENTRY_EXIT'];
      localStorage.setItem(deviceScopesStorageKey(tenantId), JSON.stringify(current));
      window.dispatchEvent(new CustomEvent('spr_gate_checkpoints_updated'));
    } catch {
      // Ignore quota errors
    }
  },
};
