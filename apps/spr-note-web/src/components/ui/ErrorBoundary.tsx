import React from 'react';
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
} from './Icons';
import CustomButton from './CustomButton';
import ErrorBoundaryFallbackView from './error-boundary/ErrorBoundaryFallbackView';
import ErrorBoundaryFooterActions from './error-boundary/ErrorBoundaryFooterActions';
import ErrorBoundaryMultiView from './error-boundary/ErrorBoundaryMultiView';
import ErrorBoundarySingleView from './error-boundary/ErrorBoundarySingleView';
import { resolveErrorBoundaryLabels } from './error-boundary/errorBoundaryLabels';
import {
  buildMultiMarkdownReport,
  buildShortErrorSummary,
  parseErrorDetails,
} from './error-boundary/errorParser';
import type { CopyStatus, ErrorBoundaryProps, ErrorBoundaryState } from './error-boundary/types';
import { auth as authStore } from '@/stores/coreStore';
import { isUserSuperAdmin } from '@/utils/roleUtils';

export type { ErrorBoundaryProps, ErrorDiagnostic } from './error-boundary/types';

const MAX_CAPTURED_ERRORS = 25;

/**
 * Resolves whether the current authenticated browser session holds Super Admin privileges
 * without relying on React Context (making ErrorBoundary safe above AuthProvider).
 */
function hasActiveSuperAdminSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const token = authStore.getAccessToken();
    if (!token) return false;
    const currentUser = authStore.getUserProfile() || authStore.getUser();
    return Boolean(isUserSuperAdmin(currentUser));
  } catch {
    return false;
  }
}

/**
 * Application-wide and widget-scoped ErrorBoundary.
 * - Super Admin: renders full interactive diagnostics (stack parser, component tree, environment, markdown export).
 * - Other roles & public sessions: displays a calm generic recovery screen with 3 safe navigation actions.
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
      if (prev.errors.some((e) => e.signature === parsed.signature)) return null;
      const nextErrors = [...prev.errors, parsed].slice(-MAX_CAPTURED_ERRORS);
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
    this.addErrorToState(
      event?.reason || new Error('Unhandled Promise Rejection'),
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

    const labels = resolveErrorBoundaryLabels();

    if (!hasActiveSuperAdminSession()) {
      return (
        <ErrorBoundaryFallbackView
          labels={labels}
          onNavigateHome={this.handleNavigateHome}
          onTryAgain={this.handleReset}
          onReload={this.handleReload}
        />
      );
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
      <div
        dir={labels.dir}
        className="min-h-screen theme-bg-main flex items-center justify-center p-3 sm:p-6 theme-text-primary select-none overflow-y-auto"
      >
        <div className="@container w-full max-w-3xl theme-bg-surface border-0 rounded-3xl p-5 @[540px]:p-8 shadow-2xl space-y-6 animate-fade-in my-auto">
          {/* Top Diagnostic Header (Super Admin Only) */}
          <div className="flex flex-col @[560px]:flex-row items-start @[560px]:items-center justify-between gap-4 pb-2">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl theme-bg-danger-soft theme-danger border-0 flex items-center justify-center shrink-0">
                <AlertTriangleIcon className="w-6 h-6 theme-danger" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg @[540px]:text-xl font-black theme-text-primary tracking-tight">
                    {isMultiError ? labels.adminMultiTitle : labels.adminSingleTitle}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase theme-bg-danger-soft theme-danger border-0">
                    {isMultiError ? labels.errorsCaughtBadge(errors.length) : activeError.name}
                  </span>
                  {componentName && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold theme-bg-app theme-text-secondary border-0">
                      {componentName}
                    </span>
                  )}
                </div>
                <p className="text-xs theme-text-secondary mt-0.5">
                  {isMultiError ? labels.adminMultiSubtitle(errors.length) : labels.adminSingleSubtitle}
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
                title={labels.copySummary}
              >
                {this.state.copyStatus === 'summary' ? labels.summaryCopied : labels.copySummary}
              </CustomButton>

              <CustomButton
                type="button"
                variant="primary"
                size="xs"
                icon={this.state.copyStatus === 'full' ? CheckIcon : CopyIcon}
                onClick={() => this.handleCopy('full', combinedMarkdown)}
                title={labels.copyReport}
              >
                {this.state.copyStatus === 'full'
                  ? isMultiError
                    ? labels.allErrorsCopied
                    : labels.reportCopied
                  : isMultiError
                  ? labels.copyAllErrors(errors.length)
                  : labels.copyReport}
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
                    {labels.caughtErrorsHeader(errors.length)}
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
                    {selectedIndex + 1} / {errors.length}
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
                  <span>{labels.allErrorsUnified}</span>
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

          <ErrorBoundaryFooterActions
            labels={labels}
            onNavigateHome={this.handleNavigateHome}
            onTryAgain={this.handleReset}
            onReload={this.handleReload}
          />
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
