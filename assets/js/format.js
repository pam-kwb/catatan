/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : FORMAT
 * FILE         : assets/js/format.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Pemformat tampilan: tanggal dan jam (zona Asia/Jakarta), waktu
 * relatif, pembersih teks, dan info tipe dokumen. Data di backend tetap
 * berformat ISO; format ramah hanya untuk tampilan.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * Used By
 * - ui.js
 * - halaman-halaman
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 1. CONSTANTS
  // ============================================================
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const SECOND_MS = 1000;
  const MINUTE_S = 60;
  const HOUR_S = 3600;
  const DAY_S = 86400;

  // ============================================================
  // 2. FUNCTIONS
  // ============================================================

  /** Memecah waktu ISO menjadi bagian-bagian pada zona JKS. */
  function getParts(iso) {
    const date = new Date(iso);

    if (!iso || isNaN(date.getTime())) { return null; }

    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: JKS.config.TIME_ZONE,
      year: "numeric", month: "numeric", day: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23"
    });

    const parts = {};
    formatter.formatToParts(date).forEach(function (part) { parts[part.type] = part.value; });

    return {
      year: parts.year,
      month: Number(parts.month),
      day: String(Number(parts.day)),
      hour: parts.hour,
      minute: parts.minute
    };
  }

  /** Contoh: 20 Nov 2026, 09.39 */
  function dateTime(iso) {
    const p = getParts(iso);
    return p ? p.day + " " + MONTHS[p.month - 1] + " " + p.year + ", " + p.hour + "." + p.minute : "-";
  }

  /** Contoh: 20 Nov 2026 */
  function date(iso) {
    const p = getParts(iso);
    return p ? p.day + " " + MONTHS[p.month - 1] + " " + p.year : "-";
  }

  /** Contoh: 5 menit lalu, kemarin. */
  function relative(iso, nowMs) {
    const then = new Date(iso).getTime();

    if (!iso || isNaN(then)) { return "-"; }

    const seconds = Math.round(((nowMs === undefined ? Date.now() : nowMs) - then) / SECOND_MS);

    if (seconds < 45) { return "baru saja"; }
    if (seconds < HOUR_S) { return Math.max(1, Math.round(seconds / MINUTE_S)) + " menit lalu"; }
    if (seconds < DAY_S) { return Math.round(seconds / HOUR_S) + " jam lalu"; }
    if (seconds < 2 * DAY_S) { return "kemarin"; }
    if (seconds < 7 * DAY_S) { return Math.round(seconds / DAY_S) + " hari lalu"; }

    return date(iso);
  }

  /** Meloloskan karakter HTML. */
  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /** Memotong teks panjang dengan tanda elipsis. */
  function truncate(text, max) {
    const value = String(text || "");
    return value.length > max ? value.slice(0, max - 1) + "\u2026" : value;
  }

  /** Info tipe dokumen berdasarkan label (ikon, awalan). */
  function docTypeInfo(label) {
    const found = JKS.config.DOC_TYPES.filter(function (t) { return t.label === label; })[0];
    return found || { label: String(label || "Lainnya"), prefix: "", icon: "\uD83D\uDCC4" };
  }

  JKS.format = {
    dateTime: dateTime,
    date: date,
    relative: relative,
    escapeHtml: escapeHtml,
    truncate: truncate,
    docTypeInfo: docTypeInfo
  };
})(window);
