import { TemplateMergeEngine } from '@/components/print/model/templates/TemplateMergeEngine';
import { ErpDataProvider } from '@/components/print/model/templates/ErpDataProvider';
import { SAMPLE_PREVIEW_CONTEXT } from './notificationScopeRegistry';

function evaluateConditionBlocks(
  rawText: string,
  ctx: Record<string, any>,
  lookup: Map<string, any>
): string {
  let processed = rawText;
  let prev = '';
  let iterations = 0;
  while (processed !== prev && iterations < 10) {
    prev = processed;
    iterations += 1;
    processed = processed.replace(
      /\{\{#(if|unless)\s+([\s\S]+?)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/(?:if|unless)\}\}/gi,
      (_, condType, expr, ifBody, elseBody = '') => {
        const isUnless = String(condType).toLowerCase() === 'unless';
        const rawCond = TemplateMergeEngine.evaluateCondition(String(expr).trim(), ctx, lookup);
        const passed = isUnless ? !rawCond : rawCond;
        return passed ? ifBody : elseBody;
      }
    );
  }
  return processed;
}

/**
 * Reuses DocLab Studio's TemplateMergeEngine + ErpDataProvider to evaluate
 * both {{double_brace}} (with filters & {{#if}} blocks) and legacy {single_brace}
 * notification templates instantaneously on the frontend.
 */
export function mergeNotificationTemplate(
  rawText: string,
  dataContext: Record<string, any> = SAMPLE_PREVIEW_CONTEXT
): string {
  if (!rawText) return '';

  const ctx = { ...SAMPLE_PREVIEW_CONTEXT, ...dataContext };
  const lookup = ErpDataProvider.buildLookupContext(ctx);

  // 1. Evaluate template conditionals ({{#if ...}}...{{else}}...{{/if}}) via DocLab's TemplateMergeEngine
  const preProcessed = evaluateConditionBlocks(rawText, ctx, lookup);

  // 2. Evaluate DocLab {{token|filter}} expressions cleanly
  let evaluated = TemplateMergeEngine.interpolateString(preProcessed, ctx, lookup, {
    preserveUnresolvedTokens: true,
  });

  // 3. Support legacy single-brace {token} or {token|default:...} placeholders identically to backend
  evaluated = evaluated.replace(/\{([a-zA-Z0-9_.\-:|\s"']+)\}/g, (fullMatch, inner) => {
    const normalizedDouble = `{{${String(inner).trim()}}}`;
    const resolved = TemplateMergeEngine.interpolateString(normalizedDouble, ctx, lookup, {
      preserveUnresolvedTokens: true,
    });
    if (resolved === normalizedDouble) {
      return fullMatch;
    }
    return resolved;
  });

  return evaluated;
}

/**
 * Computes SMS GSM vs Unicode segmentation metrics accurately.
 */
export function computeSmsMetrics(message: string): {
  charCount: number;
  isUnicode: boolean;
  segmentLimit: number;
  smsSegments: number;
} {
  const safeText = String(message || '');
  const charCount = safeText.length;
  const isUnicode = /[^\u0000-\u007f]/.test(safeText);
  const segmentLimit = isUnicode ? 70 : 160;
  const smsSegments = charCount > 0 ? Math.ceil(charCount / segmentLimit) : 1;
  return { charCount, isUnicode, segmentLimit, smsSegments };
}
