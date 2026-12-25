import React, { useMemo } from "react";
import {
  SectionHeaderBar,
  AddMoreSectionButton,
  removeArrayItem,
  updateArrayItem,
} from "../DailyProgressUIControls";
import { JuzRow } from "./JuzRow";
import type { JuzRowData } from "../../types";
import { useDailyProgressTranslation } from "../../locales";

export interface JuzPageSectionProps {
  title?: string;
  showJuz?: boolean;
  maxPage?: number;
  data: JuzRowData[];
  onChange: (updater: JuzRowData[] | ((prevData: JuzRowData[]) => JuzRowData[])) => void;
  onReset?: () => void;
  onNextSection?: () => void;
  draggedItem?: { listType: string; index: number } | null;
  onDragStart?: (e: React.DragEvent | React.PointerEvent, listType: string, index: number) => void;
  onDragEnd?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent, listType: string, index?: number) => void;
  onReorderRows?: (
    sourceListType: string,
    sourceIndex: number,
    targetListType: string,
    targetIndex?: number,
    isCopy?: boolean
  ) => void;
}

/**
 * Recited Juz & Page-Range list section container.
 */
export function JuzPageSection({
  title,
  showJuz = true,
  maxPage = 9999,
  data,
  onChange,
  onReset,
  onNextSection,
  draggedItem,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onReorderRows,
}: JuzPageSectionProps) {
  const { t } = useDailyProgressTranslation();
  const handleRowChange = (index: number, rowUpdater: JuzRowData | ((prevRow: JuzRowData) => JuzRowData)) => {
    onChange((prevData) => updateArrayItem(prevData, index, rowUpdater, "juz-row"));
  };

  const handleRemoveJuz = (index: number) => {
    onChange((prevData) => removeArrayItem(prevData, index));
  };

  const addJuzRow = () => {
    const newId = crypto.randomUUID();
    const newJuzId = `juz-input-${newId}`;
    const firstRangeId = `range-${newId}-0`;
    onChange((prevData) => [
      ...prevData,
      {
        id: newId,
        juz: "",
        juzInputId: newJuzId,
        ranges: [{ id: firstRangeId, start: "", end: "" }],
      },
    ]);

    setTimeout(() => {
      const targetId = showJuz ? newJuzId : `${firstRangeId}-start`;
      const el = document.getElementById(targetId);
      if (el) {
        el.focus();
        if (typeof (el as HTMLInputElement).select === "function") (el as HTMLInputElement).select();
      }
    }, 100);
  };

  const totalPages = useMemo(() => {
    return (data || []).reduce((sum, row) => {
      if (showJuz) {
        const hasJuz = row.juz && String(row.juz).trim() !== "";
        if (!hasJuz) return sum;
      }

      const rowSum = (row.ranges || []).reduce((rSum, range) => {
        const hasStart = range.start !== undefined && String(range.start).trim() !== "";
        const hasEnd = range.end !== undefined && String(range.end).trim() !== "";
        if (hasStart && hasEnd) {
          const start = parseInt(String(range.start), 10);
          const end = parseInt(String(range.end), 10);
          if (!isNaN(start) && !isNaN(end) && end >= start) {
            return rSum + (end - start + 1);
          }
        }
        return rSum;
      }, 0);
      return sum + rowSum;
    }, 0);
  }, [data, showJuz]);

  const hasJuzData =
    (data || []).length > 1 ||
    (data || []).some(
      (row) =>
        (showJuz && Boolean(row.juz && String(row.juz).trim() !== "")) ||
        (row.ranges || []).some(
          (r) =>
            Boolean(r.start !== undefined && String(r.start).trim() !== "") ||
            Boolean(r.end !== undefined && String(r.end).trim() !== "")
        )
    );

  const sectionTitle = title || (showJuz ? t("juzPageDetailsTitle", "JUZ / PAGE DETAILS") : t("pageDetailsTitle", "PAGE DETAILS"));

  return (
    <div className="@container relative" data-sortable-section={showJuz ? "juz" : "page"}>
      <SectionHeaderBar
        title={sectionTitle}
        count={totalPages}
        showReset={hasJuzData}
        onReset={onReset}
        resetTitle={t("resetSectionTitle", "Reset {{title}}", { title: sectionTitle })}
      />

      <div className="space-y-1 @[480px]:space-y-1.5">
        {data.map((row, index) => (
          <JuzRow
            key={row.id || index}
            rowData={row}
            index={index}
            showJuz={showJuz}
            maxPage={maxPage}
            onChange={(updater) => handleRowChange(index, updater)}
            onRemoveJuz={data.length > 1 ? () => handleRemoveJuz(index) : undefined}
            onAddJuz={index === data.length - 1 ? addJuzRow : undefined}
            onNextSection={onNextSection}
            draggedItem={draggedItem}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onReorderRows={onReorderRows}
          />
        ))}
      </div>

      <AddMoreSectionButton onClick={addJuzRow} label={t("addMore", "+ Add More")} />
    </div>
  );
}
