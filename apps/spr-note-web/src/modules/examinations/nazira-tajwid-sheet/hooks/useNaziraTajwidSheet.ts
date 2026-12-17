import { useState, useEffect, useMemo, useCallback } from 'react';
import { readJSON, writeJSON } from '@/stores/coreStore';
import { getSafeTenantId } from '@/stores/examStore';
import { useAcademicData } from '@/hooks/useAcademicData';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import useExamData from '../../hooks/useExamData';
import {
  calculateSheetScoreSummary,
  createEmptyScores,
  createEmptySheetDraft,
  createSheetRecordId,
  findCriterionById,
  getPartCriteria,
  getTierForCriterion,
  resolveCriterionScore,
  sanitizeCriterionPoints,
  TAHFIZ_NAZIRA_TAJWID_RUBRIC,
} from '../rubric/naziraTajwidRubric';
import { useNaziraTajwidTranslation } from '../locales';
import {
  NaziraTajwidSheetMetadata,
  NaziraTajwidSheetRecord,
  RubricPart,
  RubricTierKey,
  SelectOptionItem,
} from '../types';

const getArchiveStorageKey = (tenantId: string) =>
  `spr_nazira_tajwid_sheets_${getSafeTenantId(tenantId)}_v1`;

const getDraftStorageKey = (tenantId: string) =>
  `spr_nazira_tajwid_draft_${getSafeTenantId(tenantId)}_v1`;

/**
 * Resolves a human-readable student display name from heterogeneous student records.
 */
function resolveStudentDisplayName(st: Record<string, any>): string {
  return String(
    st?.name_en || st?.full_name || st?.name || st?.student_name || st?.uniq_id || 'Student'
  ).trim();
}

/**
 * Resolves a human-readable staff/teacher display name.
 */
function resolveStaffDisplayName(staffMember: Record<string, any>): string {
  return String(
    staffMember?.name_en ||
      staffMember?.full_name ||
      staffMember?.user_name ||
      staffMember?.name ||
      'Staff'
  ).trim();
}

/**
 * useNaziraTajwidSheet
 * Central state orchestrator for the Tahfiz Program Nazira/Tajwid Exam Sheet.
 * Guarantees multi-tenant storage isolation, live roster integration,
 * deterministic score aggregation, and CSV export.
 */
export function useNaziraTajwidSheet() {
  const { t } = useNaziraTajwidTranslation();
  const { showToast } = useToast();
  const { user } = useAuth();
  const { currentInstitution } = useTenant();
  const academicData = (useAcademicData() || {}) as Record<string, any>;
  const {
    tenantId,
    students = [],
    teachers = [],
    staff = [],
    exams = [],
    gradingSystems = [],
  } = useExamData();

  const safeTenantId = getSafeTenantId(tenantId);
  const groups = Array.isArray(academicData?.groups) ? academicData.groups : [];
  const classes = Array.isArray(academicData?.classes) ? academicData.classes : [];

  const defaultEvaluatorName = useMemo(() => {
    const profile = user as Record<string, any> | null;
    return String(
      profile?.name_en || profile?.full_name || profile?.name || profile?.username || ''
    ).trim();
  }, [user]);

  const [savedSheets, setSavedSheets] = useState<NaziraTajwidSheetRecord[]>(() =>
    readJSON(getArchiveStorageKey(safeTenantId), [])
  );

  const [currentDraft, setCurrentDraft] = useState<NaziraTajwidSheetRecord>(() => {
    const storedDraft = readJSON(getDraftStorageKey(safeTenantId), null);
    if (storedDraft && storedDraft.metadata && storedDraft.scores) {
      return storedDraft as NaziraTajwidSheetRecord;
    }
    return createEmptySheetDraft(safeTenantId, {
      evaluatorName: defaultEvaluatorName,
    });
  });

  // Reload isolated tenant data whenever the active institution changes
  useEffect(() => {
    const archive = readJSON(getArchiveStorageKey(safeTenantId), []);
    setSavedSheets(Array.isArray(archive) ? archive : []);

    const storedDraft = readJSON(getDraftStorageKey(safeTenantId), null);
    if (storedDraft && storedDraft.metadata && storedDraft.scores) {
      setCurrentDraft(storedDraft as NaziraTajwidSheetRecord);
    } else {
      setCurrentDraft(
        createEmptySheetDraft(safeTenantId, {
          evaluatorName: defaultEvaluatorName,
        })
      );
    }
  }, [safeTenantId, defaultEvaluatorName]);

  // Persist active draft automatically per tenant
  useEffect(() => {
    writeJSON(getDraftStorageKey(safeTenantId), currentDraft);
  }, [safeTenantId, currentDraft]);

  // Dynamic grading rules matched to selected exam session or tenant default
  const activeGradingSystem = useMemo(() => {
    const linkedExam = exams.find(
      (ex: Record<string, any>) => String(ex.id) === String(currentDraft.metadata.examId)
    );
    if (linkedExam?.gradingSystemId) {
      const matched = gradingSystems.find(
        (g: Record<string, any>) => String(g.id) === String(linkedExam.gradingSystemId)
      );
      if (matched) return matched;
    }
    return (
      gradingSystems.find((g: Record<string, any>) => g.isDefault) ||
      gradingSystems[0] ||
      null
    );
  }, [exams, gradingSystems, currentDraft.metadata.examId]);

  // Canonical Single Source of Truth score calculation
  const scoreSummary = useMemo(
    () =>
      calculateSheetScoreSummary(
        currentDraft.scores,
        activeGradingSystem?.rules || [],
        TAHFIZ_NAZIRA_TAJWID_RUBRIC
      ),
    [currentDraft.scores, activeGradingSystem]
  );

  // Dynamic selector options derived from live academy data
  const studentOptions: SelectOptionItem[] = useMemo(() => {
    return (students || [])
      .filter((st: Record<string, any>) => !st?.is_deleted)
      .map((st: Record<string, any>) => {
        const displayName = resolveStudentDisplayName(st);
        const roll = st.roll_number || st.roll || st.uniq_id || '';
        const classLabel = st.student_class_name || '';
        return {
          value: String(st.id),
          label: displayName,
          subLabel: [roll ? `#${roll}` : '', classLabel].filter(Boolean).join(' • '),
          badge: st.group_name || undefined,
          student: st,
        };
      });
  }, [students]);

  const juzGroupOptions: SelectOptionItem[] = useMemo(() => {
    const options: SelectOptionItem[] = [];
    const seen = new Set<string>();

    (groups || []).forEach((grp: Record<string, any>) => {
      const name = String(grp?.name || grp?.group_name || '').trim();
      if (!name || seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      options.push({
        value: String(grp.id ?? name),
        label: name,
        subLabel: grp.student_class_name || grp.class_name || undefined,
      });
    });

    (classes || []).forEach((cls: Record<string, any>) => {
      const name = String(cls?.name || cls?.class_name || '').trim();
      if (!name || seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      options.push({
        value: `cls_${cls.id ?? name}`,
        label: name,
      });
    });

    return options;
  }, [groups, classes]);

  const staffList = useMemo(() => {
    const merged = [...(teachers || []), ...(staff || [])];
    const seen = new Set<string>();
    return merged.filter((person: Record<string, any>) => {
      if (!person || person.is_deleted) return false;
      const key = String(person.id ?? person.user ?? resolveStaffDisplayName(person));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [teachers, staff]);

  const staffOptions: SelectOptionItem[] = useMemo(() => {
    return staffList.map((member: Record<string, any>) => ({
      value: String(member.id ?? member.user ?? resolveStaffDisplayName(member)),
      label: resolveStaffDisplayName(member),
      subLabel: member.designation || member.staff_type || undefined,
    }));
  }, [staffList]);

  const examOptions: SelectOptionItem[] = useMemo(() => {
    return (exams || []).map((ex: Record<string, any>) => ({
      value: String(ex.id),
      label: String(ex.name || ex.title || 'Exam Session'),
      subLabel: ex.academicYearName || ex.semesterName || undefined,
    }));
  }, [exams]);

  // Metadata mutation helpers
  const updateMetadata = useCallback(
    (patch: Partial<NaziraTajwidSheetMetadata>) => {
      setCurrentDraft((prev) => ({
        ...prev,
        metadata: {
          ...prev.metadata,
          ...patch,
        },
        updatedAt: new Date().toISOString(),
      }));
    },
    []
  );

  const handleSelectStudent = useCallback(
    (val: string) => {
      const matched = studentOptions.find((opt) => opt.value === String(val));
      if (matched) {
        const st = matched.student as Record<string, any> | undefined;
        const autoGroupName = String(
          st?.group_name || st?.group?.name || st?.student_class_name || ''
        ).trim();
        const autoGroupId = st?.group_id || st?.group?.id || '';
        updateMetadata({
          studentId: matched.value,
          studentFullName: matched.label,
          ...(autoGroupName && !currentDraft.metadata.juzGroupName
            ? { juzGroupId: String(autoGroupId || autoGroupName), juzGroupName: autoGroupName }
            : {}),
        });
      } else {
        updateMetadata({
          studentId: '',
          studentFullName: String(val || '').trim(),
        });
      }
    },
    [studentOptions, updateMetadata, currentDraft.metadata.juzGroupName]
  );

  const handleSelectJuzGroup = useCallback(
    (val: string) => {
      const matched = juzGroupOptions.find((opt) => opt.value === String(val));
      if (matched) {
        updateMetadata({
          juzGroupId: matched.value,
          juzGroupName: matched.label,
        });
      } else {
        updateMetadata({
          juzGroupId: '',
          juzGroupName: String(val || '').trim(),
        });
      }
    },
    [juzGroupOptions, updateMetadata]
  );

  const handleSelectTeacher = useCallback(
    (val: string) => {
      const matched = staffOptions.find((opt) => opt.value === String(val));
      if (matched) {
        updateMetadata({
          teacherId: matched.value,
          teacherName: matched.label,
        });
      } else {
        updateMetadata({
          teacherId: '',
          teacherName: String(val || '').trim(),
        });
      }
    },
    [staffOptions, updateMetadata]
  );

  const handleSelectEvaluator = useCallback(
    (val: string) => {
      const matched = staffOptions.find((opt) => opt.value === String(val));
      if (matched) {
        updateMetadata({
          evaluatorId: matched.value,
          evaluatorName: matched.label,
        });
      } else {
        updateMetadata({
          evaluatorId: '',
          evaluatorName: String(val || '').trim(),
        });
      }
    },
    [staffOptions, updateMetadata]
  );

  const handleSelectExam = useCallback(
    (val: string) => {
      const matched = examOptions.find((opt) => opt.value === String(val));
      updateMetadata({
        examId: matched ? matched.value : '',
        examName: matched ? matched.label : '',
      });
    },
    [examOptions, updateMetadata]
  );

  // Criterion preset tier toggle
  const handleSelectTier = useCallback((criterionId: string, tierKey: RubricTierKey) => {
    setCurrentDraft((prev) => {
      const criterion = findCriterionById(criterionId, TAHFIZ_NAZIRA_TAJWID_RUBRIC);
      if (!criterion) return prev;
      const resolved = resolveCriterionScore(criterion, prev.scores[criterionId]);
      const isSamePreset = !resolved.isCustom && resolved.tierKey === tierKey;
      const matchedTier = getTierForCriterion(criterion, tierKey);

      return {
        ...prev,
        scores: {
          ...prev.scores,
          [criterionId]: isSamePreset || !matchedTier
            ? null
            : {
                tierKey: matchedTier.key,
                points: matchedTier.points,
                isCustom: false,
              },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  // Criterion custom numeric mark entry (0..maxPoints)
  const handleCustomPointsChange = useCallback(
    (criterionId: string, rawValue: string | number | null) => {
      setCurrentDraft((prev) => {
        const criterion = findCriterionById(criterionId, TAHFIZ_NAZIRA_TAJWID_RUBRIC);
        if (!criterion) return prev;

        if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
          return {
            ...prev,
            scores: {
              ...prev.scores,
              [criterionId]: null,
            },
            updatedAt: new Date().toISOString(),
          };
        }

        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) return prev;

        const safePoints = sanitizeCriterionPoints(parsed, criterion.maxPoints);
        return {
          ...prev,
          scores: {
            ...prev.scores,
            [criterionId]: {
              tierKey: null,
              points: safePoints,
              isCustom: true,
            },
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const handleClearPart = useCallback((partId: RubricPart['id']) => {
    const part = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts.find((p) => p.id === partId);
    if (!part) return;
    const criteria = getPartCriteria(part);
    setCurrentDraft((prev) => {
      const nextScores = { ...prev.scores };
      criteria.forEach((criterion) => {
        nextScores[criterion.id] = null;
      });
      return {
        ...prev,
        scores: nextScores,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleQuickFill = useCallback((preset: 'best' | 'mid') => {
    setCurrentDraft((prev) => {
      const nextScores = { ...prev.scores };
      TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts.forEach((part) => {
        getPartCriteria(part).forEach((criterion) => {
          if (preset === 'best') {
            nextScores[criterion.id] = criterion.tiers[criterion.tiers.length - 1]?.key || null;
          } else {
            const middleIndex = Math.floor(criterion.tiers.length / 2);
            nextScores[criterion.id] = criterion.tiers[middleIndex]?.key || null;
          }
        });
      });
      return {
        ...prev,
        scores: nextScores,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const handleResetScores = useCallback(() => {
    setCurrentDraft((prev) => ({
      ...prev,
      scores: createEmptyScores(),
      updatedAt: new Date().toISOString(),
    }));
    showToast(t('toastReset', 'Criterion scores have been cleared.'), 'info');
  }, [showToast, t]);

  const handleStartNewSheet = useCallback(() => {
    setCurrentDraft(
      createEmptySheetDraft(safeTenantId, {
        evaluatorName: defaultEvaluatorName,
      })
    );
    showToast(t('toastNewDraft', 'Started a fresh evaluation sheet.'), 'info');
  }, [safeTenantId, defaultEvaluatorName, showToast, t]);

  const persistArchive = useCallback(
    (records: NaziraTajwidSheetRecord[]) => {
      setSavedSheets(records);
      writeJSON(getArchiveStorageKey(safeTenantId), records);
    },
    [safeTenantId]
  );

  const handleSaveSheet = useCallback(
    (targetStatus: 'DRAFT' | 'FINALIZED' = 'DRAFT') => {
      if (!currentDraft.metadata.studentFullName.trim()) {
        showToast(
          t('toastMissingStudent', 'Please select or enter a student full name before saving.'),
          'warning'
        );
        return false;
      }

      const now = new Date().toISOString();
      const recordToSave: NaziraTajwidSheetRecord = {
        ...currentDraft,
        tenantId: safeTenantId,
        status: targetStatus,
        updatedAt: now,
      };

      const existingIdx = savedSheets.findIndex((item) => item.id === recordToSave.id);
      const nextArchive =
        existingIdx >= 0
          ? savedSheets.map((item, idx) => (idx === existingIdx ? recordToSave : item))
          : [recordToSave, ...savedSheets];

      persistArchive(nextArchive);
      setCurrentDraft(recordToSave);
      showToast(
        targetStatus === 'FINALIZED'
          ? t('toastFinalized', 'Evaluation sheet finalized and saved.')
          : t('toastSaved', 'Evaluation sheet saved successfully.'),
        'success'
      );
      return true;
    },
    [currentDraft, safeTenantId, savedSheets, persistArchive, showToast, t]
  );

  const handleLoadRecord = useCallback(
    (record: NaziraTajwidSheetRecord) => {
      setCurrentDraft({
        ...record,
        scores: {
          ...createEmptyScores(),
          ...(record.scores || {}),
        },
      });
      showToast(t('toastLoaded', 'Evaluation sheet loaded into editor.'), 'info');
    },
    [showToast, t]
  );

  const handleDuplicateRecord = useCallback(
    (record: NaziraTajwidSheetRecord) => {
      const now = new Date().toISOString();
      setCurrentDraft({
        ...record,
        id: createSheetRecordId(),
        status: 'DRAFT',
        createdAt: now,
        updatedAt: now,
      });
      showToast(t('toastLoaded', 'Evaluation sheet loaded into editor.'), 'info');
    },
    [showToast, t]
  );

  const handleDeleteRecord = useCallback(
    (recordId: string) => {
      const nextArchive = savedSheets.filter((item) => item.id !== recordId);
      persistArchive(nextArchive);
      showToast(t('toastDeleted', 'Saved evaluation sheet deleted.'), 'success');
    },
    [savedSheets, persistArchive, showToast, t]
  );

  const handleExportCsv = useCallback(() => {
    const rows: string[][] = [
      [
        'Record ID',
        'Student Full Name',
        'Juz Group',
        'Teacher',
        'Evaluator',
        'Evaluation Date',
        'Random Page / Surah Ref',
        'Part 1 (Nazirah /60)',
        'Part 2 (Tajwid /40)',
        'Total (/100)',
        'Percentage',
        'Grade',
        'Status',
      ],
      [
        currentDraft.id,
        currentDraft.metadata.studentFullName || '-',
        currentDraft.metadata.juzGroupName || '-',
        currentDraft.metadata.teacherName || '-',
        currentDraft.metadata.evaluatorName || '-',
        currentDraft.metadata.evaluationDate || '-',
        currentDraft.metadata.recitedPageRef || '-',
        String(scoreSummary.part1Obtained),
        String(scoreSummary.part2Obtained),
        String(scoreSummary.totalObtained),
        `${scoreSummary.percentage}%`,
        scoreSummary.gradeResult.grade,
        currentDraft.status,
      ],
      [],
      ['Section', 'Criterion', 'Selected Tier', 'Points Awarded', 'Max Points'],
    ];

    TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts.forEach((part) => {
      getPartCriteria(part).forEach((criterion) => {
        const resolved = resolveCriterionScore(criterion, currentDraft.scores[criterion.id]);
        const tierLabel = resolved.isScored
          ? resolved.isCustom
            ? t('customMarkLabel', 'Custom')
            : resolved.matchedTier?.defaultLabel || 'Scored'
          : 'Not Scored';
        rows.push([
          part.defaultTitle,
          criterion.defaultLabel,
          tierLabel,
          resolved.isScored ? String(resolved.points) : '',
          String(criterion.maxPoints),
        ]);
      });
    });

    const csvContent = rows
      .map((row) =>
        row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (currentDraft.metadata.studentFullName || 'nazira_tajwid_sheet')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    link.download = `${safeName}_${currentDraft.metadata.evaluationDate || 'sheet'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(t('toastCsvExported', 'Evaluation sheet exported to CSV.'), 'success');
  }, [currentDraft, scoreSummary, showToast, t]);

  return {
    tenantId: safeTenantId,
    institution: currentInstitution,
    currentDraft,
    savedSheets,
    scoreSummary,
    activeGradingSystem,
    studentOptions,
    juzGroupOptions,
    staffOptions,
    examOptions,
    updateMetadata,
    handleSelectStudent,
    handleSelectJuzGroup,
    handleSelectTeacher,
    handleSelectEvaluator,
    handleSelectExam,
    handleSelectTier,
    handleCustomPointsChange,
    handleClearPart,
    handleQuickFill,
    handleResetScores,
    handleStartNewSheet,
    handleSaveSheet,
    handleLoadRecord,
    handleDuplicateRecord,
    handleDeleteRecord,
    handleExportCsv,
  };
}
