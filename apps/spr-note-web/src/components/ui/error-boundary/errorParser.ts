import type React from 'react';
import type { ErrorDiagnostic, ParsedStackFrame } from './types';

function cleanFramePath(rawPath: string): string {
  if (!rawPath) return '';
  let cleaned = rawPath.trim();
  cleaned = cleaned.replace(/^\((.*)\)$/, '$1');
  cleaned = cleaned.replace(/^https?:\/\/[^/]+\//, '');
  cleaned = cleaned.replace(/\?[^:]*/, '');
  cleaned = cleaned.replace(/^(webpack-internal:\/\/\/|@fs\/)/, '');
  return cleaned;
}

function isSourceFramePath(file: string): boolean {
  if (!file || file.includes('node_modules')) return false;
  return (
    file.includes('src/') ||
    file.endsWith('.jsx') ||
    file.endsWith('.js') ||
    file.endsWith('.tsx') ||
    file.endsWith('.ts')
  );
}

/**
 * Parses error and component stack details into structured diagnostic information.
 */
export function parseErrorDetails(
  error: any,
  errorInfo: React.ErrorInfo | { componentStack?: string } | null = null,
  errorType = 'React Render Error'
): ErrorDiagnostic {
  const name = error?.name || (error instanceof Error ? error.constructor.name : 'RuntimeError');
  let message = 'An unexpected runtime error occurred.';

  if (typeof error === 'string') {
    message = error;
  } else if (error?.message) {
    message = String(error.message);
  } else if (error?.reason?.message) {
    message = String(error.reason.message);
  } else if (typeof error?.reason === 'string') {
    message = error.reason;
  }

  const stack = String(error?.stack || error?.reason?.stack || '');
  const componentStack = String(errorInfo?.componentStack || '');

  let culpritFile = '';
  let culpritLine = '';
  let culpritColumn = '';
  let culpritFunction = '';
  const parsedFrames: ParsedStackFrame[] = [];

  if (stack) {
    const lines = stack.split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const chromeMatch = line.match(/^at (?:(async )?([a-zA-Z0-9_$<>.]+)\s+)?\(?(.*?):(\d+):(\d+)\)?$/);
      const safariMatch = line.match(/^([a-zA-Z0-9_$<>.]*)@?(.*?):(\d+):(\d+)$/);

      const match = chromeMatch || safariMatch;
      if (!match) continue;

      const fnName = chromeMatch ? match[2] || 'anonymous' : safariMatch?.[1] || 'anonymous';
      const file = cleanFramePath(chromeMatch ? match[3] : safariMatch?.[2] || '');
      const lineNo = chromeMatch ? match[4] : safariMatch?.[3] || '';
      const colNo = chromeMatch ? match[5] : safariMatch?.[4] || '';

      const isInternal =
        file.includes('node_modules') ||
        file.includes('@vite') ||
        file.includes('chunk-') ||
        file.includes('react-dom') ||
        file.includes('vite/dist');

      parsedFrames.push({
        fnName,
        file,
        line: lineNo,
        column: colNo,
        isInternal,
        raw: line,
      });

      if (!culpritFile && !isInternal && isSourceFramePath(file)) {
        culpritFile = file;
        culpritLine = lineNo;
        culpritColumn = colNo;
        culpritFunction = fnName;
      }
    }
  }

  if (!culpritFile && componentStack) {
    const lines = componentStack.split('\n');
    for (const rawLine of lines) {
      const match = rawLine.match(/at\s+([a-zA-Z0-9_$<>.]+)\s+\(?(.*?):(\d+):(\d+)\)?/);
      if (!match) continue;
      const file = cleanFramePath(match[2]);
      if (isSourceFramePath(file)) {
        culpritFile = file;
        culpritLine = match[3];
        culpritColumn = match[4];
        culpritFunction = match[1];
        break;
      }
    }
  }

  if (!culpritFile && parsedFrames.length > 0) {
    culpritFile = parsedFrames[0].file;
    culpritLine = parsedFrames[0].line;
    culpritColumn = parsedFrames[0].column;
    culpritFunction = parsedFrames[0].fnName;
  }

  const locationString = culpritFile
    ? `${culpritFile}${culpritLine ? `:${culpritLine}` : ''}${culpritColumn ? `:${culpritColumn}` : ''}`
    : 'Unknown location';

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const routePath =
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '';
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
  const timestamp = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    signature: `${name}_${message}_${culpritFile}_${culpritLine}`,
    name,
    message,
    errorType,
    culpritFile: culpritFile || 'Unknown Source File',
    culpritLine,
    culpritColumn,
    culpritFunction: culpritFunction || 'Unknown Scope',
    locationString,
    parsedFrames,
    rawStack: stack,
    componentStack: componentStack.trim(),
    currentUrl,
    routePath,
    userAgent,
    timestamp,
  };
}

/**
 * Builds a unified Markdown diagnostic report for one or multiple caught exceptions.
 */
export function buildMultiMarkdownReport(diagnosticsList: ErrorDiagnostic[]): string {
  if (!diagnosticsList || diagnosticsList.length === 0) return '# No Error Details';

  if (diagnosticsList.length === 1) {
    const diag = diagnosticsList[0];
    const appFrames = (diag.parsedFrames || []).filter((f) => !f.isInternal && f.file);
    const formattedAppStack =
      appFrames.length > 0
        ? appFrames
            .map(
              (f, i) =>
                `  ${i + 1}. at <${f.fnName}> (${f.file}${f.line ? `:${f.line}:${f.column}` : ''})`
            )
            .join('\n')
        : null;

    const compHierarchy = (diag.componentStack || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.startsWith('at ') &&
          !l.includes('node_modules') &&
          !l.includes('div') &&
          !l.includes('Suspense')
      )
      .slice(0, 5)
      .map((l) => `  - ${l}`)
      .join('\n');

    const sections = [
      `# Bug Report: ${diag.name}`,
      `**Message:** ${diag.message}`,
      `**Location:** \`${diag.locationString}\``,
      `**Component Scope:** \`<${diag.culpritFunction} />\``,
      `**Route:** \`${diag.routePath || '/'}\``,
      `**Error Type:** ${diag.errorType}`,
    ];

    if (formattedAppStack) {
      sections.push('', '## Application Call Stack', '```text', formattedAppStack, '```');
    }
    if (compHierarchy) {
      sections.push('', '## Component Hierarchy', '```text', compHierarchy, '```');
    }
    return sections.join('\n');
  }

  const headRoute = diagnosticsList[0]?.routePath || '/';
  const reportLines = [
    `# Bug Report: ${diagnosticsList.length} Application Exceptions Caught`,
    `**Captured Route:** \`${headRoute}\``,
    `**Total Exceptions:** ${diagnosticsList.length}`,
    `**Captured At:** ${diagnosticsList[0]?.timestamp || new Date().toLocaleTimeString()}`,
    '',
  ];

  diagnosticsList.forEach((diag, index) => {
    const num = index + 1;
    reportLines.push(
      '---',
      `### [Exception ${num}/${diagnosticsList.length}] ${diag.name}: ${diag.message}`,
      `- **Location:** \`${diag.locationString}\``,
      `- **Component Scope:** \`<${diag.culpritFunction} />\``,
      `- **Error Type:** ${diag.errorType}`,
      `- **Timestamp:** ${diag.timestamp}`
    );

    const appFrames = (diag.parsedFrames || []).filter((f) => !f.isInternal && f.file);
    if (appFrames.length > 0) {
      reportLines.push(
        '',
        '```text',
        appFrames
          .map(
            (f, i) =>
              `  ${i + 1}. at <${f.fnName}> (${f.file}${f.line ? `:${f.line}:${f.column}` : ''})`
          )
          .join('\n'),
        '```'
      );
    }
    reportLines.push('');
  });

  return reportLines.join('\n');
}

export function buildShortErrorSummary(diagnosticsList: ErrorDiagnostic[]): string {
  return diagnosticsList
    .map((e, i) => `[#${i + 1}] ${e.name}: ${e.message} (Location: ${e.locationString})`)
    .join('\n');
}
