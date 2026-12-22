import axiosInstance from './axios';

export type QrScanMode = 'GATE' | 'CLASS' | 'RESIDENTIAL' | 'STAFF' | 'HEADCOUNT';
export type QrScanChannel = 'CAMERA' | 'USB_HID' | 'HARDWARE_GATEWAY';
export type QrDirection = 'AUTO' | 'ENTRY' | 'EXIT';

export interface QrScanRequestPayload {
  payload: string;
  mode: QrScanMode;
  scan_channel: QrScanChannel;
  direction?: QrDirection;
  device_name?: string;
  device_id?: string | null;
  period_slot_id?: string | null;
  session_slot_id?: string | null;
  headcount_session_id?: string | null;
  class_id?: string | null;
  entity_scope?: 'STUDENT' | 'STAFF' | 'ALL';
  allowed_entity_ids?: string[] | null;
  client_scan_id: string;
  scanned_at: string;
}

export interface QrPersonSummary {
  entity_type: 'STUDENT' | 'STAFF';
  id: string | number;
  identifier: string;
  name: string;
  name_i18n?: Record<string, string>;
  subtitle?: string;
  roll_number?: number | null;
  photo_url?: string;
  qr_token_version?: number;
}

export interface QrScanOutcome {
  success: boolean;
  status: string;
  client_scan_id: string;
  verification_method: string;
  mode: QrScanMode;
  direction?: string | null;
  attendance_status?: string | null;
  period_slot_id?: string | null;
  session_slot_id?: string | null;
  message: string;
  person: QrPersonSummary | null;
  punch_time: string;
  offline_queued?: boolean;
}

export interface QrRosterStudentItem {
  entity_type: 'STUDENT';
  id: number;
  identifier: string;
  student_id_card_number?: string;
  roll_number?: number | null;
  class_id?: string | null;
  class_name?: string;
  section_name?: string;
  name: string;
  name_i18n?: Record<string, string>;
  photo_url?: string;
  qr_token_version?: number;
  signed_qr: string;
}

export interface QrRosterStaffItem {
  entity_type: 'STAFF';
  id: string;
  identifier: string;
  phone_number?: string;
  designation?: string;
  name: string;
  name_i18n?: Record<string, string>;
  photo_url?: string;
  qr_token_version?: number;
  signed_qr: string;
}

export interface QrRosterResponse {
  institution_id: string;
  policy: {
    qr_cooldown_seconds: number;
    qr_allow_plain_id_fallback: boolean;
    qr_dynamic_ttl_seconds: number;
    qr_gate_auto_toggle_direction: boolean;
  };
  students: QrRosterStudentItem[];
  staff: QrRosterStaffItem[];
  generated_at: string;
}

export interface BiometricDevicePayload {
  id?: string;
  device_name: string;
  device_serial: string;
  device_ip?: string | null;
  port?: number;
  device_type:
    | 'QR_KIOSK'
    | 'USB_HID_SCANNER'
    | 'ZKTECO'
    | 'HIKVISION'
    | 'ANVIZ'
    | 'RFID_GATE'
    | 'GENERIC_REST';
  location?: string;
  api_key_or_token?: string;
  is_active?: boolean;
  last_heartbeat?: string | null;
}

export const submitQrAttendanceScan = async (
  data: QrScanRequestPayload
): Promise<QrScanOutcome> => {
  const res = await axiosInstance.post('/api/v1/attendance/qr/scan/', data);
  return res.data;
};

export const batchSyncQrScans = async (
  scans: QrScanRequestPayload[]
): Promise<{ total: number; processed: number; results: QrScanOutcome[] }> => {
  const res = await axiosInstance.post('/api/v1/attendance/qr/batch-sync/', { scans });
  return res.data;
};

export const fetchQrAttendanceRoster = async (
  institutionId?: string | null
): Promise<QrRosterResponse> => {
  const res = await axiosInstance.get('/api/v1/attendance/qr/roster/', {
    params: institutionId ? { institution_id: institutionId } : undefined,
  });
  return res.data;
};

export const issueEntityQrToken = async (data: {
  entity_type: 'STUDENT' | 'STAFF';
  entity_id: string | number;
  dynamic?: boolean;
  rotate?: boolean;
}) => {
  const res = await axiosInstance.post('/api/v1/attendance/qr/issue-token/', data);
  return res.data;
};

export const fetchQrAuditLogs = async (limit = 40) => {
  const res = await axiosInstance.get('/api/v1/attendance/qr/logs/', { params: { limit } });
  return res.data;
};

export const fetchAttendanceDevices = async () => {
  const res = await axiosInstance.get('/api/v1/attendance/devices/');
  return res.data?.results || (Array.isArray(res.data) ? res.data : []);
};

export const createAttendanceDevice = async (data: BiometricDevicePayload) => {
  const res = await axiosInstance.post('/api/v1/attendance/devices/', data);
  return res.data;
};

export const updateAttendanceDevice = async (
  deviceId: string,
  data: Partial<BiometricDevicePayload>
) => {
  const res = await axiosInstance.patch(`/api/v1/attendance/devices/${deviceId}/`, data);
  return res.data;
};

export const deleteAttendanceDevice = async (deviceId: string) => {
  const res = await axiosInstance.delete(`/api/v1/attendance/devices/${deviceId}/`);
  return res.data;
};

export const pingAttendanceDevice = async (deviceId: string) => {
  const res = await axiosInstance.post(`/api/v1/attendance/devices/${deviceId}/ping/`);
  return res.data;
};
