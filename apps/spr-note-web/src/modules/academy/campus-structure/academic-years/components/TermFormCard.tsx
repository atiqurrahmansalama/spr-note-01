/**
 * SPR Note â€” TermFormCard Component
 * ===================================
 * Container-responsive single term editor card inside the Academic Year drawer.
 * Guarantees strict date boundaries against the parent academic year.
 * Fully localized with 4-language i18n support.
 */

import React from 'react';
import CustomInput from '@/components/ui/custom-input';
import CustomButton from '@/components/ui/CustomButton';
import ReusableCalendar from '@/components/common/ReusableCalendar';
import { TrashIcon, AlertCircleIcon } from '@/components/ui/Icons';
import { AcademicTerm } from '../types';
import { useTranslation } from '@/i18n';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';

export interface TermFormCardProps {
  term: AcademicTerm;
  index: number;
  totalTerms: number;
  yearStartDate: string;
  yearEndDate: string;
  disabledRanges?: { startDate: string; endDate: string }[];
  errorMessage?: string | null;
  onChange: (index: number, field: keyof AcademicTerm, value: any) => void;
  onRemove: (index: number) => void;
}

export default function TermFormCard({
  term,
  index,
  totalTerms,
  yearStartDate,
  yearEndDate,
  disabledRanges = [],
  errorMessage,
  onChange,
  onRemove,
}: TermFormCardProps) {
  const { t, formatNumber, language } = useTranslation('academy');
  const termNameI18n = normalizeLocalizedValue(term.name_i18n || term.name || '', language);

  return (
    <div
      className={`@container p-3.5 @[480px]:p-4 rounded-2xl border-0 ${
        errorMessage
          ? 'bg-rose-500/10'
          : 'theme-bg-app'
      } space-y-3 relative group shadow-2xs transition-all`}
    >
      {/* Header: Term Tag + Action Buttons */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-bold theme-accent px-2.5 py-0.5 rounded-lg theme-bg-surface border-0">
          {t('termName', 'Term')} #{formatNumber(index + 1)}
        </span>

        {totalTerms > 1 && (
          <CustomButton
            type="button"
            variant="ghost"
            size="icon-xs"
            icon={TrashIcon}
            onClick={() => onRemove(index)}
            title={t('removeTerm', 'Remove Term')}
          />
        )}
      </div>

      {/* Row 1: Term Name (Multilingual) */}
      <div className="w-full">
        <CustomInput
          multiLanguage={true}
          label={t('termName', 'Term Name')}
          value={termNameI18n}
          onChange={(val: any) => {
            const map = normalizeLocalizedValue(val, language);
            const primary = map.en || getLocalizedValue(map, language) || '';
            onChange(index, 'name', primary);
            onChange(index, 'name_i18n', map);
          }}
          placeholder="e.g. 1st Semester / Mid-Term"
          required
        />
      </div>

      {/* Row 2: Start Date & End Date (Container Query Responsive Grid) */}
      <div className="@container">
        <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3 items-start">
          <div className="w-full">
            <ReusableCalendar
              label={t('startDate', 'Start Date')}
              selectedDate={term.startDate}
              onSelectDate={(d) => onChange(index, 'startDate', d)}
              minDate={yearStartDate || undefined}
              maxDate={term.endDate || yearEndDate || undefined}
              disabledRanges={disabledRanges}
              placeholder={t('selectStartDatePlaceholder', 'Start Date...')}
            />
          </div>

          <div className="w-full">
            <ReusableCalendar
              label={t('endDate', 'End Date')}
              selectedDate={term.endDate}
              onSelectDate={(d) => onChange(index, 'endDate', d)}
              minDate={term.startDate || yearStartDate || undefined}
              maxDate={yearEndDate || undefined}
              disabledRanges={disabledRanges}
              placeholder={t('selectEndDatePlaceholder', 'End Date...')}
              alignRight
            />
          </div>
        </div>
      </div>

      {/* Error Feedback */}
      {errorMessage && (
        <p className="text-xs text-rose-500 font-medium pt-1 flex items-center gap-1.5 animate-fade-in">
          <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </p>
      )}
    </div>
  );
}
