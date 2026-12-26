import React, { useState, useEffect } from "react";
import CustomInput from "@/components/ui/custom-input";
import CustomSelect from "@/components/ui/CustomSelect";
import ReusableCalendar from "@/components/common/ReusableCalendar";
import ClassroomContextCard from "../../components/ClassroomContextCard";
import {
  CheckIcon,
  BookOpenIcon,
  CalendarIcon,
  ChecklistIcon,
} from "@/components/ui/Icons";
import { useAcademicData } from "@/hooks/useAcademicData";
import { useTenant } from "@/context/TenantContext";
import { curriculumStore } from "@/utils/localStore";
import { DrawerContainer, DrawerFooter } from "@/components/layout";
import { useLessonManagementTranslation } from "../locales";
import CarryForwardLessonPanel from "./CarryForwardLessonPanel";
import useLessonPlanForm from "./hooks/useLessonPlanForm";
import useLessonOptions from "./hooks/useLessonOptions";
import { LessonPlanDrawerProps } from "./types";

export default function LessonPlanDrawer({
  date = "",
  defaultDate = "",
  defaultDepartmentId = "",
  defaultClassId = "",
  defaultSectionId = "",
  defaultPeriodId = "",
  lesson = null,
  onSaveSuccess,
  onCancel,
}: LessonPlanDrawerProps) {
  const { activeTenantId } = useTenant();
  const { t } = useLessonManagementTranslation();
  const scopeOptions = [
    { value: "CLASS_WIDE", label: t("lessonDrawer.scopeClassWide", "Class Wide (All Enrolled Students)") },
    { value: "SPECIFIC_STUDENTS", label: t("lessonDrawer.scopeSpecific", "Specific Students (Individual Assignment)") },
  ];
  const academicData: any = useAcademicData() || {};
  const {
    departments = [],
    classes = [],
    sections = [],
    students = [],
    periodSlots = [],
    teachers = [],
    staff = [],
  } = academicData;
  const tenantId = activeTenantId || "default";

  const [curriculumBooks, setCurriculumBooks] = useState<any[]>([]);
  useEffect(() => {
    try {
      setCurriculumBooks(curriculumStore.getItems(tenantId) || []);
    } catch {}
  }, [tenantId]);

  const form = useLessonPlanForm({
    lesson,
    date,
    defaultDate,
    defaultDepartmentId,
    defaultClassId,
    defaultSectionId,
    defaultPeriodId,
    classes,
    sections,
    periodSlots,
    teachers,
    staff,
    curriculumBooks,
    tenantId,
    onSaveSuccess,
  });

  const {
    filteredStudents,
    departmentOptions,
    classOptions,
    sectionOptions,
    studentSelectOptions,
    periodOptions,
    bookOptions,
    teacherOptions,
  } = useLessonOptions({
    departments,
    classes,
    sections,
    students,
    periodSlots,
    teachers,
    staff,
    curriculumBooks,
    availableBooks: form.availableBooks,
    departmentId: form.departmentId,
    classId: form.classId,
    sectionId: form.sectionId,
    periodSlotId: form.periodSlotId,
    curriculumBookId: form.curriculumBookId,
    teacherName: form.teacherName,
  });

  const SectionHeading = ({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) => (
    <div className="flex items-center gap-2 pb-1">
      <div className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/12 theme-accent flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5" />
      </div>
      <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">{title}</h4>
    </div>
  );

  return (
    <DrawerContainer padding="none">
      <form onSubmit={form.handleSubmit} className="@container space-y-6 pt-2 text-left rtl:text-right">
        {/* In-Drawer Carry Forward Panel */}
        {!lesson && form.isCarryForwardOpen && (
          <CarryForwardLessonPanel
            isOpen={form.isCarryForwardOpen}
            onClose={() => form.setIsCarryForwardOpen(false)}
            currentDate={form.lessonDate}
            classId={form.classId || defaultClassId}
            classes={classes}
            tenantId={tenantId}
            onApplyLesson={form.handleApplySourceLessonToForm}
          />
        )}

        {/* 1. Context Summary Card */}
        {form.hasFixedContext && (
          <ClassroomContextCard
            title={
              lesson && !lesson?.isDuplicate
                ? t("lessonDrawer.contextTitle", "Lesson Assignment Context")
                : t("lessonDrawer.scheduleContextTitle", "Delivery Context & Schedule")
            }
            badgeLabel={
              lesson?.isDuplicate
                ? t("lessonDrawer.duplicating", "Duplicating Lesson")
                : lesson
                ? t("lessonDrawer.editing", "Editing Lesson")
                : t("lessonDrawer.preselected", "Pre-selected")
            }
            date={form.lessonDate}
            periodName={form.displayPeriodName}
            periodTime={form.resolvedPeriodTime}
            departmentName={form.matchedClass?.department_name || lesson?.department_name || ""}
            className={
              form.matchedClass
                ? form.matchedClass.name || form.matchedClass.class_name
                : lesson?.class_name || ""
            }
            sectionName={form.displaySectionLabel}
            bookName={form.curriculumBookName || form.selectedBook?.name || lesson?.curriculum_book_name || ""}
            subjectName={form.subjectName || form.selectedBook?.subject || lesson?.subject_name || ""}
            teacherName={form.teacherName || lesson?.teacher_name || ""}
            bookProgressStats={form.bookProgressStats}
            isEditable={true}
            isEditMode={form.isEditingContext}
            onToggleEdit={() => form.setIsEditingContext((prev) => !prev)}
            onCarryForward={!lesson ? () => form.setIsCarryForwardOpen((prev) => !prev) : undefined}
          />
        )}

        {/* 2. Target Context Selectors (Borderless Streamlined Section) */}
        {(!form.hasFixedContext || form.isEditingContext) && (
          <div className="space-y-4">
            <SectionHeading
              icon={CalendarIcon}
              title={t("lessonDrawer.sectionSchedule", "Academic Target & Delivery Schedule")}
            />
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <ReusableCalendar
                  label={t("lessonDrawer.deliveryDate", "Lesson Delivery Date")}
                  selectedDate={form.lessonDate}
                  onSelectDate={form.setLessonDate}
                  placeholder={t("lessonDrawer.selectDate", "Select Date")}
                />
                <CustomSelect
                  label={t("lessonDrawer.routinePeriod", "Class Routine Period")}
                  options={periodOptions}
                  value={form.periodSlotId}
                  onChange={form.handlePeriodChange}
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <CustomSelect
                  label={t("lessonDrawer.department", "Academic Department")}
                  options={departmentOptions}
                  value={form.departmentId}
                  onChange={(val: string) => {
                    form.setDepartmentId(val);
                    form.setClassId("");
                    form.setSectionId("");
                    form.setCurriculumBookId("");
                    form.setTargetStudentIds([]);
                  }}
                />
                <CustomSelect
                  label={t("lessonDrawer.targetClass", "Target Class Division")}
                  options={classOptions}
                  value={form.classId}
                  onChange={(val: string) => {
                    form.setClassId(val);
                    const matched = classes.find((c: any) => String(c.id) === String(val));
                    if (matched) {
                      const cDept = matched.department !== undefined ? matched.department : matched.department_id;
                      const cDeptId = typeof cDept === "object" ? String(cDept?.id || "") : String(cDept || "");
                      if (cDeptId && !form.departmentId) form.setDepartmentId(cDeptId);
                    }
                    form.setSectionId("");
                    form.setCurriculumBookId("");
                    form.setTargetStudentIds([]);
                  }}
                  required
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <CustomSelect
                  label={t("lessonDrawer.targetSection", "Target Section")}
                  options={sectionOptions}
                  value={form.sectionId}
                  onChange={form.setSectionId}
                />
                <CustomSelect
                  label={t("lessonDrawer.curriculumBook", "Curriculum Book")}
                  options={bookOptions}
                  value={form.curriculumBookId}
                  onChange={form.handleBookChange}
                />
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3">
                <CustomSelect
                  label={t("lessonDrawer.assignedTeacher", "Assigned Teacher / Instructor")}
                  options={teacherOptions}
                  value={form.teacherName}
                  onChange={form.setTeacherName}
                  searchable={false}
                  placeholder={t("lessonDrawer.selectTeacher", "Select assigned teacher...")}
                />
              </div>
            </div>
          </div>
        )}

        {/* 3. Lesson Content & Assignments */}
        <div className="space-y-4">
          <SectionHeading
            icon={BookOpenIcon}
            title={t("lessonDrawer.sectionContent", "Daily Sabaq Details")}
          />
          <div className="space-y-3.5">
            <div className="space-y-2">
              <CustomSelect
                label={t("lessonDrawer.assignmentScope", "Assignment Scope")}
                options={scopeOptions}
                value={form.assignedScope}
                onChange={(val: string) => {
                  form.setAssignedScope(val);
                  if (val === "CLASS_WIDE") form.setTargetStudentIds([]);
                }}
              />

              {form.assignedScope === "SPECIFIC_STUDENTS" && (
                <div className="space-y-1.5 animate-fade-in">
                  <CustomSelect
                    label={t("lessonDrawer.selectStudents", "Select Students")}
                    options={studentSelectOptions}
                    value={form.targetStudentIds}
                    onChange={(val: any) => {
                      if (Array.isArray(val)) form.setTargetStudentIds(val.map(String));
                      else if (val) form.setTargetStudentIds([String(val)]);
                      else form.setTargetStudentIds([]);
                    }}
                    multiple={true}
                    searchable={false}
                    placeholder={t("lessonDrawer.searchStudents", "Search and select students...")}
                    required
                  />
                  {filteredStudents.length === 0 && (
                    <p className="text-[11px] theme-text-secondary italic">
                      {t("lessonDrawer.noStudentsInClass", "No students enrolled in the selected class division.")}
                    </p>
                  )}
                </div>
              )}
            </div>

            <CustomInput
              label={t("lessonDrawer.lessonTitle", "Lesson Title")}
              placeholder={t("lessonDrawer.lessonTitlePlaceholder", "e.g. Bab al-Makharij wa Sifat, Surah Al-Kahf (Ayah 1-20)...")}
              value={form.lessonTitle}
              onChange={(val: any) => form.setLessonTitle(typeof val === "string" ? val : val?.target?.value || "")}
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <CustomInput
                label={t("lessonDrawer.startPage", "Start Page")}
                type="number"
                min={form.bookMinPage}
                max={form.bookMaxPage || undefined}
                allowDecimals={false}
                placeholder={form.selectedBook ? `${form.bookMinPage}` : "1"}
                value={form.startUnit}
                onChange={form.handleStartPageChange}
              />
              <CustomInput
                label={t("lessonDrawer.endPage", "End Page")}
                type="number"
                min={form.startUnit ? Math.max(form.bookMinPage, parseInt(form.startUnit, 10) || form.bookMinPage) : form.bookMinPage}
                max={form.bookMaxPage || undefined}
                allowDecimals={false}
                placeholder={form.selectedBook ? `${form.bookMaxPage}` : "20"}
                value={form.endUnit}
                onChange={form.handleEndPageChange}
                helperText={
                  form.selectedBook
                    ? t("lessonDrawer.totalPages", "Total: {{count}} pages", {
                        count: form.selectedBook.totalPages || form.bookMaxPage,
                      })
                    : ""
                }
              />
            </div>
          </div>
        </div>

        {/* 4. Homework & Instructions */}
        <div className="space-y-4">
          <SectionHeading
            icon={ChecklistIcon}
            title={t("lessonDrawer.sectionHomework", "Homework & Instructions")}
          />
          <div className="space-y-3.5">
            <CustomInput
              type="textarea"
              rows={2}
              label={t("lessonDrawer.homeworkTask", "Homework Task")}
              placeholder={t("lessonDrawer.homeworkPlaceholder", "e.g. Memorize lines 15-25, solve exercise 4...")}
              value={form.homeworkTask}
              onChange={(val: any) => form.setHomeworkTask(typeof val === "string" ? val : val?.target?.value || "")}
            />
            <CustomInput
              type="textarea"
              rows={3}
              label={t("lessonDrawer.instructions", "Instructions")}
              placeholder={t("lessonDrawer.instructionsPlaceholder", "Detailed instructions for classroom delivery, articulation checks, notes...")}
              value={form.lessonInstructions}
              onChange={(val: any) => form.setLessonInstructions(typeof val === "string" ? val : val?.target?.value || "")}
            />
          </div>
        </div>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={form.saving}
          saveLabel={
            lesson && !lesson?.isDuplicate
              ? t("lessonDrawer.updateLesson", "Update Lesson")
              : t("lessonDrawer.assignSabaq", "Assign Sabaq")
          }
          saveIcon={CheckIcon}
          onSubmit={true}
          autoSaveStatus={form.autoSaveStatus}
          lastSavedAt={form.lastSavedAt}
        />
      </form>
    </DrawerContainer>
  );
}
