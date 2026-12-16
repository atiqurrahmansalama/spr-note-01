import type {
  QrDirection,
  QrPersonSummary,
  QrRosterStaffItem,
  QrRosterStudentItem,
  QrScanChannel,
  QrScanMode,
  QrScanOutcome,
} from '@/api/qrAttendance';

export type {
  QrDirection,
  QrPersonSummary,
  QrRosterStaffItem,
  QrRosterStudentItem,
  QrScanChannel,
  QrScanMode,
  QrScanOutcome,
};

export interface QrFeedEntry extends QrScanOutcome {
  local_key: string;
  scan_channel: QrScanChannel;
  raw_preview?: string;
}

export interface QrRosterSnapshot {
  institutionId: string;
  students: QrRosterStudentItem[];
  staff: QrRosterStaffItem[];
  policy: {
    qr_cooldown_seconds: number;
    qr_allow_plain_id_fallback: boolean;
    qr_dynamic_ttl_seconds: number;
    qr_gate_auto_toggle_direction: boolean;
  };
  updatedAt: number;
}

export interface QrQuickScanDrawerProps {
  mode: QrScanMode;
  periodSlotId?: string | null;
  sessionSlotId?: string | null;
  headcountSessionId?: string | null;
  classId?: string | null;
  entityScope?: 'STUDENT' | 'STAFF' | 'ALL';
  allowedEntityIds?: string[] | null;
  attendedEntityIds?: string[] | null;
  totalEligibleCount?: number | null;
  markedAttendanceCount?: number | null;
  entityRollMap?: Record<string, string | number> | null;
  scopeLabel?: string;
  onScanProcessed?: (outcome: QrScanOutcome) => void;
}
