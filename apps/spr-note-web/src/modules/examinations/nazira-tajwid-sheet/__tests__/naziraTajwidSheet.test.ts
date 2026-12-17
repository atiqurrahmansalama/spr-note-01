import {
  calculateSheetScoreSummary,
  createEmptyScores,
  getPartCriteria,
  resolveCriterionScore,
  sanitizeCriterionPoints,
  TAHFIZ_NAZIRA_TAJWID_RUBRIC,
} from '../rubric/naziraTajwidRubric';
import { en } from '../locales/en';
import { bn } from '../locales/bn';
import { ar } from '../locales/ar';
import { ur } from '../locales/ur';
import { CriterionScoreMap } from '../types';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message} (expected: ${String(expected)}, actual: ${String(actual)})`);
  }
}

function assertDeepArrayEqual(actual: string[], expected: string[], message: string): void {
  if (actual.length !== expected.length || actual.some((val, idx) => val !== expected[idx])) {
    throw new Error(`${message} (mismatch detected)`);
  }
}

console.log('Testing Nazira & Tajwid Exam Sheet Module...');

// 1. Verify Rubric Structure Totals (60 + 40 = 100)
const part1 = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts[0];
const part2 = TAHFIZ_NAZIRA_TAJWID_RUBRIC.parts[1];
const part1Criteria = getPartCriteria(part1);
const part2Criteria = getPartCriteria(part2);

assertEqual(part1.maxMarks, 60, 'Part 1 (Nazirah) max marks must be 60');
assertEqual(part2.maxMarks, 40, 'Part 2 (Tajwid Rules) max marks must be 40');
assertEqual(TAHFIZ_NAZIRA_TAJWID_RUBRIC.totalMaxMarks, 100, 'Total max marks must be 100');

const part1SumOfMax = part1Criteria.reduce((acc, c) => acc + c.maxPoints, 0);
const part2SumOfMax = part2Criteria.reduce((acc, c) => acc + c.maxPoints, 0);
assertEqual(part1SumOfMax, 60, 'Part 1 criteria maxPoints must sum to 60');
assertEqual(part2SumOfMax, 40, 'Part 2 criteria maxPoints must sum to 40');
assertEqual(part1Criteria.length, 6, 'Part 1 must have 6 scored criteria');
assertEqual(part2Criteria.length, 11, 'Part 2 must have 11 scored criteria');

// 2. Verify Empty Score Aggregation
const emptyScores = createEmptyScores();
const emptySummary = calculateSheetScoreSummary(emptyScores);
assertEqual(emptySummary.totalObtained, 0, 'Empty sheet must total 0');
assertEqual(emptySummary.answeredCount, 0, 'Empty sheet must have 0 answered');
assertEqual(emptySummary.totalCriteriaCount, 17, 'Total criteria count must be 17');
assertEqual(emptySummary.isComplete, false, 'Empty sheet is not complete');

// 3. Verify Maximum Score Aggregation
const maxScores: CriterionScoreMap = { ...emptyScores };
part1Criteria.forEach((c) => {
  maxScores[c.id] = c.tiers[c.tiers.length - 1].key;
});
part2Criteria.forEach((c) => {
  maxScores[c.id] = c.tiers[c.tiers.length - 1].key;
});

const maxSummary = calculateSheetScoreSummary(maxScores);
assertEqual(maxSummary.part1Obtained, 60, 'Max Part 1 must be 60');
assertEqual(maxSummary.part2Obtained, 40, 'Max Part 2 must be 40');
assertEqual(maxSummary.totalObtained, 100, 'Max total must be 100');
assertEqual(maxSummary.percentage, 100, 'Max percentage must be 100');
assertEqual(maxSummary.isComplete, true, 'All criteria scored must mark isComplete=true');
assertEqual(maxSummary.gradeResult.isPass, true, '100% must pass');

// 4. Verify Minimum ("Poor") Score Aggregation (6*1 + 11*0 = 6)
const minScores: CriterionScoreMap = { ...emptyScores };
part1Criteria.forEach((c) => {
  minScores[c.id] = 'poor';
});
part2Criteria.forEach((c) => {
  minScores[c.id] = 'poor';
});
const minSummary = calculateSheetScoreSummary(minScores);
assertEqual(minSummary.part1Obtained, 6, 'All Poor in Part 1 must equal 6');
assertEqual(minSummary.part2Obtained, 0, 'All Poor in Part 2 must equal 0');
assertEqual(minSummary.totalObtained, 6, 'All Poor total must equal 6');

// 5. Verify Custom Numeric Marks + Mixed Preset/Custom Aggregation + Clamping
const mixedScores: CriterionScoreMap = {
  ...emptyScores,
  p1_makharij: { tierKey: null, points: 7.5, isCustom: true },
  p1_fluency: 'good', // legacy string preset = 5
  p2_qalqala_rule: { tierKey: null, points: 3, isCustom: true },
  p2_madd_laazim: { tierKey: null, points: 99, isCustom: true }, // should clamp to max 2
};
const mixedSummary = calculateSheetScoreSummary(mixedScores);
assertEqual(mixedSummary.part1Obtained, 12.5, 'Part 1 mixed (7.5 + 5) must equal 12.5');
assertEqual(mixedSummary.part2Obtained, 5, 'Part 2 mixed (3 + clamped 2) must equal 5');
assertEqual(mixedSummary.totalObtained, 17.5, 'Mixed total must equal 17.5');
assertEqual(mixedSummary.answeredCount, 4, 'Mixed answered count must be 4');
assertEqual(sanitizeCriterionPoints(-5, 4), 0, 'Negative custom mark must clamp to 0');

const customResolved = resolveCriterionScore(part2Criteria[0], mixedScores.p2_qalqala_rule);
assertEqual(customResolved.isScored, true, 'Custom score must mark isScored=true');
assertEqual(customResolved.isCustom, true, 'Custom score must mark isCustom=true');
assertEqual(customResolved.points, 3, 'Custom score points must equal 3');

// 6. Verify 4-Language Localization Parity
const enKeys = Object.keys(en).sort();
const bnKeys = Object.keys(bn).sort();
const arKeys = Object.keys(ar).sort();
const urKeys = Object.keys(ur).sort();

assertEqual(enKeys.length > 0, true, 'English locale must not be empty');
assertDeepArrayEqual(bnKeys, enKeys, 'Bengali keys must match English keys 100%');
assertDeepArrayEqual(arKeys, enKeys, 'Arabic keys must match English keys 100%');
assertDeepArrayEqual(urKeys, enKeys, 'Urdu keys must match English keys 100%');

enKeys.forEach((key) => {
  assertEqual(String((en as Record<string, string>)[key]).trim().length > 0, true, `en.${key} empty`);
  assertEqual(String((bn as Record<string, string>)[key]).trim().length > 0, true, `bn.${key} empty`);
  assertEqual(String((ar as Record<string, string>)[key]).trim().length > 0, true, `ar.${key} empty`);
  assertEqual(String((ur as Record<string, string>)[key]).trim().length > 0, true, `ur.${key} empty`);
});

console.log(
  `[PASS] Nazira & Tajwid Sheet rubric, score aggregation, and 4-language parity verified (${enKeys.length} keys).`
);
