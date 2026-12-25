import React, { useMemo } from "react";
import {
  SectionHeaderBar,
  AddMoreSectionButton,
  removeArrayItem,
  updateArrayItem,
} from "../DailyProgressUIControls";
import { DetailRow } from "./DetailRow";
import type { DetailRowData } from "../../types";
import { useDailyProgressTranslation } from "../../locales";

export interface DetailSectionProps {
  title: string;
  listType: "mistake" | "stuck" | string;
  data: DetailRowData[];
  onChange: (updater: DetailRowData[] | ((prevData: DetailRowData[]) => DetailRowData[])) => void;
  availableJuzs?: (string | number)[];
  juzPageData?: any[];
  showJuz?: boolean;
  unitLabel?: string;
  maxPage?: number;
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
  onReset?: () => void;
  onNextSection?: () => void;
}

/**
 * Reusable section container for Mistake Details & Stuck Details tracking.
 */
export function DetailSection({
  title,
  listType,
  data,
  onChange,
  availableJuzs,
  juzPageData,
  showJuz = true,
  unitLabel,
  maxPage = 9999,
  draggedItem,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onReorderRows,
  onReset,
  onNextSection,
}: DetailSectionProps) {
  const { t } = useDailyProgressTranslation();
  const addRow = () => {
    const newId = crypto.randomUUID();
    onChange((prevData) => {
      const defaultJuz = showJuz
        ? ((availableJuzs && availableJuzs.length > 0 ? availableJuzs[0] : "") ||
          (juzPageData?.find((r) => r.juz && String(r.juz).trim() !== "")?.juz || ""))
        : "";
      const lastJuz =
        prevData.length > 0 && prevData[prevData.length - 1].juz
          ? prevData[prevData.length - 1].juz
          : defaultJuz;
      const rowJuz = showJuz
        ? (availableJuzs && availableJuzs.length === 1
            ? availableJuzs[0]
            : availableJuzs && availableJuzs.length > 1
            ? (lastJuz && availableJuzs.some((j) => String(j) === String(lastJuz)) ? lastJuz : availableJuzs[0])
            : (lastJuz || defaultJuz))
        : "";
      return [
        ...prevData,
        {
          id: newId,
          juz: rowJuz,
          page: "",
          ayahs: [{ id: crypto.randomUUID(), value: "" }],
        },
      ];
    });

    setTimeout(() => {
      const el = document.getElementById(`page-${newId}`);
      if (el) {
        el.focus();
        if (typeof (el as HTMLInputElement).select === "function") (el as HTMLInputElement).select();
      }
    }, 60);
  };

  const handleRemoveRow = (index: number) => {
    onChange((prevData) => removeArrayItem(prevData, index));
  };

  const handleRowChange = (index: number, newRow: DetailRowData | ((prevRow: DetailRowData) => DetailRowData)) => {
    onChange((prevData) => updateArrayItem(prevData, index, newRow, "detail-row"));
  };

  const totalCount = useMemo(() => {
    return (data || []).reduce((sum, row) => {
      if (row.page && String(row.page).trim() !== "") {
        const filledAyahs = (row.ayahs || []).filter((a) => a.value && String(a.value).trim() !== "");
        return sum + filledAyahs.length;
      }
      return sum;
    }, 0);
  }, [data]);

  const hasDetailData =
    (data || []).length > 1 ||
    (data || []).some(
      (row) =>
        Boolean(row.page !== undefined && row.page !== null && String(row.page).trim() !== "") ||
        (row.ayahs || []).some((a) => Boolean(a.value !== undefined && a.value !== null && String(a.value).trim() !== ""))
    );

  return (
    <div
      className="@container relative"
      data-section={listType}
      data-sortable-section={showJuz ? listType : `book-${listType}`}
      id={`section-${listType}`}
    >
      <SectionHeaderBar
        title={title}
        count={totalCount}
        showReset={hasDetailData}
        onReset={onReset}
        resetTitle={t("resetSectionTitle", "Reset {{title}}", { title })}
      />

      <div className="space-y-1 @[480px]:space-y-1.5">
        {data.map((row, index) => (
          <DetailRow
            key={row.id || index}
            rowData={row}
            onChange={(updater) => handleRowChange(index, updater)}
            onRemoveRow={data.length > 1 ? () => handleRemoveRow(index) : undefined}
            onAddNewRow={index === data.length - 1 ? addRow : undefined}
            onNextSection={onNextSection}
            availableJuzs={availableJuzs}
            juzPageData={juzPageData}
            listType={listType}
            index={index}
            isLastRow={index === data.length - 1}
            showJuz={showJuz}
            unitLabel={unitLabel}
            maxPage={maxPage}
            draggedItem={draggedItem}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onReorderRows={onReorderRows}
          />
        ))}
      </div>

      <AddMoreSectionButton onClick={addRow} label={t("addMore", "+ Add More")} />
    </div>
  );
}
