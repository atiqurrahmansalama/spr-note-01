/**
 * classTimetableGenerator.ts
 * Domain Generator for Weekly Academic Class Routine & Timetable Matrix.
 * Generates randomized, varied weekly period timetables from curriculum subjects and teachers.
 */

import BaseGenerator from '@/utils/auto-populate/BaseGenerator';
import { resolveConflicts, CONFLICT_MODES } from '@/utils/auto-populate/conflictResolver';
import { matchSubjectTeacher } from '@/utils/auto-populate/workloadBalancer';

export interface TimetableGeneratorContext {
  targetClass?: any;
  curriculumBooks?: any[];
  teachers?: any[];
  existingRoutines?: any[];
}

export interface TimetableGeneratorOptions {
  periodsPerDay?: number;
  workingDays?: string[];
  overwriteMode?: string;
  randomize?: boolean;
}

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function resolveCleanTeacherName(teacher: any, fallbackName?: string): string {
  const raw =
    teacher?.name_en ||
    teacher?.name ||
    teacher?.user_name ||
    teacher?.full_name ||
    (teacher?.first_name || teacher?.last_name
      ? `${teacher?.first_name || ''} ${teacher?.last_name || ''}`.trim()
      : '') ||
    fallbackName ||
    '';
  return String(raw).replace(/\(.*?\)/g, '').trim();
}

export class ClassTimetableGenerator extends BaseGenerator {
  constructor() {
    super({
      domainKey: 'class_timetable_matrix',
      title: 'Academic Class Timetable Matrix',
      description: 'Auto-populate weekly period timetable from curriculum books and teacher allocations.',
      category: 'Learning & Routine',
      targetStore: 'learningStore',
      defaultStrategies: {
        periodsPerDay: 6,
        workingDays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
        overwriteMode: CONFLICT_MODES.REPLACE_ALL,
        randomize: true,
      },
    });
  }

  getSchema(context: TimetableGeneratorContext = {}) {
    const { targetClass = null } = context;
    return {
      title: 'Auto-Populate Class Timetable',
      subtitle: targetClass ? `For ${targetClass.name}` : 'Configure weekly class routine rules',
      strategies: [
        {
          key: 'periodsPerDay',
          label: 'Daily Periods',
          type: 'select',
          options: [
            { value: 4, label: '4 Periods / Day' },
            { value: 5, label: '5 Periods / Day' },
            { value: 6, label: '6 Periods / Day (Standard)' },
            { value: 7, label: '7 Periods / Day' },
          ],
          default: 6,
        },
        {
          key: 'overwriteMode',
          label: 'Existing Routine Handling',
          type: 'select',
          options: [
            { value: CONFLICT_MODES.REPLACE_ALL, label: 'Replace All (Fresh Timetable)' },
            { value: CONFLICT_MODES.APPEND_MISSING, label: 'Fill Empty Slots Only' },
          ],
          default: CONFLICT_MODES.REPLACE_ALL,
        },
      ],
    };
  }

  validate(context: TimetableGeneratorContext = {}) {
    const { targetClass, curriculumBooks = [] } = context;
    const errors: string[] = [];
    if (!targetClass) errors.push('Target class must be specified.');
    if (curriculumBooks.length === 0) errors.push('No curriculum books configured for target class.');
    return {
      isValid: errors.length === 0,
      errors,
      warnings: [],
    };
  }

  simulate(context: TimetableGeneratorContext = {}, options: TimetableGeneratorOptions = {}) {
    const {
      targetClass,
      curriculumBooks = [],
      teachers = [],
      existingRoutines = [],
    } = context;

    const {
      periodsPerDay = 6,
      workingDays = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
      overwriteMode = CONFLICT_MODES.REPLACE_ALL,
      randomize = true,
    } = options;

    const activeTeachers = Array.isArray(teachers)
      ? teachers.filter((t) => t && (t.is_active === undefined || t.is_active))
      : [];

    const generatedItems: any[] = [];
    const totalBooks = curriculumBooks.length || 1;
    let prevBookId = '';

    workingDays.forEach((dayName, dayIdx) => {
      // Build a fresh shuffled sequence for this day so every run and day varies cleanly
      let dayBookPool = randomize
        ? shuffleArray(curriculumBooks)
        : curriculumBooks.slice(dayIdx % totalBooks).concat(curriculumBooks.slice(0, dayIdx % totalBooks));

      if (randomize && dayBookPool.length > 1 && String(dayBookPool[0]?.id || '') === prevBookId) {
        dayBookPool = [...dayBookPool.slice(1), dayBookPool[0]];
      }

      const dayTeacherPool = randomize
        ? shuffleArray(activeTeachers)
        : [...activeTeachers];

      for (let pNum = 1; pNum <= periodsPerDay; pNum++) {
        if (randomize && pNum > 1 && (pNum - 1) % totalBooks === 0) {
          dayBookPool = shuffleArray(curriculumBooks);
          if (dayBookPool.length > 1 && String(dayBookPool[0]?.id || '') === prevBookId) {
            dayBookPool = [...dayBookPool.slice(1), dayBookPool[0]];
          }
        }

        const book = dayBookPool[(pNum - 1) % totalBooks];
        prevBookId = String(book?.id || '');

        let pickedTeacher: any = null;
        if (dayTeacherPool.length > 0) {
          if (randomize) {
            // Rotate randomly through the shuffled teacher pool per slot so teachers vary on every run
            const offset = (pNum - 1 + dayIdx + Math.floor(Math.random() * dayTeacherPool.length)) % dayTeacherPool.length;
            pickedTeacher = dayTeacherPool[offset];
          } else {
            pickedTeacher = matchSubjectTeacher(book, dayTeacherPool);
          }
        }

        const resolvedTeacherId = pickedTeacher
          ? String(pickedTeacher.user || pickedTeacher.id || '')
          : String(book?.teacherId || '');
        const resolvedTeacherName = resolveCleanTeacherName(pickedTeacher, book?.teacherName);

        generatedItems.push({
          id: `routine_${targetClass?.id || 'cls'}_${dayName}_p${pNum}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          classId: String(targetClass?.id || ''),
          className: targetClass?.name || 'Class',
          day: dayName,
          periodNumber: pNum,
          bookId: String(book?.id || ''),
          subjectName: book?.name || book?.title || book?.subject || 'Subject',
          teacherId: resolvedTeacherId,
          teacherName: resolvedTeacherName,
          roomNo: 'Classroom',
        });
      }
    });

    const resolved = resolveConflicts({
      existingItems: existingRoutines,
      generatedItems,
      keyExtractor: (item: any) => `${item.classId}____${item.day}____${item.periodNumber}`,
      conflictMode: overwriteMode,
      customMerger: (exist: any, gen: any) => ({
        ...gen,
        ...exist,
        id: exist.id || gen.id,
      }),
    });

    return {
      domainKey: this.domainKey,
      items: resolved.finalItems,
      toCreate: resolved.toCreate,
      toUpdate: resolved.toUpdate,
      toPreserve: resolved.toPreserve,
      toRemove: resolved.toRemove,
      conflictsCount: resolved.conflictsCount,
      summary: {
        totalGenerated: generatedItems.length,
        totalFinal: resolved.finalItems.length,
        createdCount: resolved.toCreate.length,
        updatedCount: resolved.toUpdate.length,
        preservedCount: resolved.toPreserve.length,
        conflictMode: overwriteMode,
      },
    };
  }

  execute(context: TimetableGeneratorContext = {}, options: TimetableGeneratorOptions = {}, simulationResult: any = null) {
    const sim = simulationResult || this.simulate(context, options);
    const finalItems = sim.items || [];

    return {
      success: true,
      message: `Successfully populated weekly timetable with ${finalItems.length} period slots.`,
      data: finalItems,
      summary: sim.summary,
    };
  }
}

export const classTimetableGenerator = new ClassTimetableGenerator();
export default classTimetableGenerator;
