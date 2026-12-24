import React, { useEffect, useRef, useState } from "react";
import { ExternalLinkIcon, SpinnerIcon } from "@/components/ui/Icons";
import CustomButton from "@/components/ui/CustomButton";
import { DrawerContainer } from "@/components/layout";

export interface EmailTemplateRightSidebarPreviewProps {
  renderedHtml: string;
  loadingRender: boolean;
  onOpenInNewTab: () => void;
}

/**
 * Clean Email Template Preview Drawer
 * Renders the HTML template directly inside the drawer with auto-height sizing
 * (zero wrapper box, zero nested inner scrollbar).
 */
export const EmailTemplateRightSidebarPreview: React.FC<
  EmailTemplateRightSidebarPreviewProps
> = ({ renderedHtml, loadingRender, onOpenInNewTab }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [frameHeight, setFrameHeight] = useState<number>(640);

  const syncIframeHeight = () => {
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;
      const bodyHeight = doc.body?.scrollHeight || 0;
      const htmlHeight = doc.documentElement?.scrollHeight || 0;
      const measured = Math.max(bodyHeight, htmlHeight);
      if (measured > 0) {
        setFrameHeight(measured + 16);
      }
    } catch {
      // ignore cross-origin access
    }
  };

  useEffect(() => {
    if (!renderedHtml) return;
    const t1 = window.setTimeout(syncIframeHeight, 120);
    const t2 = window.setTimeout(syncIframeHeight, 450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [renderedHtml]);

  return (
    <DrawerContainer padding="none">
      <div className="space-y-3 pt-1 @container">
        <div className="flex items-center justify-end">
          <CustomButton
            type="button"
            variant="sub"
            size="xs"
            icon={ExternalLinkIcon}
            onClick={onOpenInNewTab}
            disabled={!renderedHtml}
          >
            New Tab
          </CustomButton>
        </div>

        <div className="relative w-full">
          {loadingRender && (
            <div className="py-16 flex items-center justify-center animate-fade-in">
              <div className="flex items-center gap-2 px-4 py-2 rounded-2xl theme-bg-surface theme-text-primary text-xs font-semibold shadow-sm">
                <SpinnerIcon className="w-4 h-4 animate-spin theme-accent" />
                <span>Loading template...</span>
              </div>
            </div>
          )}

          <iframe
            ref={iframeRef}
            srcDoc={renderedHtml}
            title="Email Template Preview"
            scrolling="no"
            onLoad={syncIframeHeight}
            style={{ height: `${frameHeight}px`, overflow: "hidden" }}
            className={`w-full border-0 bg-transparent block ${loadingRender ? "opacity-0" : "opacity-100"} transition-opacity`}
            sandbox="allow-same-origin allow-popups"
          />
        </div>
      </div>
    </DrawerContainer>
  );
};

export default EmailTemplateRightSidebarPreview;
