import { calendarSettings, copyReportSettings } from "./localStore";
import { getClassroomEffectiveTimezone } from "../constants/calendarConstants";

/**
 * Helper to format date based on date format settings and classroom timezone
 */
export function formatDate(selectedDate, customFormat, customTimezone) {
  const copyDateFmt = copyReportSettings.getDateFormat();
  const resolvedCopyFmt = copyDateFmt && copyDateFmt !== "APP_DEFAULT" ? copyDateFmt : "";
  const format = customFormat || resolvedCopyFmt || calendarSettings.getDateFormat();
  const d = selectedDate ? new Date(selectedDate) : new Date();
  if (isNaN(d.getTime())) {
    return String(selectedDate);
  }

  // If selectedDate is a pure date string (e.g. "2026-11-24"), don't shift timezone
  const isDateOnly = typeof selectedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate.trim());
  const tz = !isDateOnly ? (customTimezone || getClassroomEffectiveTimezone()) : undefined;

  let day, month, year, monthIdx;

  if (tz) {
    try {
      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
      const parts = formatter.formatToParts(d);
      year = parts.find((p) => p.type === "year")?.value || String(d.getFullYear());
      month = parts.find((p) => p.type === "month")?.value || String(d.getMonth() + 1).padStart(2, "0");
      day = parts.find((p) => p.type === "day")?.value || String(d.getDate()).padStart(2, "0");
      monthIdx = parseInt(month, 10) - 1;
    } catch {
      day = String(d.getDate()).padStart(2, "0");
      month = String(d.getMonth() + 1).padStart(2, "0");
      year = d.getFullYear();
      monthIdx = d.getMonth();
    }
  } else {
    day = String(d.getDate()).padStart(2, "0");
    month = String(d.getMonth() + 1).padStart(2, "0");
    year = d.getFullYear();
    monthIdx = d.getMonth();
  }

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fullMonthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  
  const mmm = monthNames[monthIdx] || "";
  const mmmm = fullMonthNames[monthIdx] || "";

  switch (format) {
    case "MM/DD/YYYY": return `${month}/${day}/${year}`;
    case "YYYY-MM-DD": return `${year}-${month}-${day}`;
    case "DD MMM YYYY": return `${day} ${mmm} ${year}`;
    case "DD MMMM YYYY": return `${day} ${mmmm} ${year}`;
    case "MMM DD, YYYY": return `${mmm} ${day}, ${year}`;
    case "MMMM DD, YYYY": return `${mmmm} ${day}, ${year}`;
    case "DD.MM.YYYY": return `${day}.${month}.${year}`;
    case "YYYY/MM/DD": return `${year}/${month}/${day}`;
    case "DD/MM/YYYY":
    default: return `${day}/${month}/${year}`;
  }
}

/**
 * Utility to generate formatted plain text report
 */
export function generateReportText({
  studentName = "",
  groupName = "",
  selectedSession = "",
  selectedDate = "",
  lessonTitle = "",
  isBookMode = false,
  juzPageData = [],
  mistakeData = [],
  stuckData = [],
  comment = "",
  includeGroup = true,
  includeTeacher = true,
  featureConfig = {},
}) {
  // 1. Date Formatting
  const formattedDate = formatDate(selectedDate);

  // 2. Extract Juz & Page Ranges
  const juzMap = new Map();
  const directRanges = [];

  juzPageData.forEach((row) => {
    if (row.ranges && Array.isArray(row.ranges)) {
      row.ranges.forEach((r) => {
        const s = (r.start || "").toString().trim();
        const e = (r.end || "").toString().trim();
        if (s) {
          if (e && e !== s) {
            directRanges.push(`${s}–${e}`);
          } else {
            directRanges.push(s);
          }
        }
      });
    }

    if (!row.juz || row.juz.toString().trim() === "") return;
    const juzNum = row.juz.toString().trim();
    if (!juzMap.has(juzNum)) {
      juzMap.set(juzNum, []);
    }
    if (row.ranges && Array.isArray(row.ranges)) {
      row.ranges.forEach((r) => {
        const s = (r.start || "").toString().trim();
        const e = (r.end || "").toString().trim();
        if (s) {
          if (e && e !== s) {
            juzMap.get(juzNum).push(`${s}–${e}`);
          } else {
            juzMap.get(juzNum).push(s);
          }
        }
      });
    }
  });

  const validJuzs = Array.from(juzMap.keys());
  const isSingleJuz = validJuzs.length <= 1;

  // 3. Header Block
  let lines = [];
  lines.push("Student Daily Progress Report");
  if (featureConfig.headerDate !== false) {
    lines.push(`Date: ${formattedDate}`);
  }
  if (featureConfig.studentSelect !== false) {
    lines.push(`Student Name: ${studentName || "N/A"}`);
  }
  if (lessonTitle) {
    lines.push(`Lesson: ${lessonTitle}`);
  }
  lines.push("");

  // 4. Juz & Page Block
  if (featureConfig.juzPageInput !== false) {
    if (!isBookMode && validJuzs.length > 0) {
      lines.push(`Juz Number: ${validJuzs.join(", ")}`);
      if (isSingleJuz) {
        const juzNum = validJuzs[0];
        const rangesStr = juzMap.get(juzNum).join(", ") || "N/A";
        lines.push(`Page: ${rangesStr}`);
      } else {
        validJuzs.forEach((juzNum, idx) => {
          const rangesStr = juzMap.get(juzNum).join(", ") || "N/A";
          if (idx === 0) {
            lines.push(`Page: ${juzNum.padStart(1)}: ${rangesStr}`);
          } else {
            // Align under "Page: " label
            const indent = " ".repeat(11);
            lines.push(`${indent}${juzNum}: ${rangesStr}`);
          }
        });
      }
    } else if (isBookMode && directRanges.length > 0) {
      lines.push(`Page: ${directRanges.join(", ")}`);
    } else {
      if (!isBookMode) lines.push("Juz Number: N/A");
      lines.push("Page: N/A");
    }
    lines.push("");
  }

  // Helper for mistake/stuck items formatting
  const countValidItems = (data) => {
    return data.reduce((total, row) => {
      if (!row.page || row.page.toString().trim() === "") return total;
      const validAyahs = row.ayahs.filter(a => a.value && a.value.toString().trim() !== "").length;
      return total + (validAyahs > 0 ? validAyahs : 0);
    }, 0);
  };

  const totalMistakes = countValidItems(mistakeData);
  const totalStuck = countValidItems(stuckData);

  // 5. Session Summary Block
  const showSessionName = featureConfig.sessionSelect !== false;
  const showMistakes = featureConfig.mistakeTracker !== false;
  const showStuck = featureConfig.stuckTracker !== false;

  if (showSessionName || showMistakes || showStuck) {
    lines.push("Session Summary");
    if (showSessionName) {
      lines.push(`Session Name: ${selectedSession || "N/A"}`);
    }
    if (showMistakes) {
      lines.push(`Mistake: ${totalMistakes}`);
    }
    if (showStuck) {
      lines.push(`Stuck: ${totalStuck}`);
    }
    lines.push("");
  }

  // Helper to extract detail list grouped by juz
  const formatDetailSection = (title, data) => {
    const detailByJuz = new Map();

    data.forEach((row) => {
      if (!row.page || row.page.toString().trim() === "") return;
      const juzNum = (row.juz || validJuzs[0] || "").toString().trim();
      const pageStr = row.page.toString().trim();

      const validAyahs = (row.ayahs || [])
        .map((a) => (a.value || "").toString().trim())
        .filter((v) => v !== "");

      if (validAyahs.length === 0) return;

      if (!detailByJuz.has(juzNum)) {
        detailByJuz.set(juzNum, []);
      }

      const unitLabel = isBookMode ? "Line" : "Ayah";
      validAyahs.forEach((ayahVal) => {
        detailByJuz.get(juzNum).push(`Page ${pageStr} ${unitLabel} ${ayahVal}`);
      });
    });

    if (detailByJuz.size === 0) return null;

    let resLines = [title];

    if (isBookMode || isSingleJuz) {
      // Single Juz or Book format (flush items)
      detailByJuz.forEach((entries) => {
        entries.forEach((item) => {
          resLines.push(item);
        });
      });
    } else {
      // Multiple Juz format
      detailByJuz.forEach((entries, juzNum) => {
        entries.forEach((item, idx) => {
          if (idx === 0) {
            resLines.push(`${juzNum}: ${item}`);
          } else {
            // Indent subsequent items under the juz prefix
            const padLen = juzNum.length + 4; // e.g. "17: " + 4 spaces = 6 spaces
            resLines.push(`${" ".repeat(padLen)}${item}`);
          }
        });
      });
    }

    return resLines.join("\n");
  };

  // 6. Mistake Section
  if (showMistakes) {
    const mistakeStr = formatDetailSection("Mistake", mistakeData);
    if (mistakeStr) {
      lines.push(mistakeStr);
      lines.push("");
    }
  }

  // 7. Stuck Section
  if (showStuck) {
    const stuckStr = formatDetailSection("Stuck", stuckData);
    if (stuckStr) {
      lines.push(stuckStr);
      lines.push("");
    }
  }

  // 8. Comment Section
  if (featureConfig.commentSection !== false && comment && comment.trim()) {
    lines.push("Comment");
    lines.push(comment.trim());
    lines.push("");
  }

  // 9. Footer Group & Teacher Line
  // Rule: If Group Name is NOT included, Teacher Mention is also omitted!
  if (includeGroup && featureConfig.studentSelect !== false) {
    let footerParts = [];
    if (includeTeacher) {
      const rawTeacher = typeof window !== "undefined" ? localStorage.getItem("spr_copy_teacher_name") || "Mustafa" : "Mustafa";
      const cleanTeacher = rawTeacher.replace(/^@+/, "").trim();
      footerParts.push(`@${cleanTeacher || "Mustafa"}`);
    }
    let groupStr = groupName ? groupName.trim() : "Ml Saqib's Group";
    if (!groupStr.toLowerCase().endsWith("group") && !groupStr.toLowerCase().includes("'s")) {
      groupStr = `${groupStr}'s Group`;
    }
    footerParts.push(`He's Student of ${groupStr}.`);

    if (footerParts.length > 0) {
      lines.push(footerParts.join(" "));
    }
  }

  // Trim trailing blank lines
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines.join("\n");
}
