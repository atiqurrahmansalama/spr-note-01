import React from "react";
import { EditIcon, ClockIcon, CloseIcon } from "@/components/ui/Icons";
import IconButton from "@/components/ui/IconButton";
import { draftReport } from "@/utils/localStore";
import { useDailyProgressTranslation } from "../locales";
import type { DailyProgressDraft } from "../types";

// ══════════════════════════════════════════════════════════════════════════════
// 1. EDIT MODE BANNER
// ══════════════════════════════════════════════════════════════════════════════

export interface EditModeBannerProps {
  editingReport: any;
  onCancel: () => void;
}

export function EditModeBanner({ editingReport, onCancel }: EditModeBannerProps) {
  const { t } = useDailyProgressTranslation();
  if (!editingReport) return null;

  const studentName =
    editingReport.student_name ||
    editingReport.studentName ||
    editingReport.student_details?.name ||
    editingReport.student_details?.name_en ||
    (typeof editingReport.student === "object"
      ? editingReport.student?.name || editingReport.student?.name_en
      : null) ||
    (typeof editingReport.student === "string" && isNaN(Number(editingReport.student))
      ? editingReport.student
      : "Student");

  const dateStr =
    editingReport.formattedDate ||
    editingReport.formattedReportDate ||
    editingReport.report_date ||
    editingReport.isoDateOnly ||
    editingReport.date ||
    editingReport.selectedDate ||
    "";

  const sessionStr = editingReport.session_name || editingReport.session || "";
  const modeStr = (editingReport.mode || editingReport.progress_mode || "QURAN").toUpperCase();

  return (
    <div className="w-full theme-bg-sub border-0 rounded-xl p-2.5 sm:p-3 shadow-xs flex items-center justify-between gap-2.5 animate-fade-in select-none">
      <div className="flex items-center gap-2.5 min-w-0 text-left">
        <div className="p-1.5 rounded-lg theme-bg-accent-soft shrink-0 flex items-center justify-center">
          <EditIcon className="w-4 h-4 theme-accent" />
        </div>
        <div className="text-xs theme-text-primary truncate font-medium">
          <span>{t("editingReportFor", "Editing report for")} </span>
          <span className="font-bold theme-accent">{studentName}</span>
          {sessionStr && (
            <span className="theme-text-secondary"> · {sessionStr}</span>
          )}
          {dateStr && (
            <span className="theme-text-secondary"> · {dateStr}</span>
          )}
          <span className="ms-1.5 inline-block text-[10px] px-1.5 py-0.5 rounded-md font-semibold theme-bg-elevated border-0 uppercase tracking-wider">
            {modeStr === "BOOK" ? t("modeBook", "Book") : t("modeQuran", "Quran")}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="theme-text-secondary hover:theme-text-primary hover:theme-bg-elevated text-xs px-2.5 py-1 rounded-lg font-medium transition cursor-pointer shrink-0 flex items-center gap-1 border-0"
      >
        <CloseIcon className="w-3.5 h-3.5" />
        <span>{t("cancel", "Cancel")}</span>
      </button>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. DRAFT RECOVERY BANNER
// ══════════════════════════════════════════════════════════════════════════════

export interface DraftRecoveryBannerProps {
  draftInfo: DailyProgressDraft[] | null;
  onRecover: (draft: DailyProgressDraft) => void;
  onDiscard: (draft: DailyProgressDraft) => void;
  onDismiss?: (draft: DailyProgressDraft) => void;
}

export function DraftRecoveryBanner({
  draftInfo,
  onRecover,
  onDiscard,
  onDismiss,
}: DraftRecoveryBannerProps) {
  const { t, formatNumber } = useDailyProgressTranslation();
  if (!draftInfo || !Array.isArray(draftInfo) || draftInfo.length === 0) {
    return null;
  }

  const handleOpenInNewTab = (draft: DailyProgressDraft) => {
    let targetId = draft.id;
    // Duplicate legacy "active_report_draft" under a unique ID so the new tab cannot collide
    if (targetId === "active_report_draft") {
      targetId = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      try {
        draftReport.save(targetId, { ...draft, id: targetId });
        draftReport.remove("active_report_draft");
      } catch {}
    } else {
      // Ensure draft exists in tenant-scoped storage even if loaded from IndexedDB
      try {
        if (!draftReport.getById(targetId)) {
          draftReport.save(targetId, draft);
        }
      } catch {}
    }

    const mode = (draft.progressMode || "QURAN").toLowerCase();
    const targetUrl = `/studies/daily-progress/${mode}?recover_draft_id=${encodeURIComponent(targetId)}`;
    window.open(targetUrl, "_blank");

    if (onDismiss) {
      onDismiss(draft);
    }
  };

  return (
    <div className="w-full theme-bg-surface border-0 rounded-2xl p-4 shadow-xs space-y-3 animate-fade-in select-none text-left">
      <div className="flex items-center gap-2 border-b theme-border pb-2">
        <ClockIcon className="w-4 h-4 theme-accent" />
        <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary">
          {t("unsavedDraftsFound", "Unsaved Drafts Found ({count})", {
            count: formatNumber(draftInfo.length),
          })}
        </h4>
      </div>
      <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
        {draftInfo.map((draft) => {
          const infoText = draft.studentName
            ? t("draftStudentPrefix", "Student: {name}", { name: draft.studentName })
            : draft.bookTitle
            ? t("draftBookPrefix", "Book: {name}", { name: draft.bookTitle })
            : draft.lessonTitle
            ? t("draftLessonPrefix", "Lesson: {name}", { name: draft.lessonTitle })
            : draft.comment
            ? t("draftCommentPrefix", 'Comment: "{text}..."', { text: draft.comment.substring(0, 24) })
            : t("draftFallback", "Unsaved Report Draft");

          const sessionText = draft.selectedSession ? ` · ${draft.selectedSession}` : "";
          const modeBadge = draft.progressMode === "BOOK" ? t("modeBook", "Book") : t("modeQuran", "Quran");
          const timeStr = draft.savedAtTime
            ? `${t("autoSavedAt", "Auto-saved at {time}", { time: draft.savedAtTime })}${draft.savedAtDate ? ` (${draft.savedAtDate})` : ""}`
            : t("autoSavedDraft", "Auto-saved draft");

          return (
            <div
              key={draft.id}
              className="p-2.5 rounded-xl theme-bg-sub border-0 hover:theme-bg-elevated transition-colors space-y-2 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-2.5 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2 min-w-0 sm:flex-1">
                <div className="min-w-0 text-xs">
                  <div className="flex items-center gap-1.5 font-bold theme-text-primary truncate">
                    <span className="truncate">{infoText}</span>
                    <span className="shrink-0 text-[10px] px-1.5 py-0.2 rounded font-semibold theme-bg-elevated border-0 text-xs uppercase tracking-wider">
                      {modeBadge}
                    </span>
                  </div>
                  <div className="text-[10px] theme-text-secondary mt-0.5">
                    {timeStr}
                    {sessionText && <span className="font-medium">{sessionText}</span>}
                  </div>
                </div>
                <div className="sm:hidden shrink-0">
                  <IconButton
                    icon={CloseIcon}
                    size="xs"
                    variant="ghost"
                    onClick={() => onDiscard(draft)}
                    title="Discard Draft"
                    ariaLabel="Discard Draft"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 pt-1.5 sm:pt-0 border-t sm:border-t-0 theme-border/30 shrink-0">
                <button
                  type="button"
                  onClick={() => onRecover(draft)}
                  className="theme-bg-accent hover:opacity-90 theme-accent-text text-[11px] sm:text-[10px] px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer active:scale-95 shadow"
                >
                  {t("recover", "Recover")}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenInNewTab(draft)}
                  className="theme-bg-elevated hover:theme-bg-accent-soft hover:theme-accent theme-text-primary text-[11px] sm:text-[10px] px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg font-semibold transition border-0 shadow-2xs cursor-pointer active:scale-95"
                >
                  {t("openInNewTab", "Open in New Tab")}
                </button>
                <div className="hidden sm:block">
                  <IconButton
                    icon={CloseIcon}
                    size="xs"
                    variant="ghost"
                    onClick={() => onDiscard(draft)}
                    title={t("discardDraft", "Discard Draft")}
                    ariaLabel={t("discardDraft", "Discard Draft")}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

