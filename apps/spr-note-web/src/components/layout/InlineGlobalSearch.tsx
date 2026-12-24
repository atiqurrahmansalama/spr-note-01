import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SearchIcon, CloseIcon, HistoryIcon, ChevronRightIcon } from '../ui/Icons';
import { useTranslation } from '../../i18n';
import { ROUTE_TITLE_MAP } from './routeMeta';
import { getRouteHistoryStack } from '../../utils/navigationHistory';
import {
  clearGlobalPageSearchQuery,
  getGlobalPageSearchQuery,
  setGlobalPageSearchQuery,
} from '../../hooks/useGlobalPageSearch';

export interface InlineGlobalSearchProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SearchRouteItem {
  id: string;
  path: string;
  title: string;
  rawTitle: string;
  category: string;
  rawCategory: string;
  isRecent?: boolean;
}

const EXCLUDED_ALIAS_PATHS = new Set([
  '/',
  '/groups-students',
  '/student-roster',
  '/short-admission',
  '/studies/daily-classroom',
  '/studies/recitations',
  '/studies/homework',
  '/daily-lessons',
  '/recitations',
  '/homework-tasks',
  '/progress-management',
  '/daily-progress',
  '/daily-progress/quran',
  '/daily-progress/book',
  '/progress-reports',
  '/progress-reports/records',
  '/progress-reports/by-student',
  '/classroom-settings',
  '/classroom-report-format',
  '/classroom-timezone',
  '/classroom-teacher-tag',
  '/classroom-date-format',
  '/copy-report',
  '/report-settings',
  '/sessions-comments',
  '/report-sessions',
  '/study-sessions',
  '/admin-tools',
  '/developer-tools',
  '/attendance/monthly-register',
  '/attendance/gate-logs',
  '/student-billing',
  '/staff-payroll',
  '/general-ledger',
  '/classes-groups',
  '/classes-sections',
  '/academy/classes-groups',
  '/academy/residential',
  '/academy/dormitory',
  '/residential-quarters',
  '/settings/institution',
  '/institution-profile',
  '/personalize',
  '/routine-matrix',
  '/routine-board',
  '/visual-timetable',
  '/invigilation-schedule',
  '/mark-entry',
  '/tabulation-sheet',
  '/transcripts',
  '/grading-rules',
  '/admit-cards',
  '/seat-plan',
  '/desk-slips',
  '/hall-attendance',
  '/nazira-tajwid-sheet',
  '/exams',
  '/action-helpdesk/announcements',
  '/releases',
]);

/**
 * InlineGlobalSearch
 * Non-blocking, Google-style expanding search bar anchored directly inside the
 * navigation/breadcrumb bar line with a wide floating dropdown underneath.
 */
export default function InlineGlobalSearch({ isOpen, onClose }: InlineGlobalSearchProps) {
  const navigate = useNavigate();
  const { t } = useTranslation('navigation');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(() => getGlobalPageSearchQuery());
  const [activeIndex, setActiveIndex] = useState(0);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setGlobalPageSearchQuery(val);
  };

  const allRoutes = useMemo<SearchRouteItem[]>(() => {
    const seenTitles = new Set<string>();
    const list: SearchRouteItem[] = [];
    Object.entries(ROUTE_TITLE_MAP).forEach(([path, meta]) => {
      if (EXCLUDED_ALIAS_PATHS.has(path)) return;
      const dedupeKey = `${meta.category}::${meta.title}`;
      if (seenTitles.has(dedupeKey)) return;
      seenTitles.add(dedupeKey);
      list.push({
        id: path,
        path,
        rawTitle: meta.title,
        rawCategory: meta.category || 'General',
        title: t(`routeLabels.${meta.title}`, meta.title),
        category: t(`routeLabels.${meta.category || 'General'}`, meta.category || 'General'),
      });
    });
    return list;
  }, [t]);

  const recentItems = useMemo<SearchRouteItem[]>(() => {
    if (!isOpen) return [];
    const stack = getRouteHistoryStack() || [];
    const seen = new Set<string>();
    const items: SearchRouteItem[] = [];
    for (const entry of stack) {
      if (!entry?.path || seen.has(entry.path)) continue;
      seen.add(entry.path);
      items.push({
        id: `recent_${entry.path}`,
        path: entry.path,
        rawTitle: entry.title || entry.path,
        rawCategory: entry.category || 'General',
        title: t(`routeLabels.${entry.title}`, entry.title || entry.path),
        category: t(`routeLabels.${entry.category || 'General'}`, entry.category || 'General'),
        isRecent: true,
      });
      if (items.length >= 6) break;
    }
    return items;
  }, [isOpen, t]);

  const results = useMemo<SearchRouteItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return recentItems.length > 0 ? recentItems : allRoutes.slice(0, 10);
    }
    return allRoutes
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.rawTitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.rawCategory.toLowerCase().includes(q) ||
          item.path.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [query, allRoutes, recentItems]);

  useEffect(() => {
    if (isOpen) {
      setQuery(getGlobalPageSearchQuery());
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Dismiss cleanly when clicking outside the search bar/dropdown
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelect = (item: SearchRouteItem) => {
    clearGlobalPageSearchQuery();
    onClose();
    navigate(item.path);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  return (
    <div
      ref={containerRef}
      className="static @sm:relative flex-1 max-w-2xl mx-auto w-full min-w-0 z-50 animate-fade-in h-9"
      onKeyDown={handleKeyDown}
    >
      {/* Single Unified Google-Style Container (Search Input + Integrated Results Dropdown) */}
      <div className="absolute top-0 inset-x-2 @sm:inset-x-0 rounded-3xl theme-bg-surface theme-shadow-popover border-0 overflow-hidden z-[900] transition-all">
        {/* Top Input Section */}
        <div className="flex items-center gap-3 h-12 px-4">
          <SearchIcon className="w-4 h-4 theme-accent shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={t(
              'searchModalPlaceholder',
              'Search this page or jump to any module...'
            )}
            className="flex-1 min-w-0 bg-transparent border-0 outline-none text-sm font-medium theme-text-primary placeholder:theme-text-secondary placeholder:opacity-60"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                handleQueryChange('');
                inputRef.current?.focus();
              }}
              className="p-1 rounded-full theme-text-secondary hover:theme-text-primary hover:theme-bg-app border-0 cursor-pointer shrink-0"
              aria-label="Clear search"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="hidden @md:inline-block text-[10px] font-mono theme-text-secondary opacity-70 px-1.5 py-0.5 rounded-md theme-bg-app shrink-0">
            Esc
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full theme-text-secondary hover:theme-text-primary hover:theme-bg-app border-0 cursor-pointer shrink-0"
            aria-label={t('closeNavigation', 'Close')}
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Integrated Suggestions / Recent Pages Section (No Separate Box or Gap) */}
        <div
          role="listbox"
          className="border-0 max-h-[60vh] overflow-y-auto px-2 pb-2 pt-0.5 space-y-0.5"
        >
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
            {query.trim()
              ? t('searchPagesHeading', 'Pages & Modules')
              : recentItems.length > 0
              ? t('searchRecentHeading', 'Recent Pages')
              : t('searchPagesHeading', 'Pages & Modules')}
          </div>

          {results.length === 0 ? (
            <div className="py-8 text-center text-xs theme-text-secondary">
              {t('searchNoMatches', 'No matching pages found.')}
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item)}
                  className={`w-full px-3 py-2 rounded-2xl border-0 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-main)]/12 theme-accent'
                      : 'hover:theme-bg-app theme-text-primary'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.isRecent ? (
                      <HistoryIcon className="w-4 h-4 shrink-0 opacity-70" />
                    ) : (
                      <SearchIcon className="w-3.5 h-3.5 shrink-0 opacity-50" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{item.title}</div>
                      <div className="text-[10px] theme-text-secondary truncate">
                        {item.category}
                      </div>
                    </div>
                  </div>
                  <ChevronRightIcon className="w-3.5 h-3.5 shrink-0 opacity-40 rtl:rotate-180" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
