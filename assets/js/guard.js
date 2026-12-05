/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : GUARD
 * FILE         : assets/js/guard.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Pelindung halaman: halaman yang butuh login mengalihkan ke Login bila
 * belum ada sesi; halaman Login mengalihkan ke Beranda bila sudah masuk.
 * Berpindah halaman TIDAK memanggil server (supaya cepat); sesi baru
 * diuji saat ada panggilan API yang ditolak.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - auth.js
 * Used By
 * - halaman-halaman
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  /** Mengembalikan true bila boleh lanjut; false bila sedang dialihkan. */
  function protect() {
    if (JKS.auth.isLoggedIn()) { return true; }

    JKS.go(JKS.auth.loginUrl("kembali=" + encodeURIComponent(JKS.auth.currentRelative())));

    return false;
  }

  /** Untuk halaman Login: sudah masuk berarti langsung ke tujuan. */
  function redirectIfLoggedIn(target) {
    if (!JKS.auth.isLoggedIn()) { return false; }

    JKS.go(target || JKS.config.PAGES.home);

    return true;
  }

  JKS.guard = { protect: protect, redirectIfLoggedIn: redirectIfLoggedIn };
})(window);
