import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Modal from "./Modal";
import CustomButton from "./CustomButton";
import IconButton from "./IconButton";
import {
  CheckIcon,
  CropIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FlipHorizontalIcon,
  ImageIcon,
  RotateLeftIcon,
  RotateRightIcon,
  SessionsIcon,
  ZoomInIcon,
  ZoomOutIcon,
  ZoomResetIcon,
} from "./Icons";

export type MediaCropAspect = "square" | "landscape" | "portrait" | "free";

export interface MediaCropSaveResult {
  file: File;
  url: string;
  name: string;
  size: string;
}

export interface MediaViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  src: string;
  fileName?: string;
  fileSize?: string;
  title?: string;
  enableCrop?: boolean;
  defaultAspect?: MediaCropAspect;
  onSave?: (result: MediaCropSaveResult) => void;
}

const ASPECT_PRESETS: Array<{ id: MediaCropAspect; label: string; ratio: number | null }> = [
  { id: "square", label: "1:1 Square", ratio: 1 },
  { id: "landscape", label: "16:9 Wide", ratio: 16 / 9 },
  { id: "portrait", label: "3:4 Portrait", ratio: 3 / 4 },
  { id: "free", label: "Original", ratio: null },
];

function formatBytes(bytes: number): string {
  if (!bytes || isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function detectIsImage(src: string, fileName?: string): boolean {
  if (!src) return false;
  if (src.startsWith("data:image/")) return true;
  const cleanName = (fileName || src).split("?")[0].toLowerCase();
  return /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i.test(cleanName);
}

function resolveThemeCanvasTokens(el: HTMLElement | null) {
  const target = el || (typeof document !== "undefined" ? document.documentElement : null);
  const styles = target && typeof window !== "undefined" ? window.getComputedStyle(target) : null;
  const read = (prop: string, fallbackVar?: string) => {
    const val = styles?.getPropertyValue(prop)?.trim();
    if (val) return val;
    return fallbackVar ? styles?.getPropertyValue(fallbackVar)?.trim() || "" : "";
  };
  return {
    bgApp: read("--bg-app") || "Canvas",
    bgSurface: read("--bg-surface", "--bg-app") || "Canvas",
    bgElevated: read("--bg-elevated", "--bg-surface") || "ButtonFace",
    textPrimary: read("--text-primary") || "CanvasText",
    accentMain: read("--accent-main", "--text-primary") || "Highlight",
  };
}

/**
 * Enterprise Reusable Media Viewer & Image Cropper Modal
 * Supports interactive canvas pan/zoom/rotate/flip/aspect crop for images and
 * embedded viewing for PDFs & documents. Zero hardcoded colors or inline SVGs.
 */
export const MediaViewerModal: React.FC<MediaViewerModalProps> = ({
  isOpen,
  onClose,
  src,
  fileName = "media-file",
  fileSize = "",
  title = "Media Viewer",
  enableCrop = true,
  defaultAspect = "square",
  onSave,
}) => {
  const isImage = useMemo(() => detectIsImage(src, fileName), [src, fileName]);
  const canEditImage = isImage && enableCrop && typeof onSave === "function";

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ dragging: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 560, h: 360 });
  const [imgLoaded, setImgLoaded] = useState<boolean>(false);
  const [imgLoadError, setImgLoadError] = useState<boolean>(false);
  const [aspect, setAspect] = useState<MediaCropAspect>(defaultAspect);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [themeRevision, setThemeRevision] = useState<number>(0);

  // Re-render canvas cleanly if appearance theme or mode changes while open
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const observer = new MutationObserver(() => setThemeRevision((v) => v + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-mode", "class"],
    });
    return () => observer.disconnect();
  }, [isOpen]);

  const resetTransforms = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setFlipH(false);
    setPan({ x: 0, y: 0 });
    setAspect(defaultAspect);
  }, [defaultAspect]);

  // Load image into HTMLImageElement cleanly whenever src or modal opens
  useEffect(() => {
    if (!isOpen || !src || !isImage) {
      setImgLoaded(false);
      return;
    }
    setImgLoadError(false);
    setImgLoaded(false);
    resetTransforms();

    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      imageRef.current = img;
      setImgLoaded(true);
    };
    img.onerror = () => {
      imageRef.current = null;
      setImgLoadError(true);
    };
    img.src = src;
  }, [isOpen, src, isImage, resetTransforms]);

  // Observe canvas container dimensions responsively
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isOpen) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen]);

  // Compute centered crop box metrics inside viewport
  const cropMetrics = useMemo(() => {
    const pad = 28;
    const availW = Math.max(120, viewport.w - pad * 2);
    const availH = Math.max(120, viewport.h - pad * 2);

    const img = imageRef.current;
    const naturalW = img?.naturalWidth || 800;
    const naturalH = img?.naturalHeight || 800;
    const isQuarterTurn = Math.abs(rotation) % 180 === 90;
    const rotW = isQuarterTurn ? naturalH : naturalW;
    const rotH = isQuarterTurn ? naturalW : naturalH;

    const preset = ASPECT_PRESETS.find((p) => p.id === aspect);
    const targetRatio = preset?.ratio || rotW / rotH || 1;

    let cropW = availW;
    let cropH = cropW / targetRatio;
    if (cropH > availH) {
      cropH = availH;
      cropW = cropH * targetRatio;
    }

    const baseScale =
      aspect === "free"
        ? Math.min(cropW / rotW, cropH / rotH)
        : Math.max(cropW / rotW, cropH / rotH);

    return {
      cropW,
      cropH,
      cropX: (viewport.w - cropW) / 2,
      cropY: (viewport.h - cropH) / 2,
      naturalW,
      naturalH,
      baseScale: isFinite(baseScale) && baseScale > 0 ? baseScale : 1,
    };
  }, [viewport, aspect, rotation, imgLoaded]);

  // Draw live preview frame onto interactive canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !imgLoaded || !isOpen) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(viewport.w * dpr);
    canvas.height = Math.round(viewport.h * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, viewport.w, viewport.h);

    const cx = viewport.w / 2;
    const cy = viewport.h / 2;
    const effScale = cropMetrics.baseScale * zoom;

    // 1. Theme-token checkerboard background inside crop box for transparent logos
    const { cropX, cropY, cropW, cropH, naturalW, naturalH } = cropMetrics;
    const palette = resolveThemeCanvasTokens(containerRef.current);

    ctx.fillStyle = palette.bgApp;
    ctx.fillRect(0, 0, viewport.w, viewport.h);

    const tile = 12;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cropX, cropY, cropW, cropH);
    ctx.clip();
    for (let y = Math.floor(cropY); y < cropY + cropH; y += tile) {
      for (let x = Math.floor(cropX); x < cropX + cropW; x += tile) {
        const even = ((Math.floor((x - cropX) / tile) + Math.floor((y - cropY) / tile)) & 1) === 0;
        ctx.fillStyle = even ? palette.bgSurface : palette.bgElevated;
        ctx.fillRect(x, y, tile, tile);
      }
    }
    ctx.restore();

    // 2. Render transformed image
    ctx.save();
    ctx.translate(cx + pan.x, cy + pan.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, 1);
    ctx.scale(effScale, effScale);
    ctx.drawImage(img, -naturalW / 2, -naturalH / 2, naturalW, naturalH);
    ctx.restore();

    // 3. Theme-tinted outer mask when crop editing is enabled
    if (canEditImage) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = palette.bgApp;
      ctx.beginPath();
      ctx.rect(0, 0, viewport.w, viewport.h);
      ctx.rect(cropX, cropY, cropW, cropH);
      ctx.fill("evenodd");

      // Rule-of-thirds guides
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = palette.textPrimary;
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i += 1) {
        const vx = cropX + (cropW * i) / 3;
        const hy = cropY + (cropH * i) / 3;
        ctx.beginPath();
        ctx.moveTo(vx, cropY);
        ctx.lineTo(vx, cropY + cropH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cropX, hy);
        ctx.lineTo(cropX + cropW, hy);
        ctx.stroke();
      }

      // Crisp crop frame border in active theme accent
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = palette.accentMain;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cropX, cropY, cropW, cropH);
      ctx.restore();
    }

    ctx.restore();
  }, [viewport, imgLoaded, isOpen, cropMetrics, pan, zoom, rotation, flipH, canEditImage, themeRevision]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgLoaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setPan({
      x: dragStateRef.current.origPanX + dx,
      y: dragStateRef.current.origPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragStateRef.current.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!imgLoaded) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((z) => Math.min(4, Math.max(0.4, Number((z + delta).toFixed(2)))));
  };

  const handleApplyCrop = async () => {
    const img = imageRef.current;
    if (!img || !onSave) return;
    setIsExporting(true);
    try {
      const { cropW, cropH, naturalW, naturalH, baseScale } = cropMetrics;
      const exportScale = Math.max(1.5, 960 / Math.max(cropW, cropH));
      const outW = Math.max(64, Math.round(cropW * exportScale));
      const outH = Math.max(64, Math.round(cropH * exportScale));

      const outCanvas = document.createElement("canvas");
      outCanvas.width = outW;
      outCanvas.height = outH;
      const ctx = outCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, outW, outH);

      const effScale = baseScale * zoom;
      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.scale(exportScale, exportScale);
      ctx.translate(pan.x, pan.y);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, 1);
      ctx.scale(effScale, effScale);
      ctx.drawImage(img, -naturalW / 2, -naturalH / 2, naturalW, naturalH);
      ctx.restore();

      const dataUrl = outCanvas.toDataURL("image/png");
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, "image/png")
      );
      const baseName = (fileName || "media").replace(/\.[^.]+$/, "");
      const outName = `${baseName}-cropped.png`;
      const outFile = blob
        ? new File([blob], outName, { type: "image/png" })
        : new File([], outName, { type: "image/png" });

      onSave({
        file: outFile,
        url: dataUrl,
        name: outName,
        size: formatBytes(blob?.size || Math.round(dataUrl.length * 0.75)),
      });
      onClose();
    } catch (err) {
      console.error("[MediaViewerModal] Export crop failed:", err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = () => {
    if (!src) return;
    const link = document.createElement("a");
    link.href = src;
    link.download = fileName || "download";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={[fileName, fileSize].filter(Boolean).join(" • ")}
      icon={isImage ? ImageIcon : SessionsIcon}
      size="2xl"
      padding="md"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2">
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={DownloadIcon}
              onClick={handleDownload}
            >
              Download
            </CustomButton>
            {src && (
              <a
                href={src}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-bg-app hover:theme-bg-elevated text-xs font-semibold theme-text-secondary hover:theme-text-primary transition border-0"
              >
                <ExternalLinkIcon className="w-3.5 h-3.5" />
                <span>Open</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            <CustomButton type="button" variant="sub" size="sm" onClick={onClose}>
              {canEditImage ? "Cancel" : "Close"}
            </CustomButton>
            {canEditImage && (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={CheckIcon}
                loading={isExporting}
                disabled={!imgLoaded}
                onClick={handleApplyCrop}
              >
                Apply & Save
              </CustomButton>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4 @container">
        {isImage ? (
          <>
            {/* Interactive Canvas Viewport */}
            <div
              ref={containerRef}
              onWheel={handleWheel}
              className="relative w-full h-[320px] @[560px]:h-[380px] rounded-2xl overflow-hidden theme-bg-app select-none touch-none border-0"
            >
              {imgLoadError ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs theme-text-secondary">
                  <ImageIcon className="w-8 h-8 opacity-50" />
                  <span>Unable to render image preview inside canvas.</span>
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-full cursor-grab active:cursor-grabbing block"
                />
              )}
            </div>

            {/* Editor Controls Bar */}
            <div className="p-3.5 rounded-2xl theme-bg-app space-y-3 border-0">
              {/* Zoom Slider & Transform Actions */}
              <div className="flex flex-col @[560px]:flex-row @[560px]:items-center @[560px]:justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <IconButton
                    icon={ZoomOutIcon}
                    size="xs"
                    variant="surface"
                    title="Zoom Out"
                    ariaLabel="Zoom Out"
                    onClick={() =>
                      setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))
                    }
                  />
                  <input
                    type="range"
                    min="0.4"
                    max="4"
                    step="0.05"
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    className="flex-1 accent-[var(--accent-main)] cursor-pointer h-1.5"
                    aria-label="Zoom level"
                  />
                  <IconButton
                    icon={ZoomInIcon}
                    size="xs"
                    variant="surface"
                    title="Zoom In"
                    ariaLabel="Zoom In"
                    onClick={() =>
                      setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))
                    }
                  />
                  <span className="text-[11px] font-mono font-bold theme-text-secondary w-11 text-right shrink-0">
                    {Math.round(zoom * 100)}%
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <IconButton
                    icon={RotateLeftIcon}
                    size="xs"
                    variant="surface"
                    title="Rotate 90° Left"
                    ariaLabel="Rotate Left"
                    onClick={() => setRotation((r) => (r - 90) % 360)}
                  />
                  <IconButton
                    icon={RotateRightIcon}
                    size="xs"
                    variant="surface"
                    title="Rotate 90° Right"
                    ariaLabel="Rotate Right"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                  />
                  <IconButton
                    icon={FlipHorizontalIcon}
                    size="xs"
                    variant={flipH ? "accent" : "surface"}
                    title="Flip Horizontal"
                    ariaLabel="Flip Horizontal"
                    onClick={() => setFlipH((f) => !f)}
                  />
                  <IconButton
                    icon={ZoomResetIcon}
                    size="xs"
                    variant="surface"
                    title="Reset View"
                    ariaLabel="Reset View"
                    onClick={resetTransforms}
                  />
                </div>
              </div>

              {/* Aspect Ratio Presets (Shown when Crop Saving is enabled) */}
              {canEditImage && (
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold theme-text-secondary">
                    <CropIcon className="w-3.5 h-3.5 theme-accent" />
                    <span>Crop Frame:</span>
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {ASPECT_PRESETS.map((preset) => {
                      const active = aspect === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setAspect(preset.id);
                            setPan({ x: 0, y: 0 });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer border-0 ${
                            active
                              ? "bg-[var(--accent-main)]/15 theme-accent"
                              : "theme-bg-surface theme-text-secondary hover:theme-text-primary"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Embedded Document Preview for PDFs / Non-Images */
          <div className="w-full h-[380px] rounded-2xl overflow-hidden theme-bg-app border-0 flex items-center justify-center">
            {src ? (
              <iframe
                src={src}
                title={fileName || "Document Preview"}
                className="w-full h-full border-0"
              />
            ) : (
              <span className="text-xs theme-text-secondary">Preview unavailable</span>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default MediaViewerModal;
