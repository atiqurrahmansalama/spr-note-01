import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { fetchWithAuth } from "../utils/authService";
import { auth as authStore, isOnline, readJSON, writeJSON } from "../utils/localStore";
import { useToast } from "../context/ToastContext";
import { useUndoRedo } from "../context/useUndoRedo";
import { useTenant } from "../context/TenantContext";

export type TemplateScopeMode = "user" | "tenant" | "global";

export interface TemplateItem {
  id: number | string;
  title?: string;
  text: string;
  module_key: string;
  category: string;
  tenant_key?: string;
  user_key?: string;
  scope_type?: "USER" | "TENANT" | "GLOBAL";
  usage_count?: number;
  last_used_at?: string | null;
  createdAt?: string;
  updatedAt?: string;
  _localPending?: boolean;
}

export interface UseTemplateStoreOptions {
  enabled?: boolean;
  category?: string;
  namespace?: string;
  moduleKey?: string;
  initialTemplates?: Array<string | Partial<TemplateItem>>;
  syncWithServer?: boolean;
  userScoped?: boolean;
  scopeMode?: TemplateScopeMode;
}

export interface InsertAtCursorOptions {
  replaceStart?: number | null;
  replaceEnd?: number | null;
}

export interface InsertAtCursorResult {
  nextValue: string;
  nextCaret: number;
}

export interface SlashTriggerMatch {
  startIndex: number;
  endIndex: number;
  query: string;
}

/**
 * Extracts an active `/` slash-command match immediately before the textarea caret.
 * Requires `/` at start of text or preceded by whitespace/newline so URLs or
 * inline slashes inside words do not falsely open the Saved Templates menu.
 */
export function detectSlashTemplateMatch(
  text: string,
  caretPosition: number | null | undefined
): SlashTriggerMatch | null {
  if (typeof caretPosition !== "number" || caretPosition < 0) {
    return null;
  }
  const safeCaret = Math.min(caretPosition, text.length);
  const beforeCaret = text.slice(0, safeCaret);
  const match = beforeCaret.match(/(?:^|\s)(\/([^\n]*))$/);
  if (!match) {
    return null;
  }
  const slashSegment = match[1] || "/";
  return {
    startIndex: safeCaret - slashSegment.length,
    endIndex: safeCaret,
    query: match[2] || "",
  };
}

const templateMemoryCache = new Map<string, TemplateItem[]>();
const inFlightTemplateFetches = new Map<string, Promise<void>>();
const TEMPLATES_SYNC_EVENT = "spr_saved_templates_updated";

export function sanitizeTemplateSlug(raw?: string | null, fallback = "general"): string {
  const clean = String(raw || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
  return clean || fallback;
}

export function resolveTemplateModuleKey(rawModuleKey?: string | null, category?: string | null): string {
  const explicit = sanitizeTemplateSlug(rawModuleKey || "", "");
  if (explicit && explicit !== "general") {
    return explicit;
  }

  const cat = sanitizeTemplateSlug(category || "general");
  if (cat.startsWith("report_builder") || cat.startsWith("daily_progress") || cat.includes("recitation")) {
    return "daily_classroom";
  }
  if (cat.startsWith("exam_") || cat.includes("mark_entry")) {
    return "examinations";
  }
  if (cat.startsWith("student_")) {
    return "student_management";
  }
  if (cat.startsWith("staff_")) {
    return "staff_management";
  }
  if (cat.startsWith("notification_") || cat.includes("broadcast")) {
    return "notifications";
  }
  if (cat.startsWith("checkpoint_") || cat.includes("attendance")) {
    return "attendance";
  }
  if (cat.includes("timeline")) {
    return "timeline";
  }
  return "general";
}

/**
 * Inserts plain template text precisely at the current caret or selection range
 * without formatting artifacts, supporting both slash-trigger replacement and
 * direct dropdown insertion.
 */
export function insertTextAtCursor(
  currentValue: string,
  templateText: string,
  selStart?: number | null,
  selEnd?: number | null,
  options?: InsertAtCursorOptions
): InsertAtCursorResult {
  const base = String(currentValue ?? "");
  const plainText = String(templateText ?? "");

  const hasExplicitReplace =
    typeof options?.replaceStart === "number" &&
    options.replaceStart >= 0 &&
    typeof options?.replaceEnd === "number" &&
    options.replaceEnd >= options.replaceStart;

  const start = hasExplicitReplace
    ? Math.min(options!.replaceStart!, base.length)
    : typeof selStart === "number" && selStart >= 0
    ? Math.min(selStart, base.length)
    : base.length;

  const end = hasExplicitReplace
    ? Math.min(options!.replaceEnd!, base.length)
    : typeof selEnd === "number" && selEnd >= start
    ? Math.min(selEnd, base.length)
    : start;

  const before = base.slice(0, start);
  const after = base.slice(end);
  const nextValue = `${before}${plainText}${after}`;
  const nextCaret = before.length + plainText.length;

  return { nextValue, nextCaret };
}

function buildScopeCacheKey(
  tenantKey: string,
  moduleKey: string,
  userKey: string,
  category: string
): string {
  return `${tenantKey}::${moduleKey}::${userKey || "shared"}::${category}`;
}

function buildStorageKey(
  tenantKey: string,
  moduleKey: string,
  userKey: string,
  category: string
): string {
  return `spr_saved_templates_v2_${tenantKey}_${moduleKey}_${userKey || "shared"}_${category}`;
}

function broadcastTemplatesUpdate(
  scopeCacheKey: string,
  storageKey: string,
  cleanCategory: string,
  cleanModule: string,
  updatedList: TemplateItem[]
) {
  templateMemoryCache.set(scopeCacheKey, updatedList);
  writeJSON(storageKey, updatedList);
  window.dispatchEvent(
    new CustomEvent(TEMPLATES_SYNC_EVENT, {
      detail: {
        scopeCacheKey,
        category: cleanCategory,
        namespace: cleanCategory,
        moduleKey: cleanModule,
        templates: updatedList,
      },
    })
  );
}

function normalizeServerItem(
  raw: any,
  fallbackCategory: string,
  fallbackModule: string,
  fallbackTenant: string
): TemplateItem | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    return {
      id: `tmpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: trimmed,
      category: fallbackCategory,
      module_key: fallbackModule,
      tenant_key: fallbackTenant,
      scope_type: "USER",
    };
  }
  const textVal = String(raw.text ?? raw.comment ?? raw.content ?? "").trim();
  if (!textVal) return null;
  return {
    id: raw.id ?? `tmpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: raw.title ? String(raw.title).trim() : "",
    text: textVal,
    category: sanitizeTemplateSlug(raw.category, fallbackCategory),
    module_key: resolveTemplateModuleKey(raw.module_key, raw.category || fallbackCategory),
    tenant_key: raw.tenant_key ? String(raw.tenant_key) : fallbackTenant,
    user_key: raw.user_key ? String(raw.user_key) : "",
    scope_type: raw.scope_type || "USER",
    usage_count: typeof raw.usage_count === "number" ? raw.usage_count : 0,
    last_used_at: raw.last_used_at || null,
    createdAt: raw.created_at || raw.createdAt || undefined,
    updatedAt: raw.updated_at || raw.updatedAt || undefined,
    _localPending: Boolean(raw._localPending),
  };
}

/**
 * Universal Enterprise Hook for managing reusable plain-text templates backed
 * by the single unified `core_savedmessage` database table, strictly isolated by
 * tenantKey, moduleKey, category, and userKey (when userScoped is active).
 */
export function useTemplateStore({
  enabled = true,
  category,
  namespace = "general",
  moduleKey,
  initialTemplates = [],
  syncWithServer = true,
  userScoped = true,
  scopeMode,
}: UseTemplateStoreOptions = {}) {
  const { showToast } = useToast() as any;
  const { activeTenantId } = useTenant() as any;

  let undoRedoCtx: any = null;
  try {
    undoRedoCtx = useUndoRedo();
  } catch {
    // Fallback if used outside UndoRedoProvider
  }

  const [authRevision, setAuthRevision] = useState(0);
  useEffect(() => {
    const bump = () => setAuthRevision((v) => v + 1);
    window.addEventListener("spr_auth_updated", bump);
    window.addEventListener("spr_tenant_changed", bump);
    return () => {
      window.removeEventListener("spr_auth_updated", bump);
      window.removeEventListener("spr_tenant_changed", bump);
    };
  }, []);

  const currentUser = useMemo(() => {
    try {
      return authStore.getUser?.() || null;
    } catch {
      return null;
    }
  }, [authRevision]);

  const cleanCategory = useMemo(
    () => sanitizeTemplateSlug(category || namespace || "general"),
    [category, namespace]
  );

  const cleanModule = useMemo(
    () => resolveTemplateModuleKey(moduleKey, cleanCategory),
    [moduleKey, cleanCategory]
  );

  const resolvedScopeMode: TemplateScopeMode = useMemo(() => {
    if (scopeMode) return scopeMode;
    return userScoped === false ? "tenant" : "user";
  }, [scopeMode, userScoped]);

  const tenantKey = useMemo(() => {
    if (resolvedScopeMode === "global") return "GLOBAL";
    if (activeTenantId && String(activeTenantId).toUpperCase() !== "ALL") {
      return String(activeTenantId);
    }
    if (currentUser?.institution_id || currentUser?.institution) {
      return String(currentUser.institution_id || currentUser.institution);
    }
    return "GLOBAL";
  }, [resolvedScopeMode, activeTenantId, currentUser]);

  const userKey = useMemo(() => {
    if (resolvedScopeMode !== "user") return "";
    return currentUser?.id ? String(currentUser.id) : "";
  }, [resolvedScopeMode, currentUser]);

  const scopeCacheKey = useMemo(
    () => buildScopeCacheKey(tenantKey, cleanModule, userKey, cleanCategory),
    [tenantKey, cleanModule, userKey, cleanCategory]
  );

  const storageKey = useMemo(
    () => buildStorageKey(tenantKey, cleanModule, userKey, cleanCategory),
    [tenantKey, cleanModule, userKey, cleanCategory]
  );

  const lruKey = useMemo(
    () => `spr_last_picked_v2_${tenantKey}_${cleanModule}_${userKey || "shared"}_${cleanCategory}`,
    [tenantKey, cleanModule, userKey, cleanCategory]
  );

  const loadLocalCache = useCallback((): TemplateItem[] => {
    if (!enabled) return [];
    if (templateMemoryCache.has(scopeCacheKey)) {
      return templateMemoryCache.get(scopeCacheKey)!;
    }
    try {
      const stored = readJSON(storageKey, null);
      if (Array.isArray(stored) && stored.length > 0) {
        const normalized = stored
          .map((item) => normalizeServerItem(item, cleanCategory, cleanModule, tenantKey))
          .filter((item): item is TemplateItem => Boolean(item));
        if (normalized.length > 0) {
          templateMemoryCache.set(scopeCacheKey, normalized);
          return normalized;
        }
      }

      // One-time graceful fallback migration from legacy unscoped storage key
      const legacyStored = readJSON(`spr_saved_templates_${cleanCategory}`, null);
      if (Array.isArray(legacyStored) && legacyStored.length > 0) {
        const migrated = legacyStored
          .map((item) => normalizeServerItem(item, cleanCategory, cleanModule, tenantKey))
          .filter((item): item is TemplateItem => Boolean(item))
          .map((item) => ({
            ...item,
            _localPending: typeof item.id !== "number",
          }));
        if (migrated.length > 0) {
          templateMemoryCache.set(scopeCacheKey, migrated);
          return migrated;
        }
      }

      if (Array.isArray(initialTemplates) && initialTemplates.length > 0) {
        const mapped = initialTemplates
          .map((item) => normalizeServerItem(item, cleanCategory, cleanModule, tenantKey))
          .filter((item): item is TemplateItem => Boolean(item));
        templateMemoryCache.set(scopeCacheKey, mapped);
        return mapped;
      }
    } catch {
      // ignore localStorage read errors
    }
    return [];
  }, [scopeCacheKey, storageKey, cleanCategory, cleanModule, tenantKey, initialTemplates]);

  const [templates, setTemplates] = useState<TemplateItem[]>(() => loadLocalCache());
  const templatesRef = useRef<TemplateItem[]>(templates);
  templatesRef.current = templates;

  // Re-initialize state cleanly when tenant/module/user/category scope switches
  useEffect(() => {
    if (!enabled) return;
    const scoped = loadLocalCache();
    setTemplates(scoped);
  }, [enabled, loadLocalCache]);

  // Cross-component real-time synchronization
  useEffect(() => {
    if (!enabled) return;
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail?.scopeCacheKey === scopeCacheKey && Array.isArray(custom.detail?.templates)) {
        setTemplates(custom.detail.templates);
      }
    };
    window.addEventListener(TEMPLATES_SYNC_EVENT, handleSync);
    return () => {
      window.removeEventListener(TEMPLATES_SYNC_EVENT, handleSync);
    };
  }, [enabled, scopeCacheKey]);

  // Synchronize with unified DB backend (/api/v1/messages/) with per-scope fetch deduplication
  useEffect(() => {
    if (!enabled || !syncWithServer || !isOnline()) return;

    let isMounted = true;

    const runSync = async () => {
      if (inFlightTemplateFetches.has(scopeCacheKey)) {
        await inFlightTemplateFetches.get(scopeCacheKey);
        if (isMounted && templateMemoryCache.has(scopeCacheKey)) {
          setTemplates(templateMemoryCache.get(scopeCacheKey)!);
        }
        return;
      }

      const fetchTask = (async () => {
        try {
          const qs = new URLSearchParams({
            category: cleanCategory,
            module_key: cleanModule,
            scope: resolvedScopeMode === "tenant" ? "tenant" : "auto",
            page_size: "200",
          });
          const res = await fetchWithAuth(`/api/v1/messages/?${qs.toString()}`);
          if (!res.ok) return;

          const raw = await res.json();
          const apiRows: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];
          const serverNormalized = apiRows
            .map((item) => normalizeServerItem(item, cleanCategory, cleanModule, tenantKey))
            .filter((item): item is TemplateItem => Boolean(item));

          const serverTextSet = new Set(serverNormalized.map((item) => item.text.toLowerCase().trim()));
          const currentCache = templateMemoryCache.get(scopeCacheKey) || templatesRef.current || [];

          const pendingLocal = currentCache.filter(
            (item) =>
              (item._localPending || typeof item.id !== "number") &&
              !serverTextSet.has(item.text.toLowerCase().trim())
          );

          const merged: TemplateItem[] = [...pendingLocal, ...serverNormalized];
          broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, merged);

          for (const pendingItem of pendingLocal) {
            try {
              const postRes = await fetchWithAuth("/api/v1/messages/", {
                method: "POST",
                body: JSON.stringify({
                  title: pendingItem.title || "",
                  text: pendingItem.text,
                  category: cleanCategory,
                  module_key: cleanModule,
                  scope_type:
                    resolvedScopeMode === "tenant"
                      ? "TENANT"
                      : resolvedScopeMode === "global"
                      ? "GLOBAL"
                      : "USER",
                }),
              });
              if (postRes.ok) {
                const savedApi = await postRes.json();
                const normalizedSaved = normalizeServerItem(savedApi, cleanCategory, cleanModule, tenantKey);
                if (normalizedSaved) {
                  const latest = templateMemoryCache.get(scopeCacheKey) || [];
                  const updated = latest.map((t) =>
                    t.id === pendingItem.id ? normalizedSaved : t
                  );
                  broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, updated);
                }
              }
            } catch {
              // Keep pending state for next sync
            }
          }
        } catch {
          // Retain scoped local cache offline
        } finally {
          inFlightTemplateFetches.delete(scopeCacheKey);
        }
      })();

      inFlightTemplateFetches.set(scopeCacheKey, fetchTask);
      await fetchTask;
      if (isMounted && templateMemoryCache.has(scopeCacheKey)) {
        setTemplates(templateMemoryCache.get(scopeCacheKey)!);
      }
    };

    runSync();
    return () => {
      isMounted = false;
    };
  }, [enabled, syncWithServer, cleanCategory, cleanModule, resolvedScopeMode, tenantKey, scopeCacheKey, storageKey]);

  const isAlreadySaved = useCallback(
    (text?: string | null) => {
      const trimmed = (text || "").trim();
      if (!trimmed) return true;
      const currentList = templateMemoryCache.get(scopeCacheKey) || templates;
      return currentList.some((item) => item.text.trim().toLowerCase() === trimmed.toLowerCase());
    },
    [scopeCacheKey, templates]
  );

  const addTemplate = useCallback(
    async (text: string, title = "") => {
      const trimmed = (text || "").trim();
      if (!trimmed) {
        showToast("Cannot save an empty template.", "warning");
        return { success: false };
      }

      if (isAlreadySaved(trimmed)) {
        showToast("This template is already saved.", "info");
        return { success: false, alreadyExists: true };
      }

      const tempId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `tmpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const savedItem: TemplateItem = {
        id: tempId,
        title: title.trim(),
        text: trimmed,
        category: cleanCategory,
        module_key: cleanModule,
        tenant_key: tenantKey,
        user_key: userKey,
        scope_type: resolvedScopeMode === "tenant" ? "TENANT" : resolvedScopeMode === "global" ? "GLOBAL" : "USER",
        usage_count: 0,
        createdAt: new Date().toISOString(),
        _localPending: true,
      };

      const currentList = templateMemoryCache.get(scopeCacheKey) || templates;
      const updated = [
        savedItem,
        ...currentList.filter((item) => item.text.toLowerCase().trim() !== trimmed.toLowerCase()),
      ];

      setTemplates(updated);
      broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, updated);
      showToast("Template saved successfully!", "success");

      if (syncWithServer && isOnline()) {
        try {
          const response = await fetchWithAuth("/api/v1/messages/", {
            method: "POST",
            body: JSON.stringify({
              title: savedItem.title || "",
              text: trimmed,
              category: cleanCategory,
              module_key: cleanModule,
              scope_type: savedItem.scope_type,
            }),
          });
          if (response.ok) {
            const apiMsg = await response.json();
            const synced = normalizeServerItem(apiMsg, cleanCategory, cleanModule, tenantKey);
            if (synced) {
              const latestList = templateMemoryCache.get(scopeCacheKey) || updated;
              const syncedList = latestList.map((item) => (item.id === tempId ? synced : item));
              broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, syncedList);
            }
          }
        } catch {
          // Local pending record stays intact for retry
        }
      }

      return { success: true, item: savedItem };
    },
    [
      isAlreadySaved,
      cleanCategory,
      cleanModule,
      tenantKey,
      userKey,
      resolvedScopeMode,
      scopeCacheKey,
      storageKey,
      templates,
      syncWithServer,
      showToast,
    ]
  );

  const restoreTemplate = useCallback(
    async (itemToRestore: TemplateItem | string) => {
      if (!itemToRestore) return { success: false };
      const text = typeof itemToRestore === "object" ? itemToRestore.text : String(itemToRestore);
      const trimmed = (text || "").trim();
      if (!trimmed) return { success: false };

      const tempId =
        typeof itemToRestore === "object" && itemToRestore.id
          ? itemToRestore.id
          : `tmpl_${Date.now()}`;

      const restoredItem: TemplateItem =
        typeof itemToRestore === "object"
          ? {
              ...itemToRestore,
              category: cleanCategory,
              module_key: cleanModule,
              tenant_key: tenantKey,
            }
          : {
              id: tempId,
              text: trimmed,
              category: cleanCategory,
              module_key: cleanModule,
              tenant_key: tenantKey,
              user_key: userKey,
              scope_type: resolvedScopeMode === "tenant" ? "TENANT" : "USER",
              createdAt: new Date().toISOString(),
            };

      const currentList = templateMemoryCache.get(scopeCacheKey) || templates;
      if (currentList.some((p) => p.text.toLowerCase().trim() === trimmed.toLowerCase())) {
        return { success: true, item: restoredItem };
      }

      const updated = [restoredItem, ...currentList];
      setTemplates(updated);
      broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, updated);
      showToast("Template restored successfully!", "success");

      if (syncWithServer && isOnline()) {
        try {
          const response = await fetchWithAuth("/api/v1/messages/", {
            method: "POST",
            body: JSON.stringify({
              title: restoredItem.title || "",
              text: trimmed,
              category: cleanCategory,
              module_key: cleanModule,
              scope_type: restoredItem.scope_type || "USER",
            }),
          });
          if (response.ok) {
            const apiMsg = await response.json();
            const synced = normalizeServerItem(apiMsg, cleanCategory, cleanModule, tenantKey);
            if (synced) {
              const latestList = templateMemoryCache.get(scopeCacheKey) || updated;
              const syncedList = latestList.map((item) => (item.text === trimmed ? synced : item));
              broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, syncedList);
            }
          }
        } catch {
          // Keep local restoration
        }
      }

      return { success: true, item: restoredItem };
    },
    [cleanCategory, cleanModule, tenantKey, userKey, resolvedScopeMode, scopeCacheKey, storageKey, templates, syncWithServer, showToast]
  );

  const deleteTemplate = useCallback(
    async (itemToDelete: TemplateItem | string, recordUndo = true) => {
      const text = typeof itemToDelete === "object" ? itemToDelete.text : String(itemToDelete);
      const id = typeof itemToDelete === "object" ? itemToDelete.id : null;
      const fullItem: TemplateItem =
        typeof itemToDelete === "object"
          ? itemToDelete
          : {
              id: `tmpl_${Date.now()}`,
              text,
              category: cleanCategory,
              module_key: cleanModule,
              tenant_key: tenantKey,
            };

      const currentList = templateMemoryCache.get(scopeCacheKey) || templates;
      const updated = currentList.filter((item) => {
        if (id !== null && id !== undefined && item.id === id) return false;
        return item.text.toLowerCase() !== text.toLowerCase();
      });

      setTemplates(updated);
      broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, updated);
      showToast("Template deleted. (Press Ctrl+Z to undo)", "info");

      if (syncWithServer && isOnline()) {
        (async () => {
          try {
            let targetId = id;
            if (!targetId || typeof targetId !== "number") {
              const listRes = await fetchWithAuth(
                `/api/v1/messages/?category=${encodeURIComponent(cleanCategory)}&module_key=${encodeURIComponent(cleanModule)}`
              );
              if (listRes.ok) {
                const raw = await listRes.json();
                const rows: any[] = Array.isArray(raw) ? raw : raw?.results || [];
                const match = rows.find((m) => (m.text || m.comment || "").toLowerCase() === text.toLowerCase());
                if (match) targetId = match.id;
              }
            }
            if (typeof targetId === "number") {
              await fetchWithAuth(`/api/v1/messages/${targetId}/`, { method: "DELETE" });
            }
          } catch {
            // Keep local deletion intact
          }
        })();
      }

      if (recordUndo && undoRedoCtx?.pushAction) {
        const shortDesc = text.length > 25 ? `${text.slice(0, 22)}...` : text;
        undoRedoCtx.pushAction({
          title: `Delete template "${shortDesc}"`,
          domain: "Templates",
          scope: "global",
          undo: async () => {
            await restoreTemplate(fullItem);
          },
          redo: async () => {
            await deleteTemplate(fullItem, false);
          },
        });
      }

      return { success: true };
    },
    [cleanCategory, cleanModule, tenantKey, scopeCacheKey, storageKey, templates, syncWithServer, showToast, undoRedoCtx, restoreTemplate]
  );

  const updateTemplate = useCallback(
    async (itemToUpdate: TemplateItem | string, newText: string, recordUndo = true) => {
      const trimmed = (newText || "").trim();
      if (!trimmed) {
        showToast("Template text cannot be empty.", "warning");
        return { success: false };
      }

      const id = typeof itemToUpdate === "object" ? itemToUpdate.id : null;
      const oldText = typeof itemToUpdate === "object" ? itemToUpdate.text : String(itemToUpdate);

      const currentList = templateMemoryCache.get(scopeCacheKey) || templates;
      const updated = currentList.map((item) => {
        if ((id !== null && id !== undefined && item.id === id) || (!id && item.text.toLowerCase() === oldText.toLowerCase())) {
          return {
            ...item,
            text: trimmed,
            category: cleanCategory,
            module_key: cleanModule,
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      });

      setTemplates(updated);
      broadcastTemplatesUpdate(scopeCacheKey, storageKey, cleanCategory, cleanModule, updated);
      showToast("Template updated successfully!", "success");

      if (syncWithServer && isOnline()) {
        (async () => {
          try {
            let targetId = id;
            if (!targetId || typeof targetId !== "number") {
              const listRes = await fetchWithAuth(
                `/api/v1/messages/?category=${encodeURIComponent(cleanCategory)}&module_key=${encodeURIComponent(cleanModule)}`
              );
              if (listRes.ok) {
                const raw = await listRes.json();
                const rows: any[] = Array.isArray(raw) ? raw : raw?.results || [];
                const match = rows.find((m) => (m.text || m.comment || "").toLowerCase() === oldText.toLowerCase());
                if (match) targetId = match.id;
              }
            }
            if (typeof targetId === "number") {
              await fetchWithAuth(`/api/v1/messages/${targetId}/`, {
                method: "PATCH",
                body: JSON.stringify({ text: trimmed, category: cleanCategory, module_key: cleanModule }),
              });
            }
          } catch {
            // Keep local update intact
          }
        })();
      }

      if (recordUndo && undoRedoCtx?.pushAction) {
        const shortDesc = oldText.length > 20 ? `${oldText.slice(0, 18)}...` : oldText;
        undoRedoCtx.pushAction({
          title: `Edit template "${shortDesc}"`,
          domain: "Templates",
          scope: "global",
          undo: async () => {
            await updateTemplate(itemToUpdate, oldText, false);
          },
          redo: async () => {
            await updateTemplate(itemToUpdate, trimmed, false);
          },
        });
      }

      return { success: true };
    },
    [cleanCategory, cleanModule, scopeCacheKey, storageKey, templates, syncWithServer, showToast, undoRedoCtx]
  );

  const recordTemplateUsage = useCallback(
    (idOrItem: TemplateItem | string) => {
      try {
        const key = typeof idOrItem === "object" ? String(idOrItem.id || idOrItem.text) : String(idOrItem);
        const pickedMap = readJSON(lruKey, {});
        pickedMap[key] = Date.now();
        writeJSON(lruKey, pickedMap);

        if (syncWithServer && isOnline() && typeof idOrItem === "object" && typeof idOrItem.id === "number") {
          fetchWithAuth(`/api/v1/messages/${idOrItem.id}/mark-used/`, { method: "POST" }).catch(() => {});
        }
      } catch {
        // Ignore storage errors
      }
    },
    [lruKey, syncWithServer]
  );

  const sortedTemplates = useMemo(() => {
    try {
      const pickedMap = readJSON(lruKey, {});
      return [...templates].sort((a, b) => {
        const keyA = String(a.id || a.text);
        const keyB = String(b.id || b.text);
        const timeA = pickedMap[keyA] || (a.last_used_at ? new Date(a.last_used_at).getTime() : 0) || 0;
        const timeB = pickedMap[keyB] || (b.last_used_at ? new Date(b.last_used_at).getTime() : 0) || 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.usage_count || 0) - (a.usage_count || 0);
      });
    } catch {
      return templates;
    }
  }, [templates, lruKey]);

  const applyTemplate = useCallback(
    (templateItem: TemplateItem | string, currentText = "", mode: "append" | "replace" = "append") => {
      const text = typeof templateItem === "object" ? templateItem.text : String(templateItem);
      recordTemplateUsage(templateItem);

      if (mode === "replace" || !currentText.trim()) {
        return text;
      }
      return `${currentText}\n${text}`;
    },
    [recordTemplateUsage]
  );

  const applyTemplateAtCursor = useCallback(
    (
      templateItem: TemplateItem | string,
      currentText = "",
      selStart?: number | null,
      selEnd?: number | null,
      options?: InsertAtCursorOptions
    ): InsertAtCursorResult => {
      const text = typeof templateItem === "object" ? templateItem.text : String(templateItem);
      recordTemplateUsage(templateItem);
      return insertTextAtCursor(currentText, text, selStart, selEnd, options);
    },
    [recordTemplateUsage]
  );

  return {
    templates,
    sortedTemplates,
    count: templates.length,
    moduleKey: cleanModule,
    category: cleanCategory,
    tenantKey,
    userKey,
    isAlreadySaved,
    addTemplate,
    restoreTemplate,
    updateTemplate,
    deleteTemplate,
    recordTemplateUsage,
    applyTemplate,
    applyTemplateAtCursor,
    setTemplates,
  };
}

export default useTemplateStore;
