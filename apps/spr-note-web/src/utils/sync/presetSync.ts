import { fetchWithAuth } from "../authService";
import {
  students as studentStore,
  sessions as sessionStore,
  savedComments as commentStore,
} from "../localStore";
import { resolveSyncTenantId } from "./reportUtils";

const extractStudentSectionLabel = (stu: any): string => {
  if (typeof stu !== "object" || stu === null) return "";
  if (typeof stu.section_name === "string" && stu.section_name) return stu.section_name;
  if (typeof stu.student_section_name === "string" && stu.student_section_name) {
    return stu.student_section_name;
  }
  if (typeof stu.sub === "string" && stu.sub) return stu.sub;
  if (stu.group_name || stu.group) return String(stu.group_name || stu.group);
  return "";
};

/**
 * Sync local student presets to backend database.
 */
export const syncLocalStudentsToBackend = async (): Promise<void> => {
  if (!navigator.onLine) return;
  try {
    const res = await fetchWithAuth("/api/v1/students/?page_size=500&all=true");
    if (!res.ok) return;

    const raw = await res.json();
    const rawList = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.results)
      ? raw.results
      : [];

    const apiKeys = new Set(
      rawList.map((s: any) => {
        const label =
          typeof s === "object"
            ? s?.name_en || s?.name || s?.student_name || s?.label || ""
            : String(s || "");
        const sub = extractStudentSectionLabel(s);
        return `${label.toLowerCase().trim()}___${sub.toLowerCase().trim()}`;
      })
    );

    const localStudents = studentStore.getAll();
    const unsyncedLocal = (Array.isArray(localStudents) ? localStudents : []).filter(
      (s: any) => {
        if (!s || (!s.label && !s.name) || !s._local) return false;
        const sub = extractStudentSectionLabel(s);
        const key = `${(s.label || s.name || "").toLowerCase().trim()}___${sub
          .toLowerCase()
          .trim()}`;
        return !apiKeys.has(key);
      }
    );

    for (const stu of unsyncedLocal) {
      const name = typeof stu === "object" ? stu.label || stu.name : String(stu || "");
      if (!name || !name.trim()) continue;
      const group = extractStudentSectionLabel(stu);

      try {
        const postRes = await fetchWithAuth("/api/v1/students/", {
          method: "POST",
          body: JSON.stringify({ name: name.trim(), group }),
        });
        if (postRes.ok) {
          console.log("[SyncEngine] Synced local student to database:", name);
        }
      } catch (err) {
        console.error("[SyncEngine] Failed to sync student:", name, err);
      }
    }
  } catch (err) {
    console.error("[SyncEngine] Student sync failed:", err);
  }
};

/**
 * Sync local students, sessions & comment templates to the database.
 */
export const syncSessionsAndComments = async (): Promise<void> => {
  if (!navigator.onLine) return;

  await syncLocalStudentsToBackend();

  try {
    const tenantId = resolveSyncTenantId();
    const localSessions = sessionStore.getAll(tenantId);
    const localOnlySessions = localSessions.filter((s: any) => s._local);

    for (const session of localOnlySessions) {
      try {
        const res = await fetchWithAuth("/api/v1/sessions/", {
          method: "POST",
          body: JSON.stringify({
            name: session.name,
            category: session.category || session.type || "QURAN",
            description: session.description || "",
            order_rank: typeof session.order_rank === "number" ? session.order_rank : 0,
            is_active: session.is_active !== false,
          }),
        });
        if (res.ok) {
          const apiSession = await res.json();
          const currentSessions = sessionStore.getAll(tenantId);
          const updated = currentSessions.map((s: any) =>
            s.name.toLowerCase() === session.name.toLowerCase()
              ? {
                  id: apiSession.id,
                  name: apiSession.name,
                  category: apiSession.category || s.category || "QURAN",
                  type: apiSession.category || s.type || "QURAN",
                  description: apiSession.description || s.description || "",
                  order_rank: apiSession.order_rank ?? s.order_rank ?? 0,
                  is_active: apiSession.is_active !== false,
                  institution: apiSession.institution,
                }
              : s
          );
          sessionStore.saveAll(updated, tenantId);
          console.log("[SyncEngine] Synced session preset:", session.name);
        }
      } catch (err) {
        console.error("[SyncEngine] Failed to sync session:", session.name, err);
      }
    }
  } catch (err) {
    console.error("[SyncEngine] Session sync failed:", err);
  }

  try {
    const res = await fetchWithAuth("/api/v1/messages/?category=report_builder_comments");
    if (!res.ok) return;

    const localComments = commentStore.getAll();
    const localOnlyComments = (Array.isArray(localComments) ? localComments : []).filter(
      (c: any) => typeof c === "object" && c !== null && c._local === true
    );

    for (const commentItem of localOnlyComments) {
      const commentText =
        typeof commentItem === "object" ? commentItem.text : String(commentItem);
      if (!commentText) continue;
      try {
        const postRes = await fetchWithAuth("/api/v1/messages/", {
          method: "POST",
          body: JSON.stringify({
            text: commentText,
            category: "report_builder_comments",
          }),
        });
        if (postRes.ok) {
          console.log("[SyncEngine] Synced comment template:", commentText);
        }
      } catch (err) {
        console.error("[SyncEngine] Failed to sync comment template:", commentText, err);
      }
    }
  } catch (err) {
    console.error("[SyncEngine] Comment template sync failed:", err);
  }
};
