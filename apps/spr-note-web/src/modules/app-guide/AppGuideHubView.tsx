import React, { useState, useMemo, useEffect } from 'react';
import { SettingsSplitLayout } from '@/components/common';
import type { SettingsSectionItem } from '@/components/common/SettingsSplitLayout';
import { EmptyState } from '@/components/ui';
import { AppGuideIcon, BookOpenIcon, ChecklistIcon } from '@/components/ui/Icons';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useAppGuideTranslation } from './locales';
import { pickGuideText, useGuideCatalog } from './hooks/useGuideCatalog';
import { useOnboardingProgress } from './hooks/useOnboardingProgress';
import GuideArticleViewer from './components/GuideArticleViewer';
import OnboardingChecklist from './components/OnboardingChecklist';
import './locales';

const CHECKLIST_SECTION_ID = '__setup_checklist__';

export default function AppGuideHubView(): React.JSX.Element {
  const { t, formatNumber } = useAppGuideTranslation();
  const [globalSearchQuery] = useGlobalPageSearch();
  const [activeSection, setActiveSection] = useState<string | null>(CHECKLIST_SECTION_ID);

  const { language, availableCategories, filteredArticles } = useGuideCatalog(
    'ALL',
    globalSearchQuery || ''
  );
  const { completedIds, toggleItem, resetProgress } = useOnboardingProgress();

  // Build grouped master-detail sections for SettingsSplitLayout
  const sections = useMemo<SettingsSectionItem[]>(() => {
    const list: SettingsSectionItem[] = [
      {
        id: CHECKLIST_SECTION_ID,
        group: t('categoriesTitle', 'Modules'),
        title: t('tabs.checklist', 'Setup Checklist'),
        icon: ChecklistIcon,
        badge: completedIds.length > 0 ? formatNumber(completedIds.length) : undefined,
      },
    ];

    availableCategories.forEach((cat) => {
      const catArticles = filteredArticles.filter((a) => a.categoryId === cat.id);
      if (catArticles.length === 0) return;
      const groupTitle = pickGuideText(cat.title, language);
      catArticles.forEach((art) => {
        list.push({
          id: art.id,
          group: groupTitle,
          title: pickGuideText(art.title, language),
          icon: cat.icon || BookOpenIcon,
        });
      });
    });

    return list;
  }, [availableCategories, filteredArticles, language, completedIds.length, formatNumber, t]);

  // Keep activeSection valid when global search filters results
  useEffect(() => {
    if (sections.length === 0) return;
    if (activeSection && !sections.some((s) => s.id === activeSection)) {
      setActiveSection(sections[0].id);
    }
  }, [sections, activeSection]);

  const effectiveSectionId = activeSection || CHECKLIST_SECTION_ID;
  const activeArticle = filteredArticles.find((a) => a.id === effectiveSectionId) || null;

  return (
    <SettingsSplitLayout
      title={t('hubTitle', 'Help & Guide Center')}
      subtitle={t('hubSubtitle', 'Interactive walkthroughs, setup checklist, and module guides for TaleemOS.')}
      headerIcon={AppGuideIcon}
      sections={sections}
      activeSection={effectiveSectionId}
      onSectionChange={(id) => setActiveSection(id)}
      onBackToMenu={() => setActiveSection(null)}
      searchable={false}
    >
      {effectiveSectionId === CHECKLIST_SECTION_ID ? (
        <OnboardingChecklist
          completedIds={completedIds}
          onToggleItem={toggleItem}
          onReset={resetProgress}
        />
      ) : activeArticle ? (
        <GuideArticleViewer article={activeArticle} />
      ) : (
        <EmptyState
          variant="card"
          iconVariant="accent"
          icon={AppGuideIcon}
          title={t('emptySearchTitle', 'No matching guides found')}
          description={t('emptySearchSubtitle', 'Try searching with another keyword or select a different module category.')}
        />
      )}
    </SettingsSplitLayout>
  );
}
