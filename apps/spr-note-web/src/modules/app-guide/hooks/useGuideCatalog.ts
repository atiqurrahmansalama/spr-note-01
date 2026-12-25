import { useMemo } from 'react';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useI18n, type LanguageCode } from '@/i18n';
import { GUIDE_ARTICLES, GUIDE_CATEGORIES } from '../registry';
import type { GuideArticle, GuideCategory } from '../types';

export function pickGuideText(
  textObj: Partial<Record<LanguageCode, string>> | undefined,
  lang: LanguageCode
): string {
  if (!textObj) return '';
  return textObj[lang] || textObj.en || Object.values(textObj)[0] || '';
}

export function useGuideCatalog(selectedCategoryId: string, searchQuery: string) {
  const { isFeatureEnabled } = useFeatureControl();
  const { language } = useI18n();

  const availableCategories: GuideCategory[] = useMemo(() => {
    return GUIDE_CATEGORIES.filter((cat) => !cat.featureKey || isFeatureEnabled(cat.featureKey)).sort(
      (a, b) => a.order - b.order
    );
  }, [isFeatureEnabled]);

  const availableArticles: GuideArticle[] = useMemo(() => {
    return GUIDE_ARTICLES.filter((art) => !art.featureKey || isFeatureEnabled(art.featureKey));
  }, [isFeatureEnabled]);

  const filteredArticles: GuideArticle[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableArticles.filter((art) => {
      if (selectedCategoryId !== 'ALL' && art.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        pickGuideText(art.title, language),
        pickGuideText(art.title, 'en'),
        pickGuideText(art.summary, language),
        ...(art.tags || []),
        ...art.steps.map((s) => `${pickGuideText(s.title, language)} ${pickGuideText(s.description, language)}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [availableArticles, selectedCategoryId, searchQuery, language]);

  return {
    language,
    availableCategories,
    availableArticles,
    filteredArticles,
  };
}
