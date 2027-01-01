import React from 'react';
import CustomInput from '../../../../../components/ui/custom-input';
import {
  DepartmentSelect,
  ClassSelect,
  SectionSelect,
  TeacherSelect,
} from '../../../../../components/selectors';
import { DrawerSection } from '../../../../../components/layout';
import {
  BuildingLibraryIcon,
  UserIcon,
  DocumentTextIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';

export interface SubjectAcademicScopeSectionProps {
  formData: any;
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  allAvailableClasses?: any[];
  handleDepartmentChange: (deptId: string) => void;
  handleClassChange: (classId: string, classObj?: any) => void;
  handleSectionChange: (secId: string) => void;
}

/**
 * SubjectAcademicScopeSection
 * Department, Target Class, Section Scope, Room/Hall, Examiner & Invigilation notes.
 * Reuses DrawerSection with borderless container-responsive grids.
 */
export default function SubjectAcademicScopeSection({
  formData,
  setFormData,
  allAvailableClasses = [],
  handleDepartmentChange,
  handleClassChange,
  handleSectionChange,
}: SubjectAcademicScopeSectionProps) {
  const { t } = useExamSchedulesTranslation();

  return (
    <div className="space-y-6 text-start">
      <DrawerSection
        icon={BuildingLibraryIcon}
        title={t('detailsScopeSection', 'Academic Scope & Location')}
        className="!pt-0"
      >
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
          <DepartmentSelect
            label={t('department', 'Department Scope')}
            value={formData.departmentId}
            allowAll={true}
            allLabel={t('allDepartments', 'All Departments')}
            placeholder="Select Department..."
            onChange={handleDepartmentChange}
          />

          <ClassSelect
            label={t('classLabel', 'Target Academic Class')}
            value={formData.classId}
            departmentId={formData.departmentId}
            classes={allAvailableClasses}
            allowAll={false}
            placeholder="Select Class..."
            required
            onChange={handleClassChange}
          />

          <SectionSelect
            label="Section Scope"
            value={formData.sectionId || 'ALL'}
            classId={formData.classId}
            allowAll={true}
            allValue="ALL"
            allLabel="All Sections"
            placeholder="Select Section Scope..."
            onChange={handleSectionChange}
          />

          <CustomInput
            label={t('invigDrawerRoomLabel', 'Exam Room / Hall')}
            value={formData.roomNo}
            onChange={(val: string) => setFormData((prev: any) => ({ ...prev, roomNo: val }))}
            placeholder={t('invigDrawerRoomPlaceholder', 'e.g. Hall 101')}
            icon={BuildingLibraryIcon}
          />
        </div>
      </DrawerSection>

      <DrawerSection
        icon={UserIcon}
        title={`${t('examiner', 'Examiner')} & ${t('invigilator', 'Invigilator')}`}
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5">
            <TeacherSelect
              label={t('invigilator', 'Hall Invigilator')}
              value={formData.invigilatorId || formData.teacherId}
              allowAll={false}
              searchable={false}
              placeholder={t('invigUnassignedOption', 'Select teacher...')}
              onChange={(selectedVal: string, teacherObj: any) => {
                const teacherNameStr =
                  teacherObj?.name_en ||
                  teacherObj?.name ||
                  teacherObj?.full_name ||
                  teacherObj?.user_name ||
                  teacherObj?.label ||
                  '';
                setFormData((prev: any) => ({
                  ...prev,
                  invigilatorId: selectedVal || '',
                  invigilatorName: teacherNameStr,
                  teacherId: selectedVal || '',
                  teacherName: teacherNameStr,
                }));
              }}
            />

            <TeacherSelect
              label={t('examiner', 'Paper Setter & Examiner')}
              value={formData.examinerId || formData.evaluatorId}
              allowAll={false}
              searchable={false}
              placeholder={t('invigUnassignedOption', 'Select teacher...')}
              onChange={(selectedVal: string, teacherObj: any) => {
                const teacherNameStr =
                  teacherObj?.name_en ||
                  teacherObj?.name ||
                  teacherObj?.full_name ||
                  teacherObj?.user_name ||
                  teacherObj?.label ||
                  '';
                setFormData((prev: any) => ({
                  ...prev,
                  examinerId: selectedVal || '',
                  examinerName: teacherNameStr,
                  evaluatorId: selectedVal || '',
                  evaluatorName: teacherNameStr,
                }));
              }}
            />
          </div>

          <CustomInput
            label={t('invigDrawerNotesLabel', 'Invigilation Notes / Instructions')}
            value={formData.notes}
            onChange={(val: string) => setFormData((prev: any) => ({ ...prev, notes: val }))}
            placeholder="e.g. Roll 1-40 in Hall A, calculators prohibited"
            icon={DocumentTextIcon}
          />
        </div>
      </DrawerSection>
    </div>
  );
}
