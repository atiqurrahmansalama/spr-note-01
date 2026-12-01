import {
  useAttendanceMetadata,
  type AttendanceMetadataResult,
} from '@/modules/attendance/shared';

export type ResidentialMetadataResult = AttendanceMetadataResult;

export function useResidentialMetadata(
  activeTenantId?: string | null
): ResidentialMetadataResult {
  return useAttendanceMetadata(activeTenantId, { includeTeachers: false });
}
