import {
  CriterionScoreMap,
  CriterionScoreValue,
  EvaluatedGradeResult,
  NaziraTajwidSheetMetadata,
  NaziraTajwidSheetRecord,
  PartScoreSummary,
  ResolvedCriterionScore,
  RubricCriterion,
  RubricDefinition,
  RubricPart,
  RubricScoreTier,
  RubricTierKey,
  SheetScoreSummary,
} from '../types';

/**
 * Standard 1-5-10 tier set used across Part 1 (Nazirah).
 */
const NAZIRAH_TIERS: RubricScoreTier[] = [
  { key: 'poor', labelKey: 'tierPoor', defaultLabel: 'Poor', points: 1 },
  { key: 'good', labelKey: 'tierGood', defaultLabel: 'Good', points: 5 },
  { key: 'excellent', labelKey: 'tierExcellent', defaultLabel: 'Excellent', points: 10 },
];

/**
 * Standard 0-2-4 tier set used in Part 2 (Tajwid Rules items 1-5).
 */
const TAJWID_STANDARD_TIERS: RubricScoreTier[] = [
  { key: 'poor', labelKey: 'tierPoor', defaultLabel: 'Poor', points: 0 },
  { key: 'fair', labelKey: 'tierFair', defaultLabel: 'Fair', points: 2 },
  { key: 'good', labelKey: 'tierGood', defaultLabel: 'Good', points: 4 },
];

/**
 * Madd 0-1-2 tier set used in Part 2 (Section 6 - Madd).
 */
const TAJWID_MADD_TIERS: RubricScoreTier[] = [
  { key: 'poor', labelKey: 'tierPoor', defaultLabel: 'Poor', points: 0 },
  { key: 'fair', labelKey: 'tierFair', defaultLabel: 'Fair', points: 1 },
  { key: 'good', labelKey: 'tierGood', defaultLabel: 'Good', points: 2 },
];

/**
 * Canonical Tahfiz Program Nazira/Tajwid Exam Rubric Definition (60 + 40 = 100 Marks).
 * Single Source of Truth consumed by interactive evaluation, printable official sheet,
 * score aggregation, and CSV/export pipelines.
 */
export const TAHFIZ_NAZIRA_TAJWID_RUBRIC: RubricDefinition = {
  id: 'tahfiz_nazira_tajwid_v1',
  titleKey: 'examTitle',
  defaultTitle: 'Tahfiz Program Nazira/Tajwid Exam',
  subtitleKey: 'officialUseOnly',
  defaultSubtitle: 'Official Use Only',
  totalMaxMarks: 100,
  parts: [
    {
      id: 'part1_nazirah',
      titleKey: 'part1Title',
      defaultTitle: 'Part 1 - Nazirah',
      instructionKey: 'part1Instruction',
      defaultInstruction:
        "Please ask student to recite a random page that they haven't memorized and grade below:",
      maxMarks: 60,
      groups: [
        {
          id: 'p1_makharij_group',
          labelKey: 'p1Makharij',
          defaultLabel: '1-Makharij (Letter pronunciation)',
          isGroupHeader: false,
          criteria: [
            {
              id: 'p1_makharij',
              numberPrefix: '1-',
              labelKey: 'p1Makharij',
              defaultLabel: 'Makharij (Letter pronunciation)',
              isSubItem: false,
              maxPoints: 10,
              tiers: NAZIRAH_TIERS,
            },
          ],
        },
        {
          id: 'p1_application_group',
          numberPrefix: '2-',
          labelKey: 'p1ApplicationHeader',
          defaultLabel: '2-Application of Tajwid Rules',
          isGroupHeader: true,
          criteria: [
            {
              id: 'p1_ghunna_ikhfaa',
              labelKey: 'p1GhunnaIkhfaa',
              defaultLabel: 'Ghunna/Ikhfaa',
              isSubItem: true,
              maxPoints: 10,
              tiers: NAZIRAH_TIERS,
            },
            {
              id: 'p1_mudud',
              labelKey: 'p1Mudud',
              defaultLabel: 'Mudūd',
              isSubItem: true,
              maxPoints: 10,
              tiers: NAZIRAH_TIERS,
            },
            {
              id: 'p1_full_mouth',
              labelKey: 'p1FullMouthLetters',
              defaultLabel: 'Full-mouth letters',
              isSubItem: true,
              maxPoints: 10,
              tiers: NAZIRAH_TIERS,
            },
            {
              id: 'p1_qalqala',
              labelKey: 'p1Qalqala',
              defaultLabel: 'Qalqala',
              isSubItem: true,
              maxPoints: 10,
              tiers: NAZIRAH_TIERS,
            },
          ],
        },
        {
          id: 'p1_fluency_group',
          labelKey: 'p1Fluency',
          defaultLabel: '3-Fluency',
          isGroupHeader: false,
          criteria: [
            {
              id: 'p1_fluency',
              numberPrefix: '3-',
              labelKey: 'p1Fluency',
              defaultLabel: 'Fluency',
              isSubItem: false,
              maxPoints: 10,
              tiers: NAZIRAH_TIERS,
            },
          ],
        },
      ],
    },
    {
      id: 'part2_tajwid',
      titleKey: 'part2Title',
      defaultTitle: 'Part 2 - Tajwid Rules',
      instructionKey: 'part2Instruction',
      defaultInstruction:
        'Ask if student can define or give examples of the following rules from the reading or otherwise:',
      maxMarks: 40,
      groups: [
        {
          id: 'p2_qalqala_group',
          labelKey: 'p2QalqalaRule',
          defaultLabel: '1-Qalqala Letters & Rule',
          isGroupHeader: false,
          criteria: [
            {
              id: 'p2_qalqala_rule',
              numberPrefix: '1-',
              labelKey: 'p2QalqalaRule',
              defaultLabel: 'Qalqala Letters & Rule',
              isSubItem: false,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
          ],
        },
        {
          id: 'p2_full_mouth_group',
          labelKey: 'p2FullMouthLetters',
          defaultLabel: '2-Full-mouth letters',
          isGroupHeader: false,
          criteria: [
            {
              id: 'p2_full_mouth_letters',
              numberPrefix: '2-',
              labelKey: 'p2FullMouthLetters',
              defaultLabel: 'Full-mouth letters',
              isSubItem: false,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
          ],
        },
        {
          id: 'p2_ghunna_group',
          labelKey: 'p2Ghunna',
          defaultLabel: '3-Ghunna',
          isGroupHeader: false,
          criteria: [
            {
              id: 'p2_ghunna',
              numberPrefix: '3-',
              labelKey: 'p2Ghunna',
              defaultLabel: 'Ghunna',
              isSubItem: false,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
          ],
        },
        {
          id: 'p2_noon_saakin_group',
          numberPrefix: '4-',
          labelKey: 'p2NoonSaakinHeader',
          defaultLabel: '4-Noon Saakin/Tanween',
          isGroupHeader: true,
          criteria: [
            {
              id: 'p2_noon_ikhfa',
              labelKey: 'p2NoonIkhfa',
              defaultLabel: 'Ikhfa',
              isSubItem: true,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
            {
              id: 'p2_noon_idgham',
              labelKey: 'p2NoonIdgham',
              defaultLabel: 'Idgham',
              isSubItem: true,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
            {
              id: 'p2_noon_qalb',
              labelKey: 'p2NoonQalb',
              defaultLabel: 'Qalb',
              isSubItem: true,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
            {
              id: 'p2_noon_izhar',
              labelKey: 'p2NoonIzhar',
              defaultLabel: 'Izhar',
              isSubItem: true,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
          ],
        },
        {
          id: 'p2_meem_saakin_group',
          numberPrefix: '5-',
          labelKey: 'p2MeemSaakinHeader',
          defaultLabel: '5-Meem Saakin/Tanween',
          isGroupHeader: true,
          criteria: [
            {
              id: 'p2_meem_ikhfa_shafawi',
              labelKey: 'p2MeemIkhfaShafawi',
              defaultLabel: 'Ikhfa Shafawi',
              isSubItem: true,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
            {
              id: 'p2_meem_idgham_shafawi',
              labelKey: 'p2MeemIdghamShafawi',
              defaultLabel: 'Idgham Shafawi',
              isSubItem: true,
              maxPoints: 4,
              tiers: TAJWID_STANDARD_TIERS,
            },
          ],
        },
        {
          id: 'p2_madd_group',
          numberPrefix: '6-',
          labelKey: 'p2MaddHeader',
          defaultLabel: '6-Madd',
          isGroupHeader: true,
          criteria: [
            {
              id: 'p2_madd_muttasil_munfasil',
              labelKey: 'p2MaddMuttasilMunfasil',
              defaultLabel: 'Muttasil/Munfasil',
              isSubItem: true,
              maxPoints: 2,
              tiers: TAJWID_MADD_TIERS,
            },
            {
              id: 'p2_madd_laazim',
              labelKey: 'p2MaddLaazim',
              defaultLabel: 'Laazim',
              isSubItem: true,
              maxPoints: 2,
              tiers: TAJWID_MADD_TIERS,
            },
          ],
        },
      ],
    },
  ],
};

/**
 * Flattens all scored criteria for a rubric part.
 */
export function getPartCriteria(part: RubricPart): RubricCriterion[] {
  return part.groups.flatMap((group) => group.criteria);
}

/**
 * Finds the selected tier object for a criterion and tier key.
 */
export function getTierForCriterion(
  criterion: RubricCriterion,
  selectedKey: RubricTierKey | null | undefined
): RubricScoreTier | null {
  if (!selectedKey) return null;
  return criterion.tiers.find((tier) => tier.key === selectedKey) || null;
}

/**
 * Finds a criterion definition by ID across the entire rubric.
 */
export function findCriterionById(
  criterionId: string,
  rubric: RubricDefinition = TAHFIZ_NAZIRA_TAJWID_RUBRIC
): RubricCriterion | null {
  for (const part of rubric.parts) {
    for (const group of part.groups) {
      const found = group.criteria.find((c) => c.id === criterionId);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Clamps and rounds custom numeric points safely within [0, maxPoints].
 */
export function sanitizeCriterionPoints(rawPoints: number, maxPoints: number): number {
  if (!Number.isFinite(rawPoints)) return 0;
  const clamped = Math.min(Math.max(rawPoints, 0), maxPoints);
  return Math.round(clamped * 100) / 100;
}

/**
 * Canonical Single Source of Truth resolver for any criterion score entry
 * (handles preset tiers, custom numeric marks, legacy string entries, and empty values).
 */
export function resolveCriterionScore(
  criterion: RubricCriterion,
  rawEntry: CriterionScoreValue | undefined
): ResolvedCriterionScore {
  if (!rawEntry) {
    return {
      isScored: false,
      tierKey: null,
      points: 0,
      isCustom: false,
      matchedTier: null,
    };
  }

  // Backward-compatible legacy string tier format
  if (typeof rawEntry === 'string') {
    const matchedTier = getTierForCriterion(criterion, rawEntry);
    if (!matchedTier) {
      return {
        isScored: false,
        tierKey: null,
        points: 0,
        isCustom: false,
        matchedTier: null,
      };
    }
    return {
      isScored: true,
      tierKey: matchedTier.key,
      points: matchedTier.points,
      isCustom: false,
      matchedTier,
    };
  }

  if (typeof rawEntry === 'object') {
    if (rawEntry.isCustom) {
      const points = sanitizeCriterionPoints(Number(rawEntry.points), criterion.maxPoints);
      return {
        isScored: true,
        tierKey: null,
        points,
        isCustom: true,
        matchedTier: null,
      };
    }

    if (rawEntry.tierKey) {
      const matchedTier = getTierForCriterion(criterion, rawEntry.tierKey);
      if (matchedTier) {
        return {
          isScored: true,
          tierKey: matchedTier.key,
          points: matchedTier.points,
          isCustom: false,
          matchedTier,
        };
      }
    }

    if (typeof rawEntry.points === 'number' && Number.isFinite(rawEntry.points)) {
      const points = sanitizeCriterionPoints(rawEntry.points, criterion.maxPoints);
      return {
        isScored: true,
        tierKey: null,
        points,
        isCustom: true,
        matchedTier: null,
      };
    }
  }

  return {
    isScored: false,
    tierKey: null,
    points: 0,
    isCustom: false,
    matchedTier: null,
  };
}

/**
 * Pure canonical calculation for a single rubric part (Part 1 or Part 2).
 */
export function calculatePartSummary(
  part: RubricPart,
  scores: CriterionScoreMap
): PartScoreSummary {
  const criteria = getPartCriteria(part);
  let obtained = 0;
  let answeredCount = 0;

  criteria.forEach((criterion) => {
    const resolved = resolveCriterionScore(criterion, scores[criterion.id]);
    if (resolved.isScored) {
      obtained += resolved.points;
      answeredCount += 1;
    }
  });

  obtained = Math.round(obtained * 100) / 100;
  const maxMarks = part.maxMarks;
  const percentage = maxMarks > 0 ? Math.round((obtained / maxMarks) * 1000) / 10 : 0;

  return {
    partId: part.id,
    obtained,
    maxMarks,
    answeredCount,
    totalCriteriaCount: criteria.length,
    percentage,
  };
}

/**
 * Pure fallback grade evaluator using standard percentage ranges when no custom rules are passed.
 */
export function resolveSheetGrade(
  percentage: number,
  gradingRules: Array<{
    grade: string;
    title: string;
    minMark: number;
    maxMark: number;
    gradePoint: number;
    division: string;
    isPass: boolean;
    color: string;
  }> = []
): EvaluatedGradeResult {
  if (!gradingRules || gradingRules.length === 0) {
    if (percentage >= 80) {
      return { grade: 'Mumtaz', title: 'Outstanding', gradePoint: 5.0, division: '1st Star', isPass: true, color: 'emerald' };
    }
    if (percentage >= 65) {
      return { grade: 'Jayyid Jiddan', title: 'Very Good', gradePoint: 4.0, division: '1st Division', isPass: true, color: 'teal' };
    }
    if (percentage >= 50) {
      return { grade: 'Jayyid', title: 'Good', gradePoint: 3.0, division: '2nd Division', isPass: true, color: 'blue' };
    }
    if (percentage >= 33) {
      return { grade: 'Maqbool', title: 'Pass', gradePoint: 2.0, division: '3rd Division', isPass: true, color: 'amber' };
    }
    return { grade: 'Rasib', title: 'Fail', gradePoint: 0.0, division: 'Failed', isPass: false, color: 'rose' };
  }

  const matched = gradingRules.find(
    (rule) => percentage >= Number(rule.minMark) && percentage <= Number(rule.maxMark)
  );
  if (matched) {
    return {
      grade: matched.grade,
      title: matched.title,
      gradePoint: Number(matched.gradePoint) || 0,
      division: matched.division || matched.title,
      isPass: Boolean(matched.isPass),
      color: matched.color || 'accent',
    };
  }

  const fallback = gradingRules[gradingRules.length - 1];
  return {
    grade: fallback?.grade || '-',
    title: fallback?.title || '-',
    gradePoint: Number(fallback?.gradePoint) || 0,
    division: fallback?.division || '-',
    isPass: Boolean(fallback?.isPass),
    color: fallback?.color || 'neutral',
  };
}

/**
 * Single Source of Truth aggregator for the entire Nazira & Tajwid exam sheet.
 * Every view layer (summary bar, interactive cards, printable sheet, history table)
 * consumes this canonical pure calculation.
 */
export function calculateSheetScoreSummary(
  scores: CriterionScoreMap,
  gradingRules: Array<any> = [],
  rubric: RubricDefinition = TAHFIZ_NAZIRA_TAJWID_RUBRIC
): SheetScoreSummary {
  const part1 = rubric.parts[0];
  const part2 = rubric.parts[1];

  const part1Summary = calculatePartSummary(part1, scores);
  const part2Summary = calculatePartSummary(part2, scores);

  const totalObtained = part1Summary.obtained + part2Summary.obtained;
  const totalMax = rubric.totalMaxMarks;
  const percentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const answeredCount = part1Summary.answeredCount + part2Summary.answeredCount;
  const totalCriteriaCount = part1Summary.totalCriteriaCount + part2Summary.totalCriteriaCount;
  const completionPct =
    totalCriteriaCount > 0 ? Math.round((answeredCount / totalCriteriaCount) * 100) : 0;

  return {
    parts: {
      part1_nazirah: part1Summary,
      part2_tajwid: part2Summary,
    },
    part1Obtained: part1Summary.obtained,
    part1Max: part1Summary.maxMarks,
    part2Obtained: part2Summary.obtained,
    part2Max: part2Summary.maxMarks,
    totalObtained,
    totalMax,
    percentage,
    answeredCount,
    totalCriteriaCount,
    completionPct,
    isComplete: totalCriteriaCount > 0 && answeredCount === totalCriteriaCount,
    gradeResult: resolveSheetGrade(percentage, gradingRules),
  };
}

/**
 * Creates a clean empty score map for all rubric criteria.
 */
export function createEmptyScores(
  rubric: RubricDefinition = TAHFIZ_NAZIRA_TAJWID_RUBRIC
): CriterionScoreMap {
  const scores: CriterionScoreMap = {};
  rubric.parts.forEach((part) => {
    getPartCriteria(part).forEach((criterion) => {
      scores[criterion.id] = null;
    });
  });
  return scores;
}

/**
 * Creates an empty metadata object using today's ISO date and optional evaluator defaults.
 */
export function createEmptyMetadata(
  overrides: Partial<NaziraTajwidSheetMetadata> = {}
): NaziraTajwidSheetMetadata {
  const today = new Date().toISOString().slice(0, 10);
  return {
    examId: '',
    examName: '',
    studentId: '',
    studentFullName: '',
    juzGroupId: '',
    juzGroupName: '',
    teacherId: '',
    teacherName: '',
    evaluatorId: '',
    evaluatorName: '',
    evaluationDate: today,
    recitedPageRef: '',
    remarks: '',
    ...overrides,
  };
}

/**
 * Generates a collision-resistant tenant-safe sheet record ID.
 */
export function createSheetRecordId(): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `NTS-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`;
}

/**
 * Builds a complete empty Nazira & Tajwid evaluation draft.
 */
export function createEmptySheetDraft(
  tenantId: string,
  metadataOverrides: Partial<NaziraTajwidSheetMetadata> = {}
): NaziraTajwidSheetRecord {
  const now = new Date().toISOString();
  return {
    id: createSheetRecordId(),
    tenantId,
    rubricId: TAHFIZ_NAZIRA_TAJWID_RUBRIC.id,
    metadata: createEmptyMetadata(metadataOverrides),
    scores: createEmptyScores(),
    status: 'DRAFT',
    createdAt: now,
    updatedAt: now,
  };
}
