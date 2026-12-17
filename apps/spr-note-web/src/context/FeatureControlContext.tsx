import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from "react";
import { fetchWithAuth } from "../utils/authService";
import { useAuth } from "./AuthContext";

// ─── Cache key for per-user evaluated config ────────────────────────────────
const getCacheKey = (userId: string | number | null) => `spr_evaluated_config_${userId || "anon"}_v5`;

export const HARD_DEFAULTS: Record<string, boolean> = {
  headerDate: true,
  studentSelect: true,
  sessionSelect: true,
  juzPageInput: true,
  mistakeTracker: true,
  stuckTracker: true,
  commentSection: true,
  actionButtons: true,
  pdfExport: true,

  // 1. Dashboard & Child Widgets
  nav_dashboard: true,
  dashboard_widget_kpi_metrics: true,
  dashboard_widget_quick_actions: true,
  dashboard_widget_attendance_pulse: true,
  dashboard_widget_recitation_kpis: true,
  dashboard_widget_recitation_trends: true,
  dashboard_widget_recitation_breakdown: true,
  dashboard_widget_timetable_schedule: true,
  dashboard_widget_working_hours: true,
  dashboard_widget_academic_events: true,
  dashboard_widget_agenda_schedule: true,
  dashboard_widget_my_tasks: true,
  dashboard_widget_official_duties: true,
  dashboard_widget_admission_pipeline: true,
  dashboard_widget_finance_overview: true,
  dashboard_widget_residential_occupancy: true,
  dashboard_widget_notice_board: true,
  dashboard_widget_recent_activity: true,
  dashboard_widget_system_gateways: true,

  // 2. Academy Structure
  nav_institution: true,
  settings_institution: true,
  campus_profile: true,
  campus_group_academies: true,
  campus_tab_academies: true,
  campus_multi_academy: true,
  campus_group_branches: true,
  campus_tab_branches: true,
  campus_multi_branch: true,
  campus_tab_academic_years: true,
  campus_group_departments: true,
  campus_tab_departments: true,
  campus_multi_department: true,
  student_classes: true,
  classes_tab_classes: true,
  classes_action_add_class: true,
  classes_action_migrate_delete: true,
  classes_tab_sections: true,
  sections_action_add_section: true,
  sections_action_migrate_delete: true,
  classes_tab_groups: true,
  groups_action_add_group: true,
  groups_action_migrate_delete: true,
  class_period_slots: true,
  period_tab_slots: true,
  period_tab_routines: true,
  period_tab_curriculum: true,
  academy_calendar_events: true,
  calendar_tab_working_hours: true,
  calendar_view_working_hours: true,
  calendar_add_working_hours: true,
  calendar_tab_events: true,
  calendar_view_events: true,
  calendar_add_events: true,
  calendar_tab_agenda: true,
  calendar_tab_personal_tasks: true,
  calendar_view_personal_tasks: true,
  calendar_add_personal_tasks: true,

  // 3. Academic & Classroom
  nav_academic_studies: true,
  monthly_attendance_matrix: true,
  lesson_management: true,
  lesson_tab_daily_lessons: true,
  lesson_tab_assessments: true,
  lesson_tab_analytics: true,
  progress_management: true,
  progress_tab_daily_progress: true,
  progress_mode_quran: true,
  progress_mode_book: true,
  progress_action_add_student: true,
  progress_action_add_session: true,
  progress_session_custom_name: true,
  progress_tab_reports: true,
  progress_reports_analytics: true,
  progress_reports_view_all_teachers: true,

  // 4. Examination & Results
  nav_examinations: true,
  exam_schedules: true,
  exam_tab_details: true,
  exam_tab_routine: true,
  exam_tab_invigilation: true,
  exam_hall_logistics: true,
  hall_tab_admit_cards: true,
  hall_tab_seat_plan: true,
  hall_tab_attendance_sheets: true,
  exam_tabulation: true,
  marksheet_tab_entry: true,
  marksheet_tab_ledger: true,
  marksheet_tab_transcripts: true,
  exam_nazira_tajwid_sheet: true,

  // 5. Student
  nav_student_management: true,
  student_roster: true,
  student_roster_view_profile: true,
  student_profile_quran_progress: true,
  student_profile_personal_family: true,
  student_profile_document_vault: true,
  student_profile_lifecycle_timeline: true,
  student_roster_edit_student: true,
  student_roster_academic_transfer: true,
  student_admission: true,
  student_admission_quick: true,
  student_quick_admission: true,
  student_admission_full: true,
  student_admission_online_qr: true,
  student_admission_pending_approvals: true,

  // 5. Hostel & Residential
  nav_residential: true,
  residential_attendance: true,
  residential_quarters: true,
  residential_tab_buildings: true,
  residential_tab_rooms: true,
  residential_tab_beds: true,
  residential_tab_supervisors: true,

  // 6. Staff Management
  nav_staff_management: true,
  staff_roster: true,
  staff_roster_view_profile: true,
  staff_profile_personal_family: true,
  staff_profile_duties_assignments: true,
  staff_profile_attendance: true,
  staff_profile_payroll_salary: true,
  staff_profile_document_vault: true,
  staff_profile_lifecycle_timeline: true,
  staff_roster_edit_staff: true,
  staff_roster_assign_duties: true,
  teacher_class_attendance: true,
  staff_daily_attendance: true,
  staff_onboarding: true,
  staff_official_duties: true,
  calendar_view_official_duties: true,
  calendar_manage_official_duties: true,

  // Guardian Management
  nav_guardian_management: true,
  guardian_management: true,
  guardian_roster: true,
  guardian_roster_view_profile: true,
  guardian_credentials: true,
  guardian_communications: true,

  // 8. Finance & Accounts
  nav_finance: true,
  finance_dashboard: true,
  finance_student_billing: true,
  finance_staff_payroll: true,
  finance_general_ledger: true,
  finance_reports: true,

  // 10. App Management
  nav_app_management: true,
  nav_action_helpdesk: true,
  app_approvals: true,
  app_announcements: true,
  app_helpdesk: true,
  app_communications: true,
  app_bug_reporting: true,
  app_section_control: true,
  section_control_tab_global: true,
  section_control_tab_role: true,
  section_control_tab_academy: true,
  section_control_tab_user: true,
  section_control_tab_audit: true,
  app_user_management: true,
  app_onboarding: true,
  app_role_management: true,
  app_activity_analytics: true,
  notification_management: true,
  settings_backup: true,

  // 11. Settings (mirrors sidebar)
  nav_settings: true,
  settings_profile: true,
  admin_tools: true,
  super_admin_settings: true,
  settings_personalize: true,
  personalize_tab_appearance: true,
  appearance_mode_switcher: true,
  appearance_theme_selector: true,
  appearance_font_selector: true,
  personalize_tab_notifications: true,
  personalize_tab_datetime: true,
  personalize_tab_language: true,
  version_control: true,

  // 12. System & Standalone
  system_standalone_modules: true,
  nav_print_studio: true,
  system_multilingual_translation: true,
  multilingual_lang_en: true,
  multilingual_lang_bn: true,
  multilingual_lang_ar: true,
  multilingual_lang_ur: true,
  system_notifications: true,

  // 13. Sidebar Features
  sidebar_features: true,
  nav_shortcuts: true,
  nav_app_guide: true,
  nav_about: true,
  nav_official_website: true,
};

const getCachedConfig = (userId: string | number | null): Record<string, boolean> => {
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    if (raw) return JSON.parse(raw);
  } catch {}
  return { ...HARD_DEFAULTS };
};

const setCachedConfig = (userId: string | number | null, config: Record<string, boolean>) => {
  try {
    localStorage.setItem(getCacheKey(userId), JSON.stringify(config));
  } catch {}
};

export interface StructureQuotas {
  max_institutions: number;
  max_branches: number;
  max_departments: number;
  max_classes: number;
  max_sections: number;
  max_groups: number;
}

const DEFAULT_STRUCTURE_QUOTAS: StructureQuotas = {
  max_institutions: 1,
  max_branches: 5,
  max_departments: 10,
  max_classes: 50,
  max_sections: 100,
  max_groups: 100,
};

export interface FeatureControlContextType {
  config: Record<string, boolean>;
  origins: Record<string, string>;
  quotas: StructureQuotas;
  loading: boolean;
  isFeatureEnabled: (featureKey?: string) => boolean;
  isSectionEnabled: (sectionKey?: string) => boolean;
  getFeatureOrigin: (featureKey?: string) => string;
  refetchConfig: () => Promise<void>;
  fetchPreviewFlagsForRole: (previewRole: string, tenantId?: string | null) => Promise<Record<string, boolean> | null>;
}

// ─── Context ─────────────────────────────────────────────────────────────────
const FeatureControlContext = createContext<FeatureControlContextType>({
  config: {},
  origins: {},
  quotas: DEFAULT_STRUCTURE_QUOTAS,
  loading: true,
  isFeatureEnabled: (_featureKey?: string) => true,
  isSectionEnabled: (_sectionKey?: string) => true,
  getFeatureOrigin: (_featureKey?: string) => "GLOBAL",
  refetchConfig: async () => {},
  fetchPreviewFlagsForRole: async () => null,
});

export function FeatureControlProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth() as any;
  const userId = user?.id ?? null;

  const [config, setConfig] = useState<Record<string, boolean>>(() => getCachedConfig(userId));
  const [origins, setOrigins] = useState<Record<string, string>>({});
  const [quotas, setQuotas] = useState<StructureQuotas>(DEFAULT_STRUCTURE_QUOTAS);
  const [loading, setLoading] = useState<boolean>(false);

  const currentVersionRef = useRef<number>(0);
  const lastUserIdRef = useRef<string | number | null>(userId);
  const inFlightUserRef = useRef<string | null>(null);

  // ── Fetch evaluated config from server (never blanks UI when defaults/cache exist) ──
  const fetchEvaluatedConfig = useCallback(async (forUserId: string | number | null) => {
    const targetKey = String(forUserId ?? userId ?? 'anon');
    if (inFlightUserRef.current === targetKey) {
      return;
    }
    inFlightUserRef.current = targetKey;
    try {
      const candidatePaths = [
        `/api/v1/section-control/evaluate/?_t=${Date.now()}`,
        `/api/v1/control-panel/evaluated-config/?_t=${Date.now()}`,
      ];

      let resData: any = null;
      for (const path of candidatePaths) {
        try {
          const res = await fetchWithAuth(path);
          if (res.ok) {
            resData = await res.json();
            break;
          }
        } catch {
          // try next path
        }
      }

      const evalData = resData?.flags || resData?.config;
      if (evalData && typeof evalData === "object") {
        setConfig(evalData);
        setOrigins(resData.origins || {});
        if (resData?.quotas && typeof resData.quotas === "object") {
          setQuotas({
            max_institutions: Number(resData.quotas.max_institutions ?? 1) || 1,
            max_branches: Number(resData.quotas.max_branches ?? 5) || 1,
            max_departments: Number(resData.quotas.max_departments ?? 10) || 1,
            max_classes: Number(resData.quotas.max_classes ?? 50) || 1,
            max_sections: Number(resData.quotas.max_sections ?? 100) || 1,
            max_groups: Number(resData.quotas.max_groups ?? 100) || 1,
          });
        }
        // Cache so next page load is instant and flash-free
        setCachedConfig(forUserId ?? userId, evalData);
      }
    } catch (err) {
      console.warn("[FeatureControlContext] Server fetch failed, using cache:", err);
    } finally {
      inFlightUserRef.current = null;
      setLoading(false);
    }
  }, [userId]);

  // ── Version check & sync ──────────────────────────────────────────────────
  const checkVersionAndSync = useCallback(async () => {
    try {
      const res = await fetchWithAuth(`/api/v1/section-control/version/?_t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.version && data.version > currentVersionRef.current) {
          currentVersionRef.current = data.version;
          fetchEvaluatedConfig(userId);
        }
      }
    } catch {}
  }, [fetchEvaluatedConfig, userId]);

  // ── React to user identity changes ────────────────────────────────────────
  useEffect(() => {
    if (userId !== lastUserIdRef.current) {
      lastUserIdRef.current = userId;

      if (userId === null) {
        setConfig({ ...HARD_DEFAULTS });
        setOrigins({});
        currentVersionRef.current = 0;
        setLoading(false);
      } else {
        setConfig(getCachedConfig(userId));
        currentVersionRef.current = 0;
        fetchEvaluatedConfig(userId);
      }
    }
  }, [userId, fetchEvaluatedConfig]);

  // ── Initial mount: fetch from server + set up listeners + polling ─────────
  useEffect(() => {
    fetchEvaluatedConfig(userId);

    const handleUpdate = () => {
      currentVersionRef.current = 0;
      fetchEvaluatedConfig(userId);
    };

    let broadcastChannel: BroadcastChannel | null = null;
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        broadcastChannel = new BroadcastChannel("spr_section_control_channel");
        broadcastChannel.onmessage = handleUpdate;
      }
    } catch {}

    window.addEventListener("spr_auth_updated", handleUpdate);
    window.addEventListener("spr_tenant_changed", handleUpdate);
    window.addEventListener("spr_section_config_updated", handleUpdate);
    window.addEventListener("focus", checkVersionAndSync);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkVersionAndSync();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (broadcastChannel) {
        try {
          broadcastChannel.close();
        } catch {}
      }
      window.removeEventListener("spr_auth_updated", handleUpdate);
      window.removeEventListener("spr_tenant_changed", handleUpdate);
      window.removeEventListener("spr_section_config_updated", handleUpdate);
      window.removeEventListener("focus", checkVersionAndSync);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchEvaluatedConfig, checkVersionAndSync, userId]);

  // Broadcast active language switches to I18nProvider (which mounts above FeatureControlProvider)
  useEffect(() => {
    try {
      const existing = localStorage.getItem("spr_enabled_languages_config");
      // Preserve last evaluated policy on logout so login screen respects disabled languages
      if (userId === null && existing) return;

      const masterEnabled = config.system_multilingual_translation !== false;
      const langSnapshot = {
        master: masterEnabled,
        en: masterEnabled ? config.multilingual_lang_en !== false : true,
        bn: masterEnabled && config.multilingual_lang_bn !== false,
        ar: masterEnabled && config.multilingual_lang_ar !== false,
        ur: masterEnabled && config.multilingual_lang_ur !== false,
      };
      localStorage.setItem("spr_enabled_languages_config", JSON.stringify(langSnapshot));
      window.dispatchEvent(
        new CustomEvent("spr_feature_control_updated", { detail: langSnapshot })
      );
    } catch {}
  }, [config, userId]);

  // ── isFeatureEnabled: checks config, falls back to HARD_DEFAULTS or true ──
  const isFeatureEnabled = useCallback(
    (featureKey?: string): boolean => {
      if (!featureKey) return true;
      if (config && config[featureKey] !== undefined) return !!config[featureKey];
      if (HARD_DEFAULTS[featureKey] !== undefined) return !!HARD_DEFAULTS[featureKey];
      return true;
    },
    [config]
  );

  const getFeatureOrigin = useCallback(
    (featureKey?: string): string => {
      if (!featureKey) return "GLOBAL";
      return origins[featureKey] || "GLOBAL";
    },
    [origins]
  );

  // Super Admin role preview helper: resolves evaluated flags for another role under Feature & Module Control
  const fetchPreviewFlagsForRole = useCallback(
    async (previewRole: string, tenantId?: string | null): Promise<Record<string, boolean> | null> => {
      const cleanRole = String(previewRole || "").trim().toUpperCase();
      if (!cleanRole) return null;
      const params = new URLSearchParams({
        preview_role: cleanRole,
        _t: String(Date.now()),
      });
      if (tenantId && tenantId !== "ALL" && tenantId !== "GLOBAL" && tenantId !== "default") {
        params.set("preview_tenant_id", String(tenantId));
      }
      const candidatePaths = [
        `/api/v1/section-control/evaluate/?${params.toString()}`,
        `/api/v1/control-panel/evaluated-config/?${params.toString()}`,
      ];
      for (const path of candidatePaths) {
        try {
          const res = await fetchWithAuth(path);
          if (res.ok) {
            const data = await res.json();
            const flags = data?.flags || data?.config;
            if (flags && typeof flags === "object") {
              return flags;
            }
          }
        } catch {
          // Try next endpoint alias
        }
      }
      return null;
    },
    []
  );

  const stableRefetchConfig = useCallback(() => {
    return fetchEvaluatedConfig(userId);
  }, [fetchEvaluatedConfig, userId]);

  const contextValue = useMemo<FeatureControlContextType>(
    () => ({
      config,
      origins,
      quotas,
      loading,
      isFeatureEnabled,
      isSectionEnabled: isFeatureEnabled,
      getFeatureOrigin,
      refetchConfig: stableRefetchConfig,
      fetchPreviewFlagsForRole,
    }),
    [
      config,
      origins,
      quotas,
      loading,
      isFeatureEnabled,
      getFeatureOrigin,
      stableRefetchConfig,
      fetchPreviewFlagsForRole,
    ]
  );

  return (
    <FeatureControlContext.Provider value={contextValue}>
      {children}
    </FeatureControlContext.Provider>
  );
}

export function useFeatureControl(): FeatureControlContextType {
  const context = useContext(FeatureControlContext);
  if (!context) {
    throw new Error("useFeatureControl must be used within a FeatureControlProvider");
  }
  return context;
}

// ─── FeatureGuard: hide section if disabled; show loading skeleton if loading ─
export function FeatureGuard({
  featureKey,
  sectionKey,
  children,
  fallback = null,
}: {
  featureKey?: string;
  sectionKey?: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { isFeatureEnabled, loading } = useFeatureControl();

  if (loading) return null;

  const key = sectionKey || featureKey;
  if (!isFeatureEnabled(key)) {
    if (fallback !== null) return <>{fallback}</>;
    return null;
  }

  return <>{children}</>;
}
