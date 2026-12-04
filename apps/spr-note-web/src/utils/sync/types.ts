/**
 * Sync Engine — Shared Domain Types & Contracts
 */

export interface SyncReportRecord {
  id?: string | number;
  server_id?: string | number;
  report_unique_id?: string;
  sync_status?: string;
  sync_error?: string | null;
  last_sync_error_at?: number | null;
  grace_expires_at?: number | null;
  is_local_edited?: boolean;
  is_local_draft?: boolean;
  is_edited?: boolean;
  edited_at?: string | null;
  edit_time?: string | null;
  created_at?: string;
  updated_at?: string;
  client_created_at?: string;
  client_updated_at?: string;
  [key: string]: any;
}

export interface SaveReportLocallyOptions {
  graceMinutes?: number;
  skipGrace?: boolean;
  syncStatus?: string;
  isLocalEdited?: boolean;
  tenantId?: string;
}

export interface SyncErrorItem {
  id: string | number;
  report_unique_id?: string;
  student_name: string;
  status?: number;
  reason: string;
}

export interface TriggerCloudSyncOptions {
  force?: boolean;
  reports?: SyncReportRecord[];
  tenantId?: string;
}

export interface TriggerCloudSyncResult {
  success: boolean;
  isOffline?: boolean;
  syncedCount?: number;
  failedCount?: number;
  remainingCount?: number;
  errors: SyncErrorItem[];
}

export interface CommitReportResult {
  success: boolean;
  isOffline?: boolean;
  status?: number;
  data?: any;
  error?: string;
  errors?: any;
}
