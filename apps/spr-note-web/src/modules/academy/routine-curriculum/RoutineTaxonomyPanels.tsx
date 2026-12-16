import React, { useCallback } from "react";
import CompactTaxonomyManager from "../../../components/common/CompactTaxonomyManager";
import type { TaxonomyExtraField } from "../../../components/common/taxonomy";
import { BookOpenIcon, ClockIcon, TimerIcon } from "../../../components/ui/Icons";
import { taxonomiesApi } from "../../../api/taxonomies";
import {
  periodSequencesStore,
  periodCategoriesStore,
  academicSubjectsStore,
  ACADEMIC_SUBJECT_CATEGORIES,
} from "../../../utils/localStore";

export interface RoutineTaxonomyProps {
  activeTenantId?: string | null;
}

const PERIOD_CATEGORY_EXTRA_FIELDS: TaxonomyExtraField[] = [
  {
    name: "affects_class_attendance",
    label: "Track in Class Attendance",
    type: "boolean",
    defaultValue: true,
    description:
      "Enable this if period slots with this category represent academic study / lectures that should appear in Student Class Attendance registers.",
    tableHeader: "Attendance Register",
    renderBadge: (val: any) => {
      const isEnabled = val !== false;
      return (
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider border-0 inline-flex items-center gap-1.5 ${
            isEnabled
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "theme-bg-app theme-text-secondary"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isEnabled ? "bg-emerald-500" : "bg-zinc-400"
            }`}
          />
          {isEnabled ? "Tracked in Attendance" : "Excluded from Attendance"}
        </span>
      );
    },
  },
];

export const periodSequencesSectionConfig = {
  id: "period-sequences",
  group: "Academic Structure",
  title: "Period Sequences & Numbers",
  description: "Manage configurable daily timetable period sequences, ordinal names (1st Period, 2nd Period, etc.), and slot rank orders",
  icon: TimerIcon,
};

export const periodCategoriesSectionConfig = {
  id: "period-categories",
  group: "Academic Structure",
  title: "Period Categories",
  description: "Manage configurable learning periods, break intervals, rest times, and prayer session categories",
  icon: ClockIcon,
};

export const academicSubjectsSectionConfig = {
  id: "academic-subjects",
  group: "Academic Structure",
  title: "Curriculum Subjects",
  description: "Manage textbook subjects, Islamic sciences (Fiqh, Hadith, Tafsir, Nahw), and academic disciplines across syllabus tracking",
  icon: BookOpenIcon,
};

const PERIOD_SEQUENCES_EVENTS = ["spr_period_sequences_updated"];
const PERIOD_CATEGORIES_EVENTS = ["spr_period_categories_updated"];

/**
 * Period Sequences & Number Ordering Taxonomy Panel
 */
export const PeriodSequencesPanel: React.FC<RoutineTaxonomyProps> = ({ activeTenantId }) => {
  const fetchItems = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      const res = await taxonomiesApi.fetchTaxonomies(activeTenantId);
      const cloudList = res?.taxonomies?.period_sequences;
      if (res.success && Array.isArray(cloudList)) {
        return periodSequencesStore.saveSequences(activeTenantId, cloudList as any[]);
      }
    }
    return periodSequencesStore.getSequences(activeTenantId);
  }, [activeTenantId]);

  const createItem = useCallback(
    async (payload: any) => {
      const created = periodSequencesStore.addSequence(activeTenantId, payload);
      const updated = periodSequencesStore.getSequences(activeTenantId);
      await taxonomiesApi.bulkSyncTaxonomies(activeTenantId, { period_sequences: updated }).catch(() => {});
      return created;
    },
    [activeTenantId]
  );

  const updateItem = useCallback(
    async (id: any, payload: any) => {
      const updated = periodSequencesStore.updateSequence(activeTenantId, id, payload);
      await taxonomiesApi.bulkSyncTaxonomies(activeTenantId, { period_sequences: updated }).catch(() => {});
      return updated;
    },
    [activeTenantId]
  );

  const deleteItem = useCallback(
    async (id: any) => {
      const updated = periodSequencesStore.deleteSequence(activeTenantId, id);
      await taxonomiesApi.bulkSyncTaxonomies(activeTenantId, { period_sequences: updated }).catch(() => {});
      return updated;
    },
    [activeTenantId]
  );

  return (
    <CompactTaxonomyManager
      title="Period Sequences &amp; Number Ordering"
      description="Configure daily timetable period sequences, ordinal labels (1st Period, 2nd Period, etc.), and slot rank orders used across Daily Period Slots and Lesson Delivery."
      fetchItems={fetchItems}
      createItem={createItem}
      updateItem={updateItem}
      deleteItem={deleteItem}
      multiLanguage={true}
      refreshEvents={PERIOD_SEQUENCES_EVENTS}
      itemTypeName="Period Sequence"
      icon={TimerIcon}
    />
  );
};

/**
 * Period Categories & Slot Types Taxonomy Panel
 */
export const PeriodCategoriesPanel: React.FC<RoutineTaxonomyProps> = ({ activeTenantId }) => {
  const fetchItems = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      const res = await taxonomiesApi.fetchTaxonomies(activeTenantId);
      const cloudList = res?.taxonomies?.period_categories;
      if (res.success && Array.isArray(cloudList)) {
        return periodCategoriesStore.saveCategories(activeTenantId, cloudList as any[]);
      }
    }
    return periodCategoriesStore.getCategories(activeTenantId);
  }, [activeTenantId]);

  const createItem = useCallback(
    async (payload: any) => {
      const created = periodCategoriesStore.addCategory(activeTenantId, payload);
      const updated = periodCategoriesStore.getCategories(activeTenantId);
      await taxonomiesApi.bulkSyncTaxonomies(activeTenantId, { period_categories: updated }).catch(() => {});
      return created;
    },
    [activeTenantId]
  );

  const updateItem = useCallback(
    async (id: any, payload: any) => {
      const updated = periodCategoriesStore.updateCategory(activeTenantId, id, payload);
      await taxonomiesApi.bulkSyncTaxonomies(activeTenantId, { period_categories: updated }).catch(() => {});
      return updated;
    },
    [activeTenantId]
  );

  const deleteItem = useCallback(
    async (id: any) => {
      const updated = periodCategoriesStore.deleteCategory(activeTenantId, id);
      await taxonomiesApi.bulkSyncTaxonomies(activeTenantId, { period_categories: updated }).catch(() => {});
      return updated;
    },
    [activeTenantId]
  );

  return (
    <CompactTaxonomyManager
      title="Period Categories &amp; Slot Types"
      description="Manage institution period categories such as Learning, Tiffin, Nap/Rest, Salat, and study session types stored dynamically in your database."
      fetchItems={fetchItems}
      createItem={createItem}
      updateItem={updateItem}
      deleteItem={deleteItem}
      multiLanguage={true}
      refreshEvents={PERIOD_CATEGORIES_EVENTS}
      itemTypeName="Period Category"
      icon={ClockIcon}
      extraFields={PERIOD_CATEGORY_EXTRA_FIELDS}
    />
  );
};

/**
 * Curriculum Subjects & Disciplines Taxonomy Panel
 */
export const CurriculumSubjectsPanel: React.FC<RoutineTaxonomyProps> = ({ activeTenantId }) => {
  return (
    <CompactTaxonomyManager
      title="Curriculum Subjects &amp; Disciplines"
      description="Manage institutional curriculum subjects, Islamic sciences (Fiqh, Hadith, Tafsir, Nahw, Sarf), and general textbooks (Bangla, English, Mathematics, Science) taught across classes."
      fetchItems={async () => academicSubjectsStore.getSubjects(activeTenantId)}
      createItem={async (payload: any) => academicSubjectsStore.addSubject(activeTenantId, payload)}
      updateItem={async (id: any, payload: any) => academicSubjectsStore.updateSubject(activeTenantId, id, payload)}
      deleteItem={async (id: any) => academicSubjectsStore.deleteSubject(activeTenantId, id)}
      typeOptions={ACADEMIC_SUBJECT_CATEGORIES}
      typeLabel="Subject Category"
      onManageTypes={true}
      itemTypeName="Academic Subject"
      hideStatus={true}
      icon={BookOpenIcon}
    />
  );
};
