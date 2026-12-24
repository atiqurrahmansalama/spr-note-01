import React, { useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import { ExternalLinkIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import {
  BUG_STATUSES,
  type BugReportItem,
  type BugReportStatus,
} from '../types';
import { BugSeverityBadge, BugStatusBadge } from './BugReportBadges';
import { useBugReportingTranslation } from '../locales';

export interface BugReportDetailDrawerProps {
  report: BugReportItem;
  isAdmin: boolean;
  onTriage: (
    id: string,
    status: BugReportStatus,
    adminNotes?: string
  ) => Promise<BugReportItem>;
}

export const BugReportDetailDrawer: React.FC<BugReportDetailDrawerProps> = ({
  report: initialReport,
  isAdmin,
  onTriage,
}) => {
  const { t, formatDate } = useBugReportingTranslation();
  const { showToast } = useToast();

  const [report, setReport] = useState<BugReportItem>(initialReport);
  const [status, setStatus] = useState<BugReportStatus>(initialReport.status);
  const [adminNotes, setAdminNotes] = useState<string>(initialReport.admin_notes || '');
  const [saving, setSaving] = useState(false);

  const statusOptions = useMemo(
    () =>
      Object.values(BUG_STATUSES).map((s) => ({
        value: s.value,
        label: t(s.i18nKey, s.defaultLabel),
      })),
    [t]
  );

  const handleSaveTriage = async () => {
    setSaving(true);
    try {
      const updated = await onTriage(report.id, status, adminNotes);
      setReport(updated);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update triage', 'error');
    } finally {
      setSaving(false);
    }
  };

  const diagEntries = Object.entries(report.client_metadata || {});

  return (
    <DrawerContainer padding="none">
      <div className="@container space-y-5 pt-2 text-start">
        <section className="p-4 rounded-3xl theme-bg-surface shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-mono font-bold theme-accent">
              {report.report_code}
            </span>
            <div className="flex items-center gap-1.5">
              <BugSeverityBadge severity={report.severity} />
              <BugStatusBadge status={report.status} />
            </div>
          </div>

          <h3 className="text-sm font-bold theme-text-primary leading-snug">
            {report.title}
          </h3>
          <p className="text-xs theme-text-secondary leading-relaxed whitespace-pre-wrap">
            {report.description}
          </p>

          {report.steps_to_reproduce && (
            <div className="p-3 rounded-2xl theme-bg-app space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('stepsLabel', 'Steps to Reproduce')}
              </span>
              <p className="text-xs theme-text-primary whitespace-pre-wrap leading-relaxed">
                {report.steps_to_reproduce}
              </p>
            </div>
          )}

          {report.screenshot_url && (
            <a
              href={report.screenshot_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold theme-accent hover:underline"
            >
              <ExternalLinkIcon className="w-3.5 h-3.5" />
              <span>{t('screenshotLabel', 'Screenshot URL')}</span>
            </a>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px] theme-text-secondary pt-1">
            <span>{report.reporter_name || '—'}</span>
            <span className="font-mono">{formatDate(report.updated_at)}</span>
          </div>
        </section>

        {diagEntries.length > 0 && (
          <section className="p-4 rounded-3xl theme-bg-surface shadow-xs space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
              {t('diagnosticsTitle', 'Captured Client Diagnostics')}
            </h4>
            <div className="space-y-1.5 text-[11px]">
              {diagEntries.map(([key, val]) => (
                <div key={key} className="flex items-start justify-between gap-3">
                  <span className="font-mono theme-text-secondary shrink-0">{key}</span>
                  <span className="font-mono theme-text-primary text-end break-all">
                    {String(val)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {isAdmin ? (
          <section className="space-y-3">
            <CustomSelect
              label={t('statusLabel', 'Status')}
              value={status}
              onChange={(val: string) => setStatus((val as BugReportStatus) || 'NEW')}
              options={statusOptions}
              searchable={false}
            />
            <CustomInput
              label={t('adminNotesLabel', 'Engineering Notes')}
              type="textarea"
              rows={3}
              value={adminNotes}
              onChange={(val: string) => setAdminNotes(String(val ?? ''))}
              placeholder={t(
                'adminNotesPlaceholder',
                'Investigation summary, root cause, or fix commit...'
              )}
            />
            <div className="flex justify-end">
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                loading={saving}
                onClick={() => void handleSaveTriage()}
              >
                {t('saveTriage', 'Save Triage')}
              </CustomButton>
            </div>
          </section>
        ) : (
          report.admin_notes && (
            <section className="p-4 rounded-3xl theme-bg-surface space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('adminNotesLabel', 'Engineering Notes')}
              </span>
              <p className="text-xs theme-text-primary whitespace-pre-wrap leading-relaxed">
                {report.admin_notes}
              </p>
            </section>
          )
        )}
      </div>
    </DrawerContainer>
  );
};
