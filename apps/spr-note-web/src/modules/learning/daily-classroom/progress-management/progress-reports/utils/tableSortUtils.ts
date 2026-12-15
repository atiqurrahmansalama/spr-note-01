import { Column } from "@/components/ui/DataTable";

export interface TableSortConfig {
  key: string | null;
  direction: "asc" | "desc" | null;
}

function parseTimeStringToMs(timeStr: string): number | null {
  const cleaned = String(timeStr || "").trim();
  if (!cleaned || cleaned === "—") return null;
  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  const meridiem = match[4]?.toUpperCase();

  if (Number.isNaN(hours) || Number.isNaN(minutes) || Number.isNaN(seconds)) return null;
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  return ((hours * 3600 + minutes * 60 + seconds) * 1000) % 86_400_000;
}

function parseCalendarDateUtcMs(rawDate: any): number | null {
  if (!rawDate) return null;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return Date.UTC(rawDate.getFullYear(), rawDate.getMonth(), rawDate.getDate());
  }
  const str = String(rawDate).trim();
  if (!str) return null;

  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  const parsed = new Date(str.includes(" ") ? str.replace(" ", "T") : str);
  if (!Number.isNaN(parsed.getTime())) {
    return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  return null;
}

/**
 * Canonical Date + Time numeric sort key for Progress Reports.
 * Combines the report's calendar date (Date.UTC midnight) with its exact time-of-day
 * so records on the same day ALWAYS sort strictly by actual timestamp/display time.
 */
export function getReportDateTimeSortValue(rep: any): number {
  if (!rep || typeof rep !== "object") return 0;

  const dateMs =
    parseCalendarDateUtcMs(rep.isoDateOnly) ??
    parseCalendarDateUtcMs(rep.report_date) ??
    parseCalendarDateUtcMs(rep.date) ??
    parseCalendarDateUtcMs(rep.selectedDate);

  const rawTsSource =
    rep.created_at ||
    rep.client_created_at ||
    rep.updated_at ||
    rep.client_updated_at ||
    rep.generate_date ||
    rep.date_time;

  let tsDate: Date | null = null;
  if (rawTsSource) {
    const rawStr = typeof rawTsSource === "string" ? rawTsSource.trim().replace(" ", "T") : rawTsSource;
    const d = new Date(rawStr);
    if (!Number.isNaN(d.getTime()) && d.getTime() > 0) {
      tsDate = d;
    }
  }

  if (dateMs === null) {
    return tsDate ? tsDate.getTime() : 0;
  }

  const displayTimeMs =
    parseTimeStringToMs(rep.formattedGenerateTime) ??
    parseTimeStringToMs(rep.formattedTime) ??
    parseTimeStringToMs(rep.time);

  let timeOfDayMs = 0;
  if (displayTimeMs !== null) {
    // Preserve sub-minute millisecond precision from creation timestamp when available
    const subMinuteMs = tsDate ? tsDate.getTime() % 60_000 : 0;
    timeOfDayMs = displayTimeMs + subMinuteMs;
  } else if (tsDate) {
    timeOfDayMs =
      ((tsDate.getHours() * 3600 + tsDate.getMinutes() * 60 + tsDate.getSeconds()) * 1000 +
        tsDate.getMilliseconds()) %
      86_400_000;
  }

  return dateMs + timeOfDayMs;
}

/**
 * Universal Dataset Sorter for Enterprise DataTables
 * Supports custom sortValue extractors, natural alphanumeric comparison, numeric ranking, and null handling.
 */
export function sortDataset<T>(
  data: T[],
  sortConfig: TableSortConfig,
  columns: Column<T>[]
): T[] {
  if (!sortConfig.key || !sortConfig.direction) {
    return data;
  }

  const activeSortColumn = columns.find(
    (c: any) =>
      (c.sortKey || c.accessor || c.key || c.id || c.dataIndex) === sortConfig.key
  ) as any;

  if (!activeSortColumn) return data;

  const { direction } = sortConfig;
  const isAsc = direction === "asc";
  const shallow = [...data];

  return shallow.sort((a, b) => {
    let valA: any;
    let valB: any;

    if (typeof activeSortColumn.sortValue === "function") {
      valA = activeSortColumn.sortValue(a);
      valB = activeSortColumn.sortValue(b);
    } else {
      const key = activeSortColumn.sortKey || activeSortColumn.key;
      valA = (a as any)[key];
      valB = (b as any)[key];
    }

    if (valA !== valB) {
      if (valA === null || valA === undefined || valA === "") return 1;
      if (valB === null || valB === undefined || valB === "") return -1;

      const numA = Number(valA);
      const numB = Number(valB);
      if (!isNaN(numA) && !isNaN(numB) && typeof valA !== "boolean" && typeof valB !== "boolean") {
        return isAsc ? numA - numB : numB - numA;
      }

      return isAsc
        ? String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: "base" })
        : String(valB).localeCompare(String(valA), undefined, { numeric: true, sensitivity: "base" });
    }

    // Deterministic tiebreaker when primary sort keys are equal:
    // Compare exact canonical Date + Time timestamp, then record id
    const tA = getReportDateTimeSortValue(a);
    const tB = getReportDateTimeSortValue(b);
    if (tA !== tB) {
      return isAsc ? tA - tB : tB - tA;
    }

    const idA = String((a as any).server_id || (a as any).id || (a as any).report_unique_id || "");
    const idB = String((b as any).server_id || (b as any).id || (b as any).report_unique_id || "");
    return idA.localeCompare(idB, undefined, { numeric: true });
  });
}
