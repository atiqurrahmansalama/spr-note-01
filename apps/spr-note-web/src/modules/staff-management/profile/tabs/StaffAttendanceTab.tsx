import React, { useMemo, useState } from 'react';
import {
  AttendanceIcon,
  CheckCircleIcon,
  ClockIcon,
  LeaveIcon,
} from '@/components/ui/Icons';
import MetricsGrid from '@/components/ui/MetricsGrid';
import EmptyState from '@/components/ui/EmptyState';
import StatusBadge from '@/components/ui/StatusBadge';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { EntryExitLogPanel } from '@/modules/attendance/entry-exit';
import type { StaffAttendanceRecord } from '@/types/staff';

export interface StaffAttendanceTabProps {
  attendanceLogs: StaffAttendanceRecord[];
  staffId?: string | number | null;
  staffName?: string;
  inDrawer?: boolean;
}

export const StaffAttendanceTab: React.FC<StaffAttendanceTabProps> = ({
  attendanceLogs,
  staffId = null,
  staffName = '',
  inDrawer = false,
}) => {
  const [sectionView, setSectionView] = useState<'daily' | 'gate'>('daily');
  const stats = useMemo(() => {
    const total = attendanceLogs.length;
    const present = attendanceLogs.filter((l) => l.status === 'PRESENT').length;
    const late = attendanceLogs.filter((l) => l.status === 'LATE').length;
    const leave = attendanceLogs.filter(
      (l) => l.status === 'ON_LEAVE' || l.status === 'LEAVE'
    ).length;
    const absent = attendanceLogs.filter((l) => l.status === 'ABSENT').length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { total, present, late, leave, absent, rate };
  }, [attendanceLogs]);

  return (
    <div className="@container space-y-5 animate-fade-in">
      {/* 1. Quick Stats Grid */}
      <MetricsGrid
        cols={4}
        items={[
          {
            label: 'Attendance Rate',
            value: `${stats.rate}%`,
            icon: AttendanceIcon,
            subLabel: 'Reliability metric',
            color: stats.rate >= 90 ? 'emerald' : 'amber',
          },
          {
            label: 'Present Days',
            value: stats.present,
            icon: CheckCircleIcon,
            subLabel: 'On-time present',
            color: 'emerald',
          },
          {
            label: 'Late Arrivals',
            value: stats.late,
            icon: ClockIcon,
            subLabel: 'Late check-ins',
            color: stats.late > 0 ? 'amber' : 'default',
          },
          {
            label: 'Leaves & Absences',
            value: stats.leave + stats.absent,
            icon: LeaveIcon,
            subLabel: `${stats.leave} leave, ${stats.absent} absent`,
            color: stats.absent > 0 ? 'rose' : 'default',
          },
        ]}
      />

      {staffId && (
        <SegmentedSwitch
          size="sm"
          value={sectionView}
          onChange={(val) => setSectionView((val as 'daily' | 'gate') || 'daily')}
          options={[
            { value: 'daily', label: 'Daily Attendance Logs' },
            { value: 'gate', label: 'Entry & Exit' },
          ]}
        />
      )}

      {staffId && sectionView === 'gate' ? (
        <EntryExitLogPanel
          entityScope="STAFF"
          personId={staffId}
          personName={staffName}
          compact={true}
          showMetrics={false}
          allowQrScanner={true}
          allowManualRecord={true}
        />
      ) : (
      <div
        className={
          inDrawer
            ? 'rounded-2xl theme-bg-app border-0 p-4 space-y-4'
            : 'rounded-3xl theme-bg-surface border-0 p-5 @[580px]:p-7 shadow-xs space-y-5'
        }
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center border-0 shadow-xs shrink-0">
            <AttendanceIcon className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="font-bold text-sm tracking-tight theme-text-primary">
              Daily Attendance &amp; Punch Log History
            </h3>
            <p className="text-xs theme-text-secondary mt-0.5">
              Historical presence, check-in timestamps, and punch device records
            </p>
          </div>
        </div>

        {attendanceLogs.length === 0 ? (
          <EmptyState
            variant="minimal"
            size="sm"
            icon={AttendanceIcon}
            title="No Attendance Logs"
            description="No recent attendance check-in records found for this staff member."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl theme-bg-surface p-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-wider theme-text-secondary theme-bg-app">
                  <th className="py-2.5 px-3 rounded-s-xl">Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Check In</th>
                  <th className="py-2.5 px-3">Check Out</th>
                  <th className="py-2.5 px-3 rounded-e-xl">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y theme-border">
                {attendanceLogs.slice(0, 25).map((log, idx) => (
                  <tr key={log.id || idx} className="hover:theme-bg-app/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold theme-text-primary whitespace-nowrap">
                      {log.date}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={log.status || 'PRESENT'} />
                    </td>
                    <td className="py-2.5 px-3 font-mono theme-text-secondary">
                      {log.in_time || log.check_in_time || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono theme-text-secondary">
                      {log.out_time || log.check_out_time || '—'}
                    </td>
                    <td className="py-2.5 px-3 theme-text-secondary max-w-[160px] truncate">
                      {log.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
};

export default StaffAttendanceTab;
