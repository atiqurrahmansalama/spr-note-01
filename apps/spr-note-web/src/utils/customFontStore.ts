/**
 * Custom Font Storage & Runtime FontFace Loader
 * Supports .woff2, .woff, .ttf, .otf files persisted in tenant/user-scoped IndexedDB
 * with synchronous metadata index for instant hydration on startup.
 */

export interface CustomFontRecord {
  id: string;
  name: string;
  familyName: string;
  subLabel: string;
  css: string;
  category: string;
  scripts: string[];
  isCustom: true;
  fileName: string;
  fileSize: number;
  format: string;
  uploadedAt: string;
  dataUrl: string;
}

const DB_NAME = 'spr_custom_fonts_v1';
const STORE_NAME = 'fonts';
const MAX_FONT_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const ALLOWED_EXTENSIONS = ['.woff2', '.woff', '.ttf', '.otf'];

function resolveFontScope(): string {
  try {
    const rawUser = localStorage.getItem('user');
    const tenantId = localStorage.getItem('spr_active_tenant_id') || 'default';
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const uid = parsed?.id || parsed?.username || 'anon';
      return `${tenantId}_${uid}`;
    }
    return tenantId;
  } catch {
    return 'default';
  }
}

function getFallbackStorageKey(): string {
  return `spr_custom_fonts_${resolveFontScope()}`;
}

function openFontDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'storageKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function formatFromExtension(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.woff')) return 'woff';
  if (lower.endsWith('.otf')) return 'opentype';
  return 'truetype';
}

export function validateFontFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'No font file provided.' };
  }
  const lower = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasValidExt) {
    return {
      valid: false,
      error: 'Unsupported format. Please upload .woff2, .woff, .ttf, or .otf font files.',
    };
  }
  if (file.size > MAX_FONT_BYTES) {
    return {
      valid: false,
      error: 'Font file is too large. Maximum allowed size is 5 MB.',
    };
  }
  return { valid: true };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read font file.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeDisplayName(fileName: string): string {
  const base = fileName.replace(/\.(woff2?|ttf|otf)$/i, '');
  const clean = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return clean || 'Custom Font';
}

export function registerCustomFontInDocument(font: CustomFontRecord): void {
  if (typeof document === 'undefined' || !font?.dataUrl || !font?.familyName) return;

  const styleId = `spr-custom-font-${font.id}`;
  if (!document.getElementById(styleId)) {
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent = `
      @font-face {
        font-family: '${font.familyName}';
        src: url('${font.dataUrl}') format('${font.format || 'truetype'}');
        font-weight: 100 900;
        font-style: normal;
        font-display: swap;
      }
    `;
    document.head.appendChild(styleEl);
  }

  if (typeof FontFace !== 'undefined' && document.fonts) {
    try {
      const face = new FontFace(font.familyName, `url("${font.dataUrl}")`);
      face
        .load()
        .then((loadedFace) => {
          document.fonts.add(loadedFace);
        })
        .catch(() => {
          // @font-face style tag remains active fallback
        });
    } catch {
      // ignore invalid FontFace errors
    }
  }
}

export function unregisterCustomFontInDocument(fontId: string): void {
  if (typeof document === 'undefined') return;
  const styleEl = document.getElementById(`spr-custom-font-${fontId}`);
  if (styleEl && styleEl.parentNode) {
    styleEl.parentNode.removeChild(styleEl);
  }
}

export async function loadStoredCustomFonts(): Promise<CustomFontRecord[]> {
  const scope = resolveFontScope();
  const db = await openFontDb();

  let records: CustomFontRecord[] = [];
  if (db) {
    records = await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          const scoped = rows
            .filter((r: any) => r?.scope === scope && r?.record)
            .map((r: any) => r.record as CustomFontRecord);
          resolve(scoped);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  } else {
    try {
      const raw = localStorage.getItem(getFallbackStorageKey());
      records = raw ? JSON.parse(raw) : [];
    } catch {
      records = [];
    }
  }

  records.forEach(registerCustomFontInDocument);
  return records;
}

export async function saveCustomFontFile(
  file: File,
  customLabel?: string,
  scripts: string[] = ['en', 'bn', 'ar', 'ur']
): Promise<CustomFontRecord> {
  const check = validateFontFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const dataUrl = await readFileAsDataUrl(file);
  const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const familyName = `SPRCustomFont_${id}`;
  const displayName = (customLabel || '').trim() || sanitizeDisplayName(file.name);
  const format = formatFromExtension(file.name);

  // Verify font binary can be parsed cleanly by browser FontFace before persisting
  if (typeof FontFace !== 'undefined') {
    const probe = new FontFace(familyName, `url("${dataUrl}")`);
    await probe.load();
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.add(probe);
    }
  }

  const record: CustomFontRecord = {
    id,
    name: displayName,
    familyName,
    subLabel: `Uploaded (${format.toUpperCase()})`,
    css: `'${familyName}', system-ui, sans-serif`,
    category: 'Custom',
    scripts,
    isCustom: true,
    fileName: file.name,
    fileSize: file.size,
    format,
    uploadedAt: new Date().toISOString(),
    dataUrl,
  };

  registerCustomFontInDocument(record);

  const scope = resolveFontScope();
  const db = await openFontDb();
  if (db) {
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put({
          storageKey: `${scope}::${record.id}`,
          scope,
          record,
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(new Error('Failed to store uploaded font.'));
      } catch (err) {
        reject(err);
      }
    });
  } else {
    const existing = await loadStoredCustomFonts();
    localStorage.setItem(getFallbackStorageKey(), JSON.stringify([...existing, record]));
  }

  return record;
}

export async function deleteStoredCustomFont(fontId: string): Promise<void> {
  unregisterCustomFontInDocument(fontId);
  const scope = resolveFontScope();
  const db = await openFontDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(`${scope}::${fontId}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } else {
    try {
      const raw = localStorage.getItem(getFallbackStorageKey());
      const list: CustomFontRecord[] = raw ? JSON.parse(raw) : [];
      localStorage.setItem(
        getFallbackStorageKey(),
        JSON.stringify(list.filter((item) => item.id !== fontId))
      );
    } catch {
      // ignore
    }
  }
}
