import React, { useState, useEffect, useCallback, useMemo } from "react";
import { MailIcon, ExternalLinkIcon } from "@/components/ui/Icons";
import CustomButton from "@/components/ui/CustomButton";
import { useToast } from "@/context/ToastContext";
import { useRightSidebar, useDrawerRegistration } from "@/context/RightSidebarContext";
import { EmailTemplateRightSidebarPreview } from "./EmailTemplateRightSidebarPreview";
import type { InstitutionSettingsSectionItem } from "./types";

export interface EmailTemplateItem {
  id: string;
  title: string;
  template_path: string;
  category: string;
  description: string;
  default_subject: string;
  sample_context?: Record<string, string>;
}

export const emailTemplatesSectionConfig: InstitutionSettingsSectionItem = {
  id: "email-templates",
  group: "System & Runtime",
  title: "Email Templates",
  description: "View platform authentication and security email templates",
  icon: MailIcon,
  superAdminOnly: true,
};

const DEFAULT_CATALOG: EmailTemplateItem[] = [
  {
    id: "password_reset",
    title: "Password Reset Request",
    template_path: "emails/password_reset.html",
    category: "Authentication",
    description:
      "Sent when a user requests password recovery instructions.",
    default_subject: "Reset Your Password - TaleemOS",
    sample_context: {
      user_name: "Atiqur Rahman",
      reset_url: "http://localhost:5173/reset-password/sample-token",
      institution_name: "TaleemOS",
    },
  },
  {
    id: "email_verification",
    title: "Account Email Verification",
    template_path: "emails/email_verification.html",
    category: "Verification",
    description:
      "Sent to newly registered accounts to confirm their email address.",
    default_subject: "Verify Your Email Address - TaleemOS",
    sample_context: {
      user_name: "Atiqur Rahman",
      verification_url: "http://localhost:5173/verify-email/sample-token",
      institution_name: "TaleemOS",
    },
  },
  {
    id: "password_changed_notification",
    title: "Password Changed Alert",
    template_path: "emails/password_changed_notification.html",
    category: "Security",
    description:
      "Sent automatically whenever an account password is changed.",
    default_subject: "Security Alert: Your TaleemOS Password Was Changed",
    sample_context: {
      user_name: "Atiqur Rahman",
      change_time: "October 27, 2026 at 02:30 AM (UTC+06:00)",
      ip_address: "127.0.0.1",
      device_info: "Google Chrome on Windows 11",
      security_url: "http://localhost:5173/forgot-password",
    },
  },
];

/**
 * EmailTemplatesPreviewPanel
 * Minimalist Super Admin catalog showing strictly the system email templates
 * with a clean right-sidebar preview drawer.
 */
export const EmailTemplatesPreviewPanel: React.FC = () => {
  const { showToast } = useToast();
  const { openDrawer } = useRightSidebar();

  const [catalog, setCatalog] = useState<EmailTemplateItem[]>(DEFAULT_CATALOG);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [renderedHtml, setRenderedHtml] = useState<string>("");
  const [loadingRender, setLoadingRender] = useState<boolean>(false);

  const activeTemplate = useMemo(
    () => catalog.find((t) => t.id === selectedTemplateId) || catalog[0],
    [catalog, selectedTemplateId]
  );

  const fetchCatalog = useCallback(async () => {
    try {
      const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
      const res = await fetch("/api/v1/system/email-templates/", {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
          "Content-Type": "application/json",
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.templates) && data.templates.length > 0) {
          setCatalog(data.templates);
        }
      }
    } catch {
      // Fallback catalog remains active
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const renderTemplateById = useCallback(
    async (tpl: EmailTemplateItem): Promise<string> => {
      setLoadingRender(true);
      try {
        const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
        const res = await fetch("/api/v1/system/email-templates/render/", {
          method: "POST",
          headers: {
            Authorization: token ? `Bearer ${token}` : "",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            template_id: tpl.id,
            context: tpl.sample_context || {},
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const html = data.html || "";
          setRenderedHtml(html);
          return html;
        }
        showToast("Failed to render email template", "error");
        return "";
      } catch {
        showToast("Backend connection failed while loading template", "warning");
        return "";
      } finally {
        setLoadingRender(false);
      }
    },
    [showToast]
  );

  const handleOpenInNewTab = useCallback(
    async (tpl?: EmailTemplateItem) => {
      const target = tpl || activeTemplate;
      if (!target) return;
      const html =
        target.id === selectedTemplateId && renderedHtml
          ? renderedHtml
          : await renderTemplateById(target);
      if (!html) return;
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    },
    [activeTemplate, renderTemplateById, renderedHtml, selectedTemplateId]
  );

  const handleOpenPreview = useCallback(
    (tpl: EmailTemplateItem) => {
      setSelectedTemplateId(tpl.id);
      setRenderedHtml("");
      void renderTemplateById(tpl);
      openDrawer("email-template-preview", { id: tpl.id });
    },
    [openDrawer, renderTemplateById]
  );

  useDrawerRegistration(
    "email-template-preview",
    () => ({
      title: activeTemplate?.title || "Email Template",
      category: "Email Templates",
      size: "lg",
      content: (
        <EmailTemplateRightSidebarPreview
          key={`drawer-email-preview-${activeTemplate?.id || "default"}`}
          renderedHtml={renderedHtml}
          loadingRender={loadingRender}
          onOpenInNewTab={() => void handleOpenInNewTab(activeTemplate)}
        />
      ),
    }),
    [activeTemplate, renderedHtml, loadingRender, handleOpenInNewTab]
  );

  return (
    <div className="@container space-y-4 animate-fade-in text-start">
      <div className="grid grid-cols-1 @[580px]:grid-cols-2 @[980px]:grid-cols-3 gap-4">
        {catalog.map((tpl) => (
          <article
            key={tpl.id}
            onClick={() => handleOpenPreview(tpl)}
            className="p-5 rounded-3xl theme-bg-surface border-0 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0">
                  <MailIcon className="w-5 h-5" />
                </div>
                <CustomButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  icon={ExternalLinkIcon}
                  onClick={(e: React.MouseEvent) => {
                    e.stopPropagation();
                    void handleOpenInNewTab(tpl);
                  }}
                  title="Open in New Tab"
                >
                  New Tab
                </CustomButton>
              </div>

              <div className="min-w-0">
                <h3 className="text-sm font-bold theme-text-primary truncate">
                  {tpl.title}
                </h3>
                <p className="text-xs theme-text-secondary leading-relaxed mt-1 line-clamp-2">
                  {tpl.description}
                </p>
              </div>
            </div>

            <div className="text-[11px] font-mono theme-text-secondary truncate opacity-75">
              {tpl.default_subject}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

export default EmailTemplatesPreviewPanel;
