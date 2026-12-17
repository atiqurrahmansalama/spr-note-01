/**
 * Nazira & Tajwid Exam Rubric Sheet — TypeScript Domain Contracts
 */

export type RubricTierKey = 'poor' | 'fair' | 'good' | 'excellent';

export interface RubricScoreTier {
  key: RubricTierKey;
  labelKey: string;
  defaultLabel: string;
  points: number;
}

export interface RubricCriterion {
  id: string;
  numberPrefix?: string;
  labelKey: string;
  defaultLabel: string;
  isSubItem: boolean;
  maxPoints: number;
  tiers: RubricScoreTier[];
}

export interface RubricSectionGroup {
  id: string;
  numberPrefix?: string;
  labelKey: string;
  defaultLabel: string;
  isGroupHeader: boolean;
  criteria: RubricCriterion[];
}

export interface RubricPart {
  id: 'part1_nazirah' | 'part2_tajwid';
  titleKey: string;
  defaultTitle: string;
  instructionKey: string;
  defaultInstruction: string;
  maxMarks: number;
  groups: RubricSectionGroup[];
}

export interface RubricDefinition {
  id: string;
  titleKey: string;
  defaultTitle: string;
  subtitleKey: string;
  defaultSubtitle: string;
  totalMaxMarks: number;
  parts: RubricPart[];
}

export interface CriterionScoreEntry {
  tierKey: RubricTierKey | null;
  points: number;
  isCustom?: boolean;
}

export type CriterionScoreValue = CriterionScoreEntry | RubricTierKey | null;

export type CriterionScoreMap = Record<string, CriterionScoreValue>;

export interface ResolvedCriterionScore {
  isScored: boolean;
  tierKey: RubricTierKey | null;
  points: number;
  isCustom: boolean;
  matchedTier: RubricScoreTier | null;
}

export interface NaziraTajwidSheetMetadata {
  examId: string;
  examName: string;
  studentId: string;
  studentFullName: string;
  juzGroupId: string;
  juzGroupName: string;
  teacherId: string;
  teacherName: string;
  evaluatorId: string;
  evaluatorName: string;
  evaluationDate: string;
  recitedPageRef: string;
  remarks: string;
}

export interface NaziraTajwidSheetRecord {
  id: string;
  tenantId: string;
  rubricId: string;
  metadata: NaziraTajwidSheetMetadata;
  scores: CriterionScoreMap;
  status: 'DRAFT' | 'FINALIZED';
  createdAt: string;
  updatedAt: string;
}

export interface PartScoreSummary {
  partId: RubricPart['id'];
  obtained: number;
  maxMarks: number;
  answeredCount: number;
  totalCriteriaCount: number;
  percentage: number;
}

export interface EvaluatedGradeResult {
  grade: string;
  title: string;
  gradePoint: number;
  division: string;
  isPass: boolean;
  color: string;
}

export interface SheetScoreSummary {
  parts: Record<RubricPart['id'], PartScoreSummary>;
  part1Obtained: number;
  part1Max: number;
  part2Obtained: number;
  part2Max: number;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  answeredCount: number;
  totalCriteriaCount: number;
  completionPct: number;
  isComplete: boolean;
  gradeResult: EvaluatedGradeResult;
}

export type SheetWorkspaceTab = 'evaluate' | 'official_sheet' | 'saved_records';
export type OfficialPrintMode = 'filled' | 'blank';

export interface SelectOptionItem {
  value: string;
  label: string;
  subLabel?: string;
  [key: string]: unknown;
}
