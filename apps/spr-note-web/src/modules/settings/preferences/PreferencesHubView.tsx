import React, { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams, useLocation, useNavigate } from "react-router-dom";
import SettingsSplitLayout, { SettingsSectionItem } from "@/components/common/SettingsSplitLayout";
import { useFeatureControl } from "@/context/FeatureControlContext";
import { AppearanceSettings } from "./appearance";
import { NotificationPreferencesView } from "./notifications";
import { CalendarSettings } from "./date-time";
import { LanguageSettingsView } from "./language";
import {
  AppearanceIcon,
  BellIcon,
  CalendarIcon,
  GlobeIcon,
} from "@/components/ui/Icons";
import type { PreferencesSectionId } from "./types";

interface FeatureGatedSection extends SettingsSectionItem {
  featureKey: string;
}

const ALL_SECTIONS: FeatureGatedSection[] = [
  {
    id: "appearance",
    featureKey: "personalize_tab_appearance",
    title: "Appearance",
    description: "Themes, dark/light modes, color palettes, font family & typography scale",
    icon: AppearanceIcon,
  },
  {
    id: "notifications",
    featureKey: "personalize_tab_notifications",
    title: "Notifications",
    description: "Alert tone modes, native device sound & browser notification permissions",
    icon: BellIcon,
  },
  {
    id: "datetime",
    featureKey: "personalize_tab_datetime",
    title: "Date & Time",
    description: "Timezone offsets, date formats, first day of week & Hijri calendar",
    icon: CalendarIcon,
  },
  {
    id: "language",
    featureKey: "personalize_tab_language",
    title: "Language",
    description: "System interface language, RTL/LTR direction & numeral formatting",
    icon: GlobeIcon,
  },
];

export default function PreferencesHubView() {
  const { sectionId: pathSectionId } = useParams<{ sectionId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { isSectionEnabled } = useFeatureControl();

  const visibleSections = useMemo(
    () => ALL_SECTIONS.filter((sec) => isSectionEnabled(sec.featureKey)),
    [isSectionEnabled]
  );

  const basePath = location.pathname.startsWith("/personalize") ? "/personalize" : "/preferences";

  // Determine active section from route path or query parameter
  const resolveSection = (): PreferencesSectionId => {
    const activePool = visibleSections.length > 0 ? visibleSections : ALL_SECTIONS;
    if (pathSectionId && activePool.some((s) => s.id === pathSectionId)) {
      return pathSectionId as PreferencesSectionId;
    }
    if (location.pathname === "/appearance" && activePool.some((s) => s.id === "appearance")) return "appearance";
    if (location.pathname === "/notifications-preferences" && activePool.some((s) => s.id === "notifications")) return "notifications";
    if (location.pathname === "/date-time" && activePool.some((s) => s.id === "datetime")) return "datetime";
    if (location.pathname === "/language" && activePool.some((s) => s.id === "language")) return "language";

    const querySec = searchParams.get("section") || searchParams.get("tab");
    if (querySec && activePool.some((s) => s.id === querySec)) {
      return querySec as PreferencesSectionId;
    }
    return (activePool[0]?.id || "appearance") as PreferencesSectionId;
  };

  const [activeSection, setActiveSection] = useState<string>(resolveSection);

  useEffect(() => {
    const nextSection = resolveSection();
    if (nextSection !== activeSection) {
      setActiveSection(nextSection);
    }
  }, [location.pathname, pathSectionId, searchParams, visibleSections]);

  const handleSectionChange = (sectionId: string | null) => {
    setActiveSection(sectionId);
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
        {currentRenderSection === "notifications" && <NotificationPreferencesView isEmbedded hideHeader />}
        {currentRenderSection === "datetime" && <CalendarSettings isEmbedded hideHeader />}
        {currentRenderSection === "language" && <LanguageSettingsView isEmbedded hideHeader />}
      </div>
    </SettingsSplitLayout>
  );
}

