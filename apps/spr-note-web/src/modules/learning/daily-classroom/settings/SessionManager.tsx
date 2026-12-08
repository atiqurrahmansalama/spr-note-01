import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  SessionsIcon,
  BookOpenIcon,
  PlusIcon,
  RefreshIcon,
  EditIcon,
  TrashIcon,
  EyeIcon,
  BuildingOfficeIcon,
} from "@/components/ui/Icons";
import DataTable, { type Column } from "@/components/ui/DataTable";
import ActionMenu from "@/components/ui/ActionMenu";
import CustomButton from "@/components/ui/CustomButton";
import IconButton from "@/components/ui/IconButton";
import { ConfirmModal } from "@/components/ui/Modal";
import {
  StudySessionDrawerForm,
  StudySessionDetailDrawer,
} from "./StudySessionDrawerForm";
import { useClassroomSettingsTranslation } from "./locales";
import { useTenant } from "@/context/TenantContext";
import { useToast } from "@/context/ToastContext";
import { useRightSidebar, useDrawerRegistration } from "@/context/RightSidebarContext";
import { fetchWithAuth } from "@/utils/authService";
import {
  sessions as sessionStore,
  isOnline,
  mergeSessions,
} from "@/utils/localStore";
import { syncSessionsAndComments } from "@/utils/sync";

export interface StudySessionItem {
  id: string | number;
  name: string;
  category?: "QURAN" | "BOOK";
  type?: string;
  description?: string;
  order_rank?: number;
  institution?: string | number | null;
  institution_name?: string;
  _local?: boolean;
}

export type SessionItem = StudySessionItem;

export const classroomSessionsSectionConfig = {
  id: "report-sessions",
  group: "Classroom Configuration",
  title: "Daily Progress Study Sessions",
  description:
    "Manage pre-configured classroom study session topics and lesson progress categories categorized by Quran and Book",
  icon: SessionsIcon,
};

export const STUDY_CATEGORY_OPTIONS = [
  { value: "QURAN", label: "Quran", color: "indigo" },
  { value: "BOOK", label: "Book", color: "emerald" },
];

function normalizeSessionList(rawList: any[]): StudySessionItem[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((s, idx) => {
      if (s === null || s === undefined) return null;
      const isObj = typeof s === "object";
      const rawCat = isObj ? s.category || s.type || "QURAN" : "QURAN";
      const category: "QURAN" | "BOOK" =
        String(rawCat).toUpperCase() === "BOOK" ? "BOOK" : "QURAN";
      const name = isObj
        ? String(s.name || s.session_name || s.label || "").trim()
        : String(s).trim();
      if (!name) return null;
      return {
        id: isObj ? s.id || `sess-${idx}` : `sess-${idx}`,
        name,
        category,
        type: category,
        description: isObj ? String(s.description || "").trim() : "",
        order_rank: isObj && s.order_rank !== undefined ? Number(s.order_rank) || 0 : idx + 1,
        institution: isObj ? s.institution ?? null : null,
        institution_name: isObj ? s.institution_name || "" : "",
        _local: isObj ? Boolean(s._local) : false,
      } as StudySessionItem;
    })
    .filter((item): item is StudySessionItem => item !== null)
    .sort((a, b) => (a.order_rank ?? 0) - (b.order_rank ?? 0) || a.name.localeCompare(b.name));
}

/**
 * Minimal Enterprise Daily Progress Study Sessions Manager
 * Strict Multi-Tenant Isolation + Borderless Minimal DataTable UI.
 */
export const SessionManager: React.FC = () => {
  const { t, formatNumber } = useClassroomSettingsTranslation();
  const { activeTenantId, activeInstitution } = useTenant() as any;
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();

  const [sessions, setSessions] = useState<StudySessionItem[]>(() =>
    normalizeSessionList(sessionStore.getAll(activeTenantId))
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [deleteTarget, setDeleteTarget] = useState<StudySessionItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadSessions = useCallback(
    async (silent = false) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }

      const cached = normalizeSessionList(sessionStore.getAll(activeTenantId));
      setSessions(cached);

      if (isOnline()) {
        try {
          const res = await fetchWithAuth("/api/v1/sessions/");
          if (res.ok) {
            const data = await res.json();
            const serverRaw = Array.isArray(data)
              ? data
              : Array.isArray(data?.results)
              ? data.results
              : [];
            const normalizedServer = normalizeSessionList(serverRaw);
            const merged = mergeSessions(normalizedServer, cached, activeTenantId);
            const normalizedMerged = normalizeSessionList(merged);
            sessionStore.saveAll(normalizedMerged, activeTenantId);
            setSessions(normalizedMerged);
          }
        } catch (err) {
          console.warn("[SessionManager] Server fetch failed, using tenant cache:", err);
          if (silent) {
            showToast(
              t(
                "toast.loadError",
                "Unable to refresh sessions from server; showing cached institution sessions."
              ),
              "warning"
            );
          }
        }
      }

      setLoading(false);
      setIsRefreshing(false);
    },
    [activeTenantId, showToast, t]
  );

  useEffect(() => {
    loadSessions(false);
  }, [loadSessions]);

  const handleCreateSession = useCallback(
    async (payload: any) => {
      const name = String(payload.name || "").trim();
      if (!name) throw new Error(t("form.requiredName", "Study session title is required."));
      const rawCat = payload.type || payload.category || "QURAN";
      const category: "QURAN" | "BOOK" =
        String(rawCat).toUpperCase() === "BOOK" ? "BOOK" : "QURAN";
      const description = String(payload.description || "").trim();
      const order_rank = Math.max(0, Number(payload.order_rank ?? 0) || 0);

      if (isOnline()) {
        const res = await fetchWithAuth("/api/v1/sessions/", {
          method: "POST",
          body: JSON.stringify({ name, category, description, order_rank, is_active: true }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(
            errData?.detail ||
              errData?.name?.[0] ||
              t("toast.createError", "Failed to create study session.")
          );
        }
        const created = await res.json();
        const nextItem: StudySessionItem = {
          id: created.id || crypto.randomUUID(),
          name: created.name || name,
          category: (created.category || category) as "QURAN" | "BOOK",
          type: created.category || category,
          description: created.description ?? description,
          order_rank: created.order_rank ?? order_rank,
          institution: created.institution,
          institution_name: created.institution_name,
        };
        const current = sessionStore
          .getAll(activeTenantId)
          .filter(
            (s: any) => String(s.name || "").toLowerCase() !== nextItem.name.toLowerCase()
          );
        const updated = normalizeSessionList([...current, nextItem]);
        sessionStore.saveAll(updated, activeTenantId);
        setSessions(updated);
        syncSessionsAndComments().catch(() => {});
        return nextItem;
      }

      const { updated, newSession } = sessionStore.add(
        { name, category, description, order_rank, is_active: true },
        activeTenantId
      );
      const normalized = normalizeSessionList(updated);
      setSessions(normalized);
      return newSession;
    },
    [activeTenantId, t]
  );

  const handleUpdateSession = useCallback(
    async (id: string | number, payload: any) => {
      const name = String(payload.name || "").trim();
      if (!name) throw new Error(t("form.requiredName", "Study session title is required."));
      const rawCat = payload.type || payload.category || "QURAN";
      const category: "QURAN" | "BOOK" =
        String(rawCat).toUpperCase() === "BOOK" ? "BOOK" : "QURAN";
      const description = String(payload.description || "").trim();
      const order_rank = Math.max(0, Number(payload.order_rank ?? 0) || 0);

      if (isOnline()) {
        const res = await fetchWithAuth(`/api/v1/sessions/${id}/`, {
          method: "PATCH",
          body: JSON.stringify({ name, category, description, order_rank, is_active: true }),
        });
        if (res.ok) {
          const updatedServer = await res.json();
          const all = sessionStore.getAll(activeTenantId).map((s: any) =>
            String(s.id) === String(id)
              ? {
                  ...s,
                  id: updatedServer.id || id,
                  name: updatedServer.name || name,
                  category: updatedServer.category || category,
                  type: updatedServer.category || category,
                  description: updatedServer.description ?? description,
                  order_rank: updatedServer.order_rank ?? order_rank,
                  _local: false,
                }
              : s
          );
          const normalized = normalizeSessionList(all);
          sessionStore.saveAll(normalized, activeTenantId);
          setSessions(normalized);
          syncSessionsAndComments().catch(() => {});
          return updatedServer;
        }
      }

      const all = sessionStore.getAll(activeTenantId).map((s: any) =>
        String(s.id) === String(id)
          ? { ...s, name, category, type: category, description, order_rank }
          : s
      );
      const normalized = normalizeSessionList(all);
      sessionStore.saveAll(normalized, activeTenantId);
      setSessions(normalized);
      return { id, name, category, description, order_rank };
    },
    [activeTenantId, t]
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (isOnline() && !deleteTarget._local) {
        const res = await fetchWithAuth(`/api/v1/sessions/${deleteTarget.id}/`, {
          method: "DELETE",
        });
        if (!res.ok && res.status !== 404) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(
            errData?.detail ||
              errData?.error ||
              t("toast.deleteError", "Failed to delete study session.")
          );
        }
      }
      sessionStore.remove(String(deleteTarget.id), activeTenantId);
      const next = normalizeSessionList(
        sessionStore.getAll(activeTenantId)
      );
      setSessions(next);
      showToast(t("toast.deleted", "Study session deleted successfully."), "success");
      setDeleteTarget(null);
    } catch (err: any) {
      showToast(
        err?.message || t("toast.deleteError", "Failed to delete study session."),
        "error"
      );
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTarget, activeTenantId, showToast, t]);

  const drawerKey = "study-sessions-manager";
  useDrawerRegistration(
    drawerKey,
    (params) => {
      const mode = params.get("mode") || "add";
      const itemId = params.get("id");
      const found = itemId
        ? sessions.find((s) => String(s.id) === String(itemId))
        : null;

      if (mode === "detail" && found) {
        return {
          title: found.name,
          category: t("title", "Daily Progress Study Sessions"),
          width: 480,
          content: (
            <StudySessionDetailDrawer
              key={`sess-detail-${found.id}`}
              item={found}
              onEdit={(target) => openDrawer(drawerKey, { mode: "edit", id: target.id })}
              onClose={closeDrawer}
            />
          ),
        };
      }

      if (mode === "edit") {
        return {
          title: t("actions.editSession", "Edit Session"),
          category: t("title", "Daily Progress Study Sessions"),
          width: 480,
          content: (
            <StudySessionDrawerForm
              key={`sess-edit-${found?.id || "missing"}-${activeTenantId || "default"}`}
              initialData={found}
              onSave={async (payload) => {
                if (!found) return;
                await handleUpdateSession(found.id, payload);
                showToast(t("toast.updated", "Study session updated successfully."), "success");
                closeDrawer();
              }}
              onCancel={closeDrawer}
            />
          ),
        };
      }

      return {
        title: t("newSession", "New Session"),
        category: t("title", "Daily Progress Study Sessions"),
        width: 480,
        content: (
          <StudySessionDrawerForm
            key={`sess-add-${activeTenantId || "default"}`}
            onSave={async (payload) => {
              await handleCreateSession(payload);
              showToast(t("toast.created", "Study session created successfully."), "success");
              closeDrawer();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [
      sessions,
      activeTenantId,
      handleCreateSession,
      handleUpdateSession,
      openDrawer,
      closeDrawer,
      showToast,
      t,
    ]
  );

  const columns = useMemo<Column<StudySessionItem>[]>(
    () => [
      {
        header: t("form.sessionTitle", "Study Session"),
        key: "name",
        render: (item) => {
          const isBook = (item.category || "QURAN") === "BOOK";
          return (
            <div className="flex items-center gap-3 min-w-0 py-0.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border-0 ${
                  isBook
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "bg-[var(--accent-main)]/15 theme-accent"
                }`}
              >
                {isBook ? (
                  <BookOpenIcon className="w-4 h-4" />
                ) : (
                  <SessionsIcon className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs @[540px]:text-sm font-bold theme-text-primary truncate">
                  {item.name}
                </div>
                {item.description ? (
                  <div className="text-[11px] theme-text-secondary truncate max-w-md mt-0.5">
                    {item.description}
                  </div>
                ) : null}
              </div>
            </div>
          );
        },
      },
      {
        header: t("form.studyCategory", "Category"),
        key: "category",
        align: "center",
        headerClassName: "w-32",
        render: (item) => {
          const isBook = (item.category || "QURAN") === "BOOK";
          return (
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border-0 ${
                isBook
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--accent-main)]/15 theme-accent"
              }`}
            >
              {isBook ? t("categories.BOOK", "Book") : t("categories.QURAN", "Quran")}
            </span>
          );
        },
      },
      {
        header: t("detail.orderLabel", "Order"),
        key: "order_rank",
        align: "center",
        headerClassName: "w-24",
        render: (item) => (
          <span className="text-xs font-mono font-semibold theme-text-secondary">
            #{formatNumber(Number(item.order_rank ?? 0))}
          </span>
        ),
      },
      {
        header: "",
        key: "actions",
        align: "right",
        headerClassName: "w-16 text-right",
        render: (item) => (
          <ActionMenu
            align="right"
            items={[
              {
                label: t("actions.editSession", "Edit"),
                icon: EditIcon,
                onClick: () => openDrawer(drawerKey, { mode: "edit", id: item.id }),
              },
              {
                label: t("actions.viewDetails", "View Details"),
                icon: EyeIcon,
                onClick: () => openDrawer(drawerKey, { mode: "detail", id: item.id }),
              },
              {
                label: t("actions.deleteSession", "Delete"),
                icon: TrashIcon,
                variant: "danger",
                onClick: () => setDeleteTarget(item),
              },
            ]}
          />
        ),
      },
    ],
    [t, formatNumber, openDrawer]
  );

  const activeTenantLabel =
    activeInstitution?.name || activeInstitution?.short_name || "";

  return (
    <div className="w-full @container space-y-4 text-left rtl:text-right pb-6">
      {/* Minimal Borderless Header */}
      <div className="theme-bg-surface rounded-3xl p-4 @[580px]:p-5 shadow-xs border-0 flex flex-col @[600px]:flex-row @[600px]:items-center @[600px]:justify-between gap-4">
        <div className="flex items-start @[580px]:items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 border-0">
            <SessionsIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base @[580px]:text-lg font-extrabold theme-text-primary tracking-tight">
                {t("title", "Daily Progress Study Sessions")}
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent border-0">
                <BuildingOfficeIcon className="w-3 h-3 shrink-0" />
                {activeTenantLabel || t("tenantScopedBadge", "Institution Scoped")}
              </span>
            </div>
            <p className="text-xs theme-text-secondary mt-0.5 max-w-2xl leading-relaxed">
              {t(
                "subtitle",
                "Manage institution-scoped study sessions and lesson progress slots categorized by Quran and Book."
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end @[600px]:self-auto">
          <IconButton
            icon={RefreshIcon}
            variant="sub"
            size="sm"
            onClick={() => loadSessions(true)}
            loading={isRefreshing}
            title={t("refresh", "Refresh")}
            ariaLabel={t("refresh", "Refresh")}
          />
          <CustomButton
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={() => openDrawer(drawerKey, { mode: "add" })}
          >
            {t("newSession", "New Session")}
          </CustomButton>
        </div>
      </div>

      {/* Minimal Borderless DataTable */}
      <DataTable
        columns={columns}
        data={sessions}
        keyExtractor={(item) => String(item.id)}
        isLoading={loading && sessions.length === 0}
        emptyTitle={t("emptyTitle", "No study sessions configured")}
        emptySubMessage={t(
          "emptyDescription",
          "This institution does not have any study sessions yet. Add your first Quran or Book session to organize daily classroom progress."
        )}
        emptyIcon={SessionsIcon}
        onRowClick={(item) => openDrawer(drawerKey, { mode: "edit", id: item.id })}
      />

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={t("deleteModal.title", "Delete Study Session")}
        subtitle={
          deleteTarget?.name ||
          t("deleteModal.subtitle", "This action removes the session preset.")
        }
        message={t(
          "deleteModal.message",
          "Are you sure you want to delete this study session? Existing historical reports remain intact."
        )}
        confirmText={t("deleteModal.confirmText", "Delete Session")}
        confirmLoadingText={t("deleteModal.loadingText", "Deleting...")}
        confirmVariant="danger"
        confirmLoading={isDeleting}
      />
    </div>
  );
};

export default SessionManager;
