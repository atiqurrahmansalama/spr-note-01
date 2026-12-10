import type React from 'react';

export type ErrorTab = 'all' | 'stack' | 'components' | 'environment';
export type CopyStatus = 'full' | 'summary' | 'location' | 'message' | `err_${number}` | null;

export interface ParsedStackFrame {
  fnName: string;
  file: string;
  line: string;
  column: string;
  isInternal: boolean;
  raw: string;
}

export interface ErrorDiagnostic {
  id: string;
  signature: string;
  name: string;
  message: string;
  errorType: string;
  culpritFile: string;
  culpritLine: string;
  culpritColumn: string;
  culpritFunction: string;
  locationString: string;
  parsedFrames: ParsedStackFrame[];
  rawStack: string;
  componentStack: string;
  currentUrl: string;
  routePath: string;
  userAgent: string;
  timestamp: string;
}

export interface ErrorBoundaryProps {
  children?: React.ReactNode;
  componentName?: string;
}

export interface ErrorBoundaryState {
  hasError: boolean;
  errors: ErrorDiagnostic[];
  selectedErrorIndex: number;
  activeTab: ErrorTab;
  copyStatus: CopyStatus;
  showRawStack: boolean;
  expandedStacks: Record<number, boolean>;
}
