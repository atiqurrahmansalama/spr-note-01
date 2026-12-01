import { exportAttendanceCsv } from '@/modules/attendance/shared';

export function exportResidentialCsv({
  rows,
  daysHeader,
  selectedYear,
  selectedMonth,
}: {
  rows: any[];
  daysHeader: any[];
  selectedYear: number;
  selectedMonth: number;
}): boolean {
  return exportAttendanceCsv({
    rows,
    daysHeader,
    selectedYear,
    selectedMonth,
    descriptorHeader: 'Time & Checkpoint',
    filePrefix: 'residential_attendance',
  });
}
