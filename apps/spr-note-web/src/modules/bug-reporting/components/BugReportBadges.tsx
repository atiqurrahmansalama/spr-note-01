import React from 'react';
import {
  BUG_SEVERITIES,
  BUG_STATUSES,
  type BugReportSeverity,
  type BugReportStatus,
} from '../types';
import { useBugReportingTranslation } from '../locales';

export const BugStatusBadge: React.FC<{ status: BugReportStatus }> = ({ status }) => {
  const { t } = useBugReportingTranslation();
  const cfg = BUG_STATUSES[status] || BUG_STATUSES.NEW;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 whitespace-nowrap ${cfg.badgeClass}`}
    >
      {t(cfg.i18nKey, cfg.defaultLabel)}
    </span>
  );
};

export const BugSeverityBadge: React.FC<{ severity: BugReportSeverity }> = ({ severity }) => {
  const { t } = useBugReportingTranslation();
  const cfg = BUG_SEVERITIES[severity] || BUG_SEVERITIES.MEDIUM;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 whitespace-nowrap ${cfg.badgeClass}`}
    >
      {t(cfg.i18nKey, cfg.defaultLabel)}
    </span>
  );
};
