import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const EVENT_NAME = 'spr_global_page_search_change';

let currentGlobalQuery = '';
let lastPathname = '';

export function getGlobalPageSearchQuery(): string {
  return currentGlobalQuery;
}

export function setGlobalPageSearchQuery(next: string): void {
  const normalized = String(next ?? '');
  if (normalized === currentGlobalQuery) return;
  currentGlobalQuery = normalized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(EVENT_NAME, { detail: { query: normalized } })
    );
  }
}

export function clearGlobalPageSearchQuery(): void {
  setGlobalPageSearchQuery('');
}

/**
 * useGlobalPageSearch
 * Connects any module view directly to the top navigation bar's Global Search input.
 * Automatically clears when navigating between routes so stale queries never leak across pages.
 */
export function useGlobalPageSearch(): [string, (next: string) => void] {
  const location = useLocation();
  const [query, setQuery] = useState<string>(() => {
    if (typeof window !== 'undefined' && location.pathname !== lastPathname) {
      lastPathname = location.pathname;
      currentGlobalQuery = '';
      return '';
    }
    return currentGlobalQuery;
  });

  useEffect(() => {
    if (location.pathname !== lastPathname) {
      lastPathname = location.pathname;
      if (currentGlobalQuery !== '') {
        clearGlobalPageSearchQuery();
      } else {
        setQuery('');
      }
    }
  }, [location.pathname]);

  useEffect(() => {
    const handleEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ query: string }>).detail;
      setQuery(detail?.query ?? '');
    };
    window.addEventListener(EVENT_NAME, handleEvent);
    return () => window.removeEventListener(EVENT_NAME, handleEvent);
  }, []);

  const updateQuery = useCallback((next: string) => {
    setGlobalPageSearchQuery(next);
  }, []);

  return [query, updateQuery];
}

export default useGlobalPageSearch;
