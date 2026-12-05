/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : CACHE
 * FILE         : assets/js/cache.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Penyimpanan sementara per tab (sessionStorage) agar halaman dapat
 * menampilkan data terakhir seketika sambil data terbaru dimuat.
 * Satu panggilan backend memakan beberapa detik, jadi ini penting.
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
 * - halaman-halaman
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  const PREFIX = "cache.";

  function store() {
    try { return root.sessionStorage; } catch (error) { return null; }
  }

  /** Mengambil nilai; null bila tidak ada atau lebih tua dari maxAgeMs. */
  function get(key, maxAgeMs) {
    const s = store();

    if (!s) { return null; }

    try {
      const raw = s.getItem(JKS.config.STORAGE_PREFIX + PREFIX + key);
      const entry = raw ? JSON.parse(raw) : null;

      if (!entry) { return null; }
      if (maxAgeMs && Date.now() - entry.t > maxAgeMs) { return null; }

      return entry.v;
    } catch (error) {
      return null;
    }
  }

  /** Menyimpan nilai beserta waktunya. */
  function set(key, value) {
    const s = store();

    if (!s) { return; }

    try {
      s.setItem(JKS.config.STORAGE_PREFIX + PREFIX + key, JSON.stringify({ t: Date.now(), v: value }));
    } catch (error) { /* penyimpanan penuh: abaikan */ }
  }

  function remove(key) {
    const s = store();
    if (s) { s.removeItem(JKS.config.STORAGE_PREFIX + PREFIX + key); }
  }

  /** Menghapus seluruh cache (dipakai saat keluar). */
  function clearAll() {
    const s = store();

    if (!s) { return; }

    Object.keys(s).forEach(function (key) {
      if (key.indexOf(JKS.config.STORAGE_PREFIX + PREFIX) === 0) { s.removeItem(key); }
    });
  }

  JKS.cache = { get: get, set: set, remove: remove, clearAll: clearAll };
})(window);
