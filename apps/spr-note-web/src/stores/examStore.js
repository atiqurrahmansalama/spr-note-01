import { readJSON, writeJSON } from './coreStore';

/**
 * Universal Tenant ID Sanitizer
 */
export const getSafeTenantId = (t) => {
  if (!t || t === 'default' || t === 'ALL' || t === 'null' || t === 'undefined') return 'default';
  return String(t);
};

/**
 * Universal Default Grading Presets (100% English taxonomy)
 */
export const DEFAULT_GRADING_SYSTEMS = [
  {
    id: 'dars_e_nizami_standard',
    name: 'Dars-e-Nizami / Qawmi Standard (Befaq)',
    code: 'BEFAQ_QAWMI',
    description: 'Traditional Islamic academic grading standard (Mumtaz to Rasib).',
    includeGradePoint: true,
    isDefault: true,
    rules: [
      { grade: 'Mumtaz', title: 'Outstanding', minMark: 80, maxMark: 100, gradePoint: 5.0, division: '1st Star', isPass: true, color: 'emerald' },
      { grade: 'Jayyid Jiddan', title: 'Very Good', minMark: 65, maxMark: 79, gradePoint: 4.0, division: '1st Division', isPass: true, color: 'teal' },
      { grade: 'Jayyid', title: 'Good', minMark: 50, maxMark: 64, gradePoint: 3.0, division: '2nd Division', isPass: true, color: 'blue' },
      { grade: 'Maqbool', title: 'Pass', minMark: 33, maxMark: 49, gradePoint: 2.0, division: '3rd Division', isPass: true, color: 'amber' },
      { grade: 'Rasib', title: 'Fail', minMark: 0, maxMark: 32, gradePoint: 0.0, division: 'Failed', isPass: false, color: 'rose' },
    ],
  },
  {
    id: 'general_academic_gpa5',
    name: 'General Academic 5.0 GPA Scale',
    code: 'GENERAL_GPA5',
    description: 'National and international 5.0 GPA standard scale.',
    includeGradePoint: true,
    isDefault: false,
    rules: [
      { grade: 'A+', title: 'Outstanding', minMark: 80, maxMark: 100, gradePoint: 5.0, division: '1st Division', isPass: true, color: 'emerald' },
      { grade: 'A', title: 'Excellent', minMark: 70, maxMark: 79, gradePoint: 4.0, division: '1st Division', isPass: true, color: 'teal' },
      { grade: 'A-', title: 'Very Good', minMark: 60, maxMark: 69, gradePoint: 3.5, division: '1st Division', isPass: true, color: 'cyan' },
      { grade: 'B', title: 'Good', minMark: 50, maxMark: 59, gradePoint: 3.0, division: '2nd Division', isPass: true, color: 'blue' },
      { grade: 'C', title: 'Satisfactory', minMark: 40, maxMark: 49, gradePoint: 2.0, division: '3rd Division', isPass: true, color: 'amber' },
      { grade: 'D', title: 'Pass', minMark: 33, maxMark: 39, gradePoint: 1.0, division: 'Pass Division', isPass: true, color: 'orange' },
      { grade: 'F', title: 'Fail', minMark: 0, maxMark: 32, gradePoint: 0.0, division: 'Failed', isPass: false, color: 'rose' },
    ],
  },
  {
    id: 'percentage_division_scale',
    name: 'Percentage & Division Scale',
    code: 'PERCENTAGE_DIV',
    description: 'Simple division scale based on aggregate percentages.',
    includeGradePoint: false,
    isDefault: false,
    rules: [
      { grade: '1st Div (Distinction)', title: 'Distinction', minMark: 75, maxMark: 100, gradePoint: 0.0, division: '1st Division with Distinction', isPass: true, color: 'emerald' },
      { grade: '1st Division', title: 'First Division', minMark: 60, maxMark: 74, gradePoint: 0.0, division: '1st Division', isPass: true, color: 'teal' },
      { grade: '2nd Division', title: 'Second Division', minMark: 45, maxMark: 59, gradePoint: 0.0, division: '2nd Division', isPass: true, color: 'blue' },
      { grade: '3rd Division', title: 'Third Division', minMark: 33, maxMark: 44, gradePoint: 0.0, division: '3rd Division', isPass: true, color: 'amber' },
      { grade: 'Failed', title: 'Failed', minMark: 0, maxMark: 32, gradePoint: 0.0, division: 'Failed', isPass: false, color: 'rose' },
    ],
  },
];

/**
 * Universal Default Grading Meaning Presets
 */
export const DEFAULT_GRADING_MEANINGS = [
  { id: 'gm_outstanding', value: 'Outstanding', label: 'Outstanding' },
  { id: 'gm_excellent', value: 'Excellent', label: 'Excellent' },
  { id: 'gm_very_good', value: 'Very Good', label: 'Very Good' },
  { id: 'gm_good', value: 'Good', label: 'Good' },
  { id: 'gm_satisfactory', value: 'Satisfactory', label: 'Satisfactory' },
  { id: 'gm_pass', value: 'Pass', label: 'Pass' },
  { id: 'gm_marginal', value: 'Marginal', label: 'Marginal' },
  { id: 'gm_needs_improvement', value: 'Needs Improvement', label: 'Needs Improvement' },
  { id: 'gm_fail', value: 'Fail', label: 'Fail' },
  { id: 'gm_failed', value: 'Failed', label: 'Failed' },
  { id: 'gm_distinction', value: 'Distinction', label: 'Distinction' },
  { id: 'gm_1st_div', value: 'First Division', label: 'First Division' },
  { id: 'gm_2nd_div', value: 'Second Division', label: 'Second Division' },
  { id: 'gm_3rd_div', value: 'Third Division', label: 'Third Division' },
];

/**
 * Universal Default Grading Division Honor Presets
 */
export const DEFAULT_GRADING_DIVISIONS = [
  { id: 'gd_1st_star', value: '1st Star', label: '1st Star' },
  { id: 'gd_1st_distinction', value: '1st Division with Distinction', label: '1st Division with Distinction' },
  { id: 'gd_1st_div', value: '1st Division', label: '1st Division' },
  { id: 'gd_2nd_div', value: '2nd Division', label: '2nd Division' },
  { id: 'gd_3rd_div', value: '3rd Division', label: '3rd Division' },
  { id: 'gd_pass_div', value: 'Pass Division', label: 'Pass Division' },
  { id: 'gd_failed', value: 'Failed', label: 'Failed' },
];

export const DEFAULT_EXAM_SESSIONS = [
  {
    id: 'exam_term_1_2026',
    name: 'First Term Examination 2026',
    code: 'EXAM_TERM_1_2026',
    description: 'First comprehensive term assessment across all academic departments.',
    academicYearId: 'academic_year_2026',
    academicYearName: 'Academic Year 2026',
    semesterId: '1st_term',
    semesterName: 'First Term',
    departmentId: 'ALL',
    departmentName: 'All Departments',
    startDate: '2026-10-10',
    endDate: '2026-10-20',
    publishDate: '2026-10-25',
    gradingSystemId: 'dars_e_nizami_standard',
    status: 'DRAFT',
    isLocked: false,
    defaultStartTime: '09:00 AM',
    defaultEndTime: '11:00 AM',
    hasSecondShift: true,
    secondStartTime: '02:00 PM',
    secondEndTime: '04:00 PM',
    defaultFullMarks: 100,
    targetClassIds: ['cls_noorani', 'cls_1', 'cls_2', 'cls_3', 'cls_4'],
    shifts: [
      { id: 'shift_1', name: 'Shift 1 (Morning)', startTime: '09:00 AM', endTime: '11:00 AM' },
      { id: 'shift_2', name: 'Shift 2 (Afternoon)', startTime: '02:00 PM', endTime: '04:00 PM' },
    ],
    scheduleDays: [
      { date: '2026-10-10', dayNumber: 1, type: 'DUAL_EXAM', shiftCount: 2, label: 'Exam Day 1' },
      { date: '2026-10-11', dayNumber: 2, type: 'DUAL_EXAM', shiftCount: 2, label: 'Exam Day 2' },
      { date: '2026-10-12', dayNumber: 3, type: 'SINGLE_EXAM', shiftCount: 1, label: 'Exam Day 3' },
      { date: '2026-10-13', dayNumber: 4, type: 'PREPARATION_GAP', shiftCount: 0, label: 'Study Gap' },
      { date: '2026-10-14', dayNumber: 5, type: 'DUAL_EXAM', shiftCount: 2, label: 'Exam Day 4' },
      { date: '2026-10-15', dayNumber: 6, type: 'DUAL_EXAM', shiftCount: 2, label: 'Exam Day 5' },
    ],
    defaultComponents: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    caWeightage: {
      enabled: false,
      dailyClassroomPct: 10,
      attendancePct: 10,
      examPct: 80,
    },
    rankingConfig: {
      scope: 'CLASS_AND_SECTION',
      failSubjectRule: 'EXCLUDE_FROM_MERIT',
    },
    isMultiDepartmentSchedule: true,
    departmentSchedules: [
      {
        departmentId: 'dept_noorani',
        departmentName: 'Noorani & Nazira Foundation',
        departmentCode: 'NOOR',
        startDate: '2026-10-10',
        endDate: '2026-10-15',
      },
      {
        departmentId: 'dept_hifz',
        departmentName: 'Hifzul Quran Department',
        departmentCode: 'HIFZ',
        startDate: '2026-10-10',
        endDate: '2026-10-15',
      },
      {
        departmentId: 'dept_kitab',
        departmentName: 'Kitab / Dars-e-Nizami Dept',
        departmentCode: 'KITAB',
        startDate: '2026-10-12',
        endDate: '2026-10-20',
      },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_annual_2026',
    name: 'Annual Final Examination 2026',
    code: 'EXAM_ANNUAL_2026',
    description: 'Final academic year cumulative assessment and promotion evaluations.',
    academicYearId: 'academic_year_2026',
    academicYearName: 'Academic Year 2026',
    semesterId: 'annual_term',
    semesterName: 'Annual Term',
    departmentId: 'ALL',
    departmentName: 'All Departments',
    startDate: '2026-11-15',
    endDate: '2026-11-28',
    publishDate: '2026-12-05',
    gradingSystemId: 'dars_e_nizami_standard',
    status: 'DRAFT',
    isLocked: false,
    defaultStartTime: '09:00 AM',
    defaultEndTime: '11:00 AM',
    hasSecondShift: false,
    defaultFullMarks: 100,
    targetClassIds: ['cls_noorani', 'cls_1', 'cls_2', 'cls_3', 'cls_4'],
    shifts: [
      { id: 'shift_1', name: 'Shift 1 (Morning)', startTime: '09:00 AM', endTime: '11:00 AM' },
    ],
    scheduleDays: [
      { date: '2026-11-15', dayNumber: 1, type: 'SINGLE_EXAM', shiftCount: 1, label: 'Exam Day 1' },
      { date: '2026-11-16', dayNumber: 2, type: 'SINGLE_EXAM', shiftCount: 1, label: 'Exam Day 2' },
      { date: '2026-11-17', dayNumber: 3, type: 'SINGLE_EXAM', shiftCount: 1, label: 'Exam Day 3' },
      { date: '2026-11-18', dayNumber: 4, type: 'PREPARATION_GAP', shiftCount: 0, label: 'Study Gap' },
      { date: '2026-11-19', dayNumber: 5, type: 'SINGLE_EXAM', shiftCount: 1, label: 'Exam Day 4' },
    ],
    defaultComponents: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 80 },
      { id: 'comp_2', name: 'Oral / Viva', maxMarks: 20 },
    ],
    caWeightage: {
      enabled: true,
      dailyClassroomPct: 10,
      attendancePct: 10,
      examPct: 80,
    },
    rankingConfig: {
      scope: 'CLASS_AND_SECTION',
      failSubjectRule: 'EXCLUDE_FROM_MERIT',
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
];

/**
 * Universal Default Examination Subjects (Matching Default Sessions)
 */
export const DEFAULT_EXAM_SUBJECTS = [
  {
    id: 'exam_sub_noorani_1',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_noorani',
    departmentName: 'Noorani & Nazira Foundation',
    classId: 'cls_noorani',
    className: 'Noorani Qaida & Basic Ampara Reading',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Noorani Qaida & Pronunciation',
    curriculumBookId: 'syllabus_noorani_1',
    curriculumBookName: 'Noorani Qaida Foundation',
    invigilatorId: 'teacher_4',
    invigilatorName: 'Hafiz Qari Osman',
    examinerId: 'teacher_4',
    examinerName: 'Hafiz Qari Osman',
    evaluatorId: 'teacher_4',
    evaluatorName: 'Hafiz Qari Osman',
    teacherId: 'teacher_4',
    teacherName: 'Hafiz Qari Osman',
    roomNo: 'Room 101',
    notes: 'Verify letter pronunciation and makharij',
    examDate: '2026-10-10',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 50 },
      { id: 'comp_2', name: 'Oral / Tajweed', maxMarks: 50 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_noorani_2',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_noorani',
    departmentName: 'Noorani & Nazira Foundation',
    classId: 'cls_noorani',
    className: 'Noorani Qaida & Basic Ampara Reading',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Ampara Recitation & Masnoon Duas',
    curriculumBookId: 'syllabus_noorani_2',
    curriculumBookName: 'Ampara Foundation',
    invigilatorId: 'teacher_4',
    invigilatorName: 'Hafiz Qari Osman',
    examinerId: 'teacher_4',
    examinerName: 'Hafiz Qari Osman',
    evaluatorId: 'teacher_4',
    evaluatorName: 'Hafiz Qari Osman',
    teacherId: 'teacher_4',
    teacherName: 'Hafiz Qari Osman',
    roomNo: 'Room 101',
    notes: 'Daily Duas and short Surahs recitation',
    examDate: '2026-10-11',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Oral Recitation', maxMarks: 70 },
      { id: 'comp_2', name: 'Dua Memorization', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_1',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_hifz',
    departmentName: 'Hifz Department',
    classId: 'cls_1',
    className: 'Standard Hifz Division',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Quran Hifz Recitation & Daur',
    curriculumBookId: 'syllabus_hifz_1',
    curriculumBookName: 'Para 1-5 Memorization & Revision',
    invigilatorId: 'teacher_1',
    invigilatorName: 'Hafiz Qari Zubair',
    examinerId: 'teacher_1',
    examinerName: 'Hafiz Qari Zubair',
    evaluatorId: 'teacher_1',
    evaluatorName: 'Hafiz Qari Zubair',
    teacherId: 'teacher_1',
    teacherName: 'Hafiz Qari Zubair',
    roomNo: 'Central Hall A',
    notes: 'Verify student attendance and oral marksheets',
    examDate: '2026-10-10',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_2',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_hifz',
    departmentName: 'Hifz Department',
    classId: 'cls_1',
    className: 'Standard Hifz Division',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Tajweed Rules & Pronunciation',
    curriculumBookId: 'syllabus_hifz_2',
    curriculumBookName: 'Ahkamut Tajweed Foundation',
    invigilatorId: 'teacher_2',
    invigilatorName: 'Qari Abdullah',
    examinerId: 'teacher_2',
    examinerName: 'Qari Abdullah',
    evaluatorId: 'teacher_2',
    evaluatorName: 'Qari Abdullah',
    teacherId: 'teacher_2',
    teacherName: 'Qari Abdullah',
    roomNo: 'Central Hall A',
    notes: 'Check tajweed recitation voice clarity',
    examDate: '2026-10-10',
    shiftId: 'shift_2',
    shiftName: 'Shift 2 (Afternoon)',
    startTime: '02:00 PM',
    endTime: '04:00 PM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_3',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_kitab',
    departmentName: 'Kitab Department',
    classId: 'cls_2',
    className: 'Mizan Class (Level 1)',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Mizan wa Munshaib (Arabic Grammar)',
    curriculumBookId: 'syllabus_kitab_1',
    curriculumBookName: 'Mizan wa Munshaib',
    invigilatorId: 'teacher_3',
    invigilatorName: 'Maulana Mahmudul Hasan',
    examinerId: 'teacher_3',
    examinerName: 'Maulana Mahmudul Hasan',
    evaluatorId: 'teacher_3',
    evaluatorName: 'Maulana Mahmudul Hasan',
    teacherId: 'teacher_3',
    teacherName: 'Maulana Mahmudul Hasan',
    roomNo: 'Hall 204',
    notes: 'Distribute Arabic script sheets',
    examDate: '2026-10-11',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_4',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_kitab',
    departmentName: 'Kitab Department',
    classId: 'cls_2',
    className: 'Mizan Class (Level 1)',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Nahw-e-Mir (Arabic Syntax)',
    curriculumBookId: 'syllabus_kitab_2',
    curriculumBookName: 'Nahw-e-Mir',
    invigilatorId: 'teacher_3',
    invigilatorName: 'Maulana Mahmudul Hasan',
    examinerId: 'teacher_3',
    examinerName: 'Maulana Mahmudul Hasan',
    evaluatorId: 'teacher_3',
    evaluatorName: 'Maulana Mahmudul Hasan',
    teacherId: 'teacher_3',
    teacherName: 'Maulana Mahmudul Hasan',
    roomNo: 'Hall 204',
    notes: 'Check student admit cards',
    examDate: '2026-10-11',
    shiftId: 'shift_2',
    shiftName: 'Shift 2 (Afternoon)',
    startTime: '02:00 PM',
    endTime: '04:00 PM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_5',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_kitab',
    departmentName: 'Kitab Department',
    classId: 'cls_3',
    className: 'Nahw Class (Level 2)',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Hidayatun Nahw (Arabic Syntax)',
    curriculumBookId: 'syllabus_kitab_3',
    curriculumBookName: 'Hidayatun Nahw',
    invigilatorId: 'teacher_1',
    invigilatorName: 'Hafiz Qari Zubair',
    examinerId: 'teacher_3',
    examinerName: 'Maulana Mahmudul Hasan',
    evaluatorId: 'teacher_3',
    evaluatorName: 'Maulana Mahmudul Hasan',
    teacherId: 'teacher_1',
    teacherName: 'Hafiz Qari Zubair',
    roomNo: 'Central Hall A',
    notes: 'Standard exam rules apply',
    examDate: '2026-10-12',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 80 },
      { id: 'comp_2', name: 'Viva Voce', maxMarks: 20 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_6',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_kitab',
    departmentName: 'Kitab Department',
    classId: 'cls_4',
    className: 'Kafiya Class (Level 3)',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Al-Kafiya fi an-Nahw',
    curriculumBookId: 'syllabus_kitab_4',
    curriculumBookName: 'Al-Kafiya',
    invigilatorId: 'teacher_2',
    invigilatorName: 'Qari Abdullah',
    examinerId: 'teacher_2',
    examinerName: 'Qari Abdullah',
    evaluatorId: 'teacher_2',
    evaluatorName: 'Qari Abdullah',
    teacherId: 'teacher_2',
    teacherName: 'Qari Abdullah',
    roomNo: 'Hall 205',
    notes: 'Verify registration numbers',
    examDate: '2026-10-14',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral Exam', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_7',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_kitab',
    departmentName: 'Kitab Department',
    classId: 'cls_4',
    className: 'Kafiya Class (Level 3)',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Qudoori (Islamic Jurisprudence)',
    curriculumBookId: 'syllabus_kitab_5',
    curriculumBookName: 'Mukhtasar al-Qudoori',
    invigilatorId: 'teacher_2',
    invigilatorName: 'Qari Abdullah',
    examinerId: 'teacher_3',
    examinerName: 'Maulana Mahmudul Hasan',
    evaluatorId: 'teacher_3',
    evaluatorName: 'Maulana Mahmudul Hasan',
    teacherId: 'teacher_2',
    teacherName: 'Qari Abdullah',
    roomNo: 'Hall 205',
    notes: 'Check question papers before distribution',
    examDate: '2026-10-14',
    shiftId: 'shift_2',
    shiftName: 'Shift 2 (Afternoon)',
    startTime: '02:00 PM',
    endTime: '04:00 PM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exam_sub_8',
    examId: 'exam_term_1_2026',
    departmentId: 'dept_kitab',
    departmentName: 'Kitab Department',
    classId: 'cls_3',
    className: 'Nahw Class (Level 2)',
    sectionId: 'ALL',
    sectionName: 'All Sections',
    subjectName: 'Nurul Idah (Fiqh Fundamentals)',
    curriculumBookId: 'syllabus_kitab_6',
    curriculumBookName: 'Nurul Idah',
    invigilatorId: 'teacher_3',
    invigilatorName: 'Maulana Mahmudul Hasan',
    examinerId: 'teacher_1',
    examinerName: 'Hafiz Qari Zubair',
    evaluatorId: 'teacher_1',
    evaluatorName: 'Hafiz Qari Zubair',
    teacherId: 'teacher_3',
    teacherName: 'Maulana Mahmudul Hasan',
    roomNo: 'Central Hall A',
    notes: 'Final day examination session',
    examDate: '2026-10-15',
    shiftId: 'shift_1',
    shiftName: 'Shift 1 (Morning)',
    startTime: '09:00 AM',
    endTime: '11:00 AM',
    fullMarks: 100,
    passMarks: 33,
    breakdownEnabled: true,
    components: [
      { id: 'comp_1', name: 'Written Exam', maxMarks: 70 },
      { id: 'comp_2', name: 'Oral / Nazera', maxMarks: 30 },
    ],
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
];

/**
 * Enterprise Examination Store
 */
export const examStore = {
  // ── 1. GRADING SYSTEMS ───────────────────────────────────────────────────────
  getGradingSystems: (tenantId = 'default') => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_grading_systems_${safeTenant}`;
    const legacyKey = 'spr_grading_systems_default';
    let stored = readJSON(key, null);
    if (!stored && safeTenant !== 'default') {
      stored = readJSON(legacyKey, null);
    }
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      writeJSON(key, DEFAULT_GRADING_SYSTEMS);
      return DEFAULT_GRADING_SYSTEMS;
    }
    return stored.map((s) => ({
      ...s,
      includeGradePoint: s.includeGradePoint !== undefined
        ? Boolean(s.includeGradePoint)
        : (s.id === 'percentage_division_scale' ? false : true),
    }));
  },

  saveGradingSystems: (tenantId = 'default', systems = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_grading_systems_${safeTenant}`;
    const safe = Array.isArray(systems) ? systems : [];
    writeJSON(key, safe);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_grading_systems_updated', { detail: safe }));
    }
    return safe;
  },

  addGradingSystem: (tenantId = 'default', systemData) => {
    const list = examStore.getGradingSystems(tenantId);
    const newSystem = {
      id: systemData.id || `grading_${Date.now()}`,
      name: systemData.name || 'Custom Grading System',
      code: systemData.code || `SCALE_${Date.now().toString(36).toUpperCase()}`,
      description: systemData.description || '',
      includeGradePoint: systemData.includeGradePoint !== undefined ? Boolean(systemData.includeGradePoint) : true,
      isDefault: Boolean(systemData.isDefault),
      rules: systemData.rules || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const updated = [newSystem, ...list];
    examStore.saveGradingSystems(tenantId, updated);
    return newSystem;
  },

  updateGradingSystem: (tenantId = 'default', systemId, systemData) => {
    const list = examStore.getGradingSystems(tenantId);
    const updated = list.map((s) => {
      if (s.id === systemId) {
        return {
          ...s,
          ...systemData,
          updatedAt: new Date().toISOString(),
        };
      }
      return s;
    });
    examStore.saveGradingSystems(tenantId, updated);
  },

  deleteGradingSystem: (tenantId = 'default', systemId) => {
    const list = examStore.getGradingSystems(tenantId);
    const updated = list.filter((s) => s.id !== systemId);
    examStore.saveGradingSystems(tenantId, updated);
  },

  // ── 1.1 GRADING MEANINGS TAXONOMY ──────────────────────────────────────────
  getGradingMeanings: (tenantId = 'default') => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_grading_meanings_${safeTenant}`;
    const legacyKey = 'spr_grading_meanings_default';
    let stored = readJSON(key, null);
    if (!stored && safeTenant !== 'default') {
      stored = readJSON(legacyKey, null);
    }
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      writeJSON(key, DEFAULT_GRADING_MEANINGS);
      return DEFAULT_GRADING_MEANINGS;
    }
    return stored.map((item) => (typeof item === 'string' ? { id: item, value: item, label: item } : item));
  },

  saveGradingMeanings: (tenantId = 'default', meanings = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_grading_meanings_${safeTenant}`;
    const safe = Array.isArray(meanings) ? meanings : [];
    writeJSON(key, safe);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_grading_meanings_updated', { detail: safe }));
    }
    return safe;
  },

  addGradingMeaning: (tenantId = 'default', meaningLabel) => {
    const trimmed = String(meaningLabel || '').trim();
    if (!trimmed) return null;
    const list = examStore.getGradingMeanings(tenantId);
    const existing = list.find((m) => m.value.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      return existing;
    }
    const newItem = {
      id: `gm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      value: trimmed,
      label: trimmed,
    };
    const updated = [...list, newItem];
    examStore.saveGradingMeanings(tenantId, updated);
    return newItem;
  },

  updateGradingMeaning: (tenantId = 'default', oldVal, newLabel) => {
    const trimmed = String(newLabel || '').trim();
    if (!trimmed) return;
    const list = examStore.getGradingMeanings(tenantId);
    const updated = list.map((m) => {
      if (m.value === oldVal || m.id === oldVal) {
        return { ...m, value: trimmed, label: trimmed };
      }
      return m;
    });
    examStore.saveGradingMeanings(tenantId, updated);
  },

  deleteGradingMeaning: (tenantId = 'default', valToDelete) => {
    const list = examStore.getGradingMeanings(tenantId);
    const updated = list.filter((m) => m.value !== valToDelete && m.id !== valToDelete);
    examStore.saveGradingMeanings(tenantId, updated);
  },

  // ── 1.2 GRADING DIVISION HONORS TAXONOMY ────────────────────────────────────
  getGradingDivisions: (tenantId = 'default') => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_grading_divisions_${safeTenant}`;
    const legacyKey = 'spr_grading_divisions_default';
    let stored = readJSON(key, null);
    if (!stored && safeTenant !== 'default') {
      stored = readJSON(legacyKey, null);
    }
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      writeJSON(key, DEFAULT_GRADING_DIVISIONS);
      return DEFAULT_GRADING_DIVISIONS;
    }
    return stored.map((item) => (typeof item === 'string' ? { id: item, value: item, label: item } : item));
  },

  saveGradingDivisions: (tenantId = 'default', divisions = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_grading_divisions_${safeTenant}`;
    const safe = Array.isArray(divisions) ? divisions : [];
    writeJSON(key, safe);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_grading_divisions_updated', { detail: safe }));
    }
    return safe;
  },

  addGradingDivision: (tenantId = 'default', divisionLabel) => {
    const trimmed = String(divisionLabel || '').trim();
    if (!trimmed) return null;
    const list = examStore.getGradingDivisions(tenantId);
    const existing = list.find((d) => d.value.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      return existing;
    }
    const newItem = {
      id: `gd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      value: trimmed,
      label: trimmed,
    };
    const updated = [...list, newItem];
    examStore.saveGradingDivisions(tenantId, updated);
    return newItem;
  },

  updateGradingDivision: (tenantId = 'default', oldVal, newLabel) => {
    const trimmed = String(newLabel || '').trim();
    if (!trimmed) return;
    const list = examStore.getGradingDivisions(tenantId);
    const updated = list.map((d) => {
      if (d.value === oldVal || d.id === oldVal) {
        return { ...d, value: trimmed, label: trimmed };
      }
      return d;
    });
    examStore.saveGradingDivisions(tenantId, updated);
  },

  deleteGradingDivision: (tenantId = 'default', valToDelete) => {
    const list = examStore.getGradingDivisions(tenantId);
    const updated = list.filter((d) => d.value !== valToDelete && d.id !== valToDelete);
    examStore.saveGradingDivisions(tenantId, updated);
  },

  // ── 2. EXAMINATIONS & TERMS ─────────────────────────────────────────────────
  getExams: (tenantId = 'default') => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exams_${safeTenant}`;
    const legacyKey = 'spr_exams_default';
    let stored = readJSON(key, null);
    if (!stored && safeTenant !== 'default') {
      stored = readJSON(legacyKey, null);
    }
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      writeJSON(key, DEFAULT_EXAM_SESSIONS);
      return DEFAULT_EXAM_SESSIONS;
    }
    // Ensure default exam sessions have updated targetClassIds if they match default IDs
    let modified = false;
    stored = stored.map((e) => {
      const def = DEFAULT_EXAM_SESSIONS.find((d) => d.id === e.id);
      if (def && Array.isArray(def.targetClassIds)) {
        const mergedClassIds = Array.from(new Set([...(e.targetClassIds || []), ...def.targetClassIds]));
        if (mergedClassIds.length !== (e.targetClassIds || []).length) {
          modified = true;
          return { ...e, targetClassIds: mergedClassIds, departmentSchedules: def.departmentSchedules };
        }
      }
      return e;
    });
    if (modified) {
      writeJSON(key, stored);
    }
    return stored;
  },

  saveExams: (tenantId = 'default', exams = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exams_${safeTenant}`;
    const safe = Array.isArray(exams) ? exams : [];
    writeJSON(key, safe);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_exams_updated', { detail: safe }));
    }
    return safe;
  },

  getExamById: (tenantId = 'default', examId) => {
    const list = examStore.getExams(tenantId);
    return list.find((e) => String(e.id) === String(examId)) || null;
  },

  addExam: (tenantId = 'default', examData) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExams(safeTenant);
    const newExam = {
      id: examData.id || `exam_${Date.now()}`,
      tenantId: safeTenant,
      branchId: examData.branchId || null,
      branchName: examData.branchName || '',
      academicYearId: examData.academicYearId || '',
      academicYearName: examData.academicYearName || '',
      semesterId: examData.semesterId || '1st_term',
      semesterName: examData.semesterName || 'First Term',
      departmentId: examData.departmentId || 'ALL',
      departmentName: examData.departmentName || 'All Departments',
      name: examData.name || 'Term Examination',
      code: examData.code || `EXAM_${Date.now().toString(36).toUpperCase()}`,
      description: examData.description || '',
      startDate: examData.startDate || new Date().toISOString().split('T')[0],
      endDate: examData.endDate || new Date().toISOString().split('T')[0],
      publishDate: examData.publishDate || '',
      gradingSystemId: examData.gradingSystemId || 'dars_e_nizami_standard',
      targetClassIds: Array.isArray(examData.targetClassIds) ? examData.targetClassIds.map(String) : [],
      
      // Continuous Assessment & Mark Weightage Configuration
      caWeightage: {
        enabled: Boolean(examData.caWeightage?.enabled),
        dailyClassroomPct: Number(examData.caWeightage?.dailyClassroomPct) || 10,
        attendancePct: Number(examData.caWeightage?.attendancePct) || 10,
        examPct: Number(examData.caWeightage?.examPct) || 80,
      },

      // Multi-Level Ranking Configuration
      rankingConfig: {
        scope: examData.rankingConfig?.scope || 'CLASS_AND_SECTION',
        failSubjectRule: examData.rankingConfig?.failSubjectRule || 'EXCLUDE_FROM_MERIT',
      },

      // Multi-stage Lifecycle
      status: examData.status || 'DRAFT',
      isLocked: examData.status === 'LOCKED',
      reviewWindowClosesAt: examData.reviewWindowClosesAt || '',

      // Spread all extra properties (shifts, scheduleDays, timings, breakdown, etc.)
      ...examData,

      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newExam, ...list];
    examStore.saveExams(safeTenant, updated);
    return newExam;
  },

  updateExam: (tenantId = 'default', examId, examData) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExams(safeTenant);
    let updatedRecord = null;
    const updated = list.map((e) => {
      if (String(e.id) === String(examId)) {
        updatedRecord = {
          ...e,
          ...examData,
          departmentId: examData.departmentId !== undefined ? examData.departmentId : (e.departmentId || 'ALL'),
          departmentName: examData.departmentName !== undefined ? examData.departmentName : (e.departmentName || 'All Departments'),
          targetClassIds: Array.isArray(examData.targetClassIds)
            ? examData.targetClassIds.map(String)
            : (e.targetClassIds ? e.targetClassIds.map(String) : []),
          updatedAt: new Date().toISOString(),
        };
        return updatedRecord;
      }
      return e;
    });
    examStore.saveExams(safeTenant, updated);
    return updatedRecord;
  },

  updateExamStatus: (tenantId = 'default', examId, newStatus) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExams(safeTenant);
    const updated = list.map((e) => {
      if (String(e.id) === String(examId)) {
        const isLocked = newStatus === 'LOCKED' || newStatus === 'CERTIFIED';
        return {
          ...e,
          status: newStatus,
          isLocked,
          publishDate: newStatus.includes('PUBLISHED')
            ? e.publishDate || new Date().toISOString().slice(0, 10)
            : e.publishDate,
          updatedAt: new Date().toISOString(),
        };
      }
      return e;
    });
    examStore.saveExams(safeTenant, updated);
  },

  updateExamLifecycle: (tenantId = 'default', examId, lifecyclePayload = {}) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExams(safeTenant);
    let updatedRecord = null;
    const updated = list.map((e) => {
      if (String(e.id) === String(examId)) {
        const nextStatus = lifecyclePayload.status || e.status || 'DRAFT';
        const nextDates = lifecyclePayload.lifecycleDates || e.lifecycleDates || {};
        const nextAuto =
          lifecyclePayload.autoLifecycleEnabled !== undefined
            ? Boolean(lifecyclePayload.autoLifecycleEnabled)
            : e.autoLifecycleEnabled !== false;
        const nextPublishDate =
          lifecyclePayload.publishDate !== undefined
            ? lifecyclePayload.publishDate
            : nextDates.PUBLISHED || nextDates.FINAL_PUBLISHED || e.publishDate || null;
        const isLocked = nextStatus === 'LOCKED' || nextStatus === 'CERTIFIED';

        updatedRecord = {
          ...e,
          status: nextStatus,
          isLocked,
          lifecycleDates: nextDates,
          autoLifecycleEnabled: nextAuto,
          publishDate: nextPublishDate,
          updatedAt: new Date().toISOString(),
        };
        return updatedRecord;
      }
      return e;
    });
    examStore.saveExams(safeTenant, updated);
    return updatedRecord;
  },

  duplicateExam: (tenantId = 'default', sourceExam) => {
    if (!sourceExam) return null;
    const safeTenant = getSafeTenantId(tenantId);
    const copyName =
      typeof sourceExam.name === 'string'
        ? `${sourceExam.name} (Copy)`
        : {
            ...sourceExam.name,
            en: `${sourceExam.name?.en || 'Examination'} (Copy)`,
          };
    const baseCode = String(sourceExam.code || 'EXAM').replace(/_COPY(_\d+)?$/i, '');
    const copyData = {
      ...sourceExam,
      id: undefined,
      name: copyName,
      code: `${baseCode}_COPY`,
      status: 'DRAFT',
      isLocked: false,
      publishDate: null,
      lifecycleDates: {},
      autoLifecycleEnabled: true,
    };
    delete copyData.id;
    delete copyData.createdAt;
    delete copyData.updatedAt;
    return examStore.addExam(safeTenant, copyData);
  },

  deleteExam: (tenantId = 'default', examId) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExams(safeTenant);
    const updated = list.filter((e) => String(e.id) !== String(examId));
    examStore.saveExams(safeTenant, updated);

    // Also remove associated exam subjects and marks
    examStore.deleteExamSubjectsByExamId(safeTenant, examId);
    examStore.deleteExamMarksByExamId(safeTenant, examId);
  },

  // ── 3. EXAM SUBJECTS & SCHEDULES ────────────────────────────────────────────
  getExamSubjects: (tenantId = 'default', examId = null) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_subjects_${safeTenant}`;
    const legacyKey = 'spr_exam_subjects_default';
    let stored = readJSON(key, null);
    if (stored === null && safeTenant !== 'default') {
      stored = readJSON(legacyKey, null);
    }
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      writeJSON(key, DEFAULT_EXAM_SUBJECTS);
      stored = DEFAULT_EXAM_SUBJECTS;
    } else {
      const existingIds = new Set(stored.map((s) => String(s.id)));
      const missingDefaults = DEFAULT_EXAM_SUBJECTS.filter((s) => !existingIds.has(String(s.id)));
      if (missingDefaults.length > 0) {
        stored = [...stored, ...missingDefaults];
        writeJSON(key, stored);
      }
    }
    if (examId) {
      return stored.filter((s) => String(s.examId) === String(examId));
    }
    return stored;
  },

  saveExamSubjects: (tenantId = 'default', subjects = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_subjects_${safeTenant}`;
    const safe = Array.isArray(subjects) ? subjects : [];
    writeJSON(key, safe);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_exam_subjects_updated', { detail: safe }));
    }
    return safe;
  },

  bulkUpsertExamSubjects: (tenantId = 'default', examId, examSubjectsList = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExamSubjects(safeTenant);
    const otherExamSubjects = list.filter((s) => String(s.examId) !== String(examId));
    const normalized = (Array.isArray(examSubjectsList) ? examSubjectsList : []).map((s, idx) => ({
      id: String(s.id || `exam_sub_${Date.now()}_${idx}`),
      examId: String(examId),
      departmentId: String(s.departmentId || 'ALL'),
      departmentName: s.departmentName || '',
      classId: String(s.classId || ''),
      className: s.className || '',
      sectionId: String(s.sectionId || 'ALL'),
      sectionName: s.sectionName || 'All Sections',
      subjectName: (s.subjectName || '').trim() || (s.className ? `${s.className} Subject` : 'Exam Subject'),
      subjectCode: s.subjectCode || '',
      evaluationType: s.evaluationType || 'COMPOSITE',
      roomNo: s.roomNo || '',
      curriculumBookId: s.curriculumBookId ? String(s.curriculumBookId) : null,
      curriculumBookName: s.curriculumBookName || '',
      invigilatorId: s.invigilatorId ? String(s.invigilatorId) : (s.teacherId ? String(s.teacherId) : ''),
      invigilatorName: (s.invigilatorName || s.teacherName || '').trim(),
      examinerId: s.examinerId ? String(s.examinerId) : (s.evaluatorId ? String(s.evaluatorId) : ''),
      examinerName: (s.examinerName || s.evaluatorName || '').trim(),
      evaluatorId: s.examinerId ? String(s.examinerId) : (s.evaluatorId ? String(s.evaluatorId) : ''),
      evaluatorName: (s.examinerName || s.evaluatorName || '').trim(),
      teacherId: s.invigilatorId ? String(s.invigilatorId) : (s.teacherId ? String(s.teacherId) : ''),
      teacherName: (s.invigilatorName || s.teacherName || '').trim(),
      notes: s.notes || '',
      examDate: s.examDate || '',
      shiftId: s.shiftId || 'shift_1',
      shiftName: s.shiftName || 'Shift 1 (Morning)',
      startTime: s.startTime || '09:00 AM',
      endTime: s.endTime || '11:00 AM',
      fullMarks: Number(s.fullMarks) || 100,
      passMarks: Number(s.passMarks) || 33,
      breakdownEnabled: Boolean(s.breakdownEnabled),
      components: Array.isArray(s.components) && s.components.length > 0
        ? s.components
        : [{ id: 'comp_1', name: 'Written Exam', maxMarks: Number(s.fullMarks) || 100 }],
      previousExamsEnabled: Boolean(s.previousExamsEnabled),
      previousExams: Array.isArray(s.previousExams) ? s.previousExams : [],
      createdAt: s.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const combined = [...otherExamSubjects, ...normalized];
    examStore.saveExamSubjects(safeTenant, combined);
    return normalized;
  },

  addExamSubject: (tenantId = 'default', subjectData) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExamSubjects(safeTenant);
    const newSubject = {
      id: subjectData.id || `exam_sub_${Date.now()}`,
      examId: String(subjectData.examId),
      departmentId: subjectData.departmentId || 'ALL',
      departmentName: subjectData.departmentName || '',
      classId: String(subjectData.classId || ''),
      className: subjectData.className || '',
      sectionId: subjectData.sectionId || 'ALL',
      sectionName: subjectData.sectionName || 'All Sections',
      subjectName: (subjectData.subjectName || '').trim() || 'Exam Subject',
      subjectCode: subjectData.subjectCode || '',
      evaluationType: subjectData.evaluationType || 'COMPOSITE',
      roomNo: subjectData.roomNo || '',
      curriculumBookId: subjectData.curriculumBookId || null,
      curriculumBookName: subjectData.curriculumBookName || '',
      invigilatorId: subjectData.invigilatorId ? String(subjectData.invigilatorId) : (subjectData.teacherId ? String(subjectData.teacherId) : ''),
      invigilatorName: (subjectData.invigilatorName || subjectData.teacherName || '').trim(),
      examinerId: subjectData.examinerId ? String(subjectData.examinerId) : (subjectData.evaluatorId ? String(subjectData.evaluatorId) : ''),
      examinerName: (subjectData.examinerName || subjectData.evaluatorName || '').trim(),
      evaluatorId: subjectData.examinerId ? String(subjectData.examinerId) : (subjectData.evaluatorId ? String(subjectData.evaluatorId) : ''),
      evaluatorName: (subjectData.examinerName || subjectData.evaluatorName || '').trim(),
      teacherId: subjectData.invigilatorId ? String(subjectData.invigilatorId) : (subjectData.teacherId ? String(subjectData.teacherId) : ''),
      teacherName: (subjectData.invigilatorName || subjectData.teacherName || '').trim(),
      notes: subjectData.notes || '',
      examDate: subjectData.examDate || '',
      shiftId: subjectData.shiftId || 'shift_1',
      shiftName: subjectData.shiftName || 'Shift 1',
      startTime: subjectData.startTime || '09:00 AM',
      endTime: subjectData.endTime || '11:00 AM',
      fullMarks: Number(subjectData.fullMarks) || 100,
      passMarks: Number(subjectData.passMarks) || 33,
      breakdownEnabled: Boolean(subjectData.breakdownEnabled),
      components: Array.isArray(subjectData.components) && subjectData.components.length > 0
        ? subjectData.components
        : [{ id: 'comp_1', name: 'Written Exam', maxMarks: Number(subjectData.fullMarks) || 100 }],
      previousExamsEnabled: Boolean(subjectData.previousExamsEnabled),
      previousExams: Array.isArray(subjectData.previousExams) ? subjectData.previousExams : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newSubject, ...list];
    examStore.saveExamSubjects(safeTenant, updated);
    return newSubject;
  },

  updateExamSubject: (tenantId = 'default', subjectId, subjectData) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExamSubjects(safeTenant);
    const updated = list.map((s) => {
      if (String(s.id) === String(subjectId)) {
        return {
          ...s,
          ...subjectData,
          updatedAt: new Date().toISOString(),
        };
      }
      return s;
    });
    examStore.saveExamSubjects(safeTenant, updated);
  },

  deleteExamSubject: (tenantId = 'default', subjectId) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExamSubjects(safeTenant);
    const updated = list.filter((s) => String(s.id) !== String(subjectId));
    examStore.saveExamSubjects(safeTenant, updated);
  },

  deleteExamSubjectsByExamId: (tenantId = 'default', examId) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExamSubjects(safeTenant);
    const updated = list.filter((s) => String(s.examId) !== String(examId));
    examStore.saveExamSubjects(safeTenant, updated);
  },

  // ── 4. EXAM MARKS ENTRY & SUBMISSION LIFECYCLE ──────────────────────────────
  getExamMarks: (tenantId = 'default', examId = null, examSubjectId = null) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_marks_${safeTenant}`;
    const stored = readJSON(key, []);
    let filtered = stored;
    if (examId) {
      filtered = filtered.filter((m) => String(m.examId) === String(examId));
    }
    if (examSubjectId) {
      filtered = filtered.filter((m) => String(m.examSubjectId) === String(examSubjectId));
    }
    return filtered;
  },

  saveExamMarks: (tenantId = 'default', marksList = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_marks_${safeTenant}`;
    const safe = Array.isArray(marksList) ? marksList : [];
    writeJSON(key, safe);
    return safe;
  },

  saveBatchMarks: (tenantId = 'default', { examId, examSubjectId, marksEntries, status = 'DRAFT' }) => {
    const safeTenant = getSafeTenantId(tenantId);
    const allMarks = examStore.getExamMarks(safeTenant);
    const otherMarks = allMarks.filter(
      (m) => !(String(m.examId) === String(examId) && String(m.examSubjectId) === String(examSubjectId))
    );

    const now = new Date().toISOString();
    const formattedEntries = marksEntries.map((entry) => {
      const compValues = entry.componentMarks ? Object.values(entry.componentMarks) : [];
      const hasExplicitComp = compValues.some((v) => v !== '' && v !== null && v !== undefined);
      const hasObtainedMarks = entry.obtainedMarks !== '' && entry.obtainedMarks !== null && entry.obtainedMarks !== undefined;
      const isAbsent = Boolean(entry.isAbsent);
      const hasEntry = hasExplicitComp || (compValues.length === 0 && hasObtainedMarks);

      return {
        id: entry.id || `mark_${examId}_${examSubjectId}_${entry.studentId}`,
        examId: String(examId),
        examSubjectId: String(examSubjectId),
        studentId: String(entry.studentId),
        studentName: entry.studentName || '',
        studentRoll: entry.studentRoll || '',
        classId: entry.classId || '',
        sectionId: entry.sectionId || '',
        componentMarks: entry.componentMarks || {},
        obtainedMarks: hasEntry ? (Number(entry.obtainedMarks) || 0) : (isAbsent ? 0 : null),
        fullMarks: Number(entry.fullMarks) || 100,
        passMarks: Number(entry.passMarks) || 33,
        isAbsent,
        teacherRemarks: entry.teacherRemarks || '',
        status: (hasEntry || isAbsent) ? status : 'NOT_ENTERED',
        updatedAt: now,
      };
    });

    const updated = [...otherMarks, ...formattedEntries];
    examStore.saveExamMarks(safeTenant, updated);
    return formattedEntries;
  },

  deleteExamMarksByExamId: (tenantId = 'default', examId) => {
    const safeTenant = getSafeTenantId(tenantId);
    const list = examStore.getExamMarks(safeTenant);
    const updated = list.filter((m) => String(m.examId) !== String(examId));
    examStore.saveExamMarks(safeTenant, updated);
  },

  // ── 5. STUDENT MARK REVIEW / RECHECK REQUESTS ───────────────────────────────
  getExamReviews: (tenantId = 'default', examId = null) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_reviews_${safeTenant}`;
    const stored = readJSON(key, []);
    if (examId) {
      return stored.filter((r) => String(r.examId) === String(examId));
    }
    return stored;
  },

  submitReviewRequest: (tenantId = 'default', reviewData) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_reviews_${safeTenant}`;
    const list = readJSON(key, []);
    const newReview = {
      id: reviewData.id || `rev_${Date.now()}`,
      examId: String(reviewData.examId),
      examSubjectId: String(reviewData.examSubjectId),
      studentId: String(reviewData.studentId),
      studentName: reviewData.studentName || '',
      subjectName: reviewData.subjectName || '',
      currentMarks: Number(reviewData.currentMarks) || 0,
      requestedMarks: reviewData.requestedMarks !== undefined ? Number(reviewData.requestedMarks) : null,
      studentReason: reviewData.studentReason || '',
      status: 'PENDING',
      reviewerRemarks: '',
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    };
    const updated = [newReview, ...list];
    writeJSON(key, updated);
    return newReview;
  },

  resolveReviewRequest: (tenantId = 'default', reviewId, { status, updatedMarks, reviewerRemarks }) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_reviews_${safeTenant}`;
    const list = readJSON(key, []);
    const target = list.find((r) => String(r.id) === String(reviewId));
    if (!target) return null;

    const updated = list.map((r) => {
      if (String(r.id) === String(reviewId)) {
        return {
          ...r,
          status,
          updatedMarks: status === 'APPROVED' ? Number(updatedMarks) : r.currentMarks,
          reviewerRemarks: reviewerRemarks || '',
          resolvedAt: new Date().toISOString(),
        };
      }
      return r;
    });
    writeJSON(key, updated);

    // If approved, update the actual mark entry
    if (status === 'APPROVED' && updatedMarks !== undefined) {
      const allMarks = examStore.getExamMarks(safeTenant);
      const updatedMarksList = allMarks.map((m) => {
        if (String(m.examId) === String(target.examId) &&
            String(m.examSubjectId) === String(target.examSubjectId) &&
            String(m.studentId) === String(target.studentId)) {
          return {
            ...m,
            obtainedMarks: Number(updatedMarks),
            updatedAt: new Date().toISOString(),
          };
        }
        return m;
      });
      examStore.saveExamMarks(safeTenant, updatedMarksList);
    }
  },

  // ── 6. CALCULATION & RANKING ALGORITHM ──────────────────────────────────────
  evaluateGrade: (percentage, gradingRules = []) => {
    if (!gradingRules || gradingRules.length === 0) {
      return { grade: 'N/A', title: 'N/A', gradePoint: 0, division: 'N/A', isPass: false, color: 'secondary' };
    }
    const score = Number(percentage) || 0;
    const matched = gradingRules.find((r) => score >= Number(r.minMark) && score <= Number(r.maxMark));
    if (matched) return matched;
    
    // Fallback to lowest rule
    return gradingRules[gradingRules.length - 1] || {
      grade: 'F', title: 'Fail', gradePoint: 0, division: 'Failed', isPass: false, color: 'rose'
    };
  },

  calculateTabulationMatrix: (tenantId = 'default', { examId, departmentId = 'ALL', classId = '', sectionId = 'ALL', students = [] }) => {
    const safeTenant = getSafeTenantId(tenantId);
    const exam = examStore.getExamById(safeTenant, examId);
    if (!exam) return { studentsData: [], subjects: [], gradingSystem: null };

    const gradingSystems = examStore.getGradingSystems(safeTenant);
    const gradingSystem = gradingSystems.find((g) => g.id === exam.gradingSystemId) || gradingSystems[0] || DEFAULT_GRADING_SYSTEMS[0];
    const rules = gradingSystem.rules || [];

    // Filter subjects for department, class & section
    let subjects = examStore.getExamSubjects(safeTenant, examId);
    if (departmentId && departmentId !== 'ALL') {
      subjects = subjects.filter((s) => s.departmentId === 'ALL' || String(s.departmentId) === String(departmentId));
    }
    if (classId && classId !== 'ALL' && classId !== '') {
      subjects = subjects.filter((s) => String(s.classId) === String(classId));
    }
    if (sectionId && sectionId !== 'ALL') {
      subjects = subjects.filter((s) => s.sectionId === 'ALL' || String(s.sectionId) === String(sectionId));
    }

    // Filter students for department, class & section
    let targetStudents = students;
    if (classId && classId !== 'ALL' && classId !== '') {
      targetStudents = targetStudents.filter((st) => {
        const stClassId = typeof st.class_id === 'object' ? st.class_id?.id : (st.class_id || st.student_class || st.classId);
        return String(stClassId) === String(classId);
      });
    } else if (departmentId && departmentId !== 'ALL') {
      const allowedClassIds = new Set(subjects.map((s) => String(s.classId)));
      targetStudents = targetStudents.filter((st) => {
        const stClassId = typeof st.class_id === 'object' ? st.class_id?.id : (st.class_id || st.student_class || st.classId);
        const stDeptId = typeof st.department_id === 'object' ? st.department_id?.id : (st.department_id || st.department || st.deptId);
        return (stDeptId && String(stDeptId) === String(departmentId)) || (stClassId && allowedClassIds.has(String(stClassId)));
      });
    }
    if (sectionId && sectionId !== 'ALL') {
      targetStudents = targetStudents.filter((st) => {
        const stSecId = typeof st.section === 'object' ? st.section?.id : (st.section || st.section_id || st.sectionId);
        return String(stSecId) === String(sectionId);
      });
    }

    // Load marks
    const allMarks = examStore.getExamMarks(safeTenant, examId);
    const marksByStudentAndSub = new Map();
    allMarks.forEach((m) => {
      marksByStudentAndSub.set(`${m.studentId}_${m.examSubjectId}`, m);
    });

    const studentsData = targetStudents.map((st) => {
      const stId = String(st.id);
      let totalObtained = 0;
      let totalFull = 0;
      let totalPoints = 0;
      let hasFailedSubject = false;
      let evaluatedSubjectCount = 0;
      let hasAnyMarks = false;

      const subjectMarks = subjects.map((sub) => {
        const markEntry = marksByStudentAndSub.get(`${stId}_${sub.id}`);
        const compValues = markEntry?.componentMarks ? Object.values(markEntry.componentMarks) : [];
        const hasExplicitComp = compValues.some((v) => v !== '' && v !== null && v !== undefined);
        const hasRawObtained = markEntry && markEntry.obtainedMarks !== null && markEntry.obtainedMarks !== undefined && markEntry.obtainedMarks !== '';
        const isAbsent = Boolean(markEntry?.isAbsent);
        const hasEntry = Boolean(
          markEntry &&
          markEntry.status !== 'NOT_ENTERED' &&
          (hasExplicitComp || (compValues.length === 0 && hasRawObtained))
        );

        if (hasEntry || isAbsent) {
          hasAnyMarks = true;
        }

        const obtained = (hasEntry && !isAbsent) ? (Number(markEntry.obtainedMarks) || 0) : null;
        const full = Number(sub.fullMarks) || 100;
        const pass = Number(sub.passMarks) || 33;
        const isPassed = !isAbsent && obtained !== null && obtained >= pass;

        if ((hasEntry || isAbsent) && !isPassed) {
          hasFailedSubject = true;
        }

        const subPercentage = full > 0 && obtained !== null ? (obtained / full) * 100 : null;
        const gradeEval = subPercentage !== null ? examStore.evaluateGrade(subPercentage, rules) : null;

        if (hasEntry && !isAbsent) {
          totalObtained += obtained;
          totalFull += full;
          totalPoints += gradeEval?.gradePoint || 0;
          evaluatedSubjectCount += 1;
        } else if (isAbsent) {
          totalFull += full;
          evaluatedSubjectCount += 1;
        }

        return {
          subjectId: sub.id,
          subjectName: sub.subjectName,
          obtained: (hasEntry && !isAbsent) ? obtained : (isAbsent ? 0 : null),
          hasEntry,
          full,
          pass,
          isAbsent,
          isPassed,
          percentage: subPercentage !== null ? Math.round(subPercentage * 10) / 10 : null,
          grade: gradeEval?.grade || '-',
          gradePoint: gradeEval?.gradePoint ?? null,
          division: gradeEval?.division || '-',
          color: gradeEval?.color || 'slate',
          status: markEntry?.status || (hasEntry || isAbsent ? 'ENTERED' : 'NOT_ENTERED'),
        };
      });

      const overallPercentage = totalFull > 0 && hasAnyMarks ? Math.round((totalObtained / totalFull) * 1000) / 10 : null;
      const overallGpa = evaluatedSubjectCount > 0 && hasAnyMarks ? Math.round((totalPoints / evaluatedSubjectCount) * 100) / 100 : null;
      const overallGrade = overallPercentage !== null ? examStore.evaluateGrade(overallPercentage, rules) : null;

      const failingRule = rules.find((r) => r.isPass === false || Number(r.gradePoint) === 0) || rules[rules.length - 1] || {
        grade: 'F', title: 'Fail', gradePoint: 0, division: 'Failed', isPass: false, color: 'rose'
      };

      const isOverallPass = hasAnyMarks
        ? (exam.rankingConfig?.failSubjectRule === 'EXCLUDE_FROM_MERIT'
            ? !hasFailedSubject && Boolean(overallGrade?.isPass)
            : Boolean(overallGrade?.isPass))
        : null;

      return {
        studentId: stId,
        studentName: st.name_en || st.name || 'Student',
        rollNumber: st.roll_number || st.roll || st.uniq_id || '-',
        studentClass: st.student_class_name || '',
        studentSection: st.section_name || '',
        sectionId: typeof st.section === 'object' ? st.section?.id : (st.section || st.section_id || ''),
        subjectMarks,
        hasAnyMarks,
        totalObtained: hasAnyMarks ? totalObtained : null,
        totalFull,
        overallPercentage,
        overallGpa,
        grade: hasAnyMarks ? (hasFailedSubject && exam.rankingConfig?.failSubjectRule === 'EXCLUDE_FROM_MERIT' ? failingRule.grade : overallGrade?.grade || '-') : '-',
        gradeTitle: hasAnyMarks ? (hasFailedSubject && exam.rankingConfig?.failSubjectRule === 'EXCLUDE_FROM_MERIT' ? failingRule.title : overallGrade?.title || '-') : '-',
        division: hasAnyMarks ? (hasFailedSubject && exam.rankingConfig?.failSubjectRule === 'EXCLUDE_FROM_MERIT' ? failingRule.division : overallGrade?.division || '-') : '-',
        isOverallPass,
        hasFailedSubject,
        color: !hasAnyMarks ? 'slate' : (!isOverallPass ? (failingRule.color || 'rose') : overallGrade?.color),
      };
    });

    // Sort for Class Ranking (Only rank students with actual marks)
    const studentsWithMarks = studentsData.filter((s) => s.hasAnyMarks);
    const studentsWithoutMarks = studentsData.filter((s) => !s.hasAnyMarks);

    studentsWithMarks.sort((a, b) => {
      if (exam.rankingConfig?.failSubjectRule === 'EXCLUDE_FROM_MERIT') {
        if (a.isOverallPass && !b.isOverallPass) return -1;
        if (!a.isOverallPass && b.isOverallPass) return 1;
      }
      if ((b.totalObtained ?? 0) !== (a.totalObtained ?? 0)) {
        return (b.totalObtained ?? 0) - (a.totalObtained ?? 0);
      }
      return (b.overallGpa ?? 0) - (a.overallGpa ?? 0);
    });

    // Assign Class Rank
    studentsWithMarks.forEach((st, idx) => {
      st.classRank = st.isOverallPass ? idx + 1 : '-';
    });
    studentsWithoutMarks.forEach((st) => {
      st.classRank = '-';
    });

    // Assign Section Rank
    const sectionGroups = new Map();
    studentsWithMarks.forEach((st) => {
      const sec = st.sectionId || 'DEFAULT';
      if (!sectionGroups.has(sec)) sectionGroups.set(sec, []);
      sectionGroups.get(sec).push(st);
    });

    sectionGroups.forEach((group) => {
      let currentSecRank = 1;
      group.forEach((st) => {
        st.sectionRank = st.isOverallPass ? currentSecRank++ : '-';
      });
    });

    studentsWithoutMarks.forEach((st) => {
      st.sectionRank = '-';
    });

    return {
      exam,
      subjects,
      studentsData,
      gradingSystem,
      totalStudents: studentsData.length,
      passedCount: studentsData.filter((s) => s.isOverallPass).length,
      failedCount: studentsData.filter((s) => !s.isOverallPass).length,
      passPercentage: studentsData.length > 0
        ? Math.round((studentsData.filter((s) => s.isOverallPass).length / studentsData.length) * 100)
        : 0,
    };
  },

  // ── 7. ROOM-BASED INVIGILATION ASSIGNMENTS & RESERVE POOL ───────────────────
  getInvigilationAssignments: (tenantId = 'default', examId = '') => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_invigilation_${safeTenant}`;
    const all = readJSON(key, []);
    const list = Array.isArray(all) ? all : [];
    if (!examId) return list;
    return list.filter((item) => String(item.examId) === String(examId));
  },

  saveInvigilationAssignments: (tenantId = 'default', examId = '', assignments = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_invigilation_${safeTenant}`;
    const existing = readJSON(key, []);
    const otherExams = Array.isArray(existing)
      ? existing.filter((item) => String(item.examId) !== String(examId))
      : [];
    const normalized = (Array.isArray(assignments) ? assignments : []).map((item) => ({
      ...item,
      examId: String(examId),
      id: item.id || `INV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      updatedAt: item.updatedAt || new Date().toISOString(),
    }));
    writeJSON(key, [...otherExams, ...normalized]);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_exam_invigilation_updated', { detail: { examId } }));
    }
    return normalized;
  },

  getReservePool: (tenantId = 'default', examId = '') => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_reserve_pool_${safeTenant}`;
    const map = readJSON(key, {});
    return Array.isArray(map?.[examId]) ? map[examId] : [];
  },

  saveReservePool: (tenantId = 'default', examId = '', pool = []) => {
    const safeTenant = getSafeTenantId(tenantId);
    const key = `spr_exam_reserve_pool_${safeTenant}`;
    const map = readJSON(key, {});
    const safeMap = map && typeof map === 'object' ? { ...map } : {};
    safeMap[examId] = Array.isArray(pool) ? pool : [];
    writeJSON(key, safeMap);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spr_exam_invigilation_updated', { detail: { examId } }));
    }
    return safeMap[examId];
  },
};
