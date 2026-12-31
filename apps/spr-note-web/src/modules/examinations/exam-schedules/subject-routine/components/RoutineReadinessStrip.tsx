import React from 'react';
import {
  AlertCircleIcon,
  BookOpenIcon,
  BuildingLibraryIcon,
  CheckCircleIcon,
  UserCheckIcon,
} from '../../../../../components/ui/Icons';
import { useExamSchedulesTranslation } from '../../../locales';
import { RoutineReadinessMetrics } from '../../utils/scheduleConflictEngine';

export interface RoutineReadinessStripProps {
  metrics: RoutineReadinessMetrics;
}

/**
 * RoutineReadinessStrip
 * Borderless container-responsive KPI summary strip for Subject Routine Matrix.
 */
export default function RoutineReadinessStrip({ metrics }: RoutineReadinessStripProps) {
  const { t, formatNumber } = useExamSchedulesTranslation();

  const tiles = [
    {
      id: 'scheduled',
      icon: BookOpenIcon,
      label: t('routineReadinessScheduled', 'Scheduled'),
      value: formatNumber(metrics.totalScheduled, { useGrouping: false }),
      toneClass: 'theme-text-primary',
      iconClass: 'theme-accent theme-bg-accent-soft',
    },
    {
      id: 'coverage',
      icon: CheckCircleIcon,
      label: t('routineReadinessCoverage', 'Coverage'),
      value: `${formatNumber(metrics.completionPct, { useGrouping: false })}%`,
      toneClass: metrics.completionPct >= 100 ? 'theme-accent' : 'theme-text-primary',
      iconClass: 'theme-accent theme-bg-accent-soft',
    },
    {
      id: 'conflicts',
      icon: AlertCircleIcon,
      label: t('routineReadinessConflicts', 'Conflicts'),
      value: formatNumber(metrics.conflictCount, { useGrouping: false }),
      toneClass: metrics.conflictCount > 0 ? 'theme-danger' : 'theme-text-primary',
      iconClass:
        metrics.conflictCount > 0
          ? 'theme-danger theme-bg-danger-soft'
          : 'theme-text-secondary theme-bg-app',
    },
    {
      id: 'missing-examiner',
      icon: UserCheckIcon,
      label: t('routineReadinessMissingExaminer', 'Missing Examiner'),
      value: formatNumber(metrics.missingExaminerCount, { useGrouping: false }),
      toneClass: metrics.missingExaminerCount > 0 ? 'theme-warning' : 'theme-text-primary',
      iconClass:
        metrics.missingExaminerCount > 0
          ? 'theme-warning theme-bg-warning-soft'
          : 'theme-text-secondary theme-bg-app',
    },
    {
      id: 'missing-room',
      icon: BuildingLibraryIcon,
      label: t('routineReadinessMissingRoom', 'Missing Room'),
      value: formatNumber(metrics.missingRoomCount, { useGrouping: false }),
      toneClass: metrics.missingRoomCount > 0 ? 'theme-warning' : 'theme-text-primary',
      iconClass:
        metrics.missingRoomCount > 0
          ? 'theme-warning theme-bg-warning-soft'
          : 'theme-text-secondary theme-bg-app',
    },
  ];

  return (
    <div className="@container w-full">
      <div className="grid grid-cols-2 @[560px]:grid-cols-3 @[820px]:grid-cols-5 gap-2.5">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.id}
              className="p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs flex items-center gap-3 min-w-0"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tile.iconClass}`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 text-start">
                <div className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary truncate">
                  {tile.label}
                </div>
                <div className={`text-base font-bold font-mono leading-tight ${tile.toneClass}`}>
                  {tile.value}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
