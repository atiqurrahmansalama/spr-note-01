import React, { useMemo, useState } from "react";
import type { DraggedItemState } from "./useProgressDragReorder";

export interface UseRowDragDropProps {
  listType: string;
  index: number;
  draggedItem?: DraggedItemState | null;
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

export function useRowDragDrop({
  listType,
  index,
  draggedItem,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onReorderRows,
}: UseRowDragDropProps) {
  const [dropPosition, setDropPosition] = useState<"before" | "after" | null>(null);
  const isDragging = Boolean(
    draggedItem && draggedItem.listType === listType && draggedItem.index === index
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onDragOver) onDragOver(e);
    if (isDragging) {
      setDropPosition(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const offset = e.clientY - rect.top;
    setDropPosition(offset < rect.height / 2 ? "before" : "after");
  };

  const handleDragLeave = () => {
    setDropPosition(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const targetIdx = dropPosition === "after" ? index + 1 : index;
    setDropPosition(null);

    let sourceListType =
      draggedItem?.listType ||
      (typeof window !== "undefined" ? (window as any).__spr_active_drag_item?.listType : undefined);
    let sourceIndex =
      draggedItem?.index ??
      (typeof window !== "undefined" ? (window as any).__spr_active_drag_item?.index : undefined);

    const isCopy = e.ctrlKey || e.altKey;

    if (onReorderRows && sourceListType !== undefined && sourceIndex !== undefined) {
      onReorderRows(sourceListType, sourceIndex, listType, targetIdx, isCopy);
    } else if (onDrop) {
      onDrop(e, listType, targetIdx);
    }
  };

  const handlePointerDownInternal = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window !== "undefined") {
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // Ignore selection clear failures
      }
    }
    if (onDragStart) onDragStart(e, listType, index);
  };

  const handleDragStartInternal = (e: React.DragEvent) => {
    if (onDragStart) onDragStart(e, listType, index);
  };

  const handleDragEndInternal = () => {
    setDropPosition(null);
    if (onDragEnd) onDragEnd();
  };

  // Compute live GPU transform & transition for smooth animated row shifting while sorting
  const rowStyle = useMemo<React.CSSProperties | undefined>(() => {
    const isPointerSortActive = Boolean(draggedItem && draggedItem.draggedHeight !== undefined);
    if (!isPointerSortActive || !draggedItem) return undefined;

    if (isDragging) {
      return {
        transform: `translate3d(${draggedItem.deltaX ?? 0}px, ${draggedItem.deltaY ?? 0}px, 0) scale(1.012)`,
        zIndex: 40,
        position: "relative",
        transition: "box-shadow 180ms ease",
        pointerEvents: "none",
      };
    }

    const sList = draggedItem.listType;
    const sIdx = draggedItem.index;
    const tList = draggedItem.targetListType ?? sList;
    const tIdx = draggedItem.targetIndex ?? sIdx;
    const h = draggedItem.draggedHeight || 0;

    let shiftY = 0;
    if (sList === tList && listType === sList) {
      if (sIdx < tIdx && index > sIdx && index <= tIdx) {
        shiftY = -h;
      } else if (sIdx > tIdx && index >= tIdx && index < sIdx) {
        shiftY = h;
      }
    } else if (sList !== tList) {
      if (listType === sList && index > sIdx) {
        shiftY = -h;
      } else if (listType === tList && index >= tIdx) {
        shiftY = h;
      }
    }

    return {
      transform: `translate3d(0, ${shiftY}px, 0)`,
      transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
      zIndex: shiftY !== 0 ? 10 : undefined,
      position: "relative",
    };
  }, [draggedItem, isDragging, listType, index]);

  return {
    dropPosition,
    isDragging,
    rowContainerProps: {
      "data-row-index": index,
      "data-list-type": listType,
      "data-sortable-list": listType,
      "data-sortable-index": index,
      style: rowStyle,
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
    },
    dragHandleProps: {
      draggable: false,
      onPointerDown: handlePointerDownInternal,
      onDragStart: handleDragStartInternal,
      onDragEnd: handleDragEndInternal,
    },
  };
}
