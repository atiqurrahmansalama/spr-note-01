import React, { useMemo } from "react";
import CustomSelect from "../ui/CustomSelect";
import { DepartmentIcon, ClassIcon, SectionIcon, GroupIcon } from "../ui/Icons";
import { useAcademicData } from "@/hooks/useAcademicData";

export interface HierarchyOption {
  value: string;
  label: string;
  code?: string;
  raw?: any;
}

export interface HierarchyValues {
  departmentId?: string;
  classId?: string;
  sectionId?: string;
  groupId?: string;
}

function extractRefId(val: any): string {
  if (val === undefined || val === null) return "";
  if (typeof val === "object") {
    return val.id !== undefined && val.id !== null ? String(val.id).trim() : "";
  }
  const s = String(val).trim();
  return s && s.toUpperCase() !== "ALL" ? s : "";
}

function toIdSet(val?: string | string[] | null): Set<string> {
  const out = new Set<string>();
  if (!val) return out;
  const arr = Array.isArray(val) ? val : String(val).split(",");
  arr.forEach((v) => {
    const clean = String(v || "").trim();
    if (clean && clean.toUpperCase() !== "ALL") out.add(clean);
  });
  return out;
}

function isSyntheticAllOption(opt: any): boolean {
  const valStr = String(opt?.value ?? opt?.id ?? "").trim();
  const lblStr = String(opt?.label ?? opt?.name ?? "").trim().toLowerCase();
  return valStr === "" || valStr.toUpperCase() === "ALL" || lblStr.startsWith("all ");
}

function normalizeActiveRecords(list?: any[]): any[] {
  if (!Array.isArray(list)) return [];
  return list.filter((item) => item && !item.is_deleted && item.is_active !== false);
}

/**
 * Pure domain resolver: extracts Department, Class, Section, and Group IDs
 * from any student record using canonical academic hierarchy lists.
 */
export function resolveHierarchyFromStudent(
  student: any,
  data: {
    departments?: any[];
    classes?: any[];
    sections?: any[];
    groups?: any[];
  } = {}
): {
  departmentId: string;
  classId: string;
  sectionId: string;
  groupId: string;
  groupName: string;
} {
  const orig = student?.originalData || {};
  const departments = normalizeActiveRecords(data.departments);
  const classes = normalizeActiveRecords(data.classes);
  const sections = normalizeActiveRecords(data.sections);
  const groups = normalizeActiveRecords(data.groups);

  const sectionId = extractRefId(
    student?.section_id ??
      student?.student_section ??
      student?.section ??
      orig?.section_id ??
      orig?.student_section
  );
  const secObj = sectionId
    ? sections.find((s) => String(s.id) === sectionId)
    : undefined;

  const classId = extractRefId(
    student?.class_id ??
      student?.student_class ??
      student?.academic_class_id ??
      student?.academic_class ??
      orig?.class_id ??
      orig?.student_class ??
      secObj?.student_class_id ??
      secObj?.student_class
  );
  const classObj = classId
    ? classes.find((c) => String(c.id) === classId)
    : undefined;

  let departmentId = extractRefId(
    student?.department_id ??
      student?.department ??
      student?.dept_id ??
      orig?.department_id ??
      orig?.department ??
      classObj?.department_id ??
      classObj?.department ??
      secObj?.department_id ??
      secObj?.department
  );
  if (!departmentId && (student?.department_name || classObj?.department_name)) {
    const targetName = String(student?.department_name || classObj?.department_name)
      .trim()
      .toLowerCase();
    const matched = departments.find(
      (d) =>
        String(d.name || d.department_name || "").trim().toLowerCase() === targetName ||
        String(d.code || "").trim().toLowerCase() === targetName
    );
    if (matched) departmentId = String(matched.id);
  }

  let groupId = extractRefId(
    student?.group_id ?? student?.group ?? orig?.group_id ?? orig?.group
  );
  const grpObj = groupId
    ? groups.find((g) => String(g.id) === groupId)
    : undefined;
  let groupName =
    grpObj?.name ||
    student?.group_name ||
    orig?.group_name ||
    secObj?.section_name ||
    secObj?.name ||
    "";

  if (!groupId && (student?.group_name || orig?.group_name)) {
    const targetGrp = String(student?.group_name || orig?.group_name)
      .trim()
      .toLowerCase();
    const matchedGrp = groups.find(
      (g) => String(g.name || "").trim().toLowerCase() === targetGrp
    );
    if (matchedGrp) {
      groupId = String(matchedGrp.id);
      groupName = matchedGrp.name || groupName;
    }
  }

  return {
    departmentId,
    classId,
    sectionId,
    groupId,
    groupName,
  };
}

export interface UseAcademicHierarchyParams {
  departmentId?: string | string[];
  classId?: string | string[];
  sectionId?: string | string[];
  groupId?: string | string[];
  departments?: any[];
  classes?: any[];
  sections?: any[];
  groups?: any[];
  allowAll?: boolean;
  allLabels?: {
    department?: string;
    class?: string;
    section?: string;
    group?: string;
  };
}

/**
 * Reusable cascading academic hierarchy engine.
 * Dynamically filters Department -> Class -> Section -> Group and exposes
 * boolean flags so any empty level can be completely hidden from the UI.
 */
export function useAcademicHierarchy({
  departmentId,
  classId,
  sectionId,
  departments: propDepartments,
  classes: propClasses,
  sections: propSections,
  groups: propGroups,
  allowAll = true,
  allLabels = {},
}: UseAcademicHierarchyParams) {
  const academicData: any = useAcademicData() || {};

  const departments = useMemo(
    () =>
      normalizeActiveRecords(
        propDepartments && propDepartments.length > 0
          ? propDepartments
          : academicData.departments
      ),
    [propDepartments, academicData.departments]
  );

  const classes = useMemo(
    () =>
      normalizeActiveRecords(
        propClasses && propClasses.length > 0 ? propClasses : academicData.classes
      ),
    [propClasses, academicData.classes]
  );

  const sections = useMemo(
    () =>
      normalizeActiveRecords(
        propSections && propSections.length > 0 ? propSections : academicData.sections
      ),
    [propSections, academicData.sections]
  );

  const groups = useMemo(
    () =>
      normalizeActiveRecords(
        propGroups && propGroups.length > 0 ? propGroups : academicData.groups
      ),
    [propGroups, academicData.groups]
  );

  const deptSet = useMemo(() => toIdSet(departmentId), [departmentId]);
  const classSet = useMemo(() => toIdSet(classId), [classId]);
  const sectionSet = useMemo(() => toIdSet(sectionId), [sectionId]);

  // 1. Classes filtered strictly by selected Department(s)
  const filteredClasses = useMemo(() => {
    if (deptSet.size === 0) return classes;
    return classes.filter((c) => {
      const dId = extractRefId(c.department ?? c.department_id ?? c.departmentId ?? c.department_details);
      return dId && deptSet.has(dId);
    });
  }, [classes, deptSet]);

  const classScopeIds = useMemo(() => {
    if (classSet.size > 0) return classSet;
    if (deptSet.size > 0) {
      return new Set(filteredClasses.map((c) => String(c.id)));
    }
    return new Set<string>();
  }, [classSet, deptSet, filteredClasses]);

  // 2. Sections filtered strictly by selected Class(es) or selected Department's classes
  const filteredSections = useMemo(() => {
    if (classScopeIds.size === 0) {
      // If a specific department was picked and it has 0 classes, no sections apply
      if (deptSet.size > 0 && filteredClasses.length === 0) return [];
      return sections;
    }
    return sections.filter((s) => {
      const cId = extractRefId(s.student_class ?? s.student_class_id ?? s.class_id ?? s.classId ?? s.class);
      return cId && classScopeIds.has(cId);
    });
  }, [sections, classScopeIds, deptSet, filteredClasses.length]);

  // 3. Groups filtered strictly by selected Class(es) and Section(s)
  const filteredGroups = useMemo(() => {
    let list = groups;
    if (classScopeIds.size > 0) {
      list = list.filter((g) => {
        const cId = extractRefId(g.student_class ?? g.student_class_id ?? g.class_id ?? g.class);
        return !cId || classScopeIds.has(cId);
      });
    } else if (deptSet.size > 0 && filteredClasses.length === 0) {
      return [];
    }
    if (sectionSet.size > 0) {
      list = list.filter((g) => {
        const sId = extractRefId(g.section ?? g.section_id);
        return !sId || sectionSet.has(sId);
      });
    }
    return list;
  }, [groups, classScopeIds, sectionSet, deptSet, filteredClasses.length]);

  const departmentOptions: HierarchyOption[] = useMemo(() => {
    const items = departments.map((d) => ({
      value: String(d.id),
      label: d.name || d.department_name || `Department ${d.id}`,
      code: d.code || d.short_code,
      raw: d,
    }));
    if (items.length === 0) return [];
    return allowAll
      ? [{ value: "", label: allLabels.department || "All Departments" }, ...items]
      : items;
  }, [departments, allowAll, allLabels.department]);

  const classOptions: HierarchyOption[] = useMemo(() => {
    const items = filteredClasses.map((c) => ({
      value: String(c.id),
      label: c.name || c.class_name || `Class ${c.id}`,
      code: c.code || c.class_code,
      raw: c,
    }));
    if (items.length === 0) return [];
    return allowAll
      ? [{ value: "", label: allLabels.class || "All Classes" }, ...items]
      : items;
  }, [filteredClasses, allowAll, allLabels.class]);

  const sectionOptions: HierarchyOption[] = useMemo(() => {
    const items = filteredSections.map((s) => ({
      value: String(s.id),
      label: s.section_name || s.name || `Section ${s.id}`,
      raw: s,
    }));
    if (items.length === 0) return [];
    return allowAll
      ? [{ value: "", label: allLabels.section || "All Sections" }, ...items]
      : items;
  }, [filteredSections, allowAll, allLabels.section]);

  const groupOptions: HierarchyOption[] = useMemo(() => {
    const items = filteredGroups.map((g) => ({
      value: String(g.id),
      label: g.name || `Group ${g.id}`,
      raw: g,
    }));
    if (items.length === 0) return [];
    return allowAll
      ? [{ value: "", label: allLabels.group || "All Groups" }, ...items]
      : items;
  }, [filteredGroups, allowAll, allLabels.group]);

  return {
    departments,
    classes,
    sections,
    groups,
    filteredClasses,
    filteredSections,
    filteredGroups,
    departmentOptions,
    classOptions,
    sectionOptions,
    groupOptions,
    hasDepartments: departments.length > 0,
    hasClasses: filteredClasses.length > 0,
    hasSections: filteredSections.length > 0,
    hasGroups: filteredGroups.length > 0,
  };
}

export interface AcademicHierarchyFilterProps {
  departmentId?: string | string[];
  classId?: string | string[];
  sectionId?: string | string[];
  groupId?: string | string[];
  onDepartmentChange?: (val: any, obj?: any) => void;
  onClassChange?: (val: any, obj?: any) => void;
  onSectionChange?: (val: any, obj?: any) => void;
  onGroupChange?: (val: any, obj?: any) => void;
  onBatchChange?: (next: HierarchyValues) => void;

  /** Optional pre-loaded raw records (auto-falls back to useAcademicData) */
  departments?: any[];
  classes?: any[];
  sections?: any[];
  groups?: any[];

  /** Optional pre-built select options when a caller manages custom lists */
  departmentOptions?: HierarchyOption[];
  classOptions?: HierarchyOption[];
  sectionOptions?: HierarchyOption[];
  groupOptions?: HierarchyOption[];

  /** Control visibility of individual levels (still auto-hidden if empty!) */
  showDepartment?: boolean;
  showClass?: boolean;
  showSection?: boolean;
  showGroup?: boolean;

  allowAll?: boolean;
  allowAllDepartments?: boolean;
  allowAllClasses?: boolean;
  allowAllSections?: boolean;
  allowAllGroups?: boolean;
  multiple?: boolean;

  departmentLabel?: string;
  classLabel?: string;
  sectionLabel?: string;
  groupLabel?: string;
  departmentPlaceholder?: string;
  classPlaceholder?: string;
  sectionPlaceholder?: string;
  groupPlaceholder?: string;
  allDepartmentLabel?: string;
  allClassLabel?: string;
  allSectionLabel?: string;
  allGroupLabel?: string;

  size?: "sm" | "md" | "lg";
  /** Renders fields inline as grid cells (contents) so parent FilterBox owns the grid, or wraps in its own responsive @container grid. */
  inline?: boolean;
  className?: string;
  leadingSlot?: React.ReactNode;
  trailingSlot?: React.ReactNode;
}

/**
 * Enterprise Unified Cascading Academic Hierarchy Filter
 * -------------------------------------------------------------
 * Renders Department -> Class -> Section -> Group dynamically:
 *   1. Department selection dynamically filters Classes.
 *   2. Class selection dynamically filters Sections & Groups.
 *   3. Section selection dynamically filters Groups.
 *   4. Any empty level (0 records for the active scope) is completely hidden.
 *   5. Automatically clears invalid downstream selections on upstream change.
 */
export default function AcademicHierarchyFilter({
  departmentId = "",
  classId = "",
  sectionId = "",
  groupId = "",
  onDepartmentChange,
  onClassChange,
  onSectionChange,
  onGroupChange,
  onBatchChange,
  departments: propDepartments,
  classes: propClasses,
  sections: propSections,
  groups: propGroups,
  departmentOptions: propDeptOptions,
  classOptions: propClassOptions,
  sectionOptions: propSectionOptions,
  groupOptions: propGroupOptions,
  showDepartment = true,
  showClass = true,
  showSection = true,
  showGroup = true,
  allowAll = true,
  allowAllDepartments,
  allowAllClasses,
  allowAllSections,
  allowAllGroups,
  multiple = false,
  departmentLabel = "Department",
  classLabel = "Class",
  sectionLabel = "Section",
  groupLabel = "Group",
  departmentPlaceholder = "Select Department...",
  classPlaceholder = "Select Class...",
  sectionPlaceholder = "Select Section...",
  groupPlaceholder = "All Groups",
  allDepartmentLabel = "All Departments",
  allClassLabel = "All Classes",
  allSectionLabel = "All Sections",
  allGroupLabel = "All Groups",
  size = "md",
  inline = false,
  className = "",
  leadingSlot,
  trailingSlot,
}: AcademicHierarchyFilterProps) {
  const engine = useAcademicHierarchy({
    departmentId,
    classId,
    sectionId,
    departments: propDepartments,
    classes: propClasses,
    sections: propSections,
    groups: propGroups,
    allowAll: true,
  });

  const cleanOptions = (
    rawList: HierarchyOption[],
    allowAllForField: boolean,
    fallbackAllLabel: string
  ): HierarchyOption[] => {
    const realItems = (rawList || []).filter((o) => o && !isSyntheticAllOption(o));
    if (realItems.length === 0) return [];
    return allowAllForField
      ? [{ value: "", label: fallbackAllLabel }, ...realItems]
      : realItems;
  };

  const resolvedAllowDept = allowAllDepartments ?? allowAll;
  const resolvedAllowClass = allowAllClasses ?? allowAll;
  const resolvedAllowSection = allowAllSections ?? allowAll;
  const resolvedAllowGroup = allowAllGroups ?? allowAll;

  const deptOpts = useMemo(
    () =>
      cleanOptions(
        propDeptOptions && propDeptOptions.length > 0
          ? propDeptOptions
          : engine.departmentOptions,
        resolvedAllowDept,
        allDepartmentLabel
      ),
    [propDeptOptions, engine.departmentOptions, resolvedAllowDept, allDepartmentLabel]
  );

  const classOpts = useMemo(
    () =>
      cleanOptions(
        propClassOptions && propClassOptions.length > 0
          ? propClassOptions
          : engine.classOptions,
        resolvedAllowClass,
        allClassLabel
      ),
    [propClassOptions, engine.classOptions, resolvedAllowClass, allClassLabel]
  );

  const sectionOpts = useMemo(
    () =>
      cleanOptions(
        propSectionOptions && propSectionOptions.length > 0
          ? propSectionOptions
          : engine.sectionOptions,
        resolvedAllowSection,
        allSectionLabel
      ),
    [propSectionOptions, engine.sectionOptions, resolvedAllowSection, allSectionLabel]
  );

  const groupOpts = useMemo(
    () =>
      cleanOptions(
        propGroupOptions && propGroupOptions.length > 0
          ? propGroupOptions
          : engine.groupOptions,
        resolvedAllowGroup,
        allGroupLabel
      ),
    [propGroupOptions, engine.groupOptions, resolvedAllowGroup, allGroupLabel]
  );

  // Strict zero-empty-filter rule: only show levels with actual selectable records
  const hasRealOptions = (opts: HierarchyOption[]) =>
    opts.some((o) => !isSyntheticAllOption(o));

  const visibleDept = showDepartment && hasRealOptions(deptOpts);
  const visibleClass = showClass && hasRealOptions(classOpts);
  const visibleSection = showSection && hasRealOptions(sectionOpts);
  const visibleGroup = showGroup && hasRealOptions(groupOpts);

  const handleDeptChange = (val: any) => {
    const strVal = multiple ? val : String(val ?? "");
    const obj = !multiple ? deptOpts.find((o) => o.value === strVal)?.raw : undefined;
    if (onBatchChange) {
      onBatchChange({
        departmentId: typeof strVal === "string" ? strVal : "",
        classId: "",
        sectionId: "",
        groupId: "",
      });
    } else {
      onDepartmentChange?.(strVal, obj);
      if (!multiple && classId) onClassChange?.("");
      if (!multiple && sectionId) onSectionChange?.("");
      if (!multiple && groupId) onGroupChange?.("");
    }
  };

  const handleClassChange = (val: any) => {
    const strVal = multiple ? val : String(val ?? "");
    const obj = !multiple ? classOpts.find((o) => o.value === strVal)?.raw : undefined;
    if (onBatchChange) {
      onBatchChange({
        departmentId: typeof departmentId === "string" ? departmentId : "",
        classId: typeof strVal === "string" ? strVal : "",
        sectionId: "",
        groupId: "",
      });
    } else {
      onClassChange?.(strVal, obj);
      if (!multiple && sectionId) onSectionChange?.("");
      if (!multiple && groupId) onGroupChange?.("");
    }
  };

  const handleSectionChange = (val: any) => {
    const strVal = multiple ? val : String(val ?? "");
    const obj = !multiple ? sectionOpts.find((o) => o.value === strVal)?.raw : undefined;
    if (onBatchChange) {
      onBatchChange({
        departmentId: typeof departmentId === "string" ? departmentId : "",
        classId: typeof classId === "string" ? classId : "",
        sectionId: typeof strVal === "string" ? strVal : "",
        groupId: "",
      });
    } else {
      onSectionChange?.(strVal, obj);
      if (!multiple && groupId) onGroupChange?.("");
    }
  };

  const handleGroupChange = (val: any) => {
    const strVal = multiple ? val : String(val ?? "");
    const obj = !multiple ? groupOpts.find((o) => o.value === strVal)?.raw : undefined;
    if (onBatchChange) {
      onBatchChange({
        departmentId: typeof departmentId === "string" ? departmentId : "",
        classId: typeof classId === "string" ? classId : "",
        sectionId: typeof sectionId === "string" ? sectionId : "",
        groupId: typeof strVal === "string" ? strVal : "",
      });
    } else {
      onGroupChange?.(strVal, obj);
    }
  };

  const nodes: React.ReactNode[] = [];
  if (visibleDept) {
    nodes.push(
      <CustomSelect
        key="ahf-dept"
        label={departmentLabel}
        placeholder={departmentPlaceholder}
        icon={DepartmentIcon}
        options={deptOpts}
        value={departmentId}
        onChange={handleDeptChange}
        multiple={multiple}
        size={size}
      />
    );
  }
  if (visibleClass) {
    nodes.push(
      <CustomSelect
        key="ahf-class"
        label={classLabel}
        placeholder={classPlaceholder}
        icon={ClassIcon}
        options={classOpts}
        value={classId}
        onChange={handleClassChange}
        multiple={multiple}
        size={size}
      />
    );
  }
  if (visibleSection) {
    nodes.push(
      <CustomSelect
        key="ahf-section"
        label={sectionLabel}
        placeholder={sectionPlaceholder}
        icon={SectionIcon}
        options={sectionOpts}
        value={sectionId}
        onChange={handleSectionChange}
        multiple={multiple}
        size={size}
      />
    );
  }
  if (visibleGroup) {
    nodes.push(
      <CustomSelect
        key="ahf-group"
        label={groupLabel}
        placeholder={groupPlaceholder}
        icon={GroupIcon}
        options={groupOpts}
        value={groupId}
        onChange={handleGroupChange}
        multiple={multiple}
        size={size}
      />
    );
  }

  if (leadingSlot) {
    nodes.unshift(<React.Fragment key="ahf-leading">{leadingSlot}</React.Fragment>);
  }

  if (trailingSlot) {
    nodes.push(<React.Fragment key="ahf-trailing">{trailingSlot}</React.Fragment>);
  }

  if (nodes.length === 0) return null;

  if (inline) {
    return <>{nodes}</>;
  }

  const count = nodes.length;
  const gridColsClass =
    count === 1
      ? "grid-cols-1"
      : count === 2
      ? "grid-cols-2"
      : count === 3
      ? "grid-cols-2 @[720px]:grid-cols-3"
      : count === 4
      ? "grid-cols-2 @[820px]:grid-cols-4"
      : "grid-cols-2 @[640px]:grid-cols-3 @[920px]:grid-cols-5";

  return (
    <div className={`grid ${gridColsClass} gap-2.5 sm:gap-3 w-full items-end ${className}`}>
      {nodes}
    </div>
  );
}
