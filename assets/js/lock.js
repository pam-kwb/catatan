/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : EDIT LOCK
 * FILE         : assets/js/lock.js
 * VERSION      : 0.6.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-03
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Mengatur kunci edit dokumen di sisi tampilan: ambil kunci, detak
 * berkala, lepas kunci, dan pelepasan saat halaman ditutup. Aturan
 * kunci (3 menit, satu penyunting) dijalankan oleh backend.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 * 0.4.0 - Diimplementasikan: acquire, heartbeat, release, beacon.
 * 0.6.0 - adopt(): memakai kunci yang sudah diberikan saat dokumen dibuat.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - api.js
 * - auth.js
 * Used By
 * - dokumen-detail.html
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  /**
   * Membuat pengelola kunci untuk satu dokumen.
   * callbacks.onLost(response)  : kunci hilang di tengah jalan.
   */
  function create(documentId, callbacks) {
    const cb = callbacks || {};
    let held = false;
    let timer = null;
    let info = null;

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    async function beat() {
      if (!held) { return; }
      const response = await JKS.api.call("documents.heartbeat", { document_id: documentId }, { handleSession: true });

      if (response.ok) { info = response.data; return; }

      // Gangguan jaringan sesaat tidak dianggap kehilangan kunci.
      if (response.code === "NETWORK" || response.code === "TIMEOUT" || response.code === "NON_JSON") { return; }

      held = false;
      stopTimer();
      if (cb.onLost) { cb.onLost(response); }
    }

    async function acquire(takeover) {
      const response = await JKS.api.call("documents.lock", { document_id: documentId, takeover: takeover === true });

      if (response.ok) {
        held = true;
        info = response.data;
        stopTimer();
        timer = setInterval(beat, JKS.config.HEARTBEAT_SECONDS * 1000);
      }

      return response;
    }

    /** Memakai kunci yang sudah dipegang (mis. dari documents.create + open_for_edit). */
    function adopt(lockInfo) {
      held = true;
      info = lockInfo || null;
      stopTimer();
      timer = setInterval(beat, JKS.config.HEARTBEAT_SECONDS * 1000);
    }

    async function release() {
      stopTimer();
      if (!held) { return null; }
      held = false;
      return JKS.api.call("documents.unlock", { document_id: documentId }, { handleSession: false });
    }

    // Lepas kunci sebisanya saat tab ditutup (tanpa menunggu jawaban).
    function releaseOnExit() {
      if (!held) { return; }
      held = false;
      stopTimer();

      try {
        const body = JSON.stringify({
          action: "documents.unlock",
          token: JKS.auth.getToken(),
          data: { document_id: documentId, client_id: JKS.auth.clientId() }
        });

        if (root.navigator && root.navigator.sendBeacon) {
          root.navigator.sendBeacon(JKS.config.apiUrl(), new Blob([body], { type: "text/plain;charset=utf-8" }));
        }
      } catch (error) { /* kunci akan kedaluwarsa sendiri dalam 3 menit */ }
    }

    root.addEventListener("pagehide", releaseOnExit);

    return {
      acquire: acquire,
      adopt: adopt,
      release: release,
      isHeld: function () { return held; },
      info: function () { return info; },
      stop: stopTimer
    };
  }

  JKS.lock = { create: create };
})(window);
