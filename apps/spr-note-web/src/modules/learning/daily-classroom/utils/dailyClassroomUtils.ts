import { getOrdinalPeriodLabel } from '@/stores';
import {
  getClassroomTodayDate,
  getTodayInTimezone,
  getClassroomEffectiveTimezone,
} from '@/constants/calendarConstants';

export { getClassroomTodayDate, getTodayInTimezone, getClassroomEffectiveTimezone };

/**
 * Normalizes any date representation (ISO, YYYY-MM-DD, DD/MM/YYYY, Timestamp, Date object)
 * into a strict YYYY-MM-DD format suitable for HTML5 date inputs and API contracts.
 */
export function normalizeToISODate(dateVal: any): string {
  if (!dateVal) return '';
  if (typeof dateVal === 'string') {
    const trimmed = dateVal.trim();
    if (!trimmed) return '';
    // Match YYYY-MM-DD...
    const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const y = isoMatch[1];
      const m = isoMatch[2].padStart(2, '0');
      const d = isoMatch[3].padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    // Match DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const d = dmyMatch[1].padStart(2, '0');
      const m = dmyMatch[2].padStart(2, '0');
      const y = dmyMatch[3];
      return `${y}-${m}-${d}`;
    }
    try {
      const parsed = new Date(trimmed.includes(' ') ? trimmed.replace(' ', 'T') : trimmed);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
    } catch {}
    return trimmed.split('T')[0].split(' ')[0];
  }
  try {
    const d = new Date(dateVal);
    if (!isNaN(d.getTime())) {
      return d.toISOString().split('T')[0];
    }
  } catch {}
  return '';
}

/**
 * Helper to resolve period slot by ID, Order number, or Name from periodSlots list.
 */
export function findMatchingPeriodSlot(pId: string | number, periodSlots: any[] = []) {
  if (!pId || pId === 'ALL' || pId === 'UNASSIGNED') return null;
  const targetStr = String(pId).trim().toLowerCase();

  // 1. Direct ID match
  const byId = periodSlots.find((p) => String(p.id || '').trim().toLowerCase() === targetStr);
  if (byId) return byId;

  // 2. Direct Period Order match (number or 'period_N' or 'Nth Period')
  let targetNum: number | null = null;
  if (/^\d+$/.test(targetStr)) {
    targetNum = Number(targetStr);
  } else {
    const slotMatch = targetStr.match(/^(?:period|slot|p)[_\-\s]*(\d+)$/i);
    if (slotMatch) {
      targetNum = Number(slotMatch[1]);
    } else {
      const ordMatch = targetStr.match(/^(\d+)(?:st|nd|rd|th)\s*period$/i);
      if (ordMatch) targetNum = Number(ordMatch[1]);
    }
  }

  if (targetNum !== null && !isNaN(targetNum)) {
    const byOrder = periodSlots.find((p) => {
      const pOrder = Number(p.period_order ?? p.order ?? null);
      return pOrder === targetNum;
    });
    if (byOrder) return byOrder;
  }

  // 3. Exact Name match
  const byName = periodSlots.find((p) => {
    const pName = (p.period_name || p.name || '').trim().toLowerCase();
    return pName && pName === targetStr;
  });
  if (byName) return byName;

  return null;
}

/**
 * Extracts the numeric period order (1..8) from a period slot or lesson object.
 */
export function extractPeriodOrder(item: any): number | null {
  if (!item) return null;
  const rawOrder = item.period_order ?? item.order;
  if (rawOrder !== undefined && rawOrder !== null && rawOrder !== '' && !isNaN(Number(rawOrder))) {
    return Number(rawOrder);
  }

  const slotStr = String(item.period_slot || item.period_slot_id || item.slot || '').trim();
  if (slotStr && /^\d+$/.test(slotStr)) {
    return Number(slotStr);
  }
  const slotMatch = slotStr.match(/^(?:period|slot|p)[_\-\s]*(\d+)$/i);
  if (slotMatch) return Number(slotMatch[1]);

  const nameStr = String(item.period_name || item.name || '').trim();
  const ordMatch = nameStr.match(/(\d+)(?:st|nd|rd|th)?\s*period/i);
  if (ordMatch) return Number(ordMatch[1]);

  return null;
}

/**
 * Resolves period time string dynamically from Routine & Curriculum period slots.
 * 100% Zero hardcoded timings — strictly driven by configured Routine Period Slots.
 */
export function resolvePeriodTime(
  matchedSlot: any,
  lessonOrEval: any = null,
  fallbackOrder: any = null,
  periodSlots: any[] = []
): string {
  // 1. Direct start_time and end_time on matchedSlot
  if (matchedSlot?.start_time && matchedSlot?.end_time) {
    return `${matchedSlot.start_time.slice(0, 5)} - ${matchedSlot.end_time.slice(0, 5)}`;
  }
  if (matchedSlot?.time_range) {
    return matchedSlot.time_range;
  }

  // 2. Direct time on lesson or evaluation if already recorded
  if (lessonOrEval?.period_time) {
    return lessonOrEval.period_time;
  }

  // 3. Dynamically search in periodSlots by target order or ID
  if (Array.isArray(periodSlots) && periodSlots.length > 0) {
    const targetOrder = extractPeriodOrder(matchedSlot) || extractPeriodOrder(lessonOrEval) || (Number(fallbackOrder) || null);
    if (targetOrder !== null && !isNaN(targetOrder)) {
      const slot = periodSlots.find((p) => {
        const pOrder = extractPeriodOrder(p);
        return pOrder === targetOrder;
      });
      if (slot?.start_time && slot?.end_time) {
        return `${slot.start_time.slice(0, 5)} - ${slot.end_time.slice(0, 5)}`;
      }
      if (slot?.time_range) {
        return slot.time_range;
      }
    }
  }

  return '';
}

/**
 * Extracts normalized department ID from any entity object (lesson, class, book, slot, student).
 */
export function getDepartmentId(item: any): string {
  if (!item) return '';
  if (typeof item.department === 'object' && item.department !== null) return String(item.department?.id || '');
  if (item.department !== undefined && item.department !== null && item.department !== '') return String(item.department);
  if (item.department_id !== undefined && item.department_id !== null) return String(item.department_id);
  if (item.departmentId !== undefined && item.departmentId !== null) return String(item.departmentId);
  if (item.dept_id !== undefined && item.dept_id !== null) return String(item.dept_id);
  if (item.deptId !== undefined && item.deptId !== null) return String(item.deptId);
  return '';
}

/**
 * Extracts normalized class ID from any entity object (lesson, slot, section, book, student).
 */
export function getClassId(item: any): string {
  if (!item) return '';
  if (typeof item.student_class === 'object' && item.student_class !== null) return String(item.student_class?.id || '');
  if (typeof item.academic_class === 'object' && item.academic_class !== null) return String(item.academic_class?.id || '');
  if (typeof item.class === 'object' && item.class !== null) return String(item.class?.id || '');
  if (item.student_class !== undefined && item.student_class !== null && item.student_class !== '') return String(item.student_class);
  if (item.academic_class !== undefined && item.academic_class !== null && item.academic_class !== '') return String(item.academic_class);
  if (item.academic_class_id !== undefined && item.academic_class_id !== null) return String(item.academic_class_id);
  if (item.class_id !== undefined && item.class_id !== null) return String(item.class_id);
  if (item.classId !== undefined && item.classId !== null) return String(item.classId);
  if (item.cls_id !== undefined && item.cls_id !== null) return String(item.cls_id);
  if (item.clsId !== undefined && item.clsId !== null) return String(item.clsId);
  if (item.target_class !== undefined && item.target_class !== null && item.target_class !== '') return String(item.target_class);
  if (item.target_class_id !== undefined && item.target_class_id !== null) return String(item.target_class_id);
  if (item.class !== undefined && item.class !== null && item.class !== '') return String(item.class);
  return '';
}

/**
 * Extracts normalized section ID from any entity object (lesson, slot, student).
 */
export function getSectionId(item: any): string {
  if (!item) return '';
  if (typeof item.section === 'object' && item.section !== null) return String(item.section?.id || '').trim();
  if (typeof item.student_section === 'object' && item.student_section !== null) return String(item.student_section?.id || '').trim();

  const rawSec = item.section !== undefined && item.section !== null ? String(item.section).trim() : '';
  if (rawSec && rawSec !== 'null' && rawSec !== 'undefined' && !rawSec.toLowerCase().includes('class wide') && !rawSec.toLowerCase().includes('all section')) {
    return rawSec;
  }

  const rawSecId = item.section_id !== undefined && item.section_id !== null ? String(item.section_id).trim() : '';
  if (rawSecId && rawSecId !== 'null' && rawSecId !== 'undefined') {
    return rawSecId;
  }

  const rawSecIdCamel = item.sectionId !== undefined && item.sectionId !== null ? String(item.sectionId).trim() : '';
  if (rawSecIdCamel && rawSecIdCamel !== 'null' && rawSecIdCamel !== 'undefined') {
    return rawSecIdCamel;
  }

  const rawStuSec = item.student_section !== undefined && item.student_section !== null ? String(item.student_section).trim() : '';
  if (rawStuSec && rawStuSec !== 'null' && rawStuSec !== 'undefined') {
    return rawStuSec;
  }

  return '';
}

/**
 * Helper to get all matching section IDs (resolving duplicate seeded sections with identical names).
 */
export function getEquivalentSectionIds(targetSectionId: string | number, sections: any[] = []): Set<string> {
  if (!targetSectionId || targetSectionId === 'ALL') return new Set(['ALL']);
  const targetIdStr = String(targetSectionId).trim();
  const matchedSet = new Set([targetIdStr]);

  const targetSection = sections.find((s) => String(s.id) === targetIdStr) ||
                        sections.find((s) => (s.section_name || s.name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  if (targetSection) {
    const tName = (targetSection.section_name || targetSection.name || '').toLowerCase().trim();
    sections.forEach((s) => {
      const sName = (s.section_name || s.name || '').toLowerCase().trim();
      if (tName && sName && sName === tName) {
        matchedSet.add(String(s.id));
      }
    });
  }

  return matchedSet;
}

/**
 * Helper to get all matching department IDs (resolving duplicate seeded departments with identical names/codes).
 */
export function getEquivalentDepartmentIds(targetDeptId: string | number, departments: any[] = []): Set<string> {
  if (!targetDeptId || targetDeptId === 'ALL') return new Set(['ALL']);
  const targetIdStr = String(targetDeptId).trim();
  const matchedSet = new Set([targetIdStr]);

  const targetDept = departments.find((d) => String(d.id) === targetIdStr) ||
                     departments.find((d) => (d.name || d.department_name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  if (targetDept) {
    const tName = (targetDept.name || targetDept.department_name || '').toLowerCase().trim();
    const tCode = (targetDept.code || '').toLowerCase().trim();

    departments.forEach((d) => {
      const dName = (d.name || d.department_name || '').toLowerCase().trim();
      const dCode = (d.code || '').toLowerCase().trim();
      if ((tName && dName && dName === tName) ||
          (tCode && dCode && tCode === dCode)) {
        matchedSet.add(String(d.id));
      }
    });
  }

  return matchedSet;
}

/**
 * Checks if a lesson or book belongs to a target department by ID, name, class relation, or domain taxonomy.
 */
export function doesLessonMatchDepartment(item: any, targetDeptId: string | number, departments: any[] = [], classes: any[] = []): boolean {
  if (!targetDeptId || targetDeptId === 'ALL') return true;
  if (!item) return false;
  const targetIdStr = String(targetDeptId).trim();

  // 1. Direct ID match or equivalent department IDs match
  const equivalentIds = getEquivalentDepartmentIds(targetDeptId, departments);
  const itemDeptId = getDepartmentId(item);
  if (itemDeptId && equivalentIds.has(itemDeptId)) return true;

  // If item itself is a department object
  if (item.id && departments.some((d) => String(d.id) === String(item.id))) {
    if (equivalentIds.has(String(item.id))) return true;
  }

  // 2. Department name matching
  const targetDept = departments.find((d) => String(d.id) === targetIdStr);
  const targetDeptName = (targetDept?.name || targetDept?.department_name || '').toLowerCase().trim();
  const targetDeptCode = (targetDept?.code || '').toLowerCase().trim();

  const candidateDeptNames = [
    item.department_name,
    item.dept_name,
    typeof item.department === 'string' ? item.department : '',
    typeof item.dept === 'string' ? item.dept : '',
  ].filter(Boolean).map((s) => String(s).toLowerCase().trim());

  if (targetDeptName && candidateDeptNames.some((n) => n === targetDeptName)) {
    return true;
  }

  // 3. Department via item's class
  const itemClsId = getClassId(item) || (item.id && classes.some((c) => String(c.id) === String(item.id)) ? String(item.id) : '');
  if (itemClsId) {
    const matchedClass = classes.find((c) => String(c.id) === String(itemClsId));
    if (matchedClass) {
      const cDeptId = getDepartmentId(matchedClass);
      if (cDeptId && equivalentIds.has(cDeptId)) return true;
      const cDeptName = (matchedClass.department_name || '').toLowerCase().trim();
      if (targetDeptName && cDeptName && targetDeptName === cDeptName) return true;
    }
  }

  // 4. Semantic taxonomy fallback
  const itemText = [
    item.className,
    item.class_name,
    item.student_class_name,
    item.name,
    item.curriculum_book_name,
    item.subject,
    item.subject_name,
    item.department,
    item.notes,
  ].filter(Boolean).join(' ').toLowerCase();

  if (targetDeptName.includes('hifz') || targetDeptCode === 'HIFZ') {
    if (itemText.includes('hifz') || itemText.includes('quran') || itemText.includes('sabaq') || itemText.includes('sabqi') || itemText.includes('manzil') || itemText.includes('daur')) {
      return true;
    }
  }
  if (targetDeptName.includes('kitab') || targetDeptName.includes('arabic') || targetDeptCode === 'KITAB') {
    if (itemText.includes('kitab') || itemText.includes('nahw') || itemText.includes('sarf') || itemText.includes('mishkat') || itemText.includes('jalalayn') || itemText.includes('quduri') || itemText.includes('shashi') || itemText.includes('balaghat') || itemText.includes('fazilat')) {
      return true;
    }
  }
  if (targetDeptName.includes('noorani') || targetDeptName.includes('nazira') || targetDeptName.includes('nazera') || targetDeptCode === 'NOOR' || targetDeptCode === 'NAZERA') {
    if (itemText.includes('noorani') || itemText.includes('qaida') || itemText.includes('nazira') || itemText.includes('nazera') || itemText.includes('ampara') || itemText.includes('primary islamic')) {
      return true;
    }
  }
  if (targetDeptName.includes('general') || targetDeptName.includes('academic') || targetDeptName.includes('science') || targetDeptCode.startsWith('GEN')) {
    if (itemText.includes('general') || itemText.includes('class 6') || itemText.includes('class 7') || itemText.includes('class 8') || itemText.includes('science') || itemText.includes('mathematics') || itemText.includes('english') || itemText.includes('bangla')) {
      return true;
    }
  }
  if (targetDeptName.includes('tajweed') || targetDeptCode === 'TAJWEED') {
    if (itemText.includes('tajweed') || itemText.includes('makhraj') || itemText.includes('qirat') || itemText.includes('jazariyyah') || itemText.includes('atfal')) {
      return true;
    }
  }
  if (targetDeptName.includes('hadith') || targetDeptCode === 'HADITH') {
    if (itemText.includes('hadith') || itemText.includes('riyadus') || itemText.includes('ethics') || itemText.includes('etiquette')) {
      return true;
    }
  }

  return false;
}

/**
 * Helper to get all matching class IDs (resolving duplicate seeded classes with identical names/codes across branches).
 */
export function getEquivalentClassIds(targetClassId: string | number, classes: any[] = []): Set<string> {
  if (!targetClassId || targetClassId === 'ALL') return new Set(['ALL']);
  const targetIdStr = String(targetClassId).trim();
  const matchedSet = new Set([targetIdStr]);

  const targetClass = classes.find((c) => String(c.id) === targetIdStr) ||
                      classes.find((c) => (c.name || c.class_name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  if (targetClass) {
    const tName = (targetClass.name || targetClass.class_name || '').toLowerCase().trim();
    const tCode = (targetClass.code || '').toLowerCase().trim();

    classes.forEach((c) => {
      const cName = (c.name || c.class_name || '').toLowerCase().trim();
      const cCode = (c.code || '').toLowerCase().trim();
      if ((tName && cName && cName === tName) ||
          (tCode && cCode && tCode === cCode)) {
        matchedSet.add(String(c.id));
      }
    });
  }

  return matchedSet;
}

/**
 * Checks if a lesson or book belongs to a target class by ID, name, code, or curriculum syllabus class relation.
 */
export function doesLessonMatchClass(item: any, targetClassId: string | number, classes: any[] = []): boolean {
  if (!targetClassId || targetClassId === 'ALL') return true;
  if (!item) return false;
  const targetIdStr = String(targetClassId).trim();

  // 1. Direct ID or Equivalent Class IDs match
  const equivalentIds = getEquivalentClassIds(targetClassId, classes);
  const itemClsId = getClassId(item) || (item.id && classes.some((c) => String(c.id) === String(item.id)) ? String(item.id) : '');
  if (itemClsId && equivalentIds.has(itemClsId)) return true;

  const targetClass = classes.find((c) => String(c.id) === targetIdStr) ||
                      classes.find((c) => (c.name || c.class_name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  const tName = (targetClass?.name || targetClass?.class_name || '').toLowerCase().trim();
  const tCode = (targetClass?.code || '').toLowerCase().trim();

  // If item explicitly references a class ID that exists in classes but not in equivalentIds:
  if (itemClsId) {
    const itemClsObj = classes.find((c) => String(c.id) === itemClsId);
    if (itemClsObj) {
      const itemClsName = (itemClsObj.name || itemClsObj.class_name || '').toLowerCase().trim();
      const itemClsCode = (itemClsObj.code || '').toLowerCase().trim();
      if (tName && itemClsName && itemClsName === tName) return true;
      if (tCode && itemClsCode && itemClsCode === tCode) return true;
      return false; // Belongs to a different registered class
    }
  }

  // 2. Exact Class Name / Code Matching
  const candidateNames = [
    item.class_name,
    item.className,
    item.student_class_name,
    item.academic_class_name,
    typeof item.academic_class === 'string' ? item.academic_class : '',
    typeof item.class === 'string' ? item.class : '',
    typeof item.student_class === 'string' ? item.student_class : '',
  ].filter(Boolean).map((s) => String(s).toLowerCase().trim());

  if (tName && candidateNames.some((n) => n === tName)) {
    return true;
  }

  if (tCode && (item.class_code || candidateNames.some((n) => n === tCode))) {
    return true;
  }

  return false;
}

/**
 * Checks if a lesson matches the selected section filter.
 */
export function doesLessonMatchSection(lesson: any, targetSectionId: string | number, sections: any[] = []): boolean {
  if (!targetSectionId || targetSectionId === 'ALL' || targetSectionId === '') return true;
  if (!lesson) return false;
  const targetIdStr = String(targetSectionId).trim();

  // 1. Direct ID or Equivalent Section ID match
  const equivalentIds = getEquivalentSectionIds(targetSectionId, sections);
  const lSecId = getSectionId(lesson);
  if (lSecId && equivalentIds.has(lSecId)) return true;

  const targetSection = sections.find((s) => String(s.id) === targetIdStr) ||
                        sections.find((s) => (s.section_name || s.name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  const targetSecName = (targetSection?.section_name || targetSection?.name || '').toLowerCase().trim();

  // Extract lesson section name
  const rawSecName = lesson.section_name || (typeof lesson.section === 'string' && isNaN(Number(lesson.section)) ? lesson.section : '');
  const lSecName = String(rawSecName || '').toLowerCase().trim();

  // If lesson explicitly specifies a section ID:
  if (lSecId) {
    const lessonSecObj = sections.find((s) => String(s.id) === lSecId);
    if (lessonSecObj) {
      const lessonSecName = (lessonSecObj.section_name || lessonSecObj.name || '').toLowerCase().trim();
      if (targetSecName && lessonSecName && targetSecName === lessonSecName) return true;
    }
    if (targetSecName && lSecName && targetSecName === lSecName) return true;
    return false;
  }

  // If lesson does not have a section ID, check section name:
  if (lSecName) {
    const isClassWide = lSecName === 'class wide (all sections)' || 
                        lSecName === 'class wide' || 
                        lSecName === 'all sections' || 
                        lSecName === 'all';
    if (isClassWide) return true;
    if (targetSecName && lSecName === targetSecName) return true;
    return false;
  }

  return true;
}

/**
 * Checks if a student belongs to a target class.
 */
export function doesStudentMatchClass(student: any, targetClassId: string | number, classes: any[] = []): boolean {
  if (!targetClassId || targetClassId === 'ALL') return true;
  if (!student) return false;
  const targetIdStr = String(targetClassId).trim();

  // 0. Direct match if the passed item is a class object itself
  if (student.id !== undefined && String(student.id).trim() === targetIdStr) return true;
  if (student.classId !== undefined && String(student.classId).trim() === targetIdStr) return true;

  // 1. Direct or Equivalent Class ID match
  const equivalentIds = getEquivalentClassIds(targetClassId, classes);
  const stClsId = getClassId(student);
  if (stClsId && equivalentIds.has(stClsId)) return true;

  const targetClass = classes.find((c) => String(c.id) === targetIdStr) ||
                      classes.find((c) => (c.name || c.class_name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  const tName = (targetClass?.name || targetClass?.class_name || '').toLowerCase().trim();
  const tCode = (targetClass?.code || '').toLowerCase().trim();

  if (stClsId) {
    const stClsObj = classes.find((c) => String(c.id) === stClsId);
    if (stClsObj) {
      const stClsName = (stClsObj.name || stClsObj.class_name || '').toLowerCase().trim();
      const stClsCode = (stClsObj.code || '').toLowerCase().trim();
      if (tName && stClsName && stClsName === tName) return true;
      if (tCode && stClsCode && stClsCode === tCode) return true;
      return false;
    }
  }

  // 2. Class name and code matching
  const candidateNames = [
    student.student_class_name,
    student.class_name,
    student.academic_class_name,
    typeof student.student_class === 'string' ? student.student_class : '',
    typeof student.academic_class === 'string' ? student.academic_class : '',
    typeof student.class === 'string' ? student.class : '',
    student.education_status,
    typeof student?.sub === 'string' ? student.sub : '',
  ].filter(Boolean).map((s) => String(s).toLowerCase().trim());

  if (tName && candidateNames.some((n) => n === tName)) {
    return true;
  }

  if (tCode && (student.class_code || candidateNames.some((n) => n === tCode))) {
    return true;
  }

  return false;
}

/**
 * Checks if a student belongs to a target department.
 */
export function doesStudentMatchDepartment(student: any, targetDeptId: string | number, departments: any[] = [], classes: any[] = []): boolean {
  if (!targetDeptId || targetDeptId === 'ALL') return true;
  if (!student) return false;
  const targetIdStr = String(targetDeptId).trim();

  // 1. Direct or equivalent department ID match
  const equivalentIds = getEquivalentDepartmentIds(targetDeptId, departments);
  const stDeptId = getDepartmentId(student);
  if (stDeptId && equivalentIds.has(stDeptId)) return true;

  // 2. Department name match
  const targetDept = departments.find((d) => String(d.id) === targetIdStr);
  const targetDeptName = (targetDept?.name || targetDept?.department_name || '').toLowerCase().trim();
  const stDeptName = (student.department_name || (typeof student.department === 'string' ? student.department : '')).toLowerCase().trim();
  if (targetDeptName && stDeptName && (targetDeptName === stDeptName || targetDeptName.includes(stDeptName) || stDeptName.includes(targetDeptName))) {
    return true;
  }

  // 3. Via Student's class
  for (const c of classes) {
    if (doesStudentMatchClass(student, c.id, classes)) {
      const cDeptId = getDepartmentId(c);
      if (cDeptId && equivalentIds.has(cDeptId)) return true;
      const cDeptName = (c.department_name || '').toLowerCase().trim();
      if (targetDeptName && cDeptName && (targetDeptName === cDeptName || targetDeptName.includes(cDeptName) || cDeptName.includes(targetDeptName))) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Checks if a student belongs to a target section.
 */
export function doesStudentMatchSection(student: any, targetSectionId: string | number, sections: any[] = []): boolean {
  if (!targetSectionId || targetSectionId === 'ALL' || targetSectionId === '') return true;
  if (!student) return false;
  const targetIdStr = String(targetSectionId).trim();

  // 1. Direct or Equivalent section ID
  const equivalentIds = getEquivalentSectionIds(targetSectionId, sections);
  const stSecId = getSectionId(student);
  if (stSecId && equivalentIds.has(stSecId)) return true;

  // 2. Section name match
  const targetSec = sections.find((s) => String(s.id) === targetIdStr) ||
                    sections.find((s) => (s.section_name || s.name || '').toLowerCase().trim() === targetIdStr.toLowerCase());
  const tSecName = (targetSec?.section_name || targetSec?.name || '').toLowerCase().trim();

  if (stSecId) {
    const stSecObj = sections.find((s) => String(s.id) === stSecId);
    if (stSecObj) {
      const stSecObjName = (stSecObj.section_name || stSecObj.name || '').toLowerCase().trim();
      if (tSecName && stSecObjName && tSecName === stSecObjName) return true;
    }
  }

  const stuSub = typeof student?.sub === 'string' ? student.sub : '';
  const rawStuSecName = student.section_name || (typeof student.section === 'string' && isNaN(Number(student.section)) ? student.section : '') || stuSub || '';
  const stSecName = String(rawStuSecName || '').toLowerCase().trim();
  if (tSecName && stSecName && tSecName === stSecName) {
    return true;
  }

  return false;
}

/**
 * Extracts normalized student group ID from any entity object (lesson, student, syllabus).
 */
export function getGroupId(item: any): string {
  if (!item) return '';
  if (typeof item.student_group === 'object' && item.student_group !== null) {
    return String(item.student_group?.id || '').trim();
  }
  if (typeof item.group === 'object' && item.group !== null) {
    return String(item.group?.id || '').trim();
  }
  const raw =
    item.student_group ??
    item.student_group_id ??
    item.group_id ??
    item.groupId ??
    item.group;
  if (raw !== undefined && raw !== null) {
    const clean = String(raw).trim();
    if (clean && clean !== 'null' && clean !== 'undefined') return clean;
  }
  return '';
}

/**
 * Checks if a lesson matches the selected group filter.
 */
export function doesLessonMatchGroup(
  lesson: any,
  targetGroupId: string | number,
  groups: any[] = []
): boolean {
  if (!targetGroupId || targetGroupId === 'ALL' || targetGroupId === '') return true;
  if (!lesson) return false;
  const targetStr = String(targetGroupId).trim();
  const targetObj = groups.find((g) => String(g.id) === targetStr);
  const targetName = String(targetObj?.name || '').toLowerCase().trim();

  const lGroupId = getGroupId(lesson);
  if (lGroupId && lGroupId === targetStr) return true;
  if (lGroupId) {
    const lObj = groups.find((g) => String(g.id) === lGroupId);
    const lObjName = String(lObj?.name || '').toLowerCase().trim();
    if (targetName && lObjName && lObjName === targetName) return true;
    return false;
  }

  const lGroupName = String(lesson.group_name || lesson.student_group_name || '').toLowerCase().trim();
  if (lGroupName && targetName) return lGroupName === targetName;

  // Placeholder / class-wide routine slot not pinned to another group stays visible cleanly
  return Boolean(lesson.is_placeholder);
}

/**
 * Checks if a student belongs to a target group.
 */
export function doesStudentMatchGroup(
  student: any,
  targetGroupId: string | number,
  groups: any[] = []
): boolean {
  if (!targetGroupId || targetGroupId === 'ALL' || targetGroupId === '') return true;
  if (!student) return false;
  const targetStr = String(targetGroupId).trim();
  const targetObj = groups.find((g) => String(g.id) === targetStr);
  const targetName = String(targetObj?.name || '').toLowerCase().trim();

  const stGroupId = getGroupId(student);
  if (stGroupId && stGroupId === targetStr) return true;
  if (stGroupId) {
    const stObj = groups.find((g) => String(g.id) === stGroupId);
    const stObjName = String(stObj?.name || '').toLowerCase().trim();
    if (targetName && stObjName && stObjName === targetName) return true;
    return false;
  }

  const stGroupName = String(student.group_name || student.student_group_name || '').toLowerCase().trim();
  if (targetName && stGroupName) return stGroupName === targetName;
  return false;
}

/**
 * Checks if a lesson matches a period slot filter.
 */
export function isLessonInSlot(lesson: any, slotValue: string | number, periodSlots: any[] = []): boolean {
  if (!slotValue || slotValue === 'ALL') return true;
  if (slotValue === 'UNASSIGNED') {
    return !lesson.period_slot && !lesson.period_order && !lesson.period_name;
  }

  // 1. Direct slot ID match
  const lSlot = lesson.period_slot || lesson.period_slot_id;
  if (lSlot && String(lSlot) === String(slotValue)) return true;

  // 2. Numeric order match
  const lessonOrder = extractPeriodOrder(lesson);
  if (/^\d+$/.test(String(slotValue))) {
    const filterOrder = Number(slotValue);
    if (lessonOrder !== null && lessonOrder === filterOrder) return true;
  }

  // 3. Slot match in periodSlots list
  const slotObj = periodSlots.find((p) => String(p.id) === String(slotValue));
  if (slotObj) {
    const slotOrder = extractPeriodOrder(slotObj);
    if (slotOrder !== null && lessonOrder !== null && slotOrder === lessonOrder) return true;
  }

  return false;
}

/**
 * Resolves teacher name from book object and teachers/staff roster.
 */
export function resolveBookTeacher(book: any, teachers: any[] = [], staff: any[] = []): string {
  if (!book) return '';
  const raw = book.teacherName || book.teacher_name || book.instructor || book.assignedTeacher || '';
  let name = typeof raw === 'object'
    ? (raw?.name_en || raw?.user_name || raw?.name || raw?.full_name || '')
    : String(raw || '');

  if (!name && book.teacher) {
    if (typeof book.teacher === 'object') {
      name = book.teacher?.name_en || book.teacher?.user_name || book.teacher?.name || book.teacher?.full_name || '';
    } else if (typeof book.teacher === 'string' && isNaN(Number(book.teacher)) && book.teacher.length > 1) {
      name = book.teacher;
    }
  }

  const teacherId = book.teacherId || book.teacher_id || (typeof book.teacher !== 'object' && book.teacher ? String(book.teacher) : '');
  if (!name && teacherId) {
    const targetId = String(teacherId);
    const matched =
      teachers.find((t) => String(t.id) === targetId || String(t.teacher_id) === targetId || String(t.user) === targetId || String(t.user_id) === targetId) ||
      staff.find((s) => String(s.id) === targetId || String(s.employee_id) === targetId || String(s.user) === targetId);
    if (matched) {
      name = matched.name_en || matched.user_name || matched.name || (matched.first_name ? `${matched.first_name} ${matched.last_name || ''}`.trim() : '') || matched.full_name || '';
    }
  }
  return name;
}

/**
 * Filters curriculum books belonging to selected class and department.
 */
export function filterCurriculumBooks(curriculumBooks: any[] = [], classId: string | number, classes: any[] = [], departmentId: string | number = ''): any[] {
  if (!classId || classId === 'ALL') return curriculumBooks;

  const targetClass = classes.find((c) => String(c.id) === String(classId));
  const targetClassName = (targetClass?.name || targetClass?.class_name || '').toLowerCase().trim();
  const cDeptId = getDepartmentId(targetClass) || departmentId;

  const filtered = curriculumBooks.filter((b) => {
    const bClassId = getClassId(b);
    if (bClassId && (bClassId === String(classId) || (targetClass && bClassId === String(targetClass.id)))) {
      return true;
    }
    const bClassName = (b.className || b.class_name || '').toLowerCase().trim();
    if (targetClassName && bClassName && (targetClassName === bClassName || targetClassName.includes(bClassName) || bClassName.includes(targetClassName))) {
      return true;
    }
    const bDeptId = getDepartmentId(b);
    if (cDeptId && bDeptId && cDeptId === bDeptId) {
      return true;
    }
    return false;
  });

  return filtered.length > 0 ? filtered : curriculumBooks;
}

/**
 * Calculates yesterday's date formatted as YYYY-MM-DD.
 */
export function getYesterdayDate(baseDate?: string): string {
  try {
    const base = baseDate || getClassroomTodayDate();
    const d = new Date(base + 'T12:00:00');
    d.setDate(d.getDate() - 1);
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${day}`;
  } catch {
    return '';
  }
}

/**
 * Calculates tomorrow's date formatted as YYYY-MM-DD.
 */
export function getTomorrowDate(baseDate?: string): string {
  try {
    const base = baseDate || getClassroomTodayDate();
    const d = new Date(base + 'T12:00:00');
    d.setDate(d.getDate() + 1);
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${day}`;
  } catch {
    return '';
  }
}

export interface SectionHierarchyFilterParams {
  sections?: any[];
  classes?: any[];
  departments?: any[];
  selectedClassId?: string;
  selectedDepartmentId?: string;
}

export interface BuildSectionSelectOptionsParams extends SectionHierarchyFilterParams {
  selectedSectionId?: string;
  includeAllOption?: boolean;
  allLabel?: string;
}

/**
 * Extracts normalized active section records from student records as an offline fallback
 * using relational FK IDs only (zero hardcoded name filtering).
 */
export function harvestSectionsFromStudents(students: any[] = []): any[] {
  const byId = new Map<string, any>();

  (students || []).forEach((st: any) => {
    if (!st || typeof st !== 'object') return;
    const secId = getSectionId(st);
    const secName = String(
      st?.section_name ||
      st?.student_section_name ||
      (typeof st?.section === 'object' ? st.section?.section_name || st.section?.name : '') ||
      ''
    ).trim();

    if (!secId || !secName || byId.has(secId)) return;

    byId.set(secId, {
      id: secId,
      section_name: secName,
      name: secName,
      student_class: getClassId(st) || undefined,
      student_class_name: st?.student_class_name || st?.class_name || undefined,
      department: getDepartmentId(st) || undefined,
      is_active: true,
      is_deleted: false,
    });
  });

  return Array.from(byId.values());
}

/**
 * Merges multiple section data sources cleanly, prioritizing live API records first
 * while retaining any unique cached/harvested active records by normalized section ID.
 */
export function mergeEffectiveSections(...sources: any[][]): any[] {
  const merged: any[] = [];
  const seenIds = new Set<string>();

  sources.forEach((sourceList) => {
    if (!Array.isArray(sourceList)) return;
    sourceList.forEach((sec: any) => {
      if (!sec || sec?.is_deleted || sec?.is_active === false) return;
      const idStr = sec?.id != null ? String(sec.id).trim() : '';
      const nameStr = String(sec?.section_name || sec?.name || '').trim();
      if (!idStr || !nameStr || seenIds.has(idStr)) return;
      seenIds.add(idStr);
      merged.push(sec);
    });
  });

  return merged;
}

/**
 * Resolves sections for the selected class/department using relational FK IDs.
 * Never-Hide Guarantee: if scoping produces 0 matches, falls back to all active institutional sections.
 */
export function filterSectionsForHierarchy({
  sections = [],
  classes = [],
  departments = [],
  selectedClassId = '',
  selectedDepartmentId = '',
}: SectionHierarchyFilterParams): any[] {
  const activeSections = (sections || []).filter(
    (s: any) => s && !s.is_deleted && s.is_active !== false && s.id != null && String(s.section_name || s.name || '').trim() !== ''
  );
  if (activeSections.length === 0) return [];

  const cleanClassId = String(selectedClassId || '').trim();
  const cleanDeptId = String(selectedDepartmentId || '').trim();

  if (cleanClassId && cleanClassId.toUpperCase() !== 'ALL') {
    const equivClassIds = getEquivalentClassIds(cleanClassId, classes);
    const byClass = activeSections.filter((sec: any) => {
      const secClassId = getClassId(sec);
      return Boolean(secClassId && equivClassIds.has(secClassId));
    });
    if (byClass.length > 0) return byClass;
  }

  if (cleanDeptId && cleanDeptId.toUpperCase() !== 'ALL') {
    const byDept = activeSections.filter((sec: any) =>
      doesLessonMatchDepartment(sec, cleanDeptId, departments, classes)
    );
    if (byDept.length > 0) return byDept;
  }

  return activeSections;
}

/**
 * Builds deduplicated select options for section dropdowns.
 * Keeps real active options visible at all times and omits synthetic "All Sections" when includeAllOption is false.
 */
export function buildSectionSelectOptions({
  sections = [],
  classes = [],
  departments = [],
  selectedClassId = '',
  selectedDepartmentId = '',
  selectedSectionId = '',
  includeAllOption = false,
  allLabel = 'All Sections',
}: BuildSectionSelectOptionsParams): Array<{ value: string; label: string; [key: string]: any }> {
  const scoped = filterSectionsForHierarchy({
    sections,
    classes,
    departments,
    selectedClassId,
    selectedDepartmentId,
  });

  const opts: Array<{ value: string; label: string; [key: string]: any }> = includeAllOption
    ? [{ value: '', label: allLabel }]
    : [];
  const seenValues = new Set<string>();

  const pushSection = (sec: any) => {
    const valStr = sec?.id != null ? String(sec.id).trim() : '';
    const labelStr = String(sec?.section_name || sec?.name || '').trim();
    if (!valStr || !labelStr || valStr.toUpperCase() === 'ALL' || seenValues.has(valStr)) return;
    seenValues.add(valStr);
    opts.push({
      value: valStr,
      label: labelStr,
      student_class: getClassId(sec) || undefined,
      student_class_name: sec?.student_class_name || undefined,
      department: getDepartmentId(sec) || undefined,
    });
  };

  scoped.forEach(pushSection);

  // Preserve active selection so the select display never blanks even across class switches
  const cleanSelectedId = String(selectedSectionId || '').trim();
  if (cleanSelectedId && cleanSelectedId.toUpperCase() !== 'ALL' && !seenValues.has(cleanSelectedId)) {
    const matchedSelected = (sections || []).find((s: any) => String(s?.id) === cleanSelectedId);
    if (matchedSelected) {
      pushSection(matchedSelected);
    }
  }

  return opts;
}
