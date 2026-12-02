import React, { useEffect, useState } from 'react';
import DepartmentSelect from '@/components/selectors/DepartmentSelect';
import ClassSelect from '@/components/selectors/ClassSelect';
import SectionSelect from '@/components/selectors/SectionSelect';
import CustomInput from '@/components/ui/CustomInput';
import {
  UsersIcon,
  UserIcon,
  TeacherIcon,
  BuildingOfficeIcon,
  CheckIcon,
  CloseIcon,
  SearchIcon,
} from '@/components/ui/Icons';
import { fetchWithAuth } from '@/utils/authService';
import { getStaffList } from '@/api/staff';
import { useNotificationsAdminTranslation } from '../locales';
import type { BroadcastAudience } from '@/types/notifications';

interface PickedEntity {
  id: number;
  label: string;
  sub?: string;
}

export interface BroadcastAudienceSelectorProps {
  selectedAudience: BroadcastAudience;
  selectedDepartmentId?: string;
  selectedClassId: string;
  selectedSectionId?: string;
  selectedStudentIds?: number[];
  selectedStaffIds?: number[];
  onAudienceChange: (audience: BroadcastAudience) => void;
  onDepartmentChange?: (deptId: string) => void;
  onClassChange: (classId: string) => void;
  onSectionChange?: (sectionId: string) => void;
  onStudentIdsChange?: (ids: number[]) => void;
  onStaffIdsChange?: (ids: number[]) => void;
}

const AUDIENCE_KEYS: Array<{
  id: BroadcastAudience;
  labelKey: string;
  subKey: string;
  defaultLabel: string;
  defaultSub: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'ALL',
    labelKey: 'broadcast.audiences.ALL',
    subKey: 'broadcast.audiences.ALL_SUB',
    defaultLabel: 'All Campus',
    defaultSub: 'Guardians, Students & Staff',
    icon: UsersIcon,
  },
  {
    id: 'STUDENTS',
    labelKey: 'broadcast.audiences.STUDENTS',
    subKey: 'broadcast.audiences.STUDENTS_SUB',
    defaultLabel: 'All Students',
    defaultSub: 'All Registered Guardians',
    icon: UserIcon,
  },
  {
    id: 'CLASS',
    labelKey: 'broadcast.audiences.CLASS',
    subKey: 'broadcast.audiences.CLASS_SUB',
    defaultLabel: 'Academic Scope',
    defaultSub: 'Dept / Class / Section / Student',
    icon: BuildingOfficeIcon,
  },
  {
    id: 'TEACHERS',
    labelKey: 'broadcast.audiences.TEACHERS',
    subKey: 'broadcast.audiences.TEACHERS_SUB',
    defaultLabel: 'Teaching Faculty',
    defaultSub: 'All Academic Teachers',
    icon: TeacherIcon,
  },
  {
    id: 'STAFF',
    labelKey: 'broadcast.audiences.STAFF',
    subKey: 'broadcast.audiences.STAFF_SUB',
    defaultLabel: 'Support Staff',
    defaultSub: 'Non-teaching Support Team',
    icon: UsersIcon,
  },
];

export default function BroadcastAudienceSelector({
  selectedAudience,
  selectedDepartmentId = '',
  selectedClassId,
  selectedSectionId = '',
  selectedStudentIds = [],
  selectedStaffIds = [],
  onAudienceChange,
  onDepartmentChange,
  onClassChange,
  onSectionChange,
  onStudentIdsChange,
  onStaffIdsChange,
}: BroadcastAudienceSelectorProps) {
  const { t, formatNumber } = useNotificationsAdminTranslation();

  const [studentQuery, setStudentQuery] = useState('');
  const [studentOptions, setStudentOptions] = useState<PickedEntity[]>([]);
  const [pickedStudents, setPickedStudents] = useState<PickedEntity[]>([]);

  const [staffQuery, setStaffQuery] = useState('');
  const [staffOptions, setStaffOptions] = useState<PickedEntity[]>([]);
  const [pickedStaff, setPickedStaff] = useState<PickedEntity[]>([]);

  useEffect(() => {
    const q = studentQuery.trim();
    if (q.length < 2) {
      setStudentOptions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetchWithAuth(
          `/api/v1/students/?search=${encodeURIComponent(q)}&page_size=12`
        );
        if (!res.ok) return;
        const data = await res.json();
        const rows = Array.isArray(data) ? data : data.results || [];
        setStudentOptions(
          rows.slice(0, 10).map((s: any) => ({
            id: Number(s.id),
            label: s.name_en || s.name_bn || s.full_name || `Student #${s.id}`,
            sub: [s.admission_number, s.class_name].filter(Boolean).join(' · '),
          }))
        );
      } catch {
        setStudentOptions([]);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [studentQuery]);

  useEffect(() => {
    const q = staffQuery.trim();
    if (q.length < 2) {
      setStaffOptions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await getStaffList({ search: q });
        const rows = Array.isArray(data) ? data : data.results || [];
        setStaffOptions(
          rows.slice(0, 10).map((st: any) => ({
            id: Number(st.id),
            label: st.full_name || st.name_en || `Staff #${st.id}`,
            sub: [st.staff_code, st.designation_title].filter(Boolean).join(' · '),
          }))
        );
      } catch {
        setStaffOptions([]);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [staffQuery]);

  const addStudent = (entity: PickedEntity) => {
    if (selectedStudentIds.includes(entity.id)) return;
    setPickedStudents((prev) => [...prev, entity]);
    onStudentIdsChange?.([...selectedStudentIds, entity.id]);
    setStudentQuery('');
    setStudentOptions([]);
  };

  const removeStudent = (id: number) => {
    setPickedStudents((prev) => prev.filter((item) => item.id !== id));
    onStudentIdsChange?.(selectedStudentIds.filter((sId) => sId !== id));
  };

  const addStaff = (entity: PickedEntity) => {
    if (selectedStaffIds.includes(entity.id)) return;
    setPickedStaff((prev) => [...prev, entity]);
    onStaffIdsChange?.([...selectedStaffIds, entity.id]);
    setStaffQuery('');
    setStaffOptions([]);
  };

  const removeStaff = (id: number) => {
    setPickedStaff((prev) => prev.filter((item) => item.id !== id));
    onStaffIdsChange?.(selectedStaffIds.filter((sId) => sId !== id));
  };

  const showAcademicFilters =
    selectedAudience === 'CLASS' ||
    selectedAudience === 'STUDENTS' ||
    selectedAudience === 'SECTION';
  const showStaffPicker =
    selectedAudience === 'TEACHERS' || selectedAudience === 'STAFF';

  return (
    <div className="@container space-y-4">
      <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary">
        {t('broadcast.audienceStep', '1. Select Target Recipient Audience')}
      </label>

      <div className="grid grid-cols-2 @[520px]:grid-cols-3 @[820px]:grid-cols-5 gap-2.5">
        {AUDIENCE_KEYS.map((item) => {
          const Icon = item.icon;
          const isSelected = selectedAudience === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onAudienceChange(item.id)}
              className={`p-3.5 rounded-2xl border-0 text-start transition-all cursor-pointer flex flex-col justify-between space-y-2.5 select-none ${
                isSelected
                  ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25 shadow-xs'
                  : 'theme-bg-app hover:theme-bg-elevated/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isSelected
                      ? 'theme-bg-accent theme-accent-text'
                      : 'theme-bg-surface theme-text-secondary'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                {isSelected && (
                  <span className="w-5 h-5 rounded-full theme-bg-accent theme-accent-text flex items-center justify-center shadow-xs shrink-0">
                    <CheckIcon className="w-3 h-3" />
                  </span>
                )}
              </div>

              <div>
                <span
                  className={`text-xs font-bold block leading-tight ${
                    isSelected ? 'theme-accent' : 'theme-text-primary'
                  }`}
                >
                  {t(item.labelKey, item.defaultLabel)}
                </span>
                <span className="text-[10px] theme-text-secondary block mt-0.5 leading-tight">
                  {t(item.subKey, item.defaultSub)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Granular Academic Filters */}
      {showAcademicFilters && (
        <div className="pt-2 space-y-3 animate-fade-in">
          <div className="grid grid-cols-1 @[480px]:grid-cols-3 gap-3">
            {onDepartmentChange && (
              <DepartmentSelect
                label={t('broadcast.filters.department', 'Department (Optional)')}
                value={selectedDepartmentId}
                onChange={(val: string) => onDepartmentChange(val)}
                allowAll
              />
            )}

            <ClassSelect
              label={t('broadcast.filters.classLabel', 'Academic Class')}
              value={selectedClassId}
              onChange={(val: string) => {
                onClassChange(val);
                onSectionChange?.('');
              }}
              allowAll
            />

            {onSectionChange && (
              <SectionSelect
                label={t('broadcast.filters.section', 'Section (Optional)')}
                classId={selectedClassId || null}
                value={selectedSectionId}
                onChange={(val: string) => onSectionChange(val)}
                allowAll
                allLabel={t('broadcast.filters.allSections', 'All Sections in Class')}
              />
            )}
          </div>

          {onStudentIdsChange && (
            <div className="space-y-2 rounded-2xl theme-bg-app p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold theme-text-secondary">
                  {t('broadcast.filters.specificStudents', 'Specific Students (Optional)')}
                </span>
                {pickedStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickedStudents([]);
                      onStudentIdsChange([]);
                    }}
                    className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer bg-transparent border-0"
                  >
                    {t('broadcast.filters.clearAll', 'Clear')} (
                    {formatNumber(pickedStudents.length)})
                  </button>
                )}
              </div>

              <CustomInput
                size="sm"
                leftIcon={SearchIcon}
                value={studentQuery}
                onChange={(val: string) => setStudentQuery(val)}
                placeholder={t(
                  'broadcast.filters.specificStudentsPlaceholder',
                  'Type name or admission no to select students...'
                )}
              />

              {studentOptions.length > 0 && (
                <div className="rounded-xl theme-bg-surface p-1.5 space-y-0.5 max-h-40 overflow-y-auto shadow-md">
                  {studentOptions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addStudent(item)}
                      className="w-full px-3 py-1.5 rounded-lg flex items-center justify-between text-left hover:theme-bg-app cursor-pointer border-0 bg-transparent"
                    >
                      <span className="text-xs font-semibold theme-text-primary">{item.label}</span>
                      {item.sub && (
                        <span className="text-[10px] theme-text-secondary">{item.sub}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {pickedStudents.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {pickedStudents.map((st) => (
                    <span
                      key={st.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--accent-main)]/15 theme-text-primary"
                    >
                      <span>{st.label}</span>
                      <button
                        type="button"
                        onClick={() => removeStudent(st.id)}
                        className="cursor-pointer bg-transparent border-0 theme-text-secondary hover:theme-text-primary"
                      >
                        <CloseIcon className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Granular Staff Picker */}
      {showStaffPicker && onStaffIdsChange && (
        <div className="space-y-2 rounded-2xl theme-bg-app p-3.5 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold theme-text-secondary">
              {t('broadcast.filters.specificStaff', 'Specific Staff Members (Optional)')}
            </span>
            {pickedStaff.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPickedStaff([]);
                  onStaffIdsChange([]);
                }}
                className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer bg-transparent border-0"
              >
                {t('broadcast.filters.clearAll', 'Clear')} ({formatNumber(pickedStaff.length)})
              </button>
            )}
          </div>

          <CustomInput
            size="sm"
            leftIcon={SearchIcon}
            value={staffQuery}
            onChange={(val: string) => setStaffQuery(val)}
            placeholder={t('broadcast.filters.specificStaffPlaceholder', 'Type staff name or code...')}
          />

          {staffOptions.length > 0 && (
            <div className="rounded-xl theme-bg-surface p-1.5 space-y-0.5 max-h-40 overflow-y-auto shadow-md">
              {staffOptions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addStaff(item)}
                  className="w-full px-3 py-1.5 rounded-lg flex items-center justify-between text-left hover:theme-bg-app cursor-pointer border-0 bg-transparent"
                >
                  <span className="text-xs font-semibold theme-text-primary">{item.label}</span>
                  {item.sub && (
                    <span className="text-[10px] theme-text-secondary">{item.sub}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {pickedStaff.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {pickedStaff.map((st) => (
                <span
                  key={st.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--accent-main)]/15 theme-text-primary"
                >
                  <span>{st.label}</span>
                  <button
                    type="button"
                    onClick={() => removeStaff(st.id)}
                    className="cursor-pointer bg-transparent border-0 theme-text-secondary hover:theme-text-primary"
                  >
                    <CloseIcon className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
