/**
 * Unified O(R * D) CSV Exporter reusing pre-computed AttendanceTable rows and totals
 * for both Residential Attendance and Class Attendance without duplicate scans.
 */
export function exportAttendanceCsv({
  rows,
  daysHeader,
  selectedYear,
  selectedMonth,
  descriptorHeader = 'Time & Slot',
  filePrefix = 'attendance',
}: {
  rows: any[];
  daysHeader: any[];
  selectedYear: number;
  selectedMonth: number;
  descriptorHeader?: string;
  filePrefix?: string;
}): boolean {
  if (!rows?.length || !daysHeader?.length) {
    return false;
  }

  const headers = [
    'Roll',
    'Student Name',
    'Class',
    'Section / Group',
    descriptorHeader,
    ...daysHeader.map((d) => `Day ${d.day} (${d.weekday})`),
    'Present',
    'Late',
    'Absent',
    'Leave',
    'Rate %',
  ];

  const csvRows = rows.map((row, idx) => {
    const dailyStatuses = row.daily_statuses || {};
    const dayStatuses = daysHeader.map((d) => {
      const cell = dailyStatuses[d.date];
      const val = typeof cell === 'object' ? cell?.status : cell;
      return val || '—';
    });
    const totals = row.totals || {};

    const slotName = row.checkpoint_name || row.period_name || '';
    const slotTime = row.start_time
      ? `${row.start_time}${row.end_time ? ` - ${row.end_time}` : ''}`
      : row.checkpoint_time || row.time || '';
    const descriptorText = slotName ? (slotTime ? `${slotName} (${slotTime})` : slotName) : slotTime;

    return [
      `"${row.serial_number ?? row.roll_number ?? idx + 1}"`,
      `"${String(row.student_name || row.name || '').replace(/"/g, '""')}"`,
      `"${row.class_name || ''}"`,
      `"${row.section_name || row.group_name || ''}"`,
      `"${String(descriptorText).replace(/"/g, '""')}"`,
      ...dayStatuses.map((s) => `"${s}"`),
      totals.present ?? 0,
      totals.late ?? 0,
      totals.absent ?? 0,
      totals.on_leave ?? totals.leave ?? 0,
      `"${totals.attendance_rate ?? totals.rate ?? 0}%"`,
    ].join(',');
  });

  const csvContent =
    'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...csvRows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `${filePrefix}_${selectedYear}_${selectedMonth}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
