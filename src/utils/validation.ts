/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const DEFAULT_SCHOOL_LOGO = "https://i.ibb.co/jvMw1KJQ/photo-2026-05-22-17-42-26.jpg";
export const DEFAULT_STUDENT_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200";
export const DEFAULT_TEACHER_AVATAR = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200";
export const DEFAULT_DIRECTOR_AVATAR = "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=200";

// Synchronized verbatim with firebase-blueprint.json patterns & bounds
export const BLUEPRINT_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const BLUEPRINT_URL_REGEX = /^https?:\/\//i;
export const BLUEPRINT_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/**
 * Strictly validates image URLs so only http:// or https:// URLs within 500 chars are rendered.
 * Blocks javascript:, data:, vbscript:, and malformed URLs.
 */
export function sanitizeImageUrl(url: string | undefined | null, fallback = DEFAULT_STUDENT_AVATAR): string {
  if (!url || typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (trimmed.length < 8 || trimmed.length > 500) return fallback;
  if (!BLUEPRINT_URL_REGEX.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

export function clampText(val: string | undefined | null, maxLen: number, fallback = ""): string {
  if (!val || typeof val !== "string") return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function toSafeDocId(raw: string, prefix = "id"): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 120);
  if (!cleaned || !BLUEPRINT_ID_REGEX.test(cleaned)) {
    return `${prefix}-${Date.now()}`;
  }
  return cleaned;
}

export function normalizeDateString(dateStr?: string): string {
  if (dateStr && BLUEPRINT_DATE_REGEX.test(dateStr.trim())) {
    return dateStr.trim();
  }
  return new Date().toISOString().split("T")[0];
}

/**
 * Computes a deterministic 64-character SHA-256 hex ID from an email address
 * for secure role_invites lookup without exposing raw emails in document paths.
 */
export async function hashEmailForInvite(email: string): Promise<string> {
  const clean = email.trim().toLowerCase();
  const encoded = new TextEncoder().encode(clean);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Neutralizes spreadsheet formula injection (CSV injection) and quotes cells safely.
 */
function escapeCsvCell(value: string | number | undefined | null): string {
  let str = value === undefined || value === null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (str.includes('"') || str.includes(",") || str.includes("\n") || str.includes("\r")) {
    str = '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/**
 * Downloads an Excel-compatible Arabic UTF-8 CSV file with BOM.
 */
export function exportToArabicCsv(
  filename: string,
  headers: string[],
  rows: (string | number | undefined | null)[][]
): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const bom = "\uFEFF";
  const blob = new Blob([bom + csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
