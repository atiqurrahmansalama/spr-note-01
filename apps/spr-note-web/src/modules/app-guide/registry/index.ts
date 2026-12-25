import { GUIDE_CATEGORIES, ONBOARDING_CHECKLIST } from './categories';
import { CORE_GUIDE_ARTICLES } from './articles/coreArticles';
import type { GuideArticle } from '../types';

export const GUIDE_ARTICLES: GuideArticle[] = [...CORE_GUIDE_ARTICLES];

export function resolveGuideForRoute(pathname: string): GuideArticle | null {
  const lower = String(pathname || '').toLowerCase();
  return (
    GUIDE_ARTICLES.find((article) =>
      (article.routeMatchPrefixes || []).some((prefix) => lower.startsWith(prefix.toLowerCase()))
    ) || null
  );
}

export { GUIDE_CATEGORIES, ONBOARDING_CHECKLIST };
