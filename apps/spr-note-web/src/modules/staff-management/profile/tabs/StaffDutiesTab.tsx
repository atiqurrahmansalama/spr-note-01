import React from 'react';
import {
  ClassIcon,
  DutyIcon,
  PlusIcon,
  GroupIcon,
  CalendarIcon,
  ClockIcon,
  ChevronRightIcon,
} from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import StatusBadge from '@/components/ui/StatusBadge';
import type { StaffMember } from '@/types/staff';

export interface TeacherAssignmentItem {
  id: string | number;
  class_name: string;
  role_in_class?: string;
  group_name?: string;
  session_name?: string;
}

export interface GeneralDutyItem {
  id: string | number;
  duty_title: string;
  duty_description?: string;
  priority?: string;
  effective_from?: string;
  effective_to?: string;
}

export interface InstitutionalDutySummaryItem {
  id: string | number;
  title: string;
  description?: string;
  category?: string;
  priority?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
  due_date?: string;
}

export interface StaffDutiesTabProps {
  staff: StaffMember;
  assignments: TeacherAssignmentItem[];
  duties: GeneralDutyItem[];
  institutionalDuties?: InstitutionalDutySummaryItem[];
  canAssignDuties?: boolean;
  inDrawer?: boolean;
  onOpenAssignDrawer?: () => void;
  onOpenAssignClassDrawer?: () => void;
  onOpenOfficialDutiesPage?: () => void;
}

export const StaffDutiesTab: React.FC<StaffDutiesTabProps> = ({
  staff,
  assignments,
  duties,
  institutionalDuties = [],
  canAssignDuties = true,
  inDrawer = false,
  onOpenAssignDrawer,
  onOpenAssignClassDrawer,
  onOpenOfficialDutiesPage,
}) => {
  const isTeaching = staff.staff_type === 'TEACHING';
  const hasOfficialOrGeneral = institutionalDuties.length > 0 || duties.length > 0;

  return (
    <div className="@container space-y-5 animate-fade-in">
      <div
        className={
          inDrawer
            ? 'space-y-5'
            : 'rounded-3xl theme-bg-surface border-0 p-5 @[580px]:p-7 shadow-xs space-y-6'
        }
      >
        {/* Header Actions Row */}
        <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center border-0 shadow-xs shrink-0">
              <DutyIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm @[520px]:text-base tracking-tight theme-text-primary truncate">
                {isTeaching ? 'Official Duties & Class Assignments' : 'Operational & Official Duties'}
              </h3>
              <p className="text-xs theme-text-secondary mt-0.5 line-clamp-2">
                Linked with Official Duties Workspace (/staff/official-duties)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {onOpenOfficialDutiesPage && (
              <CustomButton
                type="button"
                variant="sub"
                size="sm"
                icon={ChevronRightIcon}
                onClick={onOpenOfficialDutiesPage}
              >
                All Official Duties
              </CustomButton>
            )}
            {canAssignDuties && onOpenAssignDrawer && (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={onOpenAssignDrawer}
              >
                Assign Duty
              </CustomButton>
            )}
          </div>
        </div>

        {/* 1. Institutional Official Duties Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
              Institutional Official Duties ({institutionalDuties.length + duties.length})
            </span>
          </div>

          {!hasOfficialOrGeneral ? (
            <EmptyState
              variant="minimal"
              size="sm"
              icon={DutyIcon}
              title="No Official Duties Assigned"
              description="Assign institutional duties or shifts to track execution across Official Duties."
              action={
                canAssignDuties && onOpenAssignDrawer
                  ? { label: 'Assign Duty', icon: PlusIcon, onClick: onOpenAssignDrawer }
                  : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3">
              {institutionalDuties.map((item) => (
                <div
                  key={`inst-${item.id}`}
                  className="rounded-2xl theme-bg-app border-0 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-xs @[520px]:text-sm theme-text-primary leading-snug">
                      {item.title}
                    </span>
                    <StatusBadge status={item.status || 'PENDING'} />
                  </div>

                  {item.description && (
                    <p className="text-xs theme-text-secondary line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1 text-[11px]">
                    {item.priority && (
                      <span className="px-2 py-0.5 rounded-lg theme-bg-accent-soft theme-accent font-bold uppercase tracking-wider text-[10px]">
                        {item.priority}
                      </span>
                    )}
                    {(item.start_date || item.due_date || item.end_date) && (
                      <span className="inline-flex items-center gap-1 theme-text-secondary font-mono">
                        <ClockIcon className="w-3 h-3 opacity-60 shrink-0" />
                        <span>
                          {item.start_date || item.due_date}
                          {item.end_date && item.end_date !== item.start_date
                            ? ` — ${item.end_date}`
                            : ''}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {duties.map((duty, idx) => (
                <div
                  key={`gen-${duty.id || idx}`}
                  className="rounded-2xl theme-bg-app border-0 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs @[520px]:text-sm theme-text-primary truncate">
                      {duty.duty_title}
                    </span>
                    {duty.priority && (
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-lg theme-bg-accent-soft theme-accent">
                        {duty.priority}
                      </span>
                    )}
                  </div>

                  {duty.duty_description && (
                    <p className="text-xs theme-text-secondary line-clamp-2 leading-relaxed">
                      {duty.duty_description}
                    </p>
                  )}

                  {(duty.effective_from || duty.effective_to) && (
                    <div className="flex items-center gap-1.5 text-[11px] theme-text-secondary pt-1 font-mono">
                      <ClockIcon className="w-3 h-3 opacity-60 shrink-0" />
                      <span>
                        {duty.effective_from || 'Now'} — {duty.effective_to || 'Ongoing'}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Teaching Class Assignments Section (for Teaching Staff) */}
        {isTeaching && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
                Class &amp; Subject Assignments ({assignments.length})
              </span>
              {canAssignDuties && onOpenAssignClassDrawer && (
                <CustomButton
                  type="button"
                  variant="sub"
                  size="sm"
                  icon={ClassIcon}
                  onClick={onOpenAssignClassDrawer}
                >
                  Assign Class
                </CustomButton>
              )}
            </div>

            {assignments.length === 0 ? (
              <div className="p-4 rounded-2xl theme-bg-app text-xs theme-text-secondary text-center">
                No classroom teaching assignments configured for this faculty member yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3">
                {assignments.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="rounded-2xl theme-bg-app border-0 p-4 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs @[520px]:text-sm theme-text-primary">
                        {item.class_name}
                      </span>
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-lg theme-bg-accent-soft theme-accent">
                        {item.role_in_class || 'Primary Ustadh'}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs theme-text-secondary">
                      {item.group_name && (
                        <div className="flex items-center gap-1.5">
                          <GroupIcon className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          <span>Group: {item.group_name}</span>
                        </div>
                      )}
                      {item.session_name && (
                        <div className="flex items-center gap-1.5">
                          <CalendarIcon className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          <span>Session: {item.session_name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StaffDutiesTab;
