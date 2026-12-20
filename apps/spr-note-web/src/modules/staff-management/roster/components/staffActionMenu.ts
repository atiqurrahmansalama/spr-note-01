import {
  SearchIcon,
  EditIcon,
  TrashIcon,
  ClassIcon,
  DutyIcon,
  AttendanceIcon,
  KeyIcon,
} from '@/components/ui/Icons';
import type { StaffMember } from '../../types';

export interface BuildStaffActionMenuParams {
  staff: StaffMember;
  t: (key: string, fallback: string) => string;
  onNavigateProfile: (url: string) => void;
  onOpenClassesModal: (staff: StaffMember) => void;
  onOpenDutiesModal: (staff: StaffMember) => void;
  onOpenOperationalDuties?: (staff: StaffMember) => void;
  onOpenAttendanceLogs?: (staff: StaffMember) => void;
  onResetPassword?: (staff: StaffMember) => void;
  onDeleteStaff: (staff: StaffMember) => void;
}

export function getStaffProfileUrl(staff: StaffMember): string {
  return `/staff/${staff.employee_id ? staff.employee_id.toLowerCase() : staff.id}`;
}

export function buildStaffActionMenuItems({
  staff,
  t,
  onNavigateProfile,
  onOpenClassesModal,
  onOpenDutiesModal,
  onOpenOperationalDuties,
  onOpenAttendanceLogs,
  onResetPassword,
  onDeleteStaff,
}: BuildStaffActionMenuParams) {
  const profileUrl = getStaffProfileUrl(staff);

  return [
    {
      label: t('viewProfile', 'View Profile'),
      icon: SearchIcon,
      onClick: () => onNavigateProfile(profileUrl),
    },
    {
      label: t('editProfile', 'Edit Profile'),
      icon: EditIcon,
      onClick: () => onNavigateProfile(profileUrl),
    },
    ...(staff.staff_type === 'TEACHING'
      ? [
          {
            label: t('assignClasses', 'Assign Classes'),
            icon: ClassIcon,
            onClick: () => onOpenClassesModal(staff),
          },
        ]
      : []),
    {
      label: t('assignDuties', 'Assign Duties'),
      icon: DutyIcon,
      onClick: () => onOpenDutiesModal(staff),
    },
    ...(onOpenOperationalDuties
      ? [
          {
            label: t('operationalDuties', 'Operational Duties'),
            icon: DutyIcon,
            onClick: () => onOpenOperationalDuties(staff),
          },
        ]
      : []),
    ...(onOpenAttendanceLogs
      ? [
          {
            label: t('attendanceLogs', 'Attendance Logs'),
            icon: AttendanceIcon,
            onClick: () => onOpenAttendanceLogs(staff),
          },
        ]
      : []),
    ...(onResetPassword
      ? [
          {
            label: t('resetPassword', 'Reset Password'),
            icon: KeyIcon,
            onClick: () => onResetPassword(staff),
          },
        ]
      : []),
    { divider: true },
    {
      label: t('deleteRecord', 'Delete Record'),
      icon: TrashIcon,
      danger: true,
      onClick: () => onDeleteStaff(staff),
    },
  ];
}
