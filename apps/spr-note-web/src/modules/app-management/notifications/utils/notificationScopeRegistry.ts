import {
  KEY_CATEGORY_METADATA,
  createDynamicKeyItem,
  type KeyCategory,
  type KeyTaxonomyItem,
  type DocumentScopeDefinition,
} from '@/components/print/keyLibrary';
import type { EventType } from '@/types/notifications';

export interface NotificationScopeBlueprint
  extends Omit<DocumentScopeDefinition, 'id' | 'recommendedPaperSize' | 'recommendedOrientation'> {
  id: string;
  eventType: EventType;
}

/**
 * Reuses DocLab's KeyTaxonomyItem & DocumentScopeDefinition blueprint system
 * to drive Notification Template Studio, Merge Tag Autocomplete, and One-Click Quick Notify.
 */
export const NOTIFICATION_SCOPE_BLUEPRINTS: NotificationScopeBlueprint[] = [
  {
    id: 'student_absent',
    eventType: 'STUDENT_ABSENT',
    name: 'Student Absence Notice',
    category: 'Academic',
    description: 'Guardian alert when a student is marked absent during class or residential roll call.',
    iconName: 'ChecklistIcon',
    requiredKeys: ['student_name', 'class_name', 'date', 'institution_name'],
    recommendedKeys: ['roll_number', 'section_name', 'guardian_name', 'action_url'],
    defaultKeys: ['student_name', 'roll_number', 'class_name', 'section_name', 'guardian_name', 'date', 'institution_name', 'action_url'],
  },
  {
    id: 'student_late',
    eventType: 'STUDENT_LATE',
    name: 'Student Late Arrival Notice',
    category: 'Academic',
    description: 'Immediate alert when a student checks in past the institutional late grace threshold.',
    iconName: 'ClockIcon',
    requiredKeys: ['student_name', 'date', 'time', 'institution_name'],
    recommendedKeys: ['roll_number', 'class_name', 'section_name', 'late_minutes', 'guardian_name'],
    defaultKeys: ['student_name', 'roll_number', 'class_name', 'section_name', 'date', 'time', 'late_minutes', 'guardian_name', 'institution_name'],
  },
  {
    id: 'residential_checkpoint',
    eventType: 'RESIDENTIAL_CHECKPOINT_ALERT',
    name: 'Residential Checkpoint Notice',
    category: 'Academic',
    description: 'Dormitory / prayer checkpoint roll-call summary and absence alert.',
    iconName: 'TimerIcon',
    requiredKeys: ['student_name', 'checkpoint_name', 'status', 'date', 'institution_name'],
    recommendedKeys: ['class_name', 'section_name', 'time', 'guardian_name'],
    defaultKeys: ['student_name', 'class_name', 'section_name', 'checkpoint_name', 'status', 'date', 'time', 'guardian_name', 'institution_name'],
  },
  {
    id: 'hifz_daily_report',
    eventType: 'DAILY_REPORT_SAVED',
    name: 'Daily Recitation & Hifz Progress',
    category: 'Academic',
    description: 'Shares Sabaq, Amukhta/Daor pages recited, mistakes, stuck points, and evaluator remarks.',
    iconName: 'BookOpenIcon',
    requiredKeys: ['student_name', 'date', 'status', 'institution_name'],
    recommendedKeys: ['session_name', 'total_page', 'total_mistake', 'total_stuck', 'score', 'remarks', 'guardian_name', 'teacher_name'],
    defaultKeys: ['student_name', 'guardian_name', 'date', 'session_name', 'status', 'total_page', 'total_mistake', 'total_stuck', 'score', 'remarks', 'teacher_name', 'institution_name'],
  },
  {
    id: 'fee_voucher',
    eventType: 'FEE_INVOICE_DUE',
    name: 'Fee Invoice & Payment Notice',
    category: 'Financial',
    description: 'Fee due reminders and confirmed payment receipt dispatches to guardians.',
    iconName: 'FileIcon',
    requiredKeys: ['student_name', 'institution_name'],
    recommendedKeys: ['voucher_no', 'fee_amount', 'paid_amount', 'due_amount', 'due_date', 'guardian_name', 'class_name', 'date'],
    defaultKeys: ['student_name', 'class_name', 'guardian_name', 'voucher_no', 'fee_amount', 'paid_amount', 'due_amount', 'due_date', 'date', 'institution_name'],
  },
  {
    id: 'exam_result',
    eventType: 'EXAM_RESULT_PUBLISHED',
    name: 'Examination Result Notice',
    category: 'Examination',
    description: 'Shares published exam GPA, letter grade, obtained marks, and merit position.',
    iconName: 'AcademicCapIcon',
    requiredKeys: ['student_name', 'exam_name', 'obtained_marks', 'total_marks', 'institution_name'],
    recommendedKeys: ['roll_number', 'class_name', 'gpa', 'grade', 'merit_position', 'guardian_name'],
    defaultKeys: ['student_name', 'roll_number', 'class_name', 'guardian_name', 'exam_name', 'obtained_marks', 'total_marks', 'gpa', 'grade', 'merit_position', 'institution_name'],
  },
  {
    id: 'new_admission',
    eventType: 'NEW_ADMISSION',
    name: 'Admission Confirmation Notice',
    category: 'Academic',
    description: 'Welcome notice containing student ID, assigned class/section, and guardian welcome.',
    iconName: 'CheckCircleIcon',
    requiredKeys: ['student_name', 'student_id', 'class_name', 'institution_name'],
    recommendedKeys: ['section_name', 'roll_number', 'guardian_name', 'date'],
    defaultKeys: ['student_name', 'student_id', 'roll_number', 'class_name', 'section_name', 'guardian_name', 'date', 'institution_name'],
  },
  {
    id: 'gate_bunk',
    eventType: 'GATE_BUNK_ALERT',
    name: 'Gate Biometric Discrepancy Alert',
    category: 'Academic',
    description: 'Security notification triggered on unauthorized gate entry/exit scan.',
    iconName: 'ShieldCheckIcon',
    requiredKeys: ['student_name', 'time', 'date', 'institution_name'],
    recommendedKeys: ['class_name', 'direction', 'device_name', 'guardian_name'],
    defaultKeys: ['student_name', 'class_name', 'direction', 'device_name', 'time', 'date', 'guardian_name', 'institution_name'],
  },
  {
    id: 'staff_leave',
    eventType: 'STAFF_LEAVE_ACTION',
    name: 'Staff Leave Decision Notice',
    category: 'Staff',
    description: 'Approval or rejection notification sent to teaching or support staff.',
    iconName: 'TeacherIcon',
    requiredKeys: ['staff_name', 'leave_type', 'leave_status', 'institution_name'],
    recommendedKeys: ['start_date', 'end_date', 'designation', 'employee_id'],
    defaultKeys: ['staff_name', 'designation', 'leave_type', 'start_date', 'end_date', 'leave_status', 'institution_name'],
  },
  {
    id: 'general_broadcast',
    eventType: 'GENERAL_BROADCAST',
    name: 'General Institutional Announcement',
    category: 'General',
    description: 'Mass communication notice across classes, departments, parents, or staff.',
    iconName: 'RadioTowerIcon',
    requiredKeys: ['institution_name', 'message'],
    recommendedKeys: ['student_name', 'guardian_name', 'class_name', 'section_name', 'staff_name', 'date', 'sender_name', 'action_url'],
    defaultKeys: ['institution_name', 'student_name', 'guardian_name', 'class_name', 'section_name', 'staff_name', 'date', 'message', 'sender_name', 'action_url'],
  },
];

export const KEY_TO_CATEGORY_MAP: Record<string, KeyCategory> = {
  student_name: 'student',
  student_name_bn: 'student',
  student_id: 'student',
  roll_number: 'student',
  blood_group: 'student',
  class_name: 'academic',
  section_name: 'academic',
  department_name: 'academic',
  guardian_name: 'guardian',
  father_name: 'guardian',
  guardian_phone: 'guardian',
  guardian_email: 'guardian',
  session_name: 'hifz',
  total_page: 'hifz',
  total_mistake: 'hifz',
  total_stuck: 'hifz',
  score: 'hifz',
  remarks: 'hifz',
  voucher_no: 'finance',
  fee_amount: 'finance',
  paid_amount: 'finance',
  due_amount: 'finance',
  due_date: 'finance',
  exam_name: 'exam',
  obtained_marks: 'exam',
  total_marks: 'exam',
  gpa: 'exam',
  grade: 'exam',
  merit_position: 'exam',
  staff_name: 'staff',
  teacher_name: 'staff',
  designation: 'staff',
  employee_id: 'staff',
  leave_type: 'staff',
  start_date: 'staff',
  end_date: 'staff',
  leave_status: 'staff',
  institution_name: 'institution',
  institution_phone: 'institution',
  institution_address: 'institution',
  date: 'system',
  time: 'system',
  late_minutes: 'system',
  checkpoint_name: 'system',
  status: 'system',
  direction: 'system',
  device_name: 'system',
  action_url: 'system',
  sender_name: 'system',
  message: 'general',
};

export const SAMPLE_PREVIEW_CONTEXT: Record<string, string> = {
  student_name: 'Zayed Khan',
  student_id: 'STU-C8894AFA',
  roll_number: '04',
  class_name: 'Hifzul Quran',
  section_name: 'MI Ousseynou',
  department_name: 'Hifzul Quran Department',
  guardian_name: 'Tariqul Islam Khan',
  father_name: 'Tariqul Islam Khan',
  guardian_phone: '+8801711000000',
  institution_name: 'Darus Salam Islamic School (DS)',
  session_name: 'Amukhta',
  total_page: '12',
  total_mistake: '1',
  total_stuck: '2',
  score: '95',
  remarks: 'Excellent memorization pace today.',
  voucher_no: 'INV-2026-0412',
  fee_amount: '1500',
  paid_amount: '1500',
  due_amount: '500',
  due_date: '2026-12-10',
  exam_name: 'Second Term Exam 2026',
  obtained_marks: '890',
  total_marks: '1000',
  gpa: '5.00',
  grade: 'A+',
  merit_position: '1st',
  staff_name: 'Ustaz Abdullah',
  teacher_name: 'Ustaz Abdullah',
  designation: 'Senior Muhaffiz',
  leave_type: 'Casual Leave',
  start_date: '2026-12-03',
  end_date: '2026-12-05',
  leave_status: 'APPROVED',
  checkpoint_name: 'Fajr Roll Call',
  status: 'ABSENT',
  late_minutes: '12',
  direction: 'EXIT',
  device_name: 'Main Gate',
  date: new Date().toISOString().split('T')[0],
  time: '08:15 AM',
  action_url: 'https://portal.taleemos.edu/notice/view',
  sender_name: 'Principal Office',
  message: 'Classes will resume at standard winter schedule starting Sunday.',
};

export function resolveNotificationScopeByEvent(eventType?: string, scopeId?: string): NotificationScopeBlueprint {
  if (scopeId) {
    const byScope = NOTIFICATION_SCOPE_BLUEPRINTS.find((s) => s.id === scopeId);
    if (byScope) return byScope;
  }
  if (eventType) {
    const byEvent = NOTIFICATION_SCOPE_BLUEPRINTS.find((s) => s.eventType === eventType);
    if (byEvent) return byEvent;
  }
  return NOTIFICATION_SCOPE_BLUEPRINTS[NOTIFICATION_SCOPE_BLUEPRINTS.length - 1];
}

export function getKeysForNotificationScope(
  scopeId?: string,
  eventType?: string,
  liveContext: Record<string, any> = SAMPLE_PREVIEW_CONTEXT
): KeyTaxonomyItem[] {
  const scope = resolveNotificationScopeByEvent(eventType, scopeId);
  const allScopeKeys = Array.from(
    new Set([
      ...(scope.requiredKeys || []),
      ...(scope.recommendedKeys || []),
      ...(scope.defaultKeys || []),
      'institution_name',
      'date',
      'time',
    ])
  );

  return allScopeKeys.map((rawKey) => {
    const clean = rawKey.replace(/[{}]/g, '').trim();
    const cat = KEY_TO_CATEGORY_MAP[clean] || 'general';
    const liveVal = liveContext?.[clean] ?? SAMPLE_PREVIEW_CONTEXT[clean] ?? '';
    return createDynamicKeyItem(
      clean,
      clean.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      cat,
      liveVal ? String(liveVal) : '',
      KEY_CATEGORY_METADATA[cat]?.description || 'Dynamic notification variable'
    );
  });
}

export function getAllGroupedNotificationKeys(
  liveContext: Record<string, any> = SAMPLE_PREVIEW_CONTEXT
): Array<{ categoryKey: string; label: string; description: string; items: KeyTaxonomyItem[] }> {
  const groups = new Map<string, KeyTaxonomyItem[]>();

  Object.keys(KEY_TO_CATEGORY_MAP).forEach((rawKey) => {
    const cat = KEY_TO_CATEGORY_MAP[rawKey] || 'general';
    const liveVal = liveContext?.[rawKey] ?? SAMPLE_PREVIEW_CONTEXT[rawKey] ?? '';
    const item = createDynamicKeyItem(
      rawKey,
      rawKey.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      cat,
      liveVal ? String(liveVal) : '',
      KEY_CATEGORY_METADATA[cat]?.description || ''
    );
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat)!.push(item);
  });

  return Array.from(groups.entries()).map(([catKey, items]) => {
    const meta = KEY_CATEGORY_METADATA[catKey] || {
      label: catKey.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      description: `${items.length} variables`,
    };
    return {
      categoryKey: catKey,
      label: meta.label,
      description: meta.description,
      items,
    };
  });
}
