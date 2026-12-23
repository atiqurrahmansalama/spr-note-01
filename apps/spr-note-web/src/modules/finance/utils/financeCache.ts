/**
 * Tenant-Scoped Stale-While-Revalidate (SWR) Local Cache for Finance & Accounts.
 * Enforces strict tenant key isolation (`spr_finance_<tenant>_v1`).
 */

export interface FinanceCacheBucket {
  kpis?: any;
  funds?: any[];
  invoices?: any[];
  receipts?: any[];
  feeHeads?: any[];
  feeStructures?: any[];
  waivers?: any[];
  payrollRuns?: any[];
  payslips?: any[];
  advances?: any[];
  payHeads?: any[];
  salaryStructures?: any[];
  accounts?: any[];
  vouchers?: any[];
  fiscalYears?: any[];
  budgets?: any[];
  auditLogs?: any[];
  trialBalance?: any;
  incomeExpense?: any;
  balanceSheet?: any;
  cashFlow?: any;
  dayBook?: any;
  duesAging?: any;
  updatedAt?: number;
}

function resolveTenantKey(tenantId?: string | null): string {
  const clean = String(tenantId || 'default').trim();
  return clean && clean !== 'null' && clean !== 'undefined' ? clean : 'default';
}

export function getFinanceCacheKey(tenantId?: string | null): string {
  return `spr_finance_cache_${resolveTenantKey(tenantId)}_v1`;
}

export function readFinanceCache(tenantId?: string | null): FinanceCacheBucket {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getFinanceCacheKey(tenantId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeFinanceCache(
  tenantId: string | null | undefined,
  patch: Partial<FinanceCacheBucket>
): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readFinanceCache(tenantId);
    const next: FinanceCacheBucket = {
      ...current,
      ...patch,
      updatedAt: Date.now(),
    };
    localStorage.setItem(getFinanceCacheKey(tenantId), JSON.stringify(next));
  } catch {
    // Ignore localStorage quota or private-mode errors safely
  }
}

export function readFinanceCacheSlice<K extends keyof FinanceCacheBucket>(
  tenantId: string | null | undefined,
  key: K
): FinanceCacheBucket[K] | undefined {
  const bucket = readFinanceCache(tenantId);
  return bucket[key];
}
