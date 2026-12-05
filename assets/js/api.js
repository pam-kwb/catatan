/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : API
 * FILE         : assets/js/api.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Satu-satunya pintu komunikasi dengan backend Apps Script.
 * Memakai POST bertipe text/plain (agar lolos CORS), menambahkan token
 * dan client_id, mengukur waktu, menyeragamkan hasil, dan menangani
 * sesi berakhir.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - auth.js (dibaca saat dipanggil)
 * Used By
 * - auth.js
 * - halaman-halaman
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 1. CONSTANTS
  // ============================================================
  const MAX_RECORDED_CALLS = 30;
  const LOGIN_ACTION = "auth.login";
  const DOCUMENT_ACTION_PATTERN = /^documents\./;

  const lastCalls = [];

  // ============================================================
  // 2. HELPERS
  // ============================================================

  /** Hasil gagal yang seragam. */
  function failure(code, message) {
    return { ok: false, data: null, message: message, code: code, raw: null, sessionExpired: false };
  }

  /** Menyeragamkan respons backend. */
  function normalize(json) {
    const response = json || {};
    const code = response.error
      ? (typeof response.error === "string" ? response.error : (response.error.code || ""))
      : "";

    return {
      ok: response.success === true,
      data: response.data === undefined ? null : response.data,
      message: String(response.message || ""),
      code: code,
      raw: response,
      sessionExpired: false
    };
  }

  /** Apakah kegagalan ini berarti sesi tidak berlaku lagi? */
  function isSessionError(response, action) {
    if (response.ok || action === LOGIN_ACTION) { return false; }

    return (
      JKS.config.SESSION_ERROR_CODES.indexOf(response.code) !== -1 ||
      JKS.config.SESSION_ERROR_PATTERN.test(response.message)
    );
  }

  function record(action, response) {
    lastCalls.unshift({
      action: action,
      ms: response.ms,
      serverMs: response.serverMs,
      ok: response.ok,
      code: response.code,
      at: new Date().toISOString()
    });

    if (lastCalls.length > MAX_RECORDED_CALLS) { lastCalls.length = MAX_RECORDED_CALLS; }
  }

  // ============================================================
  // 3. PUBLIC FUNCTIONS
  // ============================================================

  /**
   * Memanggil satu action backend.
   * options.auth === false : tanpa token.
   * options.handleSession === false : jangan alihkan ke Login saat sesi habis.
   */
  async function call(action, data, options) {
    const opts = options || {};
    const body = { action: action, data: data ? Object.assign({}, data) : {} };

    if (opts.auth !== false && JKS.auth) {
      const token = JKS.auth.getToken();
      if (token) { body.token = token; }
    }

    // client_id (ID tab) dipakai backend untuk kunci edit dokumen.
    if (DOCUMENT_ACTION_PATTERN.test(action) && body.data.client_id === undefined && JKS.auth) {
      body.data.client_id = JKS.auth.clientId();
    }

    const started = Date.now();
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, JKS.config.TIMEOUT_MS) : null;
    let response = null;

    try {
      const result = await root.fetch(JKS.config.apiUrl(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body),
        signal: controller ? controller.signal : undefined
      });

      const text = await result.text();
      let json = null;

      try { json = JSON.parse(text); } catch (parseError) { json = null; }

      response = json
        ? normalize(json)
        : failure("NON_JSON", "Server memberi jawaban yang tidak dikenali. Coba lagi sebentar lagi.");

    } catch (error) {
      response = error && error.name === "AbortError"
        ? failure("TIMEOUT", "Server terlalu lama menjawab. Coba lagi.")
        : failure("NETWORK", "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.");

    } finally {
      if (timer) { clearTimeout(timer); }
    }

    response.ms = Date.now() - started;
    response.serverMs = response.raw && response.raw.meta && typeof response.raw.meta.duration_ms === "number"
      ? response.raw.meta.duration_ms
      : null;

    record(action, response);

    if (isSessionError(response, action)) {
      response.sessionExpired = true;

      if (opts.handleSession !== false && JKS.auth) {
        JKS.auth.handleSessionExpired();
      }
    }

    return response;
  }

  /** Pemeriksaan kesehatan backend (GET, tanpa token). */
  async function health() {
    const started = Date.now();
    let response;

    try {
      const result = await root.fetch(JKS.config.apiUrl() + "?action=health");
      const json = JSON.parse(await result.text());
      response = normalize(json);
    } catch (error) {
      response = failure("NETWORK", "Tidak dapat terhubung ke server.");
    }

    response.ms = Date.now() - started;
    response.serverMs = response.raw && response.raw.meta && typeof response.raw.meta.duration_ms === "number"
      ? response.raw.meta.duration_ms
      : null;

    record("health", response);

    return response;
  }

  JKS.api = { call: call, health: health, lastCalls: lastCalls };
})(window);
