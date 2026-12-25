import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../../../i18n';
import { useQuickCommandDesk } from './useQuickCommandDesk';
import IconButton from '../../../../../components/ui/IconButton';
import Modal from '../../../../../components/ui/Modal';
import CustomButton from '../../../../../components/ui/CustomButton';
import CustomInput from '../../../../../components/ui/custom-input';
import {
  SparklesIcon,
  BookOpenIcon,
  AttendanceIcon,
  CalendarIcon,
  ClassIcon,
  StudentIcon,
  TeacherIcon,
  BuildingOfficeIcon,
  PinIcon,
  ClockIcon,
  CloseIcon,
  BookmarkIcon,
  TrashIcon,
  DotsVerticalIcon,
  EditIcon,
  CheckIcon,
  AdjustmentsHorizontalIcon,
} from '../../../../../components/ui/Icons';

export interface QuickActionsWidgetProps {
  title?: string;
  className?: string;
}

const ACTION_COLOR_STYLES: Record<string, { bg: string; text: string }> = {
  accent: {
    bg: 'theme-bg-accent-soft text-[var(--accent-main)]',
    text: 'text-[var(--accent-main)]',
  },
  emerald: {
    bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  purple: {
    bg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
    text: 'text-purple-600 dark:text-purple-400',
  },
  amber: {
    bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    text: 'text-amber-600 dark:text-amber-400',
  },
  rose: {
    bg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    text: 'text-rose-600 dark:text-rose-400',
  },
  sky: {
    bg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    text: 'text-sky-600 dark:text-sky-400',
  },
};

function formatRelativeTime(
  timestamp: number,
  t: (key: string, defaultText?: string, params?: Record<string, any>) => string,
  formatNumber: (v: number) => string
): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return t('justNow', 'Just now');
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t('minutesAgo', '{count}m ago', { count: formatNumber(diffMin) });
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return t('hoursAgo', '{count}h ago', { count: formatNumber(diffHour) });
  const diffDay = Math.floor(diffHour / 24);
  return t('daysAgo', '{count}d ago', { count: formatNumber(diffDay) });
}

function getShortcutIcon(path: string): React.ComponentType<{ className?: string }> {
  const p = path.toLowerCase();
  if (p.includes('daily-progress') || p.includes('quran') || p.includes('hifz')) return BookOpenIcon;
  if (p.includes('report') || p.includes('analytic') || p.includes('assessment')) return SparklesIcon;
  if (p.includes('attendance') || p.includes('roll-call')) return AttendanceIcon;
  if (p.includes('student') || p.includes('admission')) return StudentIcon;
  if (p.includes('staff') || p.includes('teacher') || p.includes('faculty')) return TeacherIcon;
  if (p.includes('calendar') || p.includes('event') || p.includes('holiday')) return CalendarIcon;
  if (p.includes('branch') || p.includes('campus') || p.includes('institution')) return BuildingOfficeIcon;
  if (p.includes('class') || p.includes('section') || p.includes('timetable')) return ClassIcon;
  return BookmarkIcon;
}

export default function QuickActionsWidget({
  title,
  className = '',
}: QuickActionsWidgetProps) {
  const { t, formatNumber } = useTranslation('dashboard');
  const { t: tNav } = useTranslation('navigation');
  const navigate = useNavigate();

  const translateRouteLabel = (label?: string) => {
    const trimmed = String(label || '').trim();
    if (!trimmed) return '';
    return tNav(`routeLabels.${trimmed}`, trimmed);
  };

  const {
    pinnedPages,
    recentPages,
    displayLimits,
    addPin,
    removePin,
    isPinned,
    clearRecents,
    removeRecent,
    updateDisplayLimits,
  } = useQuickCommandDesk();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isEditingItems, setIsEditingItems] = useState(false);
  const [isLimitsModalOpen, setIsLimitsModalOpen] = useState(false);
  const [draftMaxPinned, setDraftMaxPinned] = useState<string>(String(displayLimits.maxPinned));
  const [draftMaxRecents, setDraftMaxRecents] = useState<string>(String(displayLimits.maxRecents));
  const menuRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isMenuOpen]);

  // Clicking anywhere outside the Quick Command Desk card exits inline edit mode
  useEffect(() => {
    if (!isEditingItems || isLimitsModalOpen) return;
    const handleOutsideCardClick = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setIsEditingItems(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideCardClick);
    return () => document.removeEventListener('pointerdown', handleOutsideCardClick);
  }, [isEditingItems, isLimitsModalOpen]);

  const openLimitsModal = () => {
    setDraftMaxPinned(String(displayLimits.maxPinned));
    setDraftMaxRecents(String(displayLimits.maxRecents));
    setIsMenuOpen(false);
    setIsLimitsModalOpen(true);
  };

  const handleSaveLimits = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsedPinned = Math.max(1, Math.min(15, Number.parseInt(draftMaxPinned, 10) || 6));
    const parsedRecents = Math.max(1, Math.min(10, Number.parseInt(draftMaxRecents, 10) || 6));
    updateDisplayLimits({ maxPinned: parsedPinned, maxRecents: parsedRecents });
    setIsLimitsModalOpen(false);
  };

  // Exclude pinned pages from the Recently Visited Pages list, then apply user-configured display caps
  const unpinnedRecentPages = useMemo(() => {
    return recentPages.filter((r) => !isPinned(r.path));
  }, [recentPages, isPinned]);

  const visiblePinnedPages = useMemo(() => {
    if (displayLimits.maxPinned > 0) {
      return pinnedPages.slice(0, displayLimits.maxPinned);
    }
    return pinnedPages;
  }, [pinnedPages, displayLimits.maxPinned]);

  const visibleRecentPages = useMemo(() => {
    if (displayLimits.maxRecents > 0) {
      return unpinnedRecentPages.slice(0, displayLimits.maxRecents);
    }
    return unpinnedRecentPages;
  }, [unpinnedRecentPages, displayLimits.maxRecents]);

  return (
    <div
      ref={cardRef}
      className={`@container p-4 @[480px]:p-5 rounded-3xl theme-bg-surface shadow-xs hover:shadow-md h-full flex flex-col justify-start space-y-4 select-none min-w-0 border-0 ${className}`}
    >
      {/* 1. Header Toolbar */}
      <div className="flex items-center justify-between gap-3 pb-1 border-0 shrink-0 relative">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
            <BookmarkIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary truncate">
              {title || t('quickCommandDesk', 'Quick Command Desk')}
            </h3>
          </div>
        </div>

        {/* 3-Dot Options Menu (Ghost Variant: transparent by default, subtle on hover) */}
        <div ref={menuRef} className="relative shrink-0">
          <IconButton
            icon={DotsVerticalIcon}
            variant="ghost"
            size="sm"
            active={isMenuOpen || isEditingItems}
            title={t('quickCommandDeskOptions', 'Quick Command Desk Options')}
            ariaLabel={t('quickCommandDeskOptions', 'Quick Command Desk Options')}
            onClick={() => setIsMenuOpen((prev) => !prev)}
          />

          {isMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-48 p-1.5 rounded-2xl theme-bg-surface border-0 ring-0 shadow-xl z-30 animate-fade-in space-y-1">
              <button
                type="button"
                onClick={() => {
                  setIsEditingItems((prev) => !prev);
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold theme-text-primary hover:theme-bg-app hover:theme-accent cursor-pointer transition-all border-0 select-none text-left"
              >
                {isEditingItems ? (
                  <>
                    <CheckIcon className="w-3.5 h-3.5 theme-accent" />
                    <span>{t('doneEditing', 'Done Editing')}</span>
                  </>
                ) : (
                  <>
                    <EditIcon className="w-3.5 h-3.5 theme-accent" />
                    <span>{t('edit', 'Edit')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={openLimitsModal}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold theme-text-primary hover:theme-bg-app hover:theme-accent cursor-pointer transition-all border-0 select-none text-left"
              >
                <AdjustmentsHorizontalIcon className="w-3.5 h-3.5 theme-accent" />
                <span>{t('displayLimits', 'Display Limits')}</span>
              </button>

              <button
                type="button"
                disabled={recentPages.length === 0}
                onClick={() => {
                  clearRecents();
                  setIsMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all border-0 select-none text-left ${
                  recentPages.length > 0
                    ? 'theme-text-primary hover:theme-bg-app hover:text-rose-500 cursor-pointer'
                    : 'opacity-40 theme-text-secondary cursor-not-allowed'
                }`}
              >
                <TrashIcon className="w-3.5 h-3.5 text-rose-500" />
                <span>{t('clearHistory', 'Clear Recents History')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. SECTION 1: PINNED SHORTCUTS */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <PinIcon className="w-3.5 h-3.5 theme-accent" />
          <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('pinnedShortcuts', 'Pinned Shortcuts')}
          </span>
        </div>

        {visiblePinnedPages.length === 0 ? (
          <div className="py-3 px-3 text-center text-xs theme-text-secondary theme-bg-app rounded-2xl shadow-2xs">
            <p className="font-medium theme-text-secondary">
              {t('noPinnedPagesSingleLine', 'No pinned pages yet')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-3 @[1100px]:grid-cols-4 gap-2">
            {visiblePinnedPages.map((pin) => {
              const style = ACTION_COLOR_STYLES[pin.color || 'accent'] || ACTION_COLOR_STYLES.accent;
              const ItemIcon = getShortcutIcon(pin.path);

              return (
                <div
                  key={pin.id}
                  onClick={() => {
                    if (!isEditingItems) {
                      navigate(pin.path);
                    }
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/70 transition-all cursor-pointer group relative min-w-0 border-0 shadow-2xs"
                >
                  {/* Menu Icon */}
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${style.bg} shadow-2xs group-hover:scale-105 transition-transform`}
                  >
                    <ItemIcon className="w-4 h-4" />
                  </div>

                  {/* Header & Subtitle (Subtitle hidden on small screens) */}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold theme-text-primary truncate group-hover:theme-accent transition-colors leading-tight">
                      {translateRouteLabel(pin.title)}
                    </div>
                    <div className="hidden @[480px]:block text-[10px] theme-text-secondary truncate mt-0.5 leading-tight">
                      {translateRouteLabel(pin.category)} {pin.subCategory && `• ${translateRouteLabel(pin.subCategory)}`}
                    </div>
                  </div>

                  {/* Unpin Action (Strictly visible ONLY in 3-dot Edit mode) */}
                  {isEditingItems && (
                    <IconButton
                      icon={CloseIcon}
                      variant="ghost"
                      size="xs"
                      title={t('unpinPage', 'Unpin page')}
                      ariaLabel={t('unpinPage', 'Unpin page')}
                      className="opacity-100 theme-bg-surface text-rose-500 shadow-2xs hover:text-rose-500 hover:theme-bg-surface transition-all shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePin(pin.id);
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. SECTION 2: RECENTLY VISITED PAGES */}
      <div className="space-y-2.5 pt-2.5 border-t border-black/[0.04] dark:border-white/[0.04]">
        <div className="flex items-center gap-1.5">
          <ClockIcon className="w-3.5 h-3.5 theme-accent" />
          <span className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('recentPages', 'Recently Visited')}
          </span>
        </div>

        {visibleRecentPages.length === 0 ? (
          <div className="py-4 text-center text-xs theme-text-secondary theme-bg-app rounded-2xl p-3 shadow-2xs space-y-1">
            <p className="font-semibold theme-text-primary">{t('noRecentPagesTitle', 'No Recent Pages Tracked Yet')}</p>
            <p className="text-[11px] max-w-sm mx-auto">
              {t(
                'noRecentPagesDesc',
                'As you navigate across students, classes, and reports, your recently visited unpinned pages will appear here.'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[820px]:grid-cols-3 @[1100px]:grid-cols-4 gap-2">
            {visibleRecentPages.map((recent) => {
              const ItemIcon = getShortcutIcon(recent.path);

              return (
                <div
                  key={recent.path}
                  onClick={() => {
                    if (!isEditingItems) {
                      navigate(recent.path);
                    }
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl theme-bg-app hover:theme-bg-elevated/70 transition-all cursor-pointer group relative min-w-0 border-0 shadow-2xs"
                >
                  {/* Menu Icon */}
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 theme-bg-surface theme-text-secondary shadow-2xs group-hover:scale-105 transition-transform">
                    <ItemIcon className="w-4 h-4" />
                  </div>

                  {/* Header & Subtitle (Subtitle hidden on small screens) */}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold theme-text-primary truncate group-hover:theme-accent transition-colors leading-tight">
                      {translateRouteLabel(recent.title)}
                    </div>
                    <div className="hidden @[480px]:flex items-center justify-between text-[10px] theme-text-secondary mt-0.5 leading-tight">
                      <span className="truncate">{translateRouteLabel(recent.category)}</span>
                      <span className="font-mono shrink-0 ml-1 opacity-75">
                        {formatRelativeTime(recent.visitedAt, t, formatNumber)}
                      </span>
                    </div>
                  </div>

                  {/* Actions: Pin & Remove (Strictly visible ONLY in 3-dot Edit mode) */}
                  {isEditingItems && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <IconButton
                        icon={PinIcon}
                        variant="ghost"
                        size="xs"
                        title={t('pinToDesk', 'Pin to desk')}
                        ariaLabel={t('pinToDesk', 'Pin to desk')}
                        className="opacity-100 theme-bg-surface theme-accent shadow-2xs hover:theme-accent hover:theme-bg-surface transition-all shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          addPin({
                            path: recent.path,
                            title: recent.title,
                            category: recent.category,
                            subCategory: recent.subCategory,
                          });
                        }}
                      />

                      <IconButton
                        icon={CloseIcon}
                        variant="ghost"
                        size="xs"
                        title={t('removeFromRecents', 'Remove from recents')}
                        ariaLabel={t('removeFromRecents', 'Remove from recents')}
                        className="opacity-100 theme-bg-surface text-rose-500 shadow-2xs hover:text-rose-500 hover:theme-bg-surface transition-all shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRecent(recent.path);
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Configure Display Limits Modal */}
      <Modal
        isOpen={isLimitsModalOpen}
        onClose={() => setIsLimitsModalOpen(false)}
        size="md"
        icon={AdjustmentsHorizontalIcon}
        title={t('displayLimitsTitle', 'Quick Command Desk Display Limits')}
        subtitle={t('displayLimitsSub', 'Choose how many Pinned Shortcuts and Recently Visited Pages appear on this widget.')}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <CustomButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsLimitsModalOpen(false)}
            >
              {t('cancel', 'Cancel')}
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => handleSaveLimits()}
            >
              {t('saveChanges', 'Save Limits')}
            </CustomButton>
          </div>
        }
      >
        <form onSubmit={handleSaveLimits} className="space-y-4 @container">
          {/* Pinned Shortcuts Count */}
          <div className="p-4 theme-radius-card theme-bg-app space-y-3 border-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/12 theme-accent flex items-center justify-center">
                  <PinIcon className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold theme-text-primary">
                  {t('pinnedShortcuts', 'Pinned Shortcuts')}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold font-mono bg-[var(--accent-main)]/12 theme-accent">
                {formatNumber(Math.max(1, Number(draftMaxPinned) || 6))}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[3, 4, 6].map((preset) => {
                const isSelected = Number(draftMaxPinned) === preset;
                return (
                  <button
                    key={`pin-preset-${preset}`}
                    type="button"
                    onClick={() => setDraftMaxPinned(String(preset))}
                    className={`py-2 rounded-xl text-xs font-bold cursor-pointer border-0 transition-all tabular-nums ${
                      isSelected
                        ? 'theme-bg-accent theme-accent-text shadow-xs'
                        : 'theme-bg-surface theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated/40'
                    }`}
                  >
                    {formatNumber(preset)}
                  </button>
                );
              })}
            </div>

            <CustomInput
              type="number"
              variant="card"
              min={1}
              max={15}
              label={t('customLimitLabelCompact', 'Custom limit (1-15)')}
              value={draftMaxPinned}
              onChange={(val: string) => setDraftMaxPinned(val)}
            />
          </div>

          {/* Recently Visited Pages Count */}
          <div className="p-4 theme-radius-card theme-bg-app space-y-3 border-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-[var(--accent-main)]/12 theme-accent flex items-center justify-center">
                  <ClockIcon className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold theme-text-primary">
                  {t('recentPages', 'Recently Visited')}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold font-mono bg-[var(--accent-main)]/12 theme-accent">
                {formatNumber(Math.max(1, Number(draftMaxRecents) || 6))}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[3, 4, 6].map((preset) => {
                const isSelected = Number(draftMaxRecents) === preset;
                return (
                  <button
                    key={`recent-preset-${preset}`}
                    type="button"
                    onClick={() => setDraftMaxRecents(String(preset))}
                    className={`py-2 rounded-xl text-xs font-bold cursor-pointer border-0 transition-all tabular-nums ${
                      isSelected
                        ? 'theme-bg-accent theme-accent-text shadow-xs'
                        : 'theme-bg-surface theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated/40'
                    }`}
                  >
                    {formatNumber(preset)}
                  </button>
                );
              })}
            </div>

            <CustomInput
              type="number"
              variant="card"
              min={1}
              max={10}
              label={t('customRecentsLimitLabelCompact', 'Custom limit (1-10)')}
              value={draftMaxRecents}
              onChange={(val: string) => setDraftMaxRecents(val)}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
