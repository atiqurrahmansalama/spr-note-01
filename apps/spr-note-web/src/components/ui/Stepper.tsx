import React from 'react';
import { CheckIcon } from './Icons';

export interface StepItem {
  id?: string | number;
  label: string;
  description?: string;
  hasError?: boolean;
  [key: string]: any;
}

export interface StepperProps {
  steps?: Array<StepItem | string>;
  currentStep?: number;
  onStepClick?: (stepNumber: number, stepObj: StepItem) => void;
  clickable?: boolean;
  allowFutureClick?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showStepNumbers?: boolean;
  className?: string;
}

/**
 * Reusable Enterprise Multi-Step Stepper / Progress Tracker
 * Strictly borderless soft-surface design with @container responsiveness and RTL track support.
 */
export default function Stepper({
  steps = [],
  currentStep = 1,
  onStepClick,
  clickable = true,
  allowFutureClick = false,
  size = 'md',
  showStepNumbers = false,
  className = '',
}: StepperProps) {
  if (!Array.isArray(steps) || steps.length === 0) return null;

  const normalizedSteps: StepItem[] = steps.map((s, idx) => {
    if (typeof s === 'string') {
      return { id: idx + 1, label: s };
    }
    return { id: s.id ?? idx + 1, label: s.label || `Step ${idx + 1}`, ...s };
  });

  const totalSteps = normalizedSteps.length;

  const sizeConfig =
    {
      sm: {
        node: 'w-7 h-7 text-[11px]',
        dot: 'w-2 h-2',
        icon: 'w-3.5 h-3.5',
        topOffset: 'top-3.5',
        label: 'text-[10.5px] @[520px]:text-[11px]',
        padding: 'py-1',
      },
      md: {
        node: 'w-8 h-8 @[520px]:w-9 @[520px]:h-9 text-xs',
        dot: 'w-2.5 h-2.5',
        icon: 'w-4 h-4',
        topOffset: 'top-4 @[520px]:top-4.5',
        label: 'text-[11px] @[520px]:text-xs',
        padding: 'py-1.5',
      },
      lg: {
        node: 'w-9 h-9 @[520px]:w-11 @[520px]:h-11 text-xs @[520px]:text-sm',
        dot: 'w-3 h-3',
        icon: 'w-4.5 h-4.5',
        topOffset: 'top-4.5 @[520px]:top-5.5',
        label: 'text-xs @[520px]:text-sm',
        padding: 'py-2',
      },
    }[size] || {
      node: 'w-8 h-8 @[520px]:w-9 @[520px]:h-9 text-xs',
      dot: 'w-2.5 h-2.5',
      icon: 'w-4 h-4',
      topOffset: 'top-4 @[520px]:top-4.5',
      label: 'text-[11px] @[520px]:text-xs',
      padding: 'py-1.5',
    };

  const halfStepPercent = 100 / (totalSteps * 2);
  const activeProgressPercent =
    totalSteps > 1
      ? Math.min(Math.max((currentStep - 1) / (totalSteps - 1), 0), 1) * 100
      : 100;

  return (
    <div
      className={`@container w-full select-none transition-all ${sizeConfig.padding} ${className}`}
      role="navigation"
      aria-label="Progress Tracker"
    >
      <div className="relative w-full">
        {/* Continuous Borderless Track Line (Logical inset handles both LTR and RTL seamlessly) */}
        {totalSteps > 1 && (
          <div
            className={`absolute ${sizeConfig.topOffset} -translate-y-1/2 h-[3px] theme-bg-app z-0 overflow-hidden rounded-full`}
            style={{
              insetInlineStart: `${halfStepPercent}%`,
              insetInlineEnd: `${halfStepPercent}%`,
            }}
            aria-hidden="true"
          >
            <div
              className="h-full theme-bg-accent transition-all duration-500 ease-out rounded-full"
              style={{ width: `${activeProgressPercent}%` }}
            />
          </div>
        )}

        {/* Step Nodes Row */}
        <div className="flex items-start justify-between w-full relative z-10">
          {normalizedSteps.map((step, idx) => {
            const stepNumber = idx + 1;
            const isCompleted = stepNumber < currentStep;
            const isActive = stepNumber === currentStep;
            const isUpcoming = stepNumber > currentStep;

            const isNodeClickable =
              Boolean(onStepClick) &&
              clickable &&
              (isCompleted || (allowFutureClick && isUpcoming));

            return (
              <div
                key={step.id || stepNumber}
                className="flex-1 flex flex-col items-center text-center relative px-1 min-w-0"
              >
                {/* Opaque surface halo prevents the track line from bleeding behind translucent step circles */}
                <div className="relative z-10 inline-flex items-center justify-center rounded-full theme-bg-surface p-0.5">
                  <button
                    type="button"
                    disabled={!isNodeClickable}
                    onClick={() => isNodeClickable && onStepClick?.(stepNumber, step)}
                    className={`relative rounded-full flex items-center justify-center transition-all duration-300 border-0 ring-0 ${sizeConfig.node} ${
                      isNodeClickable ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                    } ${
                      isCompleted
                        ? 'theme-bg-accent theme-accent-text shadow-xs'
                        : isActive
                        ? 'theme-bg-accent-soft theme-accent shadow-xs'
                        : 'theme-bg-app theme-text-secondary'
                    }`}
                    aria-current={isActive ? 'step' : undefined}
                    aria-label={`${step.label} (${isCompleted ? 'Completed' : isActive ? 'Current' : 'Upcoming'})`}
                    title={step.label}
                  >
                    {isCompleted ? (
                      <CheckIcon className={`${sizeConfig.icon} stroke-[3]`} />
                    ) : showStepNumbers ? (
                      <span className="font-mono font-bold">{stepNumber}</span>
                    ) : isActive ? (
                      <span className={`rounded-full theme-bg-accent ${sizeConfig.dot}`} />
                    ) : (
                      <span className="w-2 h-2 rounded-full theme-bg-tile opacity-70" />
                    )}
                  </button>
                  {step.hasError && (
                    <span
                      aria-label="Validation error"
                      className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full theme-bg-danger shadow-xs"
                    />
                  )}
                </div>

                <span
                  className={`hidden @[520px]:block mt-2 text-center truncate w-full leading-tight transition-colors duration-200 ${sizeConfig.label} ${
                    isActive
                      ? 'font-bold theme-accent'
                      : isCompleted
                      ? 'font-semibold theme-text-primary'
                      : 'font-medium theme-text-secondary opacity-70'
                  }`}
                  title={step.label}
                >
                  {step.label}
                </span>

                {step.description && (
                  <span className="hidden @[560px]:block text-[10px] theme-text-secondary opacity-75 text-center truncate w-full mt-0.5">
                    {step.description}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
