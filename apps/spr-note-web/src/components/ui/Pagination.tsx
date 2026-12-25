import React, { useMemo } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
} from './Icons';
import CustomSelect from './CustomSelect';
import { useTranslation } from '@/i18n';

export interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  showPageSizeSelector?: boolean;
  showItemCount?: boolean;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
}

/**
 * Enterprise Borderless Pagination Component
 * Minimal soft-surface pill layout, theme-token driven, RTL-aware, and i18n-localized.
 */
export default function Pagination({
  currentPage = 1,
  totalItems = 0,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  itemLabel = 'items',
  showPageSizeSelector = true,
  showItemCount = true,
  compact = false,
  className = '',
  disabled = false,
}: PaginationProps) {
  const { t, formatNumber, isRTL } = useTranslation('common');

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endItem = Math.min(safeCurrentPage * pageSize, totalItems);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (safeCurrentPage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }

    if (safeCurrentPage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }

    return [1, '...', safeCurrentPage - 1, safeCurrentPage, safeCurrentPage + 1, '...', totalPages];
  }, [safeCurrentPage, totalPages]);

  const handlePageClick = (page: number) => {
    if (disabled || page === safeCurrentPage || page < 1 || page > totalPages) return;
    onPageChange(page);
  };

  const effectivePageSizeOptions = useMemo(() => {
    const sorted = Array.from(new Set(pageSizeOptions))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    if (sorted.length === 0) return [10];
    if (totalItems <= 0) return [sorted[0]];

    const filtered: number[] = [];
    for (const size of sorted) {
      filtered.push(size);
      if (size >= totalItems) break;
    }
    return filtered;
  }, [pageSizeOptions, totalItems]);

  const effectivePageSize = effectivePageSizeOptions.includes(pageSize)
    ? pageSize
    : effectivePageSizeOptions[effectivePageSizeOptions.length - 1] || pageSize;

  const pageSizeSelectOptions = useMemo(
    () =>
      effectivePageSizeOptions.map((size) => ({
        value: String(size),
        label: formatNumber(size),
      })),
    [effectivePageSizeOptions, formatNumber]
  );

  const canPrev = safeCurrentPage > 1 && !disabled;
  const canNext = safeCurrentPage < totalPages && !disabled;

  const localizedItemLabel = useMemo(() => {
    const raw = String(itemLabel || 'items').trim();
    const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    return t(`paginationLabels.${key}`, t(key, raw));
  }, [itemLabel, t]);

  if (totalItems === 0) {
    return null;
  }

  const FirstIcon = isRTL ? ChevronDoubleRightIcon : ChevronDoubleLeftIcon;
  const PrevIcon = isRTL ? ChevronRightIcon : ChevronLeftIcon;
  const NextIcon = isRTL ? ChevronLeftIcon : ChevronRightIcon;
  const LastIcon = isRTL ? ChevronDoubleLeftIcon : ChevronDoubleRightIcon;

  const navBtnClass = (enabled: boolean) =>
    `w-8 h-8 flex items-center justify-center rounded-xl border-0 transition-all cursor-pointer select-none ${
      enabled
        ? 'theme-bg-app hover:theme-bg-elevated theme-text-primary active:scale-95'
        : 'opacity-30 pointer-events-none cursor-not-allowed theme-text-muted'
    }`;

  return (
    <div className={`@container w-full ${className}`}>
      <div className="px-1 py-2 bg-transparent border-0 flex flex-col @[560px]:flex-row items-center justify-between gap-3 text-xs theme-text-secondary select-none">
        {/* Item Count Summary */}
        {showItemCount && (
          <div className="flex items-center gap-1.5 order-1 @[560px]:order-1 font-medium">
            <span className="theme-text-secondary">{t('showing', 'Showing')}</span>
            <span className="px-2 py-0.5 rounded-lg theme-bg-app font-bold theme-text-primary tabular-nums">
              {formatNumber(startItem)}–{formatNumber(endItem)}
            </span>
            <span>{t('of', 'of')}</span>
            <span className="font-bold theme-text-primary tabular-nums">
              {formatNumber(totalItems)}
            </span>
            <span className="theme-text-secondary">{localizedItemLabel}</span>
          </div>
        )}

        {/* Centered Pill Page Controls */}
        <div className="flex items-center gap-1 @[420px]:gap-1.5 order-3 @[560px]:order-2">
          <button
            type="button"
            onClick={() => handlePageClick(1)}
            disabled={!canPrev}
            title={t('firstPage', 'First Page')}
            aria-label={t('firstPage', 'First Page')}
            className={navBtnClass(canPrev)}
          >
            <FirstIcon className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handlePageClick(safeCurrentPage - 1)}
            disabled={!canPrev}
            title={t('previousPage', 'Previous Page')}
            aria-label={t('previousPage', 'Previous Page')}
            className={navBtnClass(canPrev)}
          >
            <PrevIcon className="w-3.5 h-3.5" />
          </button>

          {!compact && (
            <div className="hidden @[420px]:flex items-center gap-1 px-1 py-0.5 rounded-xl theme-bg-app/70">
              {pageNumbers.map((p, idx) => {
                if (p === '...') {
                  return (
                    <span
                      key={`ellipsis-${idx}`}
                      className="w-7 h-7 flex items-center justify-center text-[11px] font-semibold theme-text-muted select-none"
                    >
                      ...
                    </span>
                  );
                }

                const pageNum = Number(p);
                const isActive = pageNum === safeCurrentPage;

                return (
                  <button
                    key={`page-${pageNum}`}
                    type="button"
                    onClick={() => handlePageClick(pageNum)}
                    disabled={disabled}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-w-7 h-7 px-2.5 flex items-center justify-center rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums border-0 ${
                      isActive
                        ? 'theme-bg-accent theme-accent-text shadow-xs scale-[1.03]'
                        : 'bg-transparent hover:theme-bg-elevated theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    {formatNumber(pageNum)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact / Narrow Container Page Indicator */}
          <div className="@[420px]:hidden px-2.5 py-1 rounded-xl theme-bg-app text-xs font-semibold theme-text-primary tabular-nums">
            {formatNumber(safeCurrentPage)} / {formatNumber(totalPages)}
          </div>

          <button
            type="button"
            onClick={() => handlePageClick(safeCurrentPage + 1)}
            disabled={!canNext}
            title={t('nextPage', 'Next Page')}
            aria-label={t('nextPage', 'Next Page')}
            className={navBtnClass(canNext)}
          >
            <NextIcon className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handlePageClick(totalPages)}
            disabled={!canNext}
            title={t('lastPage', 'Last Page')}
            aria-label={t('lastPage', 'Last Page')}
            className={navBtnClass(canNext)}
          >
            <LastIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Rows Selector */}
        {showPageSizeSelector && onPageSizeChange && effectivePageSizeOptions.length > 1 && (
          <div className="flex items-center gap-2 order-2 @[560px]:order-3 text-xs theme-text-secondary">
            <span className="hidden @[560px]:inline font-medium">{t('rows', 'Rows')}:</span>
            <div className="w-20">
              <CustomSelect
                value={String(effectivePageSize)}
                onChange={(val: string) => onPageSizeChange(Number(val))}
                options={pageSizeSelectOptions}
                disabled={disabled}
                size="xs"
                direction="up"
                showBadge={false}
                searchable={false}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
