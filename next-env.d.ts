import * as XLSX from "xlsx";
import Papa from "papaparse";
import type { SourceRow } from "./matching";

export interface ParsedFile {
  headers: string[];
  rows: SourceRow[];
}

export async function parseFile(file: File): Promise<ParsedFile> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".csv")) {
    const text = await file.text();
    const parsed = Papa.parse<SourceRow>(text, { header: true, skipEmptyLines: true });
    const headers = parsed.meta.fields || [];
    return { headers, rows: parsed.data };
  }

  // Treat everything else (.xlsx, .xls) as a spreadsheet.
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<SourceRow>(firstSheet, { defval: "" });
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { headers, rows };
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

// Excel stores dates as serial numbers sometimes; this normalizes a cell
// value (string, Excel serial, or JS Date) down to YYYY-MM-DD / HH:MM.
// Real-world exports are messy — trailing pipes/junk characters, "20 Jun,
// 2026" style formats, etc. — so this tries several strategies rather than
// trusting `new Date(...)` alone, which silently mis-parses odd formats
// instead of failing loudly.
export function splitDateTime(value: string | number | undefined): { date: string; time: string } {
  if (value === undefined || value === "") return { date: "", time: "" };

  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      const date = `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
      const time =
        parsed.H !== undefined ? `${String(parsed.H).padStart(2, "0")}:${String(parsed.M).padStart(2, "0")}` : "";
      return { date, time };
    }
  }

  // Strip anything that isn't part of a normal date/time — trailing "|",
  // stray pipes, double spaces, etc. — before attempting to parse.
  const str = String(value)
    .trim()
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!str) return { date: "", time: "" };

  // Strategy 1: "20 Jun, 2026" or "20 Jun 2026" (with optional time after),
  // the format Reelo exports use. Handled explicitly with a month lookup
  // rather than relying on the native Date parser, which is inconsistent
  // across browsers for this format.
  const monthNameMatch = str.match(
    /^(\d{1,2})\s+([A-Za-z]{3,})\.?,?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM|am|pm)?)?/
  );
  if (monthNameMatch) {
    const [, day, monName, year, hh, mm, ampm] = monthNameMatch;
    const month = MONTHS[monName.slice(0, 3).toLowerCase()];
    if (month) {
      const date = `${year}-${String(month).padStart(2, "0")}-${String(parseInt(day, 10)).padStart(2, "0")}`;
      let time = "";
      if (hh) {
        let h = parseInt(hh, 10);
        if (ampm) {
          const isPM = ampm.toLowerCase() === "pm";
          if (isPM && h < 12) h += 12;
          if (!isPM && h === 12) h = 0;
        }
        time = `${String(h).padStart(2, "0")}:${mm}`;
      }
      return { date, time };
    }
  }

  // Strategy 2: DD/MM/YYYY or DD-MM-YYYY (with optional time), common in
  // Indian POS exports.
  const numericMatch = str.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?/
  );
  if (numericMatch) {
    const [, d1, d2, year, hh, mm] = numericMatch;
    // Assume DD/MM/YYYY (day first) since that's the regional norm here.
    const date = `${year}-${d2.padStart(2, "0")}-${d1.padStart(2, "0")}`;
    const time = hh ? `${hh.padStart(2, "0")}:${mm}` : "";
    return { date, time };
  }

  // Strategy 3: ISO-ish "YYYY-MM-DD" or "YYYY-MM-DD HH:MM", which the
  // native Date parser handles reliably.
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(str)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(
        2,
        "0"
      )}`;
      const hasTime = /\d{1,2}:\d{2}/.test(str);
      const time = hasTime
        ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
        : "";
      return { date, time };
    }
  }

  // Nothing matched — rather than silently guessing (which is exactly the
  // bug that caused real bills to be misfiled), return the raw string as
  // the date so it's visibly wrong in the report instead of invisibly wrong.
  return { date: `UNPARSED: ${str}`, time: "" };
}

export function toNumber(value: string | number | undefined): number {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const cleaned = String(value).replace(/[₹,\s]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}
