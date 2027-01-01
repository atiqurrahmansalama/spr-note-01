import React from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import CustomSelect from '../../../../../components/ui/CustomSelect';
import ReusableCalendar from '../../../../../components/common/ReusableCalendar';
import { DrawerSection } from '../../../../../components/layout';
import { CalendarIcon, ClockIcon } from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { SelectOption } from '../types';

export interface SubjectScheduleTimingSectionProps {
  formData: any;
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  departmentSchedule?: any;
  dateOptions?: SelectOption[];
  shiftOptions?: SelectOption[];
  handleShiftChange: (shiftId: string) => void;
}

/**
 * SubjectScheduleTimingSection
 * Department Window Info Banner (borderless soft surface), Exam Date, and Shift Slot.
 */
export default function SubjectScheduleTimingSection({
  formData,
  setFormData,
  departmentSchedule = null,
  dateOptions = [],
  shiftOptions = [],
  handleShiftChange,
}: SubjectScheduleTimingSectionProps) {
  const { t } = useExamSchedulesTranslation();

  return (
    <DrawerSection
      icon={CalendarIcon}
      title={t('detailsScheduleSection', 'Schedule & Time Slot')}
    >
      <div className="space-y-3.5 text-start">
        {departmentSchedule && (
          <div className="flex items-center gap-2 p-3 rounded-2xl border-0 theme-bg-accent-soft text-xs theme-accent">
            <CalendarIcon className="w-4 h-4 shrink-0" />
            <span>
              <strong className="font-bold">
                {departmentSchedule.departmentName || formData.departmentName}
              </strong>{' '}
              Window:{' '}
              <span className="font-mono font-bold">{departmentSchedule.startDate}</span> -{' '}
              <span className="font-mono font-bold">{departmentSchedule.endDate}</span>
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
          {dateOptions.length > 0 ? (
            <CustomSelect
              label={t('examDate', 'Designated Examination Date')}
              value={formData.examDate}
              options={dateOptions}
              icon={CalendarIcon}
              onChange={(val: string) => setFormData((prev: any) => ({ ...prev, examDate: val }))}
              required
            />
          ) : (
            <ReusableCalendar
              label={t('examDate', 'Examination Date')}
              selectedDate={formData.examDate}
              onSelectDate={(val: string) => setFormData((prev: any) => ({ ...prev, examDate: val }))}
              required
            />
          )}

          {shiftOptions.length > 0 ? (
            <CustomSelect
              label={t('invigDrawerShiftLabel', 'Exam Shift')}
              value={formData.shiftId}
              options={shiftOptions}
              icon={ClockIcon}
              onChange={handleShiftChange}
            />
          ) : (
            <CustomInput
              label={t('invigDrawerShiftLabel', 'Shift Name')}
              value={formData.shiftName || 'Shift 1'}
              onChange={(val: string) => setFormData((prev: any) => ({ ...prev, shiftName: val }))}
              icon={ClockIcon}
            />
          )}
        </div>
      </div>
    </DrawerSection>
  );
}
