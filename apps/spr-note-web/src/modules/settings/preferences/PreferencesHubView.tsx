import React, { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams, useLocation, useNavigate } from "react-router-dom";
import SettingsSplitLayout, { SettingsSectionItem } from "@/components/common/SettingsSplitLayout";
import { useFeatureControl } from "@/context/FeatureControlContext";
import { useTranslation } from "@/i18n";
import "./locales";
import { AppearanceSettings } from "./appearance";
import { AudioSoundSettingsView } from "./audio";
import { CalendarSettings } from "./date-time";
import { LanguageSettingsView } from "./language";
import {
  AppearanceIcon,
  Volume2Icon,
  CalendarIcon,
  GlobeIcon,
} from "@/components/ui/Icons";
import type { PreferencesSectionId } from "./types";

interface FeatureGatedSection extends SettingsSectionItem {
  featureKey: string;
  titleKey: string;
  titleFallback: string;
  descKey: string;
  descFallback: string;
}

const ALL_SECTIONS: FeatureGatedSection[] = [
  {
    id: "appearance",
    featureKey: "personalize_tab_appearance",
    title: "Appearance",
    titleKey: "sections.appearanceTitle",
    titleFallback: "Appearance",
    descKey: "sections.appearanceDesc",
    descFallback: "Themes, dark/light modes, color palettes, font family & typography scale",
    icon: AppearanceIcon,
  },
  {
    id: "datetime",
    featureKey: "personalize_tab_datetime",
    title: "Date & Time",
    titleKey: "sections.datetimeTitle",
    titleFallback: "Date & Time",
    descKey: "sections.datetimeDesc",
    descFallback: "Timezone offsets, date formats, first day of week & Hijri calendar",
    icon: CalendarIcon,
  },
  {
    id: "audio",
    featureKey: "personalize_tab_appearance",
    title: "Audio & Sound",
    titleKey: "sections.audioTitle",
    titleFallback: "Audio & Sound",
    descKey: "sections.audioDesc",
    descFallback: "Scanner confirmation beeps, notification alert chimes & desktop alert permissions",
    icon: Volume2Icon,
  },
  {
    id: "language",
    featureKey: "personalize_tab_language",
    title: "Language",
    titleKey: "sections.languageTitle",
    titleFallback: "Language",
    descKey: "sections.languageDesc",
    descFallback: "System interface language, RTL/LTR direction & numeral formatting",
    icon: GlobeIcon,
  },
];

export default function PreferencesHubView() {
  const { sectionId: pathSectionId } = useParams<{ sectionId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { isSectionEnabled } = useFeatureControl();
  const { t } = useTranslation("preferencesHub");

  const visibleSections = useMemo(
    () =>
      ALL_SECTIONS.filter((sec) => isSectionEnabled(sec.featureKey)).map((sec) => ({
        ...sec,
        title: t(sec.titleKey, sec.titleFallback),
        description: t(sec.descKey, sec.descFallback),
      })),
    [isSectionEnabled, t]
  );

  const basePath = location.pathname.startsWith("/personalize") ? "/personalize" : "/preferences";

  // Determine active section strictly from route path or query parameter.
  // Returns null when no section is specified so compact/mobile views open the menu first.
  const resolveSection = (): PreferencesSectionId | null => {
    const activePool = visibleSections.length > 0 ? visibleSections : ALL_SECTIONS;
    if (pathSectionId === "notifications" && activePool.some((s) => s.id === "audio")) {
      return "audio";
    }
    if (pathSectionId && activePool.some((s) => s.id === pathSectionId)) {
      return pathSectionId as PreferencesSectionId;
    }
    if (location.pathname === "/appearance" && activePool.some((s) => s.id === "appearance")) return "appearance";
    if (location.pathname === "/notifications-preferences" && activePool.some((s) => s.id === "audio")) return "audio";
    if (location.pathname === "/date-time" && activePool.some((s) => s.id === "datetime")) return "datetime";
    if (location.pathname === "/language" && activePool.some((s) => s.id === "language")) return "language";

    const querySec = searchParams.get("section") || searchParams.get("tab");
    if (querySec === "notifications" && activePool.some((s) => s.id === "audio")) {
      return "audio";
    }
    if (querySec && activePool.some((s) => s.id === querySec)) {
      return querySec as PreferencesSectionId;
    }
    return null;
  };

  const [activeSection, setActiveSection] = useState<PreferencesSectionId | null>(resolveSection);

  useEffect(() => {
    const nextSection = resolveSection();
    if (nextSection !== activeSection) {
      setActiveSection(nextSection);
    }
  }, [location.pathname, pathSectionId, searchParams, visibleSections]);

  const handleSectionChange = (sectionId: string | null) => {
    setActiveSection(sectionId as PreferencesSectionId | null);
    if (!sectionId) {
      navigate(basePath, { replace: true });
    } else {
      navigate(`${basePath}?section=${sectionId}`, { replace: true });
    }
  };

  const handleBackToMenu = () => {
    setActiveSection(null);
    navigate(basePath, { replace: true });
  };

  const currentRenderSection = activeSection || visibleSections[0]?.id || "appearance";

  return (
    <SettingsSplitLayout
      title=""
      subtitle=""
      sections={visibleSections}
      activeSection={activeSection}
      onSectionChange={handleSectionChange}
      onBackToMenu={handleBackToMenu}
    >
      <div className="w-full min-w-0 pb-12 sm:pb-16">
        {currentRenderSection === "appearance" && <AppearanceSettings isEmbedded hideHeader />}
        {currentRenderSection === "audio" && <AudioSoundSettingsView isEmbedded hideHeader />}
        {currentRenderSection === "datetime" && <CalendarSettings isEmbedded hideHeader />}
        {currentRenderSection === "language" && <LanguageSettingsView isEmbedded hideHeader />}
      </div>
    </SettingsSplitLayout>
  );
}
