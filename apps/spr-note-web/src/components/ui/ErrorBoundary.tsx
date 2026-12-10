import React from 'react';
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  RefreshIcon,
} from './Icons';
import CustomButton from './CustomButton';
import ErrorBoundaryMultiView from './error-boundary/ErrorBoundaryMultiView';
import ErrorBoundarySingleView from './error-boundary/ErrorBoundarySingleView';
import {
  buildMultiMarkdownReport,
  buildShortErrorSummary,
  parseErrorDetails,
} from './error-boundary/errorParser';
import type { CopyStatus, ErrorBoundaryProps, ErrorBoundaryState } from './error-boundary/types';

export type { ErrorBoundaryProps, ErrorDiagnostic } from './error-boundary/types';

/**
 * Application-wide and widget-scoped ErrorBoundary with structured call-stack parsing,
 * multi-exception aggregation, borderless soft-surface diagnostics, and container queries.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errors: [],
      selectedErrorIndex: 0,
      activeTab: 'all',
      copyStatus: null,
      showRawStack: false,
      expandedStacks: {},
    };
  }

  static getDerivedStateFromError(error: any): Partial<ErrorBoundaryState> {
    const parsed = parseErrorDetails(error, null, 'React Render Error');
    return { hasError: true, errors: [parsed] };
  }

  componentDidMount() {
    window.addEventListener('error', this.handleWindowError);
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
    window.addEventListener('spr_report_error', this.handleCustomReportedError as EventListener);
  }

  componentWillUnmount() {
    window.removeEventListener('error', this.handleWindowError);
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection);
    window.removeEventListener('spr_report_error', this.handleCustomReportedError as EventListener);
    if (this.copyResetTimer) clearTimeout(this.copyResetTimer);
  }

  addErrorToState = (error: any, errorInfo: React.ErrorInfo | null, errorType: string) => {
    const parsed = parseErrorDetails(error, errorInfo, errorType);
    this.setState((prev) => {
      const exists = prev.errors.some((e) => e.signature === parsed.signature);
      if (exists) return null;

      const nextErrors = [...prev.errors, parsed];
      return {
        ...prev,
        hasError: true,
        errors: nextErrors,
        activeTab: nextErrors.length > 1 ? 'all' : 'stack',
      };
    });
  };

  handleWindowError = (event: ErrorEvent) => {
    if (event?.error) {
      this.addErrorToState(event.error, null, 'Global Window Error');
    } else if (event?.message) {
      this.addErrorToState(
        { name: 'GlobalError', message: event.message },
        null,
        'Global Window Error'
      );
    }
  };

  handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event?.reason;
    this.addErrorToState(
      reason || new Error('Unhandled Promise Rejection'),
      null,
      'Unhandled Promise Rejection'
    );
  };

  handleCustomReportedError = (event: CustomEvent<any>) => {
    if (event?.detail?.error) {
      this.addErrorToState(
        event.detail.error,
        event.detail.errorInfo || null,
        event.detail.errorType || 'Application Error'
      );
    }
  };

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[ErrorBoundary] Captured unhandled error:', error, errorInfo);
    this.addErrorToState(error, errorInfo, 'React Render Error');
  }

  handleReload = () => {
    window.location.reload();
  };

  handleNavigateHome = () => {
    window.location.href = '/';
  };

  handleReset = () => {
    this.setState({
      hasError: false,
      errors: [],
      selectedErrorIndex: 0,
      activeTab: 'all',
      copyStatus: null,
      showRawStack: false,
      expandedStacks: {},
    });
  };

  handleCopy = (type: CopyStatus, text: string) => {
    if (!text) return;
    navigator.clipboard
      .writeText(text)
      .then(() => {
        this.setState({ copyStatus: type });
        if (this.copyResetTimer) clearTimeout(this.copyResetTimer);
        this.copyResetTimer = setTimeout(() => this.setState({ copyStatus: null }), 2500);
      })
      .catch((err) => {
        console.error('Failed to copy to clipboard:', err);
      });
  };

  toggleStackExpand = (idx: number) => {
    this.setState((prev) => ({
      expandedStacks: {
        ...prev.expandedStacks,
        [idx]: !prev.expandedStacks[idx],
      },
    }));
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const errors =
      this.state.errors.length > 0
        ? this.state.errors
        : [parseErrorDetails(new Error('A runtime error interrupted view rendering.'))];
    const isMultiError = errors.length > 1;
    const selectedIndex = Math.min(Math.max(0, this.state.selectedErrorIndex), errors.length - 1);
    const activeError = errors[selectedIndex] || errors[0];
    const combinedMarkdown = buildMultiMarkdownReport(errors);
    const shortSummary = buildShortErrorSummary(errors);
    const { componentName } = this.props;

    return (
      <div className="min-h-screen theme-bg-main flex items-center justify-center p-3 sm:p-6 theme-text-primary select-none overflow-y-auto">
        <div className="@container w-full max-w-3xl theme-bg-surface border-0 rounded-3xl p-5 @[540px]:p-8 shadow-2xl space-y-6 animate-fade-in my-auto">
          {/* Top Header */}
          <div className="flex flex-col @[560px]:flex-row items-start @[560px]:items-center justify-between gap-4 pb-2">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl theme-bg-danger-soft theme-danger border-0 flex items-center justify-center shrink-0">
                <AlertTriangleIcon className="w-6 h-6 theme-danger" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg @[540px]:text-xl font-black theme-text-primary tracking-tight">
                    {isMultiError ? 'Application Exceptions Caught' : 'Application Exception Caught'}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase theme-bg-danger-soft theme-danger border-0">
                    {isMultiError ? `${errors.length} Errors Caught` : activeError.name}
                  </span>
                  {componentName && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold theme-bg-app theme-text-secondary border-0">
                      {componentName}
                    </span>
                  )}
                </div>
                <p className="text-xs theme-text-secondary mt-0.5">
                  {isMultiError
                    ? `${errors.length} runtime exceptions occurred during execution. All diagnostic insights are listed below.`
                    : 'A runtime error interrupted view rendering. File location and diagnostic insights are detailed below.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0 self-stretch @[560px]:self-auto justify-end">
              <CustomButton
                type="button"
                variant={this.state.copyStatus === 'summary' ? 'primary' : 'secondary'}
                size="xs"
                icon={this.state.copyStatus === 'summary' ? CheckIcon : undefined}
                onClick={() => this.handleCopy('summary', shortSummary)}
                title="Copy short summary of all errors for quick sharing"
              >
                {this.state.copyStatus === 'summary' ? 'Summary Copied!' : 'Copy Summary'}
              </CustomButton>

              <CustomButton
                type="button"
                variant="primary"
                size="xs"
                icon={this.state.copyStatus === 'full' ? CheckIcon : CopyIcon}
                onClick={() => this.handleCopy('full', combinedMarkdown)}
                title="Copy clean structured markdown report containing all caught exceptions"
              >
                {this.state.copyStatus === 'full'
                  ? isMultiError
                    ? 'All Errors Copied!'
                    : 'Report Copied!'
                  : isMultiError
                  ? `Copy All (${errors.length}) Errors`
                  : 'Copy Clean Report'}
              </CustomButton>
            </div>
          </div>

          {/* Multi-Error Switcher */}
          {isMultiError && (
            <div className="space-y-2 p-3 rounded-2xl theme-bg-sub border-0">
              <div className="flex items-center justify-between gap-2 flex-wrap pb-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full theme-bg-danger animate-pulse" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider theme-text-secondary">
                    Caught Errors ({errors.length})
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={selectedIndex === 0}
                    onClick={() =>
                      this.setState((prev) => ({
                        selectedErrorIndex: Math.max(0, prev.selectedErrorIndex - 1),
                        activeTab: 'stack',
                      }))
                    }
                    className="p-1.5 rounded-lg border-0 theme-bg-surface hover:theme-bg-elevated disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
                    title="Previous Error"
                  >
                    <ChevronLeftIcon className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-bold px-2 theme-text-secondary">
                    {selectedIndex + 1} of {errors.length}
                  </span>
                  <button
                    type="button"
                    disabled={selectedIndex === errors.length - 1}
                    onClick={() =>
                      this.setState((prev) => ({
                        selectedErrorIndex: Math.min(errors.length - 1, prev.selectedErrorIndex + 1),
                        activeTab: 'stack',
                      }))
                    }
                    className="p-1.5 rounded-lg border-0 theme-bg-surface hover:theme-bg-elevated disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
                    title="Next Error"
                  >
                    <ChevronRightIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => this.setState({ activeTab: 'all' })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 border-0 ${
                    this.state.activeTab === 'all'
                      ? 'theme-bg-accent theme-accent-text shadow-xs'
                      : 'theme-bg-surface theme-text-secondary hover:theme-text-primary'
                  }`}
                >
                  <span>All Errors (Unified View)</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black theme-bg-accent-soft theme-accent">
                    {errors.length}
                  </span>
                </button>

                {errors.map((err, idx) => {
                  const isSelected = this.state.activeTab !== 'all' && selectedIndex === idx;
                  return (
                    <button
                      key={err.id || idx}
                      type="button"
                      onClick={() =>
                        this.setState({
                          selectedErrorIndex: idx,
                          activeTab: this.state.activeTab === 'all' ? 'stack' : this.state.activeTab,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 max-w-[240px] truncate border-0 ${
                        isSelected
                          ? 'theme-bg-accent theme-accent-text shadow-xs'
                          : 'theme-bg-surface theme-text-secondary hover:theme-text-primary'
                      }`}
                      title={`${err.name}: ${err.message} (${err.locationString})`}
                    >
                      <span className="text-[10px] opacity-75 font-mono">#{idx + 1}</span>
                      <span className="truncate">
                        {err.name}: {err.message}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Diagnostics Body */}
          {isMultiError && this.state.activeTab === 'all' ? (
            <ErrorBoundaryMultiView
              errors={errors}
              expandedStacks={this.state.expandedStacks}
              copyStatus={this.state.copyStatus}
              combinedMarkdown={combinedMarkdown}
              onCopy={this.handleCopy}
              onToggleStack={this.toggleStackExpand}
            />
          ) : (
            <ErrorBoundarySingleView
              activeError={activeError}
              isMultiError={isMultiError}
              selectedIndex={selectedIndex}
              activeTab={this.state.activeTab}
              showRawStack={this.state.showRawStack}
              copyStatus={this.state.copyStatus}
              onChangeTab={(tab) => this.setState({ activeTab: tab })}
              onToggleRawStack={() =>
                this.setState((prev) => ({ showRawStack: !prev.showRawStack }))
              }
              onCopy={this.handleCopy}
            />
          )}

          {/* Bottom Actions */}
          <div className="flex flex-col @[500px]:flex-row items-center justify-between gap-3 pt-2">
            <CustomButton type="button" variant="secondary" size="sm" onClick={this.handleNavigateHome}>
              Go to Dashboard
            </CustomButton>

            <div className="flex items-center gap-3 w-full @[500px]:w-auto justify-end">
              <CustomButton type="button" variant="ghost" size="sm" onClick={this.handleReset}>
                Try Again
              </CustomButton>
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={RefreshIcon}
                onClick={this.handleReload}
              >
                Reload Application
              </CustomButton>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
