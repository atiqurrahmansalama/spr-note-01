import React, { useState } from "react";
import { DrawerContainer } from "@/components/layout";
import CustomInput from "@/components/ui/custom-input";
import CustomSelect from "@/components/ui/CustomSelect";
import CustomButton from "@/components/ui/CustomButton";
import {
  SessionsIcon,
  BookOpenIcon,
  EditIcon,
} from "@/components/ui/Icons";
import { useClassroomSettingsTranslation } from "./locales";

export interface StudySessionDrawerFormProps {
  initialData?: any;
  onSave: (payload: any) => Promise<void> | void;
  onCancel: () => void;
}

export interface StudySessionDetailDrawerProps {
  item: any;
  onEdit: (item: any) => void;
  onClose: () => void;
}

/**
 * Minimal Borderless Detail View for Inspecting a Study Session inside RightSidebarPanel.
 */
export const StudySessionDetailDrawer: React.FC<StudySessionDetailDrawerProps> = ({
  item,
  onEdit,
  onClose,
}) => {
  const { t, formatNumber } = useClassroomSettingsTranslation();
  if (!item) return null;

  const isBook = String(item.category || item.type || "QURAN").toUpperCase() === "BOOK";

  return (
    <div className="flex flex-col h-full @container text-left rtl:text-right">
      <DrawerContainer padding="none" spacing="normal">
        <div className="space-y-5 pt-2">
          {/* Header Identity Surface */}
          <div className="p-5 rounded-3xl theme-bg-app border-0 space-y-3">
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[var(--accent-main)]/15 theme-accent border-0">
              {t("detail.badge", "Study Session Details")}
            </span>

            <div className="flex items-center gap-3 pt-1">
              <div className="w-10 h-10 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
                {isBook ? (
                  <BookOpenIcon className="w-5 h-5" />
                ) : (
                  <SessionsIcon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-extrabold theme-text-primary truncate">
                  {item.name}
                </h3>
                <p className="text-xs theme-text-secondary mt-0.5">
                  {isBook
                    ? t("categories.BOOK", "Book")
                    : t("categories.QURAN", "Quran")}
                </p>
              </div>
            </div>
          </div>

          {/* Metadata Breakdown */}
          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl theme-bg-app border-0 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                {t("detail.categoryLabel", "Study Category")}
              </span>
              <span className="text-xs font-bold theme-text-primary block">
                {isBook ? t("categories.BOOK", "Book") : t("categories.QURAN", "Quran")}
              </span>
            </div>

            <div className="p-4 rounded-2xl theme-bg-app border-0 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-muted block">
                {t("detail.orderLabel", "Display Sequence")}
              </span>
              <span className="text-xs font-bold theme-text-primary font-mono block">
                #{formatNumber(Number(item.order_rank ?? 0))}
              </span>
            </div>
          </div>

          {/* Evaluation Scope & Notes */}
          <div className="p-5 rounded-3xl theme-bg-app border-0 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary block">
              {t("detail.descriptionLabel", "Evaluation Scope & Notes")}
            </span>
            <p className="text-xs theme-text-primary leading-relaxed opacity-90">
              {item.description?.trim() ||
                t("detail.noDescription", "No additional notes provided for this session.")}
            </p>
          </div>
        </div>
      </DrawerContainer>

      <div className="pt-4 mt-auto flex items-center justify-between gap-3 shrink-0 border-0">
        <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
          {t("actions.cancel", "Cancel")}
        </CustomButton>
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          icon={EditIcon}
          onClick={() => onEdit(item)}
        >
          {t("actions.editSession", "Edit Session")}
        </CustomButton>
      </div>
    </div>
  );
};

/**
 * Minimal Right Sidebar Form for Creating & Editing Institution-Scoped Study Sessions.
 */
export const StudySessionDrawerForm: React.FC<StudySessionDrawerFormProps> = ({
  initialData,
  onSave,
  onCancel,
}) => {
  const { t } = useClassroomSettingsTranslation();
  const [name, setName] = useState<string>(() => initialData?.name || "");
  const [category, setCategory] = useState<"QURAN" | "BOOK">(() => {
    const raw = initialData?.category || initialData?.type || "QURAN";
    return String(raw).toUpperCase() === "BOOK" ? "BOOK" : "QURAN";
  });
  const [description, setDescription] = useState<string>(() => initialData?.description || "");
  const [orderRank, setOrderRank] = useState<string>(() =>
    initialData?.order_rank !== undefined ? String(initialData.order_rank) : "0"
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const categoryOptions = [
    { value: "QURAN", label: t("categories.QURAN", "Quran") },
    { value: "BOOK", label: t("categories.BOOK", "Book") },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError(t("form.requiredName", "Study session title is required."));
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      await onSave({
        name: cleanName,
        category,
        type: category,
        description: description.trim(),
        order_rank: Math.max(0, Number(orderRank) || 0),
        is_active: true,
      });
    } catch (err: any) {
      setError(err?.message || t("form.saveError", "Failed to save study session."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col h-full text-left rtl:text-right @container"
    >
      <DrawerContainer padding="none" spacing="normal">
        <div className="space-y-5 pt-2">
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-1">
              <div className="w-6 h-6 rounded-lg bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
                <SessionsIcon className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider theme-text-primary">
                {t("form.sectionTitle", "Session Configuration")}
              </span>
            </div>

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomSelect
                label={t("form.studyCategory", "Study Category")}
                value={category}
                onChange={(val: any) => {
                  const targetVal = typeof val === "object" ? val?.value : val;
                  if (targetVal) setCategory(targetVal);
                }}
                options={categoryOptions}
                required={true}
                searchable={false}
              />

              <CustomInput
                label={t("form.sessionTitle", "Study Session Title")}
                value={name}
                onChange={(val: any) => {
                  const cleanVal =
                    typeof val === "object" && val?.target ? val.target.value : val;
                  setName(cleanVal || "");
                  if (error) setError("");
                }}
                placeholder={
                  category === "QURAN"
                    ? t(
                        "form.sessionPlaceholderQuran",
                        "e.g. Sabaq, Saat Sabaq, Amukta, Nazira"
                      )
                    : t(
                        "form.sessionPlaceholderBook",
                        "e.g. Arabic Grammar, Hadith Lesson, Science"
                      )
                }
                required={true}
                error={error}
              />
            </div>

            <CustomInput
              type="textarea"
              label={t("form.description", "Description & Evaluation Scope")}
              value={description}
              onChange={(val: any) => {
                const cleanVal =
                  typeof val === "object" && val?.target ? val.target.value : val;
                setDescription(cleanVal || "");
              }}
              rows={2}
              placeholder={t(
                "form.descriptionPlaceholder",
                "Optional recitation scope, evaluation criteria, or teacher instructions..."
              )}
            />

            <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
              <CustomInput
                type="number"
                min={0}
                label={t("form.orderRank", "Display Order")}
                value={orderRank}
                onChange={(val: any) => {
                  const cleanVal =
                    typeof val === "object" && val?.target ? val.target.value : val;
                  setOrderRank(String(cleanVal ?? "0"));
                }}
              />
            </div>
          </div>
        </div>
      </DrawerContainer>

      <div className="pt-4 mt-auto flex items-center justify-between gap-3 shrink-0 border-0">
        <CustomButton
          type="button"
          variant="sub"
          size="sm"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          {t("actions.cancel", "Cancel")}
        </CustomButton>
        <CustomButton
          type="submit"
          variant="primary"
          size="sm"
          loading={isSubmitting}
        >
          {initialData
            ? t("actions.saveChanges", "Save Changes")
            : t("actions.createSession", "Create Session")}
        </CustomButton>
      </div>
    </form>
  );
};

export default StudySessionDrawerForm;
