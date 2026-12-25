import React, { useMemo } from "react";
import AutocompleteDropdown, { type AutocompleteOption } from "@/components/ui/AutocompleteDropdown";
import { StudentIcon } from "@/components/ui/Icons";
import { students as studentStore } from "@/utils/localStore";
import { useAcademicData } from "@/hooks/useAcademicData";
import { useFeatureControl } from "@/context/FeatureControlContext";
import { recordStudentUsage, sortStudentsByUsage } from "@/utils/studentUsageTracker";

export interface StudentProfileOption {
  id?: string | number;
  label?: string;
  name?: string;
  name_en?: string;
  sub?: string;
  group_id?: string;
  group_name?: string;
  section_name?: string;
  student_class_name?: string;
  department?: string | number;
  department_id?: string | number;
  department_name?: string;
  department_code?: string;
  student_class?: string | number;
  class_id?: string | number;
  student_section?: string | number;
  section_id?: string | number;
  group?: string | number;
  roll_number?: number | string;
  student_id_card_number?: string;
  uniq_id?: string;
  badge?: string;
  originalData?: any;
}

export interface StudentSelectorProps {
  studentDatabase?: any[];
  studentName?: string;
  studentId?: string | number | null;
  departmentId?: string;
  classId?: string;
  sectionId?: string;
  groupId?: string;
  /**
   * 'alphabetical' (default across app) sorts A-Z by student name.
   * 'frequency' (Daily Classroom) surfaces frequently selected students first.
   */
  sortMode?: "alphabetical" | "frequency";
  /** Records student selection frequency when true (defaults to true in frequency mode). */
  trackUsage?: boolean;
  onStudentSelect?: (selected: StudentProfileOption | string) => void;
  placeholder?: string;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  showAllOptionsOnFocus?: boolean;
  searchFields?: "all" | "nameAndRoll";
  actionLabel?: string | null;
  actionTo?: string | ((searchTerm: string) => string) | null;
  actionTitle?: string | null;
  disabled?: boolean;
  returnToUrl?: string;
  id?: string;
  inputRef?: React.RefObject<HTMLInputElement | null> | null;
}

function extractId(val: any): string {
  if (val === undefined || val === null) return "";
  if (typeof val === "object") {
    return val.id !== undefined && val.id !== null ? String(val.id).trim() : "";
  }
  const s = String(val).trim();
  return s && s.toUpperCase() !== "ALL" ? s : "";
}

/**
 * Enterprise Unified Student Selector (Single Source of Truth)
 * -------------------------------------------------------------
 * Option display standard:
 *   Line 1: Student Name + Student ID badge
 *   Line 2: Department Code • Class Name • Section Name
 *
 * Sorting standard:
 *   - Default ('alphabetical'): A-Z by student name.
 *   - Classroom ('frequency'): Frequently selected students surfaced first.
 *
 * Emits full Department, Class, Section, and Group metadata on selection
 * so consumers can auto-pick cascading hierarchy fields cleanly.
 */
export function StudentSelector({
  studentDatabase,
  studentName = "",
  studentId = null,
  departmentId,
  classId,
  sectionId,
  groupId,
  sortMode = "alphabetical",
  trackUsage,
  onStudentSelect,
  placeholder = "Select student...",
  label = "Student",
  size = "md",
  className = "",
  showAllOptionsOnFocus = true,
  searchFields = "all",
  actionLabel = "+ Add Student",
  actionTo,
  actionTitle = "Add new student (Quick Admission)",
  disabled = false,
  returnToUrl,
  id,
  inputRef,
}: StudentSelectorProps) {
  const academicData: any = useAcademicData() || {};
  const academicStudents: any[] = Array.isArray(academicData.students) ? academicData.students : [];
  const departments: any[] = Array.isArray(academicData.departments) ? academicData.departments : [];
  const classes: any[] = Array.isArray(academicData.classes) ? academicData.classes : [];
  const sections: any[] = Array.isArray(academicData.sections) ? academicData.sections : [];
  const groups: any[] = Array.isArray(academicData.groups) ? academicData.groups : [];

  const { isFeatureEnabled } = useFeatureControl();
  const canAddStudent = isFeatureEnabled("progress_action_add_student");
  const shouldTrackUsage = trackUsage !== undefined ? trackUsage : sortMode === "frequency";

  // Fast lookup maps for O(1) department code, class, section, and group enrichment
  const lookupMaps = useMemo(() => {
    const deptById = new Map<string, any>();
    departments.forEach((d) => {
      if (d?.id != null) deptById.set(String(d.id), d);
    });
    const classById = new Map<string, any>();
    classes.forEach((c) => {
      if (c?.id != null) classById.set(String(c.id), c);
    });
    const sectionById = new Map<string, any>();
    sections.forEach((s) => {
      if (s?.id != null) sectionById.set(String(s.id), s);
    });
    const groupById = new Map<string, any>();
    groups.forEach((g) => {
      if (g?.id != null) groupById.set(String(g.id), g);
    });
    return { deptById, classById, sectionById, groupById };
  }, [departments, classes, sections, groups]);

  // 1. Resolve effective student dataset with canonical deduplication
  const effectiveStudents = useMemo(() => {
    const sourceList: any[] = [];
    if (Array.isArray(studentDatabase) && studentDatabase.length > 0) {
      sourceList.push(...studentDatabase);
    } else {
      if (academicStudents.length > 0) {
        sourceList.push(...academicStudents);
      }
      try {
        const tenantId =
          typeof localStorage !== "undefined"
            ? localStorage.getItem("spr_active_tenant_id") || "default"
            : "default";
        const fromCache = JSON.parse(
          localStorage.getItem(`spr_students_cache_${tenantId}`) || "[]"
        );
        if (Array.isArray(fromCache) && fromCache.length > 0) {
          sourceList.push(...fromCache);
        }
      } catch {}

      if (sourceList.length === 0) {
        try {
          const local = studentStore.getAll?.() || [];
          if (Array.isArray(local)) sourceList.push(...local);
        } catch {}
      }
    }

    const result: any[] = [];
    const seenIds = new Set<string>();
    const seenUniqs = new Set<string>();
    const seenCards = new Set<string>();
    const idToIdxMap = new Map<string, number>();

    const append = (s: any) => {
      if (!s) return;
      const sName = (
        typeof s === "object" ? s.name_en || s.name || s.label : String(s || "")
      ).trim();
      if (!sName) return;

      const rawId =
        typeof s === "object" ? s.id ?? s.student_id ?? s.originalData?.id : null;
      const roll =
        typeof s === "object" ? s.roll_number ?? s.originalData?.roll_number : undefined;
      const cardNo =
        typeof s === "object"
          ? s.student_id_card_number ?? s.originalData?.student_id_card_number
          : undefined;
      const uniq =
        typeof s === "object" ? s.uniq_id ?? s.originalData?.uniq_id : undefined;
      const clsId =
        typeof s === "object" ? s.student_class || s.class_id || s.class : undefined;
      const secId =
        typeof s === "object" ? s.student_section || s.section_id || s.section : undefined;

      const hasId = rawId != null && String(rawId).trim() !== "";
      const hasUniq = Boolean(uniq && String(uniq).trim() !== "");
      const hasCard = Boolean(cardNo && String(cardNo).trim() !== "");

      const isDupId = hasId && seenIds.has(String(rawId));
      const isDupUniq = hasUniq && seenUniqs.has(String(uniq));
      const isDupCard = hasCard && seenCards.has(String(cardNo));

      if (isDupId || isDupUniq || isDupCard) {
        const existingIdx = hasId
          ? idToIdxMap.get(`id_${rawId}`)
          : hasUniq
          ? idToIdxMap.get(`uniq_${uniq}`)
          : idToIdxMap.get(`card_${cardNo}`);

        if (existingIdx !== undefined && result[existingIdx]) {
          const target = result[existingIdx];
          if (!target.id && rawId) target.id = rawId;
          if (!target.roll_number && roll != null) target.roll_number = roll;
          if (!target.student_id_card_number && cardNo)
            target.student_id_card_number = cardNo;
          if (!target.uniq_id && uniq) target.uniq_id = uniq;
          if (!target.student_class && clsId) target.student_class = clsId;
          if (!target.student_section && secId) target.student_section = secId;
        }
        return;
      }

      if (!hasId && !hasUniq && !hasCard) {
        const normName = sName.toLowerCase();
        const fallbackKey = `noid_${normName}_cls_${clsId || ""}_sec_${secId || ""}_roll_${
          roll != null ? roll : ""
        }`;
        if (idToIdxMap.has(fallbackKey)) return;
        idToIdxMap.set(fallbackKey, result.length);
        result.push(s);
        return;
      }

      const newIdx = result.length;
      if (hasId) {
        seenIds.add(String(rawId));
        idToIdxMap.set(`id_${rawId}`, newIdx);
      }
      if (hasUniq) {
        seenUniqs.add(String(uniq));
        idToIdxMap.set(`uniq_${uniq}`, newIdx);
      }
      if (hasCard) {
        seenCards.add(String(cardNo));
        idToIdxMap.set(`card_${cardNo}`, newIdx);
      }

      result.push(s);
    };

    sourceList.forEach(append);
    return result;
  }, [studentDatabase, academicStudents]);

  // 2. Build enriched, deduplicated, and sorted autocomplete options
  const options: AutocompleteOption[] = useMemo(() => {
    const isPrefixedId = (val: unknown): val is string => {
      if (typeof val !== "string") return false;
      const upper = val.trim().toUpperCase();
      return upper.startsWith("STD-") || upper.startsWith("STU-");
    };

    const rawOptions = (effectiveStudents || []).map((s: any) => {
      const isObj = typeof s === "object" && s !== null;
      const orig = isObj ? s.originalData || {} : {};

      const rawId = isObj ? s.id ?? s.student_id ?? orig.id : undefined;
      const roll = isObj ? s.roll_number ?? orig.roll_number : undefined;
      const cardNo = isObj
        ? s.student_id_card_number ?? orig.student_id_card_number
        : undefined;
      const uniq = isObj ? s.uniq_id ?? s.unique_id ?? orig.uniq_id : undefined;

      const secVal = isObj
        ? extractId(s.student_section ?? s.section_id ?? s.section ?? orig.student_section ?? orig.section_id)
        : "";
      const secObj = secVal ? lookupMaps.sectionById.get(secVal) : undefined;

      const classVal = isObj
        ? extractId(
            s.student_class ??
              s.class_id ??
              s.academic_class_id ??
              s.class ??
              orig.student_class ??
              orig.class_id ??
              secObj?.student_class ??
              secObj?.student_class_id
          )
        : "";
      const classObj = classVal ? lookupMaps.classById.get(classVal) : undefined;

      const deptVal = isObj
        ? extractId(
            s.department ??
              s.department_id ??
              s.dept_id ??
              orig.department ??
              orig.department_id ??
              classObj?.department ??
              classObj?.department_id
          )
        : "";
      const deptObj = deptVal ? lookupMaps.deptById.get(deptVal) : undefined;

      const grpVal = isObj
        ? extractId(s.group ?? s.group_id ?? orig.group ?? orig.group_id)
        : "";
      const grpObj = grpVal ? lookupMaps.groupById.get(grpVal) : undefined;

      const deptName =
        deptObj?.name ||
        deptObj?.department_name ||
        (isObj ? s.department_name || orig.department_name || classObj?.department_name : "") ||
        "";
      const deptCode =
        (isObj ? s.department_code || orig.department_code : "") ||
        deptObj?.code ||
        deptObj?.short_code ||
        deptName ||
        "";

      const clsName =
        classObj?.name ||
        classObj?.class_name ||
        (isObj
          ? s.student_class_name ||
            s.class_name ||
            orig.student_class_name ||
            (typeof s.class === "object" ? s.class?.name : "")
          : "") ||
        "";

      const secName =
        secObj?.section_name ||
        secObj?.name ||
        (isObj
          ? s.section_name ||
            s.student_section_name ||
            orig.section_name ||
            (typeof s.section === "object" ? s.section?.name : "")
          : "") ||
        "";

      const grpName =
        grpObj?.name ||
        (isObj ? s.group_name || orig.group_name : "") ||
        "";

      // Canonical Line 2 format: DEPT_CODE • Class Name • Section Name
      const line2Parts = [deptCode, clsName, secName]
        .map((p) => String(p || "").trim())
        .filter(Boolean);
      const subVal = line2Parts.join(" • ");

      // Canonical Student ID badge
      const matched = academicStudents.find((as: any) => {
        if (rawId != null && String(as.id) === String(rawId)) return true;
        if (uniq && String(as.uniq_id || as.unique_id) === String(uniq)) return true;
        if (cardNo && String(as.student_id_card_number) === String(cardNo)) return true;
        return false;
      });

      const canonicalStudentId =
        (isPrefixedId(uniq) ? uniq.trim() : null) ||
        (isObj && isPrefixedId(s.unique_id) ? s.unique_id.trim() : null) ||
        (isPrefixedId(cardNo) ? cardNo.trim() : null) ||
        (isPrefixedId(matched?.uniq_id) ? matched.uniq_id.trim() : null) ||
        (isPrefixedId(matched?.unique_id) ? matched.unique_id.trim() : null) ||
        (isPrefixedId(matched?.student_id_card_number)
          ? matched.student_id_card_number.trim()
          : null) ||
        (uniq ? String(uniq).trim() : null) ||
        (cardNo ? String(cardNo).trim() : null) ||
        (matched?.uniq_id ? String(matched.uniq_id).trim() : null) ||
        (rawId != null
          ? `STD-${new Date().getFullYear()}-${String(rawId)
              .replace(/\D/g, "")
              .slice(-4)
              .padStart(4, "0")}`
          : undefined);

      const labelText = isObj
        ? s.label || s.name_en || s.name || ""
        : String(s || "");

      return {
        id: rawId != null ? String(rawId) : undefined,
        label: String(labelText || "").trim(),
        name: String(labelText || "").trim(),
        sub: subVal || undefined,
        badge: canonicalStudentId || undefined,
        roll_number: roll,
        student_id_card_number: cardNo,
        uniq_id: uniq,
        department: deptVal || undefined,
        department_id: deptVal || undefined,
        department_name: deptName || undefined,
        department_code: deptCode || undefined,
        student_class: classVal || undefined,
        class_id: classVal || undefined,
        student_class_name: clsName || undefined,
        student_section: secVal || undefined,
        section_id: secVal || undefined,
        section_name: secName || undefined,
        group: grpVal || undefined,
        group_id: grpVal || undefined,
        group_name: grpName || undefined,
        originalData: s,
      };
    });

    // Zero-duplicate guarantee
    const deduplicated: AutocompleteOption[] = [];
    const seenOptionKeys = new Set<string>();

    rawOptions.forEach((opt) => {
      const idKey = opt.id
        ? `id_${opt.id}`
        : opt.uniq_id
        ? `uniq_${opt.uniq_id}`
        : opt.student_id_card_number
        ? `card_${opt.student_id_card_number}`
        : null;

      if (idKey) {
        if (seenOptionKeys.has(idKey)) return;
        seenOptionKeys.add(idKey);
      } else {
        const fallbackKey = `fallback_${(opt.label || "").toLowerCase()}_${(
          opt.sub || ""
        ).toLowerCase()}_${opt.roll_number != null ? opt.roll_number : ""}`;
        if (seenOptionKeys.has(fallbackKey)) return;
        seenOptionKeys.add(fallbackKey);
      }
      deduplicated.push(opt);
    });

    // Sorting policy:
    // - Classroom ('frequency'): frequently selected students surfaced first, then A-Z.
    // - Default ('alphabetical'): standard alphabetical sort A-Z by student name.
    if (sortMode === "frequency") {
      return sortStudentsByUsage(deduplicated);
    }

    return [...deduplicated].sort((a, b) =>
      String(a.label || "").localeCompare(String(b.label || ""), undefined, {
        sensitivity: "base",
      })
    );
  }, [effectiveStudents, academicStudents, lookupMaps, sortMode]);

  // 3. Selection handler emitting enriched hierarchy metadata
  const handleSelect = (option: any) => {
    if (!onStudentSelect) return;
    if (typeof option === "string") {
      onStudentSelect(option);
      return;
    }
    if (typeof option === "object" && option !== null) {
      if (shouldTrackUsage) {
        recordStudentUsage(option);
      }
      const safeSub = typeof option?.sub === "string" ? option.sub : undefined;
      onStudentSelect({
        id: option.id,
        label: typeof option.label === "string" ? option.label : String(option.label || ""),
        name: typeof option.label === "string" ? option.label : String(option.label || ""),
        sub: safeSub,
        roll_number: option.roll_number,
        student_id_card_number: option.student_id_card_number,
        uniq_id: option.uniq_id,
        badge: option.badge,
        department: option.department,
        department_id: option.department_id || option.department,
        department_name: option.department_name,
        department_code: option.department_code,
        student_class: option.student_class,
        class_id: option.class_id || option.student_class,
        student_class_name: option.student_class_name,
        student_section: option.student_section,
        section_id: option.section_id || option.student_section,
        section_name: option.section_name,
        group: option.group,
        group_id: option.group_id || option.group,
        group_name: option.group_name,
        originalData: option.originalData || option,
      });
    }
  };

  // 4. Quick Admission deep-link builder
  const defaultGetActionUrl = (searchTerm: string) => {
    const effectiveName = (searchTerm || studentName || "").trim();
    const params = new URLSearchParams();
    params.set("tab", "quick");
    if (effectiveName) params.set("name", effectiveName);
    if (departmentId && String(departmentId) !== "ALL")
      params.set("dept", String(departmentId));
    if (classId && String(classId) !== "ALL") params.set("class", String(classId));
    if (sectionId && String(sectionId) !== "ALL")
      params.set("section", String(sectionId));
    if (groupId && String(groupId) !== "ALL") params.set("group", String(groupId));

    const currentPath =
      typeof window !== "undefined" ? window.location.pathname : "";
    const currentSearch =
      typeof window !== "undefined" ? window.location.search : "";
    const targetReturn =
      returnToUrl ||
      (currentPath ? `${currentPath}${currentSearch || ""}` : "/studies/daily-progress");

    params.set("returnTo", targetReturn);
    return `/admission?${params.toString()}`;
  };

  const nameAndRollFilterOption = useMemo(() => {
    if (searchFields !== "nameAndRoll") return undefined;
    return (item: AutocompleteOption | string, rawTerm: string) => {
      const term = rawTerm.trim().toLowerCase();
      if (!term) return true;
      const labelText = (
        typeof item === "string" ? item : item?.label || item?.name || ""
      ).toLowerCase();
      const rollVal =
        typeof item === "object" && item?.roll_number != null
          ? String(item.roll_number).toLowerCase()
          : "";
      return labelText.includes(term) || (Boolean(rollVal) && rollVal.includes(term));
    };
  }, [searchFields]);

  return (
    <div className={`w-full ${className}`}>
      <AutocompleteDropdown
        id={id}
        inputRef={inputRef}
        options={options}
        value={studentName}
        selectedId={studentId ? String(studentId) : undefined}
        onChange={handleSelect}
        onQueryChange={(val) => onStudentSelect && onStudentSelect(val)}
        filterOption={nameAndRollFilterOption}
        placeholder={placeholder}
        label={label}
        icon={StudentIcon}
        actionLabel={canAddStudent ? actionLabel : null}
        actionTo={
          canAddStudent
            ? actionTo !== undefined
              ? actionTo
              : defaultGetActionUrl
            : null
        }
        actionTitle={canAddStudent ? actionTitle : undefined}
        size={size}
        showAllOptionsOnFocus={showAllOptionsOnFocus}
        disabled={disabled}
        autoComplete="off"
        name="student_autocomplete_query"
        data-lpignore="true"
      />
    </div>
  );
}

export default StudentSelector;
export { StudentSelector as StudentSelect };
export { StudentSelector as StudentInputSection };
export type { StudentSelectorProps as StudentInputSectionProps };
