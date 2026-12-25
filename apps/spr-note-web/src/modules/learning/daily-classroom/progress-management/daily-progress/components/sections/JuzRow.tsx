import React from "react";
import PageRangeInput, { type PageRange } from "@/components/ui/PageRangeInput";
import { handleEnterFocusNext, handleBackspaceFocusPrev } from "@/utils/keyboardUtils";
import { QURAN_RULES, getMaxPageForJuz } from "../../quranRules";
import { useRowDragDrop } from "../../hooks";
import {
  RowAddCircleButton,
  ItemCommaSeparator,
  DraggableRowWrapper,
  JuzInputBox,
  clampToAllowedOrRange,
} from "../DailyProgressUIControls";
import type { JuzRowData } from "../../types";
import { useDailyProgressTranslation } from "../../locales";

export interface JuzRowProps {
  rowData: JuzRowData;
  onChange: (updater: (prevRow: JuzRowData) => JuzRowData) => void;
  onRemoveJuz?: () => void;
  onAddJuz?: () => void;
  onNextSection?: () => void;
  index: number;
  showJuz?: boolean;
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
}

/**
 * Single Juz / Page-Range row inside JuzPageSection.
 */
export function JuzRow({
  rowData,
  onChange,
  onRemoveJuz,
  onAddJuz,
  onNextSection,
  index,
  showJuz = true,
  maxPage = 9999,
  draggedItem,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onReorderRows,
}: JuzRowProps) {
  const { t } = useDailyProgressTranslation();
  const { dropPosition, isDragging, rowContainerProps, dragHandleProps } = useRowDragDrop({
    listType: showJuz ? "juz" : "page",
    index,
    draggedItem,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDrop,
    onReorderRows,
  });

  const handleJuzChange = (val: string | number) => {
    onChange((prevRow) => ({ ...prevRow, juz: val }));
  };

  const handleJuzBlur = () => {
    const clamped = clampToAllowedOrRange(rowData.juz, null, QURAN_RULES.MIN_JUZ, QURAN_RULES.MAX_JUZ);
    if (clamped !== null && clamped !== Number(rowData.juz)) {
      handleJuzChange(clamped);
    }
  };

  const handleRangeChange = (rangeIndex: number, newRange: PageRange) => {
    onChange((prevRow) => {
      const newRanges = [...prevRow.ranges];
      const prevRange = (newRanges[rangeIndex] || {}) as Partial<PageRange>;
      newRanges[rangeIndex] = {
        ...prevRange,
        ...newRange,
        id: prevRange.id || newRange.id || `range-${rangeIndex}`,
      };
      return { ...prevRow, ranges: newRanges };
    });
  };

  const addRange = () => {
    const newId = crypto.randomUUID();
    onChange((prevRow) => ({
      ...prevRow,
      ranges: [...prevRow.ranges, { id: newId, start: "", end: "" }],
    }));
    setTimeout(() => {
      const el = document.getElementById(`${newId}-start`);
      if (el) el.focus();
    }, 100);
  };

  const removeRange = (rangeIndex: number) => {
    onChange((prevRow) => {
      if (prevRow.ranges.length > 1) {
        return {
          ...prevRow,
          ranges: prevRow.ranges.filter((_, idx) => idx !== rangeIndex),
        };
      }
      return prevRow;
    });
  };

  return (
    <DraggableRowWrapper
      rowContainerProps={rowContainerProps}
      dropPosition={dropPosition}
      dragHandleProps={dragHandleProps}
      dragTitle={showJuz ? t("dragToReorderJuz", "Drag to reorder Juz") : t("dragToReorderPage", "Drag to reorder Page")}
      onRemove={onRemoveJuz}
      removeTitle={showJuz ? t("removeJuzRow", "Remove Juz Row") : t("removePageRow", "Remove Page Row")}
      isDragging={isDragging}
    >
      {showJuz && (
        <JuzInputBox
          id={rowData.juzInputId || `juz-input-${rowData.id}`}
          value={rowData.juz}
          onChange={handleJuzChange}
          onBlur={handleJuzBlur}
          onEnter={handleEnterFocusNext}
          onShiftEnter={onNextSection}
          onAdd={onAddJuz}
          onAddShift={onAddJuz}
          onEmptyBackspace={(e: any) => {
            handleBackspaceFocusPrev(e, true);
            if (onRemoveJuz) onRemoveJuz();
          }}
          min={QURAN_RULES.MIN_JUZ}
          max={QURAN_RULES.MAX_JUZ}
        />
      )}

      <div className="flex-1 flex flex-wrap items-center gap-2 @[480px]:gap-2.5 min-w-0">
        {(rowData.ranges || []).map((range, rangeIndex) => {
          const isLastRange = rangeIndex === (rowData.ranges?.length || 0) - 1;
          const rangeKey = range.id || `range-${rangeIndex}`;
          return (
            <div key={rangeKey} className="flex items-center gap-1.5 shrink-0">
              <PageRangeInput
                idPrefix={rangeKey}
                range={range}
                startValue={range.start}
                endValue={range.end}
                size="md"
                width="w-24 @[480px]:w-28"
                min={QURAN_RULES.MIN_PAGE}
                max={showJuz ? getMaxPageForJuz(rowData.juz) : maxPage}
                onChange={(newRange) => handleRangeChange(rangeIndex, newRange)}
                onRemove={rangeIndex > 0 ? () => removeRange(rangeIndex) : undefined}
                onAdd={addRange}
                onAddShift={addRange}
                onEndEnter={(e) => {
                  if (isLastRange && onAddJuz) {
                    e.preventDefault();
                    onAddJuz();
                  } else {
                    handleEnterFocusNext(e);
                  }
                }}
                onShiftEnter={(e) => {
                  if (onNextSection) {
                    e?.preventDefault?.();
                    onNextSection();
                  }
                }}
              />
              {!isLastRange && <ItemCommaSeparator />}
              {isLastRange && (
                <RowAddCircleButton
                  onAdd={addRange}
                  title={t("addAnotherPageRange", "Add another Page Range")}
                />
              )}
            </div>
          );
        })}
      </div>
    </DraggableRowWrapper>
  );
}
