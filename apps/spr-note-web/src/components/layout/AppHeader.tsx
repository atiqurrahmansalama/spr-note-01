import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  SunIcon,
  MoonIcon,
  SystemModeIcon,
  MenuIcon,
  BuildingOfficeIcon,
} from "../ui/Icons";
import IconButton from "../ui/IconButton";
import ActionMenu, { ActionMenuItem, ActionMenuHeader } from "../ui/ActionMenu";
import SaveStatusBadge from "../common/SaveStatusBadge";
import { LanguageSelector } from "../../i18n";
import { NotificationBellDropdown } from "@/modules/notifications";
import { useTheme } from "../../context/useTheme";
import { useTenant } from "../../context/TenantContext";
import { useAcademicSession } from "../../context/AcademicSessionContext";
import { useToast } from "../../context/ToastContext";
import { useFeatureControl } from "../../context/FeatureControlContext";
import { getBranchDisplayName } from "../../utils/localStore";
import { CheckIcon } from "../ui/Icons";
import { UpdateBadge } from "../../modules/version-control/components/UpdateBadge";

export interface AppHeaderProps {
  onToggleMenu: () => void;
  user: any;
  avatarChar: string;
  currentInstitution: any;
  activeBranch: any;
  activeYear: any;
  versionControl?: {
    currentVersion: string;
    hasUpdate: boolean;
    isChecking?: boolean;
    onClick?: () => void;
  };
}

/**
 * Global Top Navigation Header Bar
 * Features brand navigation, dynamic institution/branch pill, 3-state theme toggle,
 * multi-language switcher, notification center bell, and user profile avatar.
 */
export default function AppHeader({
  onToggleMenu,
  user,
  avatarChar,
  currentInstitution,
  activeBranch,
  activeYear,
  versionControl,
}: AppHeaderProps) {
  const navigate = useNavigate();
  const themeContext = useTheme();
  const {
    availableInstitutions,
    hasMultipleInstitutions,
    switchInstitution,
    activeTenantId,
    isMultiTenantAdmin,
  } = useTenant();
  const { showToast } = useToast();
  const { isFeatureEnabled } = useFeatureControl();
  const sessionCtx = useAcademicSession() as any;
  const availableBranches: any[] = Array.isArray(sessionCtx?.branches) ? sessionCtx.branches : [];
  const setActiveBranch: ((branch: any) => void) | undefined = sessionCtx?.setActiveBranch;

  const handleSelectInstitution = (inst: any) => {
    const targetId = String(inst.id);
    if (targetId === String(activeTenantId)) {
      return;
    }
    switchInstitution(targetId);
    showToast(`Switched academic workspace to ${inst.name_en || inst.name}`, "success");
  };

  const handleSelectBranch = (inst: any, branch: any) => {
    const instId = inst?.id ? String(inst.id) : "";
    if (instId && instId !== String(activeTenantId)) {
      switchInstitution(instId);
    }
    setActiveBranch?.(branch);
    const branchLabel = getBranchDisplayName(branch) || branch.branch_name || branch.name_en || branch.name || "Branch";
    showToast(`Switched campus branch to ${branchLabel}`, "success");
  };

  const handleSelectGlobal = () => {
    if (activeTenantId === "ALL") {
      return;
    }
    switchInstitution("ALL");
    showToast("Switched to Global All-Institutions view", "success");
  };

  const canSwitchHeaderContext = hasMultipleInstitutions || availableBranches.length > 0;

  const academyMenuItems = useMemo<ActionMenuItem[]>(() => {
    const items: ActionMenuItem[] = [];

    if (isMultiTenantAdmin) {
      items.push({
        label: "All Academies (Global Scope)",
        subtitle: "Aggregate multi-campus workspace",
        active: activeTenantId === "ALL",
        icon: BuildingOfficeIcon,
        iconClassName: "theme-accent",
        onClick: handleSelectGlobal,
      });
      items.push({ divider: true });
    }

    availableInstitutions.forEach((inst: any) => {
      const isActive = String(inst.id) === String(activeTenantId);
      const englishName = inst.name_en || inst.name || "Academic Institution";
      const subParts: string[] = [];
      if (inst.code) subParts.push(inst.code);
      if (inst.district || inst.city) subParts.push(inst.district || inst.city);

      items.push({
        label: englishName,
        subtitle: subParts.join(" • "),
        active: isActive,
        icon: () => (
          <div className="w-7 h-7 rounded-lg theme-bg-elevated flex items-center justify-center font-bold text-xs theme-text-primary shrink-0 overflow-hidden shadow-2xs">
            {inst.logo_url ? (
              <img src={inst.logo_url} alt="" className="w-full h-full object-cover" />
            ) : (
              englishName.charAt(0).toUpperCase()
            )}
          </div>
        ),
        onClick: () => handleSelectInstitution(inst),
      });

      // Render branch sub-items in English only under the academy
      const instBranches: any[] =
        Array.isArray(inst.branches) && inst.branches.length > 0
          ? inst.branches.filter((b: any) => !b?.is_deleted)
          : isActive
            ? availableBranches
            : [];

      if (instBranches.length > 0) {
        items.push({
          key: `branches_${inst.id}`,
          customContent: (
            <div className="pl-5 pr-1 py-0.5 space-y-0.5">
              {instBranches.map((branch: any) => {
                const isBranchActive =
                  isActive && activeBranch && String(activeBranch.id) === String(branch.id);
                const branchEnglishName =
                  getBranchDisplayName(branch) ||
                  branch.branch_name ||
                  branch.name_en ||
                  branch.name ||
                  "Branch";

                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectBranch(inst, branch);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-all cursor-pointer border-0 ${
                      isBranchActive
                        ? "bg-[var(--accent-main)]/15 theme-accent font-bold"
                        : "theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated/60"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 shrink-0" />
                      <span className="truncate">{branchEnglishName}</span>
                    </span>
                    {isBranchActive && <CheckIcon className="w-3.5 h-3.5 theme-accent shrink-0" />}
                  </button>
                );
              })}
            </div>
          ),
        });
      }
    });

    return items;
  }, [availableInstitutions, availableBranches, activeBranch, activeTenantId, isMultiTenantAdmin]);

  const institutionDisplayName =
    currentInstitution?.name_en ||
    currentInstitution?.name ||
    user?.institution_name ||
    user?.institution_details?.name_en ||
    user?.institution_details?.name ||
    (user?.staff_profile ? "Darus Salam Islamic School (DS)" : "");

  return (
    <header className="theme-bg-surface border-b theme-border px-4 py-2.5 flex justify-between items-center z-30 shadow-md shrink-0 relative">
      <div className="flex items-center gap-3 z-10 shrink-0">
        <IconButton
          icon={MenuIcon}
          size="md"
          variant="ghost"
          onClick={onToggleMenu}
          title="Toggle Navigation Menu (Ctrl+M)"
          ariaLabel="Toggle Navigation Menu"
        />
        
        <button 
          type="button"
          onClick={() => navigate("/dashboard")}
          className="flex items-center gap-2 cursor-pointer text-left group"
          title="TaleemOS"
        >
          <span className="font-bold theme-text-primary text-lg tracking-wide group-hover:theme-accent transition-colors">
            TaleemOS
          </span>
        </button>
      </div>

      {/* Selected Active Institution, Branch & Academic Year in Header Middle (Hidden on small screens) */}
      {institutionDisplayName && (
        <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 justify-center items-center px-4 max-w-[calc(100%-420px)] text-center">
          {canSwitchHeaderContext ? (
            <ActionMenu
              align="center"
              showChevron={false}
              size="md"
              variant="ghost"
              menuClassName="w-80 sm:w-96 rounded-3xl p-2.5 shadow-2xl border theme-border"
              buttonClassName="group/inst flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-2xl hover:theme-bg-elevated/40 active:scale-[0.98] transition cursor-pointer max-w-full border-0 shadow-none bg-transparent outline-hidden focus:outline-hidden ring-0"
              header={
                <ActionMenuHeader
                  title="Switch Academy"
                  icon={BuildingOfficeIcon}
                  count={availableInstitutions.length}
                />
              }
              label={
                <>
                  <span className="text-xs sm:text-sm md:text-[14.5px] font-bold theme-text-primary group-hover/inst:theme-accent transition-colors truncate tracking-tight">
                    {institutionDisplayName}
                  </span>
                  {(() => {
                    const branchName = getBranchDisplayName(activeBranch);
                    const instName = currentInstitution?.name || "";
                    if (branchName && instName && String(branchName).toLowerCase() !== String(instName).toLowerCase()) {
                      return (
                        <span className="inline-flex items-center gap-1.5 sm:gap-2 shrink-0">
                          <span className="text-xs theme-text-secondary opacity-40 font-bold select-none">•</span>
                          <span className="text-xs sm:text-sm font-medium theme-text-secondary truncate max-w-[140px] sm:max-w-[200px]">
                            {branchName}
                          </span>
                        </span>
                      );
                    }
                    return null;
                  })()}
                  {activeYear?.name && (
                    <span className="inline-flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <span className="text-xs theme-text-secondary opacity-40 font-bold select-none">•</span>
                      <span className="text-xs sm:text-sm font-semibold font-mono theme-accent truncate">
                        {activeYear.name}
                      </span>
                    </span>
                  )}
                </>
              }
              items={academyMenuItems}
            />
          ) : (
            <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap min-w-0 max-w-full select-none pointer-events-none">
              <span className="text-xs sm:text-sm md:text-[14.5px] font-bold theme-text-primary truncate tracking-tight">
                {institutionDisplayName}
              </span>
              {(() => {
                const branchName = getBranchDisplayName(activeBranch);
                const instName = currentInstitution?.name || "";
                if (branchName && instName && String(branchName).toLowerCase() !== String(instName).toLowerCase()) {
                  return (
                    <span className="inline-flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <span className="text-xs theme-text-secondary opacity-40 font-bold select-none">•</span>
                      <span className="text-xs sm:text-sm font-medium theme-text-secondary truncate max-w-[140px] sm:max-w-[240px]">
                        {branchName}
                      </span>
                    </span>
                  );
                }
                return null;
              })()}
              {activeYear?.name && (
                <span className="inline-flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <span className="text-xs theme-text-secondary opacity-40 font-bold select-none">•</span>
                  <span className="text-xs sm:text-sm font-semibold font-mono theme-accent truncate">
                    {activeYear.name}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 z-10 shrink-0 ml-auto">
        <SaveStatusBadge />

        {/* 3-State Theme Toggle Button: Light -> Dark -> System */}
        {isFeatureEnabled("personalize_tab_appearance") && isFeatureEnabled("appearance_mode_switcher") && (
          <IconButton
            icon={
              themeContext.modeId === "light"
                ? SunIcon
                : themeContext.modeId === "dark"
                ? MoonIcon
                : SystemModeIcon
            }
            size="sm"
            variant="ghost"
            onClick={() => {
              if (themeContext.cycleMode) {
                themeContext.cycleMode();
              } else {
                themeContext.setModeId((prev: string) =>
                  prev === "light" ? "dark" : prev === "dark" ? "system" : "light"
                );
              }
            }}
            title={
              themeContext.modeId === "light"
                ? "Theme: Light (Click for Dark Mode)"
                : themeContext.modeId === "dark"
                ? "Theme: Dark (Click for System Theme)"
                : `Theme: System (${themeContext.effectiveMode === "dark" ? "Dark" : "Light"} active - Click for Light Mode)`
            }
            ariaLabel="Toggle Theme Mode (Light / Dark / System)"
            className="theme-accent"
          />
        )}

        {/* Multi-Language & RTL Switcher */}
        {isFeatureEnabled("system_multilingual_translation") && (
          <LanguageSelector />
        )}

        {/* Real-time In-App Notification Bell */}
        {isFeatureEnabled("system_notifications") && (
          <NotificationBellDropdown />
        )}

        {/* User Profile Avatar Link */}
        <button 
          type="button"
          onClick={() => navigate("/profile-settings")}
          className="p-0 bg-transparent border-0 cursor-pointer active:scale-95 group focus:outline-none flex items-center justify-center"
          title="Open User Profile Settings"
          aria-label="Open User Profile Settings"
        >
          <div className="relative">
            <div className="w-8 h-8 rounded-full theme-bg-accent theme-accent-text text-xs font-bold flex items-center justify-center shadow-sm group-hover:opacity-90 transition-opacity overflow-hidden">
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                avatarChar
              )}
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)]" />
          </div>
        </button>
      </div>
    </header>
  );
}
