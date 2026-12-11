import React, { useEffect, useMemo, useCallback } from "react";
import { handleEnterFocusNext, handleBackspaceFocusPrev } from "@/utils/keyboardUtils";
import { QURAN_RULES, getJuzPageBounds, quranTrackingSession } from "../../quranRules";
import { useQuranTrackingSession, useRowDragDrop } from "../../hooks";
import {
  RowAddCircleButton,
  ItemCommaSeparator,
  DraggableRowWrapper,
  JuzInputBox,
  PageInputBox,
  AyahInputBox,
  stepValueCircular,
  clampToAllowedOrRange,
} from "../DailyProgressUIControls";
import type { DetailRowData } from "../../types";

export interface DetailRowProps {
  rowData: DetailRowData;
  onChange: (updater: (prevRow: DetailRowData) => DetailRowData) => void;
  onRemoveRow?: () => void;
  onAddNewRow?: () => void;
  onNextSection?: () => void;
  availableJuzs?: (string | number)[];
  juzPageData?: any[];
  listType?: string;
  index: number;
  isLastRow?: boolean;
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
}

/**
 * Single Mistake / Stuck entry row supporting multi-Juz, bounded Page scrolling,
 * and keyboard-first Backspace navigation/deletion across Ayah & Page boxes.
 */
export function DetailRow({
  rowData,
  onChange,
  onRemoveRow,
  onAddNewRow,
  onNextSection,
  availableJuzs,
  juzPageData,
  listType = "mistake",
  index,
  isLastRow = false,
  showJuz = true,
  unitLabel,
  maxPage = 9999,
  draggedItem,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onReorderRows,
}: DetailRowProps) {
  const { dropPosition, isDragging, rowContainerProps, dragHandleProps } = useRowDragDrop({
    listType: showJuz ? listType : `book-${listType}`,
    index,
    draggedItem,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDrop,
    onReorderRows,
  });

  const { lastPage, lastAyah } = useQuranTrackingSession();
  const effectiveUnitLabel = unitLabel || (showJuz ? "Ayah" : "Line");

  const validAvailableJuzNumbers = useMemo(() => {
    if (!showJuz) return [];
    return (availableJuzs || [])
      .map((j) => parseInt(String(j), 10))
      .filter((n) => !isNaN(n) && n >= QURAN_RULES.MIN_JUZ && n <= QURAN_RULES.MAX_JUZ)
      .sort((a, b) => a - b);
  }, [availableJuzs, showJuz]);

  const minJuz = validAvailableJuzNumbers.length > 0 ? Math.min(...validAvailableJuzNumbers) : QURAN_RULES.MIN_JUZ;
  const maxJuz = validAvailableJuzNumbers.length > 0 ? Math.max(...validAvailableJuzNumbers) : QURAN_RULES.MAX_JUZ;

  const effectiveJuz =
    availableJuzs && availableJuzs.length === 1
      ? availableJuzs[0]
      : (rowData.juz || (availableJuzs && availableJuzs.length > 0 ? availableJuzs[0] : (juzPageData?.find((r) => r.juz && String(r.juz).trim() !== "")?.juz || "")));

  const quranBounds = useMemo(() => {
    if (!showJuz) return { minPage: 1, maxPage: maxPage || 9999, allowedPages: null };
    return getJuzPageBounds(effectiveJuz, juzPageData);
  }, [showJuz, effectiveJuz, juzPageData, maxPage]);

  const minPage = quranBounds.minPage;
  const maxPageVal = quranBounds.maxPage;
  const allowedPages = quranBounds.allowedPages;

  const allowedPagesKey = useMemo(() => (allowedPages || []).join(","), [allowedPages]);
  const availableJuzsKey = useMemo(() => (validAvailableJuzNumbers || []).join(","), [validAvailableJuzNumbers]);

  useEffect(() => {
    if (!showJuz) return;
    if (validAvailableJuzNumbers.length > 0) {
      onChange((prev) => {
        if (prev.juz === "" || prev.juz === undefined || prev.juz === null) {
          return { ...prev, juz: validAvailableJuzNumbers[0] };
        }
        const clamped = clampToAllowedOrRange(prev.juz, validAvailableJuzNumbers, minJuz, maxJuz);
        if (clamped !== null && clamped !== Number(prev.juz)) {
          return { ...prev, juz: clamped };
        }
        return prev;
      });
    }
  }, [availableJuzsKey, showJuz]);

  useEffect(() => {
    onChange((prev) => {
      if (prev.page === "" || prev.page === undefined || prev.page === null) {
        return prev;
      }
      const clamped = clampToAllowedOrRange(prev.page, allowedPages, minPage, maxPageVal);
      if (clamped !== null && clamped !== Number(prev.page)) {
        return { ...prev, page: clamped };
      }
      return prev;
    });
  }, [minPage, maxPageVal, allowedPagesKey]);

  const handleJuzChange = (val: string | number) => {
    onChange((prev) => ({ ...prev, juz: val }));
  };

  const handleJuzBlur = () => {
    const clamped = clampToAllowedOrRange(
      rowData.juz,
      validAvailableJuzNumbers.length > 0 ? validAvailableJuzNumbers : null,
      minJuz,
      maxJuz
    );
    if (clamped !== null && clamped !== Number(rowData.juz)) {
      handleJuzChange(clamped);
    }
  };

  const stepJuz = useCallback((direction: number) => {
    const nextJuz = stepValueCircular(
      rowData.juz,
      direction,
      validAvailableJuzNumbers.length > 0 ? validAvailableJuzNumbers : null,
      minJuz,
      maxJuz,
      validAvailableJuzNumbers[0] || minJuz
    );
    onChange((prev) => ({ ...prev, juz: nextJuz }));
  }, [rowData.juz, validAvailableJuzNumbers, minJuz, maxJuz, onChange]);

  const handleJuzWheel = (e: React.WheelEvent | WheelEvent) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    stepJuz(e.deltaY < 0 ? 1 : -1);
  };

  const handleJuzKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      stepJuz(1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      stepJuz(-1);
    }
  };

  const handleJuzEnter = (e: any) => {
    handleJuzBlur();
    handleEnterFocusNext(e);
  };

  const handlePageChange = (val: string | number) => {
    onChange((prev) => ({ ...prev, page: val }));
    if (val !== "" && val !== undefined && val !== null) {
      quranTrackingSession.setLastPage(val);
    }
  };

  const handlePageBlur = () => {
    const clamped = clampToAllowedOrRange(rowData.page, allowedPages, minPage, maxPageVal);
    if (clamped !== null) {
      if (clamped !== Number(rowData.page)) {
        handlePageChange(clamped);
      } else {
        quranTrackingSession.setLastPage(clamped);
      }
    }
  };

  const stepPage = useCallback((direction: number) => {
    const nextVal = stepValueCircular(
      rowData.page,
      direction,
      allowedPages,
      minPage,
      maxPageVal,
      lastPage,
      true
    );
    onChange((prev) => ({ ...prev, page: nextVal }));
    quranTrackingSession.setLastPage(nextVal);
  }, [rowData.page, allowedPages, minPage, maxPageVal, lastPage, onChange]);

  const handlePageWheel = (e: React.WheelEvent | WheelEvent) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    stepPage(e.deltaY < 0 ? 1 : -1);
  };

  const handlePageKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      stepPage(1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      stepPage(-1);
    }
  };

  const handlePageEnter = (e: any) => {
    handlePageBlur();
    handleEnterFocusNext(e);
  };

  const handleAyahChange = (ayahIndex: number, val: string | number) => {
    onChange((prevRow) => {
      const newAyahs = [...prevRow.ayahs];
      newAyahs[ayahIndex] = { ...newAyahs[ayahIndex], value: val };
      return { ...prevRow, ayahs: newAyahs };
    });
    if (val !== "" && val !== undefined && val !== null) {
      quranTrackingSession.setLastAyah(val);
    }
  };

  const stepAyah = useCallback((ayahIndex: number, direction: number) => {
    const maxLimit = showJuz ? QURAN_RULES.MAX_AYAH : 9999;
    const currentAyah = rowData.ayahs?.[ayahIndex]?.value;
    const nextAyah = stepValueCircular(
      currentAyah,
      direction,
      null,
      QURAN_RULES.MIN_AYAH,
      maxLimit,
      lastAyah,
      true
    );
    handleAyahChange(ayahIndex, nextAyah);
  }, [rowData.ayahs, showJuz, lastAyah]);

  const handleAyahWheel = (ayahIndex: number, e: React.WheelEvent | WheelEvent) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    stepAyah(ayahIndex, e.deltaY < 0 ? 1 : -1);
  };

  const handleAyahKeyDown = (ayahIndex: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      stepAyah(ayahIndex, 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      stepAyah(ayahIndex, -1);
    }
  };

  const handleAyahBlur = (ayahIndex: number) => {
    const ayah = rowData.ayahs[ayahIndex];
    if (ayah && ayah.value !== "" && ayah.value !== undefined && ayah.value !== null) {
      const maxLimit = showJuz ? QURAN_RULES.MAX_AYAH : 9999;
      const clamped = clampToAllowedOrRange(ayah.value, null, 1, maxLimit);
      if (clamped !== null) {
        if (clamped !== Number(ayah.value)) {
          handleAyahChange(ayahIndex, clamped);
        } else {
          quranTrackingSession.setLastAyah(clamped);
        }
      }
    }
  };

  const handleAyahEnter = (ayahIndex: number, e: any, isLastAyah: boolean) => {
    handleAyahBlur(ayahIndex);
    if (isLastRow && isLastAyah && onAddNewRow) {
      e?.preventDefault?.();
      onAddNewRow();
    } else {
      handleEnterFocusNext(e);
    }
  };

  const addAyah = () => {
    const newId = crypto.randomUUID();
    onChange((prevRow) => ({
      ...prevRow,
      ayahs: [...prevRow.ayahs, { id: newId, value: "" }],
    }));
    setTimeout(() => {
      const el = document.getElementById(`ayah-${newId}`);
      if (el) el.focus();
    }, 100);
  };

  const removeAyah = (ayahIndex: number) => {
    onChange((prevRow) => {
      if (prevRow.ayahs.length > 1) {
        return {
          ...prevRow,
          ayahs: prevRow.ayahs.filter((_, idx) => idx !== ayahIndex),
        };
      }
      return prevRow;
    });
  };

  const hasMultiJuz = showJuz && Boolean(availableJuzs && availableJuzs.length > 1);

  return (
    <DraggableRowWrapper
      rowContainerProps={rowContainerProps}
      dropPosition={dropPosition}
      dragHandleProps={dragHandleProps}
      dragTitle={`Drag to reorder ${listType === "mistake" ? "Mistake" : "Stuck"}`}
      onRemove={onRemoveRow}
      removeTitle={`Remove ${listType === "mistake" ? "Mistake" : "Stuck"} Row`}
      isDragging={isDragging}
    >
      {hasMultiJuz && (
        <JuzInputBox
          id={`juz-${rowData.id}`}
          value={rowData.juz}
          onChange={handleJuzChange}
          onBlur={handleJuzBlur}
          onKeyDown={handleJuzKeyDown}
          onWheel={handleJuzWheel}
          onEnter={handleJuzEnter}
          onShiftEnter={onNextSection}
          onEmptyBackspace={(e: any) => {
            handleBackspaceFocusPrev(e, true);
            if (onRemoveRow) onRemoveRow();
          }}
          min={minJuz}
          max={maxJuz}
          initialScrollValue={validAvailableJuzNumbers[0] || minJuz}
        />
      )}

      <PageInputBox
        id={`page-${rowData.id}`}
        value={rowData.page}
        onChange={handlePageChange}
        onBlur={handlePageBlur}
        onKeyDown={handlePageKeyDown}
        onWheel={handlePageWheel}
        onEnter={handlePageEnter}
        onShiftEnter={onNextSection}
        onAdd={addAyah}
        onAddShift={addAyah}
        onEmptyBackspace={(e: any) => {
          handleBackspaceFocusPrev(e, true);
          if (!hasMultiJuz && onRemoveRow) onRemoveRow();
        }}
        min={minPage}
        max={maxPageVal}
        initialScrollValue={
          lastPage !== null && lastPage >= minPage && lastPage <= maxPageVal
            ? lastPage
            : minPage
        }
      />

      <div className="flex-1 flex flex-wrap items-center gap-2 @[480px]:gap-2.5 min-w-0">
        <label className="text-[11px] @[480px]:text-xs font-semibold theme-text-secondary shrink-0 h-10 flex items-center select-none">
          {effectiveUnitLabel}
        </label>
        {(rowData.ayahs || []).map((ayah, aIdx) => {
          const isLastAyah = aIdx === (rowData.ayahs?.length || 0) - 1;
          return (
            <div key={ayah.id || aIdx} className="flex items-center gap-1.5 shrink-0">
              <AyahInputBox
                id={`ayah-${ayah.id}`}
                value={ayah.value}
                onChange={(val) => handleAyahChange(aIdx, val)}
                onBlur={() => handleAyahBlur(aIdx)}
                onWheel={(e) => handleAyahWheel(aIdx, e)}
                onKeyDown={(e) => handleAyahKeyDown(aIdx, e)}
                onEnter={(e: any) => handleAyahEnter(aIdx, e, isLastAyah)}
                onShiftEnter={onNextSection}
                onAdd={addAyah}
                onAddShift={addAyah}
                onEmptyBackspace={(e: any) => {
                  handleBackspaceFocusPrev(e, true);
                  if ((rowData.ayahs?.length || 0) > 1) {
                    removeAyah(aIdx);
                  }
                }}
                max={showJuz ? QURAN_RULES.MAX_AYAH : 9999}
                initialScrollValue={lastAyah !== null ? lastAyah : 1}
              />
              {!isLastAyah && <ItemCommaSeparator />}
              {isLastAyah && (
                <RowAddCircleButton
                  onAdd={addAyah}
                  title={`Add another ${effectiveUnitLabel}`}
                />
              )}
            </div>
          );
        })}
      </div>
    </DraggableRowWrapper>
  );
}
