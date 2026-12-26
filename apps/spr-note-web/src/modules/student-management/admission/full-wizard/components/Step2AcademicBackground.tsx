import React, { useMemo } from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { ClassSelect, DepartmentSelect, SectionSelect } from '@/components/selectors';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { BookOpenIcon, ClassIcon } from '@/components/ui/Icons';
import type { LocalizedFieldInput } from '@/i18n/localizedEntity';
import { useStudentAdmissionTranslation } from '../../locales';
import { hydrateI18nField } from '../constants';
import type { AdmissionStudentType, FullAdmissionFormData } from '../types';

export interface Step2AcademicBackgroundProps {
  sharedData: FullAdmissionFormData;
  setSharedData: React.Dispatch<React.SetStateAction<FullAdmissionFormData>>;
  studentType: AdmissionStudentType;
  sessionOptions: Array<{ label: string; value: string; startDate?: string; endDate?: string }>;
  academicYears: any[];
  ongoingAdmissionYear: any;
  selectedAcademicYear: any;
  configuredPreviousClasses: string[];
  allowedDepartments?: any[];
  onClassesLoaded: (classes: any[]) => void;
  onChange: (field: keyof FullAdmissionFormData, val: any) => void;
  onLocalizedChange: (
    scalarKey: keyof FullAdmissionFormData,
    i18nKey: keyof FullAdmissionFormData,
    val: LocalizedFieldInput
  ) => void;
}

export default function Step2AcademicBackground({
  sharedData,
  setSharedData,
  studentType,
  sessionOptions,
  academicYears,
  ongoingAdmissionYear,
  selectedAcademicYear,
  configuredPreviousClasses,
  allowedDepartments = [],
  onClassesLoaded,
  onChange,
  onLocalizedChange,
}: Step2AcademicBackgroundProps) {
  const { t } = useStudentAdmissionTranslation();

  const previousSchoolNameVal = useMemo(
    () => hydrateI18nField(sharedData.previous_school_name_i18n, sharedData.previous_school_name),
    [sharedData.previous_school_name_i18n, sharedData.previous_school_name]
  );

  const previousSchoolAddressVal = useMemo(
    () =>
      hydrateI18nField(sharedData.previous_school_address_i18n, sharedData.previous_school_address),
    [sharedData.previous_school_address_i18n, sharedData.previous_school_address]
  );

  const previousStudyDetailsVal = useMemo(
    () =>
      hydrateI18nField(sharedData.previous_study_details_i18n, sharedData.previous_study_details),
    [sharedData.previous_study_details_i18n, sharedData.previous_study_details]
  );

  const previousClassOptions = useMemo(() => {
    const base = Array.isArray(configuredPreviousClasses) ? configuredPreviousClasses : [];
    const list = [...base];
    if (sharedData.previous_class && !list.includes(sharedData.previous_class)) {
      list.unshift(sharedData.previous_class);
    }
    return list.map((item) => ({ label: item, value: item }));
  }, [configuredPreviousClasses, sharedData.previous_class]);

  return (
    <div className="@container space-y-5 animate-fade-in">
      {/* Section 1: Target Academic Placement */}
      <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4">
        <div className="flex items-center gap-2 pb-1">
          <ClassIcon className="w-4 h-4 theme-accent shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
            {t('step2.enrollmentSection', 'Target Academic Placement')}
          </h3>
        </div>

        {/* Row 1: Academic Session Year & Admission Date */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4 items-start">
          <div data-field-id="session_year">
            <CustomSelect
              label={t('step2.sessionYear', 'Academic Session Year')}
              options={sessionOptions}
              value={sharedData.session_year || ongoingAdmissionYear?.name || ''}
              onChange={(val: string) => {
                const matchedYear = academicYears.find((ay) => ay.name === val);
                setSharedData((prev) => {
                  const updated = { ...prev, session_year: val };
                  if (matchedYear && matchedYear.startDate && matchedYear.endDate) {
                    const today = new Date().toISOString().split('T')[0];
                    if (today >= matchedYear.startDate && today <= matchedYear.endDate) {
                      updated.admission_date = today;
                    } else if (
                      prev.admission_date < matchedYear.startDate ||
                      prev.admission_date > matchedYear.endDate
                    ) {
                      updated.admission_date = matchedYear.startDate;
                    }
                  }
                  return updated;
                });
              }}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider mb-1.5">
              {t('step2.admissionDate', 'Admission Date')}
            </label>
            <ReusableCalendar
              selectedDate={sharedData.admission_date || new Date().toISOString().split('T')[0]}
              minDate={selectedAcademicYear?.startDate || ''}
              maxDate={selectedAcademicYear?.endDate || ''}
              onSelectDate={(val: string) => onChange('admission_date', val)}
              placeholder={t('step2.admissionDatePlaceholder', 'Select Admission Date')}
            />
          </div>
        </div>

        {/* Row 2: Department -> Enrolling Class -> Section */}
        <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start">
          <DepartmentSelect
            label={t('step2.department', 'Department')}
            value={sharedData.department || ''}
            departments={allowedDepartments.length > 0 ? allowedDepartments : undefined}
            allowAll={false}
            onChange={(deptId) => {
              setSharedData((prev) => ({
                ...prev,
                department: deptId || '',
                student_class: '',
                student_section: '',
                section_name: '',
                education_status: '',
              }));
            }}
            placeholder={t('step2.departmentPlaceholder', 'Select Department...')}
          />

          <div data-field-id="student_class">
            <ClassSelect
              label={t('step2.enrollingClass', 'Enrolling Class')}
              value={sharedData.student_class || ''}
              onChange={(clsId, clsObj) => {
                const resolvedDeptId =
                  clsObj?.department !== undefined && clsObj?.department !== null
                    ? typeof clsObj.department === 'object'
                      ? clsObj.department.id
                      : clsObj.department
                    : clsObj?.department_id || clsObj?.departmentId || '';
                setSharedData((prev) => ({
                  ...prev,
                  department: prev.department || (resolvedDeptId ? String(resolvedDeptId) : ''),
                  student_class: clsId,
                  student_section: '',
                  section_name: '',
                  education_status: clsObj ? clsObj.name : '',
                }));
              }}
              departmentId={sharedData.department || null}
              branchId={sharedData.branch_id}
              admissionFilter={true}
              onClassesLoaded={(loaded) => onClassesLoaded(loaded)}
              allowAll={false}
              placeholder={t('step2.enrollingClassPlaceholder', 'Select Institutional Class...')}
              required={true}
            />
          </div>

          <SectionSelect
            label={t('step2.enrollingSection', 'Section')}
            value={sharedData.student_section || ''}
            onChange={(secId, secObj) => {
              setSharedData((prev) => ({
                ...prev,
                student_section: secId,
                section_name: secObj?.section_name || secObj?.name || '',
              }));
            }}
            classId={sharedData.student_class || null}
            branchId={sharedData.branch_id || null}
            optional={true}
            placeholder={t('step2.enrollingSectionPlaceholder', 'Select Section (Optional)...')}
          />
        </div>
      </div>

      {/* Section 2: Previous Academic Background */}
      {studentType !== 'EXISTING' && (
        <div className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 space-y-4 animate-fade-in">
          <div className="flex items-center gap-2 pb-1">
            <BookOpenIcon className="w-4 h-4 theme-accent shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
              {t('step2.previousSection', 'Previous Academic Background')}
            </h3>
          </div>

          {/* Institution & Address */}
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-4">
            <CustomInput
              multiLanguage={true}
              label={t('step2.previousSchoolName', 'Previous Academy Name')}
              value={previousSchoolNameVal}
              onChange={(val: LocalizedFieldInput) =>
                onLocalizedChange('previous_school_name', 'previous_school_name_i18n', val)
              }
              placeholder={t(
                'step2.previousSchoolNamePlaceholder',
                'e.g. Jamia Rahmania Madrasa'
              )}
            />

            <CustomInput
              multiLanguage={true}
              label={t('step2.previousSchoolAddress', 'Previous Academy Address')}
              value={previousSchoolAddressVal}
              onChange={(val: LocalizedFieldInput) =>
                onLocalizedChange('previous_school_address', 'previous_school_address_i18n', val)
              }
              placeholder={t('step2.previousSchoolAddressPlaceholder', 'e.g. Mirpur, Dhaka')}
            />
          </div>

          {/* Previous Stage & Results */}
          <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[820px]:grid-cols-4 gap-4 items-start">
            <CustomSelect
              label={t('step2.previousClass', 'Previous Class / Stage')}
              searchable={false}
              allowCustom={true}
              customOptionLabel={t('step2.customValueAction', 'Use custom:')}
              options={previousClassOptions}
              value={sharedData.previous_class || ''}
              onChange={(val: string) => {
                setSharedData((prev) => ({
                  ...prev,
                  previous_class: val || '',
                  previous_class_i18n: val ? { en: val } : {},
                }));
              }}
              placeholder={t('step2.previousClassPlaceholder', 'Select or type previous class...')}
            />

            <CustomInput
              label={t('step2.previousPassingYear', 'Passing Year')}
              value={sharedData.previous_passing_year || ''}
              onChange={(val: string) => onChange('previous_passing_year', val)}
              placeholder={t('step2.previousPassingYearPlaceholder', 'e.g. 2025')}
            />

            <CustomInput
              label={t('step2.previousGrade', 'Previous Exam Grade / Division')}
              value={sharedData.previous_grade || sharedData.previous_result || ''}
              onChange={(val: string) => {
                setSharedData((prev) => ({
                  ...prev,
                  previous_grade: val,
                  previous_result: val,
                }));
              }}
              placeholder={t('step2.previousGradePlaceholder', 'e.g. A+ / Mumtaz / 1st Div')}
            />

            <CustomInput
              label={t('step2.previousAverage', 'Average / Percentage / GPA')}
              value={sharedData.previous_average || ''}
              onChange={(val: string) => onChange('previous_average', val)}
              placeholder={t(
                'step2.previousAveragePlaceholder',
                'e.g. 88% / 4.50 GPA / 780 Marks'
              )}
            />
          </div>

          {/* TC Number & Study Notes */}
          <div className="grid grid-cols-1 @[520px]:grid-cols-3 gap-4 items-start">
            <CustomInput
              label={t('step2.tcNumber', 'TC / Clearance Number')}
              value={sharedData.tc_number || ''}
              onChange={(val: string) => onChange('tc_number', val)}
              placeholder={t('step2.tcNumberPlaceholder', 'Optional transfer certificate ref')}
            />

            <div className="@[520px]:col-span-2">
              <CustomInput
                multiLanguage={true}
                label={t('step2.previousStudyDetails', 'Academic & Study Details')}
                value={previousStudyDetailsVal}
                onChange={(val: LocalizedFieldInput) =>
                  onLocalizedChange('previous_study_details', 'previous_study_details_i18n', val)
                }
                placeholder={t(
                  'step2.previousStudyDetailsPlaceholder',
                  'e.g. Completed 10 Paras Hifz with Tajweed.'
                )}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
