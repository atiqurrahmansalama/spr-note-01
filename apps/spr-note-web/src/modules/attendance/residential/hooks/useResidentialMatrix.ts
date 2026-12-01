import {
  useStudentRegisterMatrix,
  resolveStudentAttendanceStatus,
} from '@/modules/attendance/shared';
import type { ResidentialCheckpoint } from '../types';

export { resolveStudentAttendanceStatus as getResidentialStatus };

export interface UseResidentialMatrixParams {
  activeTenantId?: string | null;
  metadataLoaded: boolean;
  hasPropScope?: boolean;
  departmentId: string;
  classId: string;
  sectionId: string;
  groupId: string;
  checkpointId: string;
  selectedYear: number;
  selectedMonth: number;
  startDate: string;
  endDate: string;
  enrichedDateManagerHeaders: any[];
  checkpoints: ResidentialCheckpoint[];
  timingPolicy: any;
  isAdmin: boolean;
  onCheckpointsDiscovered?: (serverCheckpoints: ResidentialCheckpoint[]) => void;
  onError?: () => void;
}

export function useResidentialMatrix(params: UseResidentialMatrixParams) {
  return useStudentRegisterMatrix({
    mode: 'residential',
    activeTenantId: params.activeTenantId,
    metadataLoaded: params.metadataLoaded,
    hasPropScope: params.hasPropScope,
    departmentId: params.departmentId,
    classId: params.classId,
    sectionId: params.sectionId,
    groupId: params.groupId,
    slotId: params.checkpointId,
    selectedYear: params.selectedYear,
    selectedMonth: params.selectedMonth,
    startDate: params.startDate,
    endDate: params.endDate,
    enrichedDateManagerHeaders: params.enrichedDateManagerHeaders,
    slots: params.checkpoints,
    timingPolicy: params.timingPolicy,
    isAdmin: params.isAdmin,
    onSlotsDiscovered: params.onCheckpointsDiscovered as any,
    onError: params.onError,
  });
}
