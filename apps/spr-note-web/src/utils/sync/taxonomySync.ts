/**
 * Tenant Taxonomies & Developer Tools Two-Way Cloud Sync
 */

let taxonomySyncTimeout: ReturnType<typeof setTimeout> | null = null;
const pendingTaxonomyQueue: Record<string, Record<string, any>> = {};

export const queueTaxonomyPush = (
  tenantId: string,
  taxonomyKey: string,
  data: any
): void => {
  if (!taxonomyKey || !data) return;
  const tid = tenantId || "default";
  if (!pendingTaxonomyQueue[tid]) pendingTaxonomyQueue[tid] = {};
  pendingTaxonomyQueue[tid][taxonomyKey] = data;

  if (taxonomySyncTimeout) clearTimeout(taxonomySyncTimeout);
  taxonomySyncTimeout = setTimeout(async () => {
    try {
      const { taxonomiesApi } = await import("../../api/taxonomies");
      for (const [tenant, payload] of Object.entries(pendingTaxonomyQueue)) {
        if (Object.keys(payload).length > 0) {
          await taxonomiesApi.bulkSyncTaxonomies(tenant, payload);
          delete pendingTaxonomyQueue[tenant];
        }
      }
    } catch (err) {
      console.warn("[SyncEngine] Background taxonomy sync error:", err);
    }
  }, 600);
};

// Listen to decoupled taxonomy push events from localStore
if (typeof window !== "undefined") {
  window.addEventListener("spr_taxonomy_changed", (e: Event) => {
    const customEvt = e as CustomEvent<{
      tenantId?: string;
      taxonomyKey?: string;
      value?: any;
    }>;
    const { tenantId, taxonomyKey, value } = customEvt.detail || {};
    if (tenantId && taxonomyKey) {
      queueTaxonomyPush(tenantId, taxonomyKey, value);
    }
  });
}

export const syncTenantTaxonomies = async (
  tenantId?: string | number | null
): Promise<void> => {
  if (!navigator.onLine) return;
  try {
    const { taxonomiesApi } = await import("../../api/taxonomies");
    const res = await taxonomiesApi.fetchTaxonomies(tenantId);
    if (!res.success || !res.taxonomies) return;

    const cloudData = res.taxonomies;
    const tid = tenantId || "default";

    const taxonomyKeyMap: Record<string, string> = {
      staff_ranks: `spr_staff_ranks_${tid}`,
      staff_categories: `spr_staff_categories_${tid}`,
      calendar_event_kinds: `spr_calendar_event_kinds_${tid}`,
      calendar_event_types: `spr_calendar_event_types_${tid}`,
      document_types: `spr_document_types_${tid}`,
      working_schedules: `spr_working_schedules_${tid}`,
      admission_doc_requirements: `spr_admission_doc_requirements_${tid}`,
      staff_recruitment_requirements: `spr_staff_recruitment_requirements_${tid}`,
      period_categories: `spr_period_categories_${tid}`,
      period_sequences: `spr_period_sequences_${tid}`,
      admission_settings: `spr_admission_settings_${tid}`,
      staff_onboarding_settings: `spr_staff_onboarding_settings_${tid}`,
      weekly_holidays: `spr_weekly_holidays_${tid}`,
    };

    let needsLocalSave = false;
    for (const [apiKey, storageKey] of Object.entries(taxonomyKeyMap)) {
      const val = cloudData[apiKey];
      const isEmptySyncableArray =
        (apiKey === "period_categories" || apiKey === "period_sequences") &&
        Array.isArray(val);
      const hasData =
        isEmptySyncableArray ||
        (val !== null &&
          typeof val === "object" &&
          (Array.isArray(val) ? val.length > 0 : Object.keys(val).length > 0));
      if (hasData) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(val));
          needsLocalSave = true;
        } catch {}
      }
    }

    if (needsLocalSave) {
      window.dispatchEvent(new CustomEvent("spr_taxonomies_synced", { detail: cloudData }));
      window.dispatchEvent(new CustomEvent("spr_calendar_event_kinds_updated"));
      window.dispatchEvent(new CustomEvent("spr_document_types_updated"));
      window.dispatchEvent(new CustomEvent("spr_admission_settings_updated"));
      window.dispatchEvent(new CustomEvent("spr_staff_onboarding_settings_updated"));
      window.dispatchEvent(new CustomEvent("spr_period_categories_updated"));
      window.dispatchEvent(new CustomEvent("spr_period_sequences_updated"));
    }
  } catch (err) {
    console.warn("[SyncEngine] Failed to sync tenant taxonomies:", err);
  }
};
