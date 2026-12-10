import React from 'react';
import { CopyIcon, FolderIcon } from '../Icons';
import type { CopyStatus, ErrorDiagnostic, ErrorTab } from './types';

export interface ErrorBoundarySingleViewProps {
  activeError: ErrorDiagnostic;
  isMultiError: boolean;
  selectedIndex: number;
  activeTab: ErrorTab;
  showRawStack: boolean;
  copyStatus: CopyStatus;
  onChangeTab: (tab: ErrorTab) => void;
  onToggleRawStack: () => void;
  onCopy: (type: CopyStatus, text: string) => void;
}

/**
 * Renders deep diagnostics (file location, error message, call stack trace,
 * React component tree, and runtime environment) for a single active exception.
 */
export default function ErrorBoundarySingleView({
  activeError,
  isMultiError,
  selectedIndex,
  activeTab,
  showRawStack,
  copyStatus,
  onChangeTab,
  onToggleRawStack,
  onCopy,
}: ErrorBoundarySingleViewProps) {
  return (
    <div className="space-y-4">
      {/* Culprit File Origin Banner */}
      <div className="p-4 @[520px]:p-5 rounded-2xl theme-bg-sub border-0 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full theme-bg-accent animate-pulse" />
            <span className="text-[11px] font-extrabold uppercase tracking-wider theme-text-secondary">
              Source File Location {isMultiError ? `(Error #${selectedIndex + 1})` : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onCopy('location', activeError.locationString)}
            className="text-[11px] font-semibold theme-accent hover:underline flex items-center gap-1 cursor-pointer border-0 bg-transparent"
            title="Copy file path and line number"
          >
            <CopyIcon className="w-3 h-3" />
            <span>{copyStatus === 'location' ? 'Path Copied!' : 'Copy Path'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 @[540px]:grid-cols-12 gap-3 items-center">
          <div className="@[540px]:col-span-8 p-3 rounded-xl theme-bg-surface border-0 font-mono text-xs font-bold theme-text-primary break-all select-text flex items-center gap-2.5">
            <FolderIcon className="w-4 h-4 theme-accent shrink-0" />
            <span className="truncate">{activeError.culpritFile}</span>
            {activeError.culpritLine && (
              <span className="px-2 py-0.5 rounded-md theme-bg-accent-soft theme-accent text-[11px] font-black shrink-0 border-0">
                Line {activeError.culpritLine}
                {activeError.culpritColumn ? `:${activeError.culpritColumn}` : ''}
              </span>
            )}
          </div>

          <div className="@[540px]:col-span-4 p-3 rounded-xl theme-bg-surface border-0 text-xs font-mono theme-text-secondary truncate select-text flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold tracking-wider theme-text-secondary shrink-0">
              Scope:
            </span>
            <span className="font-bold theme-accent truncate">
              &lt;{activeError.culpritFunction}&gt;
            </span>
          </div>
        </div>
      </div>

      {/* Error Message Box */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary">
            Error Message
          </span>
          <button
            type="button"
            onClick={() => onCopy('message', `${activeError.name}: ${activeError.message}`)}
            className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer flex items-center gap-1 border-0 bg-transparent"
          >
            <CopyIcon className="w-3 h-3" />
            <span>{copyStatus === 'message' ? 'Message Copied!' : 'Copy Message'}</span>
          </button>
        </div>

        <div className="p-3.5 @[520px]:p-4 rounded-2xl theme-bg-sub border-0 font-mono text-xs font-semibold theme-danger break-words select-text overflow-x-auto">
          <span className="font-black underline mr-2">{activeError.name}:</span>
          <span>{activeError.message}</span>
        </div>
      </div>

      {/* Diagnostics Tabs & Content */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between pb-1 gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onChangeTab('stack')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border-0 ${
                activeTab === 'stack'
                  ? 'theme-bg-accent theme-accent-text shadow-xs'
                  : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
              }`}
            >
              Call Stack Trace ({(activeError?.parsedFrames || []).length})
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('components')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border-0 ${
                activeTab === 'components'
                  ? 'theme-bg-accent theme-accent-text shadow-xs'
                  : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
              }`}
            >
              Component Tree
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('environment')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border-0 ${
                activeTab === 'environment'
                  ? 'theme-bg-accent theme-accent-text shadow-xs'
                  : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
              }`}
            >
              Environment
            </button>
          </div>

          {activeTab === 'stack' && (
            <button
              type="button"
              onClick={onToggleRawStack}
              className="text-[11px] font-semibold theme-text-secondary hover:theme-text-primary transition cursor-pointer border-0 bg-transparent"
            >
              {showRawStack ? 'Show Parsed Frames' : 'Show Raw Stack'}
            </button>
          )}
        </div>

        {activeTab === 'stack' && (
          <div className="p-3 rounded-2xl theme-bg-sub border-0 font-mono text-xs max-h-56 overflow-y-auto space-y-1.5 select-text">
            {showRawStack ? (
              <pre className="whitespace-pre-wrap theme-text-secondary text-[11px] leading-relaxed">
                {activeError.rawStack || 'No raw stack available'}
              </pre>
            ) : (activeError?.parsedFrames || []).length > 0 ? (
              activeError.parsedFrames.map((frame, idx) => (
                <div
                  key={idx}
                  className={`p-2 rounded-xl flex items-start justify-between gap-3 text-[11px] border-0 ${
                    !frame.isInternal
                      ? 'theme-bg-surface font-bold theme-text-primary'
                      : 'theme-bg-app/60 theme-text-secondary opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-2 truncate">
                    <span className="text-[10px] theme-text-secondary opacity-60 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="truncate">
                      <span className={!frame.isInternal ? 'theme-accent font-black' : ''}>
                        {frame.fnName}
                      </span>
                      <span className="theme-text-secondary ml-1 font-normal truncate block @[520px]:inline">
                        ({frame.file})
                      </span>
                    </div>
                  </div>
                  {frame.line && (
                    <span className="text-[10px] shrink-0 font-bold px-1.5 py-0.5 rounded theme-bg-app border-0">
                      L{frame.line}:{frame.column}
                    </span>
                  )}
                </div>
              ))
            ) : (
              <p className="text-xs theme-text-secondary p-2">No stack trace parsed.</p>
            )}
          </div>
        )}

        {activeTab === 'components' && (
          <div className="p-3 rounded-2xl theme-bg-sub border-0 font-mono text-xs max-h-56 overflow-y-auto select-text">
            {activeError.componentStack ? (
              <pre className="whitespace-pre-wrap text-[11px] theme-text-primary leading-relaxed">
                {activeError.componentStack}
              </pre>
            ) : (
              <p className="text-xs theme-text-secondary p-2">No component stack captured.</p>
            )}
          </div>
        )}

        {activeTab === 'environment' && (
          <div className="p-3 rounded-2xl theme-bg-sub border-0 text-xs space-y-2 select-text">
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl theme-bg-surface border-0">
                <span className="text-[10px] uppercase font-bold theme-text-secondary block">
                  Captured Route
                </span>
                <span className="font-mono font-bold theme-text-primary break-all">
                  {activeError.routePath || '/'}
                </span>
              </div>
              <div className="p-2.5 rounded-xl theme-bg-surface border-0">
                <span className="text-[10px] uppercase font-bold theme-text-secondary block">
                  Timestamp
                </span>
                <span className="font-medium theme-text-primary">{activeError.timestamp}</span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl theme-bg-surface border-0">
              <span className="text-[10px] uppercase font-bold theme-text-secondary block">
                User Agent
              </span>
              <span className="font-mono text-[11px] theme-text-secondary break-all">
                {activeError.userAgent}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
