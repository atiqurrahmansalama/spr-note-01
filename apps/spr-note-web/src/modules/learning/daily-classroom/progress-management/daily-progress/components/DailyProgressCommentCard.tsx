import React from "react";
import CustomButton from "@/components/ui/CustomButton";
import TemplateTextarea from "@/components/ui/TemplateTextarea";
import { useDailyProgressTranslation } from "../locales";

export interface CommentSectionProps {
  comment?: string;
  setComment: (val: string) => void;
  savedComments?: string[];
  onAddToRecord: () => void;
  onMakeReport: () => void;
  showActions?: boolean;
  isEditMode?: boolean;
  isSaving?: boolean;
}

export function CommentSection({
  comment = "",
  setComment,
  savedComments = [],
  onAddToRecord,
  onMakeReport,
  showActions = true,
  isEditMode = false,
  isSaving = false,
}: CommentSectionProps) {
  const { t } = useDailyProgressTranslation();

  return (
    <div className="space-y-4">
      <div className="theme-bg-surface theme-radius-card p-5 shadow-xs relative z-0 space-y-3 border-0">
        <TemplateTextarea
          id="comment-textarea"
          label={t("commentsLabel", "Comments")}
          value={comment}
          onChange={setComment}
          moduleKey="daily_classroom"
          namespace="report_builder_comments"
          initialTemplates={savedComments}
          placeholder={t("commentsPlaceholder", "Enter comment...")}
          rows={5}
          onSaveShortcut={onMakeReport}
          onSubmitShortcut={onAddToRecord}
        />
      </div>

      {showActions && (
        <div className="flex flex-row items-center lg:justify-between gap-2.5 sm:gap-3 pt-1 w-full flex-wrap">
          <CustomButton
            type="button"
            size="lg"
            variant={isEditMode ? "primary" : "card"}
            loading={isSaving}
            loadingText={
              isEditMode
                ? t("updatingReport", "Updating Report...")
                : t("saving", "Saving...")
            }
            icon={false}
            onClick={onAddToRecord}
            className={`flex-1 lg:flex-initial lg:w-auto lg:min-w-[180px] shadow-sm hover:shadow-md border-0 ring-0 text-sm sm:text-sm md:text-base px-3 sm:px-4 ${
              isEditMode
                ? ""
                : "theme-bg-surface theme-text-primary hover:bg-[var(--accent-main)]/15 hover:theme-accent"
            }`}
          >
            {isEditMode
              ? t("confirmEdit", "Confirm Edit")
              : t("addToRecord", "Add to Record")}
          </CustomButton>

          <CustomButton
            type="button"
            size="lg"
            variant="primary"
            onClick={onMakeReport}
            data-shortcut="make-report"
            className="flex-1 lg:flex-initial lg:w-auto lg:min-w-[180px] shadow-md hover:shadow-lg border-0 ring-0 text-xs sm:text-sm md:text-base px-2 sm:px-4"
          >
            {t("makeReport", "Make Report")}
          </CustomButton>
        </div>
      )}
    </div>
  );
}

export const DailyProgressCommentCard = CommentSection;
