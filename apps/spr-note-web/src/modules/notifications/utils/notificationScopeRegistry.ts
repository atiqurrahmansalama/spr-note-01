import {
  KEY_CATEGORY_METADATA,
  createDynamicKeyItem,
  type KeyCategory,
  type KeyTaxonomyItem,
  type DocumentScopeDefinition,
} from '@/components/print/keyLibrary';
import type { EventType } from '../types';

export interface NotificationScopeBlueprint
  extends Omit<DocumentScopeDefinition, 'id' | 'recommendedPaperSize' | 'recommendedOrientation'> {
  id: string;
  eventType: EventType;
}

/**
 * Live Trigger-Aligned Scope Blueprints for Notification Template Studio,
 * DocLab Merge Tag Autocomplete, and Trigger Rule Matrix.
 */
export const NOTIFICATION_SCOPE_BLUEPRINTS: NotificationScopeBlueprint[] = [
  {
    id: 'new_admission',
    eventType: 'NEW_ADMISSION',
    name: 'Admission Confirmation Notice',
    category: 'Academic',
    description: 'Welcome notice containing student ID, assigned class/section, and guardian confirmation.',
    iconName: 'CheckCircleIcon',
    requiredKeys: ['student_name', 'student_id', 'class_name', 'institution_name'],
    recommendedKeys: ['section_name', 'roll_number', 'department_name', 'guardian_name', 'father_name', 'date'],
    defaultKeys: [
      'student_name',
      'student_id',
      'roll_number',
      'class_name',
      'section_name',
      'department_name',
      'guardian_name',
      'date',
      'institution_name',
    ],
  },
  {
    id: 'hifz_daily_report',
    eventType: 'DAILY_REPORT_SAVED',
    name: 'Daily Progress Report Notice',
    category: 'Academic',
    description: 'Shares Sabaq, Amukhta/Daor pages recited, mistakes, stuck points, and evaluator remarks.',
    iconName: 'BookOpenIcon',
    requiredKeys: ['student_name', 'date', 'status', 'institution_name'],
    recommendedKeys: [
      'session_name',
      'total_page',
      'total_mistake',
      'total_stuck',
      'score',
      'remarks',
      'class_name',
      'section_name',
      'guardian_name',
      'teacher_name',
    ],
    defaultKeys: [
      'student_name',
      'guardian_name',
      'date',
      'session_name',
      'status',
      'total_page',
      'total_mistake',
      'total_stuck',
      'score',
      'remarks',
      'teacher_name',
      'institution_name',
    ],
  },
  {
    id: 'general_broadcast',
    eventType: 'CUSTOM',
    name: 'Custom Notification Template',
    category: 'General',
    description: 'Custom reusable blueprint supporting all student, guardian, progress, and institution merge keys.',
    iconName: 'TemplateIcon',
    requiredKeys: ['institution_name'],
    recommendedKeys: [
      'student_name',
      'student_id',
      'roll_number',
      'guardian_name',
      'class_name',
      'section_name',
      'session_name',
      'total_page',
      'total_mistake',
      'total_stuck',
      'remarks',
      'date',
      'time',
      'action_url',
    ],
    defaultKeys: [
      'institution_name',
      'student_name',
      'student_id',
      'guardian_name',
      'class_name',
      'section_name',
      'date',
      'time',
      'action_url',
    ],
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
  teacher_name: 'staff',
  institution_name: 'institution',
  institution_phone: 'institution',
  institution_address: 'institution',
  date: 'system',
  time: 'system',
  status: 'system',
  action_url: 'system',
};

export const SAMPLE_PREVIEW_CONTEXT: Record<string, string> = {
  student_name: 'Muhammad Abdullah',
  student_id: 'STU-2026-0142',
  roll_number: '04',
  class_name: 'Hifzul Quran',
  section_name: 'Section A',
  department_name: 'Hifz Department',
  guardian_name: 'Tariqul Islam',
  father_name: 'Tariqul Islam',
  guardian_phone: '+8801711000000',
  guardian_email: 'guardian@example.com',
  institution_name: 'TaleemOS Academy',
  session_name: 'Sabaq & Amukhta',
  total_page: '12',
  total_mistake: '1',
  total_stuck: '2',
  score: '95',
  status: 'PRESENT',
  remarks: 'Excellent recitation fluency and tajwid accuracy.',
  teacher_name: 'Ustadh Ahmad',
  date: new Date().toISOString().split('T')[0],
  time: '08:15 AM',
  action_url: '/students',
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
