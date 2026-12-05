/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : CONFIG
 * FILE         : assets/js/config.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Konfigurasi aplikasi dan konstanta bersama. Alamat Web App backend
 * diatur di sini. Semua modul lain membaca nilai dari JKS.config.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - (tidak ada)
 * Used By
 * - Semua modul JavaScript lain
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 1. CONSTANTS
  // ============================================================
  const STORAGE_PREFIX = "jks.";

  // ============================================================
  // 2. CONFIGURATION
  // ============================================================
  JKS.config = {
    APP_NAME: "JKS",
    APP_FULL_NAME: "Jimmy Knowledge System",
    APP_VERSION: "0.6.0",

    // Alamat Apps Script Web App (berakhiran /exec).
    API_URL: "https://script.google.com/macros/s/AKfycbwWsK33eD4VgJWsBa5YChw5RUlM8WXR7JVziDh0jWTx5MmQxXR9MwCIvyOTdFEATbOpzQ/exec",
    TIMEOUT_MS: 90000,

    TIME_ZONE: "Asia/Jakarta",
    LOCALE: "id-ID",
    STORAGE_PREFIX: STORAGE_PREFIX,

    // Aturan editor (dipakai mulai tahap 1b).
    HEARTBEAT_SECONDS: 60,
    IDLE_LIMIT_MINUTES: 15,
    AUTOSAVE_SECONDS: 30,
    LIST_PAGE_SIZE: 20,
    SLOW_CALL_MS: 8000,

    // Tanda galat sesi dari backend.
    SESSION_ERROR_CODES: ["TOKEN_REQUIRED"],
    SESSION_ERROR_PATTERN: /login kembali|sesi tidak valid|sesi.*berakhir|token sesi/i,

    PAGES: {
      login: "login.html",
      home: "index.html",
      documents: "dokumen.html",
      detail: "dokumen-detail.html",
      search: "cari.html",
      categories: "kategori.html",
      reminders: "pengingat.html",
      trash: "trash.html",
      backup: "backup.html",
      finance: "keuangan.html",
      financeBook: "keuangan-buku.html",
      profile: "profil.html",
      status: "status.html"
    },

    DOC_TYPES: [
      { label: "Catatan", prefix: "CAT", icon: "\uD83D\uDCDD" },
      { label: "Ide", prefix: "IDE", icon: "\uD83D\uDCA1" },
      { label: "Kantor", prefix: "KTR", icon: "\uD83C\uDFE2" },
      { label: "Cafe", prefix: "CFE", icon: "\u2615" },
      { label: "Hasil Rapat", prefix: "RPT", icon: "\uD83D\uDDD2\uFE0F" },
      { label: "Hutang", prefix: "HTG", icon: "\uD83D\uDCB3" },
      { label: "Keuangan", prefix: "KEU", icon: "\uD83D\uDCB0" },
      { label: "Tabungan", prefix: "TBG", icon: "\uD83C\uDFE6" },
      { label: "Lain-lain", prefix: "LLN", icon: "\uD83D\uDCC1" }
    ]
  };

  // Alamat API dapat ditimpa lewat localStorage (untuk uji), bila perlu.
  JKS.config.apiUrl = function () {
    try {
      const override = root.localStorage.getItem(STORAGE_PREFIX + "api_url_override");
      if (override) { return override; }
    } catch (error) { /* abaikan */ }
    return JKS.config.API_URL;
  };

  // ============================================================
  // 3. NAVIGASI TERPUSAT
  // ============================================================
  // Semua perpindahan halaman lewat JKS.go agar mudah diuji.
  JKS.go = function (url) {
    const hooks = root.JKS_TEST_HOOKS;
    if (hooks && typeof hooks.go === "function") { return hooks.go(url); }
    root.location.assign(url);
  };
})(window);
