import React from 'react';
import { ChevronDownIcon, CopyIcon, FolderIcon } from '../Icons';
import type { CopyStatus, ErrorDiagnostic } from './types';

export interface ErrorBoundaryMultiViewProps {
  errors: ErrorDiagnostic[];
  expandedStacks: Record<number, boolean>;
  copyStatus: CopyStatus;
  combinedMarkdown: string;
  onCopy: (type: CopyStatus, text: string) => void;
  onToggleStack: (idx: number) => void;
}

/**
 * Renders the unified multi-error diagnostics accordion view when multiple
 * uncaught exceptions have accumulated inside the ErrorBoundary.
 */
export default function ErrorBoundaryMultiView({
  errors,
  expandedStacks,
  copyStatus,
  combinedMarkdown,
  onCopy,
  onToggleStack,
}: ErrorBoundaryMultiViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="text-xs font-extrabold uppercase tracking-wider theme-text-secondary">
          All Detected Exceptions ({errors.length})
        </span>
        <button
          type="button"
          onClick={() => onCopy('full', combinedMarkdown)}
          className="text-[11px] font-semibold theme-accent hover:underline flex items-center gap-1 cursor-pointer border-0 bg-transparent"
        >
          <CopyIcon className="w-3 h-3" />
          <span>Copy All Details</span>
        </button>
      </div>

      <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
        {errors.map((err, idx) => {
          const isExpanded = Boolean(expandedStacks[idx]);
          const appFrames = (err.parsedFrames || []).filter((f) => !f.isInternal && f.file);

          return (
            <div
              key={err.id || idx}
              className="p-4 rounded-2xl theme-bg-sub border-0 space-y-3 shadow-xs"
            >
              <div className="flex items-start @[520px]:items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-5 h-5 rounded-lg theme-bg-danger-soft theme-danger border-0 text-[11px] font-black flex items-center justify-center font-mono">
                    {idx + 1}
                  </span>
                  <span className="font-mono text-xs font-black theme-danger">{err.name}</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold theme-bg-surface border-0 theme-text-secondary">
                    {err.errorType}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono theme-text-secondary">{err.timestamp}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onCopy(
                        `err_${idx}`,
                        `**${err.name}:** ${err.message}\n**Location:** \`${err.locationString}\``
                      )
                    }
                    className="text-[11px] font-semibold theme-accent hover:underline flex items-center gap-1 cursor-pointer ml-1 border-0 bg-transparent"
                    title="Copy this single error"
                  >
                    <CopyIcon className="w-3 h-3" />
                    <span>{copyStatus === `err_${idx}` ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="p-2.5 rounded-xl theme-bg-surface border-0 font-mono text-xs font-bold theme-text-primary break-all select-text flex items-center gap-2 flex-wrap">
                <FolderIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span className="truncate flex-1">{err.culpritFile}</span>
                {err.culpritLine && (
                  <span className="px-2 py-0.5 rounded-md theme-bg-accent-soft theme-accent text-[10px] font-black shrink-0 border-0">
                    Line {err.culpritLine}:{err.culpritColumn || '0'}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-md theme-bg-app border-0 text-[10px] font-mono theme-text-secondary shrink-0">
                  &lt;{err.culpritFunction}&gt;
                </span>
              </div>

              <div className="p-3 rounded-xl theme-bg-surface border-0 font-mono text-xs font-semibold theme-danger break-words select-text">
                {err.message}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => onToggleStack(idx)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold theme-bg-surface border-0 theme-text-secondary hover:theme-text-primary transition cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span>Call Stack Details</span>
                    <span className="text-[10px] opacity-60 font-mono">
                      ({appFrames.length} application frames)
                    </span>
                  </span>
                  <ChevronDownIcon
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="mt-2 p-3 rounded-xl theme-bg-surface border-0 font-mono text-[11px] max-h-44 overflow-y-auto space-y-1.5 select-text animate-fade-in">
                    {appFrames.length > 0 ? (
                      appFrames.map((frame, fIdx) => (
                        <div
                          key={fIdx}
                          className="flex items-start justify-between gap-2 p-2 rounded-lg theme-bg-app border-0"
                        >
                          <div className="truncate">
                            <span className="theme-accent font-black">
                              #{fIdx + 1} {frame.fnName}
                            </span>
                            <span className="theme-text-secondary ml-1 font-normal">
                              ({frame.file})
                            </span>
                          </div>
                          {frame.line && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded theme-bg-surface border-0 shrink-0">
                              L{frame.line}:{frame.column}
                            </span>
                          )}
                        </div>
                      ))
                    ) : (
                      <pre className="whitespace-pre-wrap theme-text-secondary text-[10px] leading-relaxed">
                        {err.rawStack || 'No parsed application frames.'}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
