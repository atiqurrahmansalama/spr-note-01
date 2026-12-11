import { useState, useRef, useEffect } from "react";
import type { JuzRowData, DetailRowData } from "../types";

export interface DraggedItemState {
  listType: string;
  index: number;
  targetListType?: string;
  targetIndex?: number;
  deltaX?: number;
  deltaY?: number;
  draggedHeight?: number;
}

interface RowRectSnapshot {
  index: number;
  top: number;
  bottom: number;
  height: number;
  midY: number;
}

function getCompatibleSortableLists(listType: string): string[] {
  if (listType === "mistake" || listType === "stuck") return ["mistake", "stuck"];
  if (listType === "book-mistake" || listType === "book-stuck") return ["book-mistake", "book-stuck"];
  return [listType];
}

function measureSortableSnapshots(listTypes: string[]) {
  const snapshots: Record<string, RowRectSnapshot[]> = {};
  const listBounds: Record<string, { top: number; bottom: number }> = {};

  for (const lt of listTypes) {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-sortable-list="${lt}"]`)
    ).sort((a, b) => Number(a.dataset.sortableIndex || 0) - Number(b.dataset.sortableIndex || 0));

    const rowRects = els.map((el, idx) => {
      const rect = el.getBoundingClientRect();
      return {
        index: Number(el.dataset.sortableIndex ?? idx),
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
        midY: rect.top + rect.height / 2,
      };
    });
    snapshots[lt] = rowRects;

    const sectionEl = document.querySelector<HTMLElement>(`[data-sortable-section="${lt}"]`);
    if (sectionEl) {
      const sRect = sectionEl.getBoundingClientRect();
      listBounds[lt] = { top: sRect.top, bottom: sRect.bottom };
    } else if (rowRects.length > 0) {
      listBounds[lt] = {
        top: rowRects[0].top - 16,
        bottom: rowRects[rowRects.length - 1].bottom + 16,
      };
    }
  }

  return { snapshots, listBounds };
}

export interface UseProgressDragReorderParams {
  juzPageData: JuzRowData[];
  setJuzPageData: (data: JuzRowData[]) => void;
  bookPageData: JuzRowData[];
  setBookPageData: (data: JuzRowData[]) => void;
  mistakeData: DetailRowData[];
  setMistakeData: (data: DetailRowData[]) => void;
  stuckData: DetailRowData[];
  setStuckData: (data: DetailRowData[]) => void;
  bookMistakeData: DetailRowData[];
  setBookMistakeData: (data: DetailRowData[]) => void;
  bookStuckData: DetailRowData[];
  setBookStuckData: (data: DetailRowData[]) => void;
  createBlankRow?: () => DetailRowData;
}

export function useProgressDragReorder({
  juzPageData,
  setJuzPageData,
  bookPageData,
  setBookPageData,
  mistakeData,
  setMistakeData,
  stuckData,
  setStuckData,
  bookMistakeData,
  setBookMistakeData,
  bookStuckData,
  setBookStuckData,
  createBlankRow = () => ({
    id: crypto.randomUUID(),
    juz: "",
    page: "",
    ayahs: [{ id: crypto.randomUUID(), value: "" }],
  }),
}: UseProgressDragReorderParams) {
  const activeDragRef = useRef<{ listType: string; index: number } | null>(null);
  const [draggedItem, setDraggedItem] = useState<DraggedItemState | null>(null);

  const pointerSessionRef = useRef<{
    sourceListType: string;
    sourceIndex: number;
    startX: number;
    startY: number;
    latestX: number;
    latestY: number;
    started: boolean;
    draggedHeight: number;
    targetListType: string;
    targetIndex: number;
    compatibleLists: string[];
    snapshots: Record<string, RowRectSnapshot[]>;
    listBounds: Record<string, { top: number; bottom: number }>;
    rafId: number | null;
  } | null>(null);

  const handleReorderRowsRef = useRef<typeof handleReorderRows>(() => {});

  const cleanupPointerSession = () => {
    const sess = pointerSessionRef.current;
    if (sess?.rafId !== null && sess?.rafId !== undefined) {
      cancelAnimationFrame(sess.rafId);
    }
    pointerSessionRef.current = null;
    if (typeof document !== "undefined") {
      document.body.style.userSelect = "";
      (document.body.style as any).webkitUserSelect = "";
      document.documentElement.style.userSelect = "";
      document.body.style.cursor = "";
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", onWindowPointerUp);
      window.removeEventListener("pointercancel", onWindowPointerUp);
    }
  };

  useEffect(() => {
    return () => {
      cleanupPointerSession();
    };
  }, []);

  const computeDragFrame = () => {
    const sess = pointerSessionRef.current;
    if (!sess) return;
    sess.rafId = null;

    const dx = sess.latestX - sess.startX;
    const dy = sess.latestY - sess.startY;
    if (!sess.started) {
      if (Math.hypot(dx, dy) < 4) return;
      sess.started = true;
      document.body.style.cursor = "grabbing";
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // Ignore
      }
    }

    const { sourceListType, sourceIndex, snapshots, listBounds, compatibleLists } = sess;
    const sourceRects = snapshots[sourceListType] || [];
    const sourceRect = sourceRects[sourceIndex];
    if (!sourceRect) return;

    // Resolve target section when dragging across compatible lists (e.g. mistake <-> stuck)
    let nextTargetList = sourceListType;
    if (compatibleLists.length > 1) {
      for (const lt of compatibleLists) {
        const b = listBounds[lt];
        if (b && sess.latestY >= b.top && sess.latestY <= b.bottom) {
          nextTargetList = lt;
          break;
        }
      }
    }

    // Compute smooth destination slot with ~28% early-trigger & hysteresis deadband
    let nextTargetIndex = sess.targetListType === nextTargetList ? sess.targetIndex : sourceIndex;
    const dragCenterY = sourceRect.midY + dy;

    if (nextTargetList === sourceListType) {
      let slot = sess.targetListType === sourceListType ? sess.targetIndex : sourceIndex;
      while (slot < sourceRects.length - 1) {
        const stepDist = sourceRects[slot + 1].midY - sourceRects[slot].midY;
        const advanceAt =
          slot >= sourceIndex
            ? sourceRects[slot].midY + stepDist * 0.28
            : sourceRects[slot + 1].midY - stepDist * 0.16;
        if (dragCenterY >= advanceAt) slot++;
        else break;
      }
      while (slot > 0) {
        const stepDist = sourceRects[slot].midY - sourceRects[slot - 1].midY;
        const retreatAt =
          slot <= sourceIndex
            ? sourceRects[slot].midY - stepDist * 0.28
            : sourceRects[slot - 1].midY + stepDist * 0.16;
        if (dragCenterY <= retreatAt) slot--;
        else break;
      }
      nextTargetIndex = slot;
    } else {
      const targetRects = snapshots[nextTargetList] || [];
      let insertIdx = 0;
      for (let i = 0; i < targetRects.length; i++) {
        if (sess.latestY > targetRects[i].midY) {
          insertIdx = i + 1;
        }
      }
      nextTargetIndex = Math.max(0, Math.min(targetRects.length, insertIdx));
    }

    sess.targetListType = nextTargetList;
    sess.targetIndex = nextTargetIndex;

    const clampedDx = Math.max(-18, Math.min(18, dx * 0.35));
    setDraggedItem({
      listType: sourceListType,
      index: sourceIndex,
      targetListType: nextTargetList,
      targetIndex: nextTargetIndex,
      deltaX: clampedDx,
      deltaY: dy,
      draggedHeight: sess.draggedHeight,
    });
  };

  function onWindowPointerMove(ev: PointerEvent) {
    const sess = pointerSessionRef.current;
    if (!sess) return;
    sess.latestX = ev.clientX;
    sess.latestY = ev.clientY;
    if (sess.rafId === null) {
      sess.rafId = requestAnimationFrame(computeDragFrame);
    }
  }

  function onWindowPointerUp(ev: PointerEvent) {
    const sess = pointerSessionRef.current;
    if (!sess) return;
    const { started, sourceListType, sourceIndex, targetListType, targetIndex } = sess;
    cleanupPointerSession();

    if (started && (targetListType !== sourceListType || targetIndex !== sourceIndex)) {
      const commitIdx =
        sourceListType === targetListType
          ? sourceIndex < targetIndex
            ? targetIndex + 1
            : targetIndex
          : targetIndex;
      handleReorderRowsRef.current(
        sourceListType,
        sourceIndex,
        targetListType,
        commitIdx,
        Boolean(ev.ctrlKey || ev.altKey)
      );
    } else {
      activeDragRef.current = null;
      (window as any).__spr_active_drag_item = null;
      setDraggedItem(null);
    }
  }

  const handleDragStart = (e: React.DragEvent | React.PointerEvent, listType: string, index: number) => {
    const payload = { listType, index };
    activeDragRef.current = payload;
    (window as any).__spr_active_drag_item = payload;

    // Pointer-based smooth animated drag (Mouse, Pen & Touch)
    if ("pointerId" in e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      cleanupPointerSession();

      const compatibleLists = getCompatibleSortableLists(listType);
      const { snapshots, listBounds } = measureSortableSnapshots(compatibleLists);
      const rects = snapshots[listType] || [];
      const rowRect = rects[index];
      const draggedHeight =
        rects.length > index + 1 && rowRect
          ? rects[index + 1].top - rowRect.top
          : index > 0 && rowRect
          ? rowRect.top - rects[index - 1].top
          : (rowRect?.height || 48) + 6;

      pointerSessionRef.current = {
        sourceListType: listType,
        sourceIndex: index,
        startX: e.clientX,
        startY: e.clientY,
        latestX: e.clientX,
        latestY: e.clientY,
        started: false,
        draggedHeight,
        targetListType: listType,
        targetIndex: index,
        compatibleLists,
        snapshots,
        listBounds,
        rafId: null,
      };

      if (typeof document !== "undefined") {
        document.body.style.userSelect = "none";
        (document.body.style as any).webkitUserSelect = "none";
        document.documentElement.style.userSelect = "none";
      }

      window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
      window.addEventListener("pointerup", onWindowPointerUp);
      window.addEventListener("pointercancel", onWindowPointerUp);
      return;
    }

    setDraggedItem(payload);
    if ("dataTransfer" in e && e.dataTransfer) {
      e.dataTransfer.effectAllowed = "copyMove";
      try {
        const json = JSON.stringify(payload);
        e.dataTransfer.setData("application/json", json);
        e.dataTransfer.setData("text/plain", json);
      } catch {
        // Ignore
      }
    }
  };

  const handleDragEnd = () => {
    setTimeout(() => {
      activeDragRef.current = null;
      (window as any).__spr_active_drag_item = null;
      setDraggedItem(null);
    }, 120);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.ctrlKey || e.altKey) {
      e.dataTransfer.dropEffect = "copy";
    } else {
      e.dataTransfer.dropEffect = "move";
    }
  };

  const handleReorderRows = (
    sourceListType: string,
    sourceIndex: number,
    targetListType: string,
    targetIndex?: number,
    isCopy: boolean = false
  ) => {
    if ((sourceListType === "juz" || sourceListType === "page") && sourceListType === targetListType) {
      let newJuz = [...juzPageData];
      if (isCopy) {
        const sourceItem = newJuz[sourceIndex];
        if (!sourceItem) return;
        const itemCopy = {
          ...sourceItem,
          id: crypto.randomUUID(),
          juzInputId: `juz-input-${crypto.randomUUID()}`,
          ranges: (sourceItem.ranges || []).map((r) => ({ ...r, id: crypto.randomUUID() })),
        };
        if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= newJuz.length) {
          newJuz.splice(targetIndex, 0, itemCopy);
        } else {
          newJuz.push(itemCopy);
        }
      } else {
        if (
          targetIndex !== undefined &&
          targetIndex >= 0 &&
          sourceIndex >= 0 &&
          sourceIndex < newJuz.length
        ) {
          const adjustedTarget = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
          if (adjustedTarget !== sourceIndex) {
            const [movedItem] = newJuz.splice(sourceIndex, 1);
            newJuz.splice(adjustedTarget, 0, movedItem);
          }
        }
      }
      setJuzPageData(newJuz);
      activeDragRef.current = null;
      (window as any).__spr_active_drag_item = null;
      setDraggedItem(null);
      return;
    }

    if (sourceListType === "book-page" && targetListType === "book-page") {
      let newBookPage = [...bookPageData];
      if (isCopy) {
        const sourceItem = newBookPage[sourceIndex];
        if (!sourceItem) return;
        const itemCopy = {
          ...sourceItem,
          id: crypto.randomUUID(),
          ranges: (sourceItem.ranges || []).map((r) => ({ ...r, id: crypto.randomUUID() })),
        };
        if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= newBookPage.length) {
          newBookPage.splice(targetIndex, 0, itemCopy);
        } else {
          newBookPage.push(itemCopy);
        }
      } else {
        if (
          targetIndex !== undefined &&
          targetIndex >= 0 &&
          sourceIndex >= 0 &&
          sourceIndex < newBookPage.length
        ) {
          const adjustedTarget = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
          if (adjustedTarget !== sourceIndex) {
            const [movedItem] = newBookPage.splice(sourceIndex, 1);
            newBookPage.splice(adjustedTarget, 0, movedItem);
          }
        }
      }
      setBookPageData(newBookPage);
      activeDragRef.current = null;
      (window as any).__spr_active_drag_item = null;
      setDraggedItem(null);
      return;
    }

    if (
      (sourceListType === "book-mistake" || sourceListType === "book-stuck") &&
      (targetListType === "book-mistake" || targetListType === "book-stuck")
    ) {
      let newMistake = [...bookMistakeData];
      let newStuck = [...bookStuckData];

      let sourceList = sourceListType === "book-mistake" ? newMistake : newStuck;
      let targetList = targetListType === "book-mistake" ? newMistake : newStuck;

      const isRowBlank = (r?: any) => {
        if (!r) return true;
        const hasPage = r.page !== undefined && r.page !== null && String(r.page).trim() !== "";
        const hasAyahs = (r.ayahs || []).some(
          (a: any) => a.value !== undefined && a.value !== null && String(a.value).trim() !== ""
        );
        return !hasPage && !hasAyahs;
      };

      if (isCopy) {
        const sourceItem = sourceList[sourceIndex];
        if (!sourceItem) return;

        const itemCopy = {
          ...sourceItem,
          id: crypto.randomUUID(),
          ayahs: (sourceItem.ayahs || []).map((a) => ({ ...a, id: crypto.randomUUID() })),
        };

        if (targetList.length === 1 && isRowBlank(targetList[0])) {
          targetList.splice(0, 1, itemCopy);
        } else if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= targetList.length) {
          targetList.splice(targetIndex, 0, itemCopy);
        } else {
          targetList.push(itemCopy);
        }
      } else {
        if (sourceListType === targetListType) {
          if (
            targetIndex !== undefined &&
            targetIndex >= 0 &&
            sourceIndex >= 0 &&
            sourceIndex < targetList.length
          ) {
            const adjustedTarget = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
            if (adjustedTarget !== sourceIndex) {
              const [movedItem] = targetList.splice(sourceIndex, 1);
              targetList.splice(adjustedTarget, 0, movedItem);
            }
          }
        } else {
          if (sourceIndex >= 0 && sourceIndex < sourceList.length) {
            const [movedItem] = sourceList.splice(sourceIndex, 1);
            if (targetList.length === 1 && isRowBlank(targetList[0])) {
              targetList.splice(0, 1, movedItem);
            } else if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= targetList.length) {
              targetList.splice(targetIndex, 0, movedItem);
            } else {
              targetList.push(movedItem);
            }
            if (sourceList.length === 0) {
              sourceList.push(createBlankRow());
            }
          }
        }
      }

      setBookMistakeData(newMistake);
      setBookStuckData(newStuck);
      activeDragRef.current = null;
      (window as any).__spr_active_drag_item = null;
      setDraggedItem(null);
      return;
    }

    let newMistake = [...mistakeData];
    let newStuck = [...stuckData];

    let sourceList = sourceListType === "mistake" ? newMistake : newStuck;
    let targetList = targetListType === "mistake" ? newMistake : newStuck;

    const isRowBlank = (r?: any) => {
      if (!r) return true;
      const hasPage = r.page !== undefined && r.page !== null && String(r.page).trim() !== "";
      const hasAyahs = (r.ayahs || []).some(
        (a: any) => a.value !== undefined && a.value !== null && String(a.value).trim() !== ""
      );
      return !hasPage && !hasAyahs;
    };

    if (isCopy) {
      const sourceItem = sourceList[sourceIndex];
      if (!sourceItem) return;

      const itemCopy = {
        ...sourceItem,
        id: crypto.randomUUID(),
        ayahs: (sourceItem.ayahs || []).map((a) => ({ ...a, id: crypto.randomUUID() })),
      };

      if (targetList.length === 1 && isRowBlank(targetList[0])) {
        targetList.splice(0, 1, itemCopy);
      } else if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= targetList.length) {
        targetList.splice(targetIndex, 0, itemCopy);
      } else {
        targetList.push(itemCopy);
      }
    } else {
      if (sourceListType === targetListType) {
        if (
          targetIndex !== undefined &&
          targetIndex >= 0 &&
          sourceIndex >= 0 &&
          sourceIndex < targetList.length
        ) {
          const adjustedTarget = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
          if (adjustedTarget !== sourceIndex) {
            const [movedItem] = targetList.splice(sourceIndex, 1);
            targetList.splice(adjustedTarget, 0, movedItem);
          }
        }
      } else {
        if (sourceIndex >= 0 && sourceIndex < sourceList.length) {
          const [movedItem] = sourceList.splice(sourceIndex, 1);
          if (targetList.length === 1 && isRowBlank(targetList[0])) {
            targetList.splice(0, 1, movedItem);
          } else if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= targetList.length) {
            targetList.splice(targetIndex, 0, movedItem);
          } else {
            targetList.push(movedItem);
          }
          if (sourceList.length === 0) {
            sourceList.push(createBlankRow());
          }
        }
      }
    }

    setMistakeData(newMistake);
    setStuckData(newStuck);
    activeDragRef.current = null;
    (window as any).__spr_active_drag_item = null;
    setDraggedItem(null);
  };

  handleReorderRowsRef.current = handleReorderRows;

  const handleDrop = (e: React.DragEvent, targetListType: string, targetIndex?: number) => {
    e.preventDefault();

    let sourceListType =
      activeDragRef.current?.listType ||
      (window as any).__spr_active_drag_item?.listType ||
      draggedItem?.listType;
    let sourceIndex =
      activeDragRef.current?.index ??
      (window as any).__spr_active_drag_item?.index ??
      draggedItem?.index;

    if (sourceListType === undefined || sourceIndex === undefined) {
      try {
        const raw = e.dataTransfer.getData("application/json") || e.dataTransfer.getData("text/plain");
        if (raw) {
          const parsed = JSON.parse(raw);
          sourceListType = parsed.listType;
          sourceIndex = parsed.index;
        }
      } catch {
        // Ignore
      }
    }

    if (sourceListType === undefined || sourceIndex === undefined) return;

    const isCopy = e.ctrlKey || e.altKey;
    handleReorderRows(sourceListType, sourceIndex, targetListType, targetIndex, isCopy);
  };

  return {
    draggedItem,
    handleDragStart,
    handleDragEnd,
    handleDragOver,
    handleDrop,
    handleReorderRows,
  };
}

export default useProgressDragReorder;
