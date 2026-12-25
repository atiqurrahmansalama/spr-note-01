import React from "react";
import { createPortal } from "react-dom";

export type PageContainerMaxWidth = "full" | "wide" | "medium" | "7xl" | "6xl" | "5xl" | "4xl" | "3xl";

export const PAGE_CONTAINER_MAX_WIDTH_CLASS = "max-w-[1600px]";
export const PAGE_CONTAINER_MEDIUM_WIDTH_CLASS = "max-w-3xl";

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  header?: React.ReactNode;
  maxWidth?: PageContainerMaxWidth;
  size?: "full" | "wide" | "medium";
  isEmbedded?: boolean;
  isFullscreen?: boolean;
  animate?: boolean;
  className?: string;
}

/**
 * Enterprise Reusable Page & Sidebar Content Container
 * Provides a standardized responsive layout, uniform padding, max-width constraints,
 * fullscreen viewport expansion (with sidebar/header auto-concealment),
 * and theme tokens across all views and sub-views.
 */
export default function PageContainer({
  children,
  header,
  maxWidth = "wide",
  size,
  isEmbedded = false,
  isFullscreen = false,
  animate = true,
  className = "",
  ...rest
}: PageContainerProps) {
  const maxWidthClass: Record<PageContainerMaxWidth, string> = {
    full: "max-w-full",
    wide: PAGE_CONTAINER_MAX_WIDTH_CLASS,
    medium: PAGE_CONTAINER_MEDIUM_WIDTH_CLASS,
    "7xl": PAGE_CONTAINER_MAX_WIDTH_CLASS,
    "6xl": "max-w-6xl",
    "5xl": "max-w-5xl",
    "4xl": "max-w-4xl",
    "3xl": "max-w-3xl",
  };

  const resolvedMaxWidthKey: PageContainerMaxWidth = size || maxWidth;
  const selectedMaxWidth = maxWidthClass[resolvedMaxWidthKey] || PAGE_CONTAINER_MAX_WIDTH_CLASS;

  // Keep a single unified React element tree for non-embedded pages so toggling
  // fullscreen ("Take Attendance" / "Full Screen View") transitions purely via CSS
  // without unmounting and remounting heavy matrices.
  if (!isEmbedded) {
    return (
      <div
        className={
          isFullscreen
            ? `fixed inset-0 z-[9999] theme-bg-app px-2 py-2.5 sm:p-4 md:p-5 flex flex-col justify-between overflow-hidden shadow-2xl w-screen h-screen min-w-0 @container ${className}`
            : `w-full ${selectedMaxWidth} mx-auto px-2 py-2.5 sm:p-4 md:p-6 space-y-3.5 sm:space-y-5 md:space-y-6 font-sans text-left theme-text-primary min-w-0 @container ${
                animate ? "animate-fade-in" : ""
              } ${className}`
        }
        {...rest}
      >
        {header && <div className="w-full shrink-0">{header}</div>}
        {children}
      </div>
    );
  }

  // Embedded inside tabs/sub-views: portal only when explicitly entering fullscreen
  if (isFullscreen) {
    const fullscreenContent = (
      <div
        className={`fixed inset-0 z-[9999] theme-bg-app p-3 sm:p-4 md:p-5 flex flex-col justify-between overflow-hidden shadow-2xl w-screen h-screen min-w-0 ${className}`}
        {...rest}
      >
        {header && <div className="w-full shrink-0">{header}</div>}
        {children}
      </div>
    );

    return typeof document !== "undefined"
      ? createPortal(fullscreenContent, document.body)
      : fullscreenContent;
  }

  // When embedded inside tabs/sub-views, avoid duplicate outer margins & paddings
  // (still honor explicit medium size when a focused form tab requests it)
  return (
    <div
      className={`w-full ${
        resolvedMaxWidthKey === "medium" ? `${PAGE_CONTAINER_MEDIUM_WIDTH_CLASS} mx-auto` : ""
      } space-y-4 sm:space-y-6 font-sans text-left theme-text-primary min-w-0 @container ${
        animate ? "animate-fade-in" : ""
      } ${className}`}
      {...rest}
    >
      {header && <div className="w-full shrink-0">{header}</div>}
      {children}
    </div>
  );
}
