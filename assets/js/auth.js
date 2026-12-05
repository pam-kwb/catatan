/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : AUTH
 * FILE         : assets/js/auth.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Sesi pengguna: menyimpan token (sessionStorage, dan localStorage bila
 * Ingat saya), identitas tab (client_id), login, logout, dan penanganan
 * sesi berakhir. Token tidak pernah ditaruh di alamat halaman.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - api.js
 * - cache.js
 * Used By
 * - guard.js
 * - halaman-halaman
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 1. CONSTANTS
  // ============================================================
  const KEY_TOKEN = "token";
  const KEY_USER = "user";
  const KEY_CLIENT = "client_id";
  const CLIENT_PREFIX = "tab-";
  const CLIENT_RANDOM_BYTES = 8;
  const SAFE_TARGET_PATTERN = /^[a-z0-9\-]+\.html(\?[^#]*)?$/i;

  // ============================================================
  // 2. STORAGE HELPERS
  // ============================================================
  function k(name) { return JKS.config.STORAGE_PREFIX + name; }

  function session() { try { return root.sessionStorage; } catch (error) { return null; } }
  function local() { try { return root.localStorage; } catch (error) { return null; } }

  function read(store, name) {
    try { return store ? store.getItem(k(name)) : null; } catch (error) { return null; }
  }

  function write(store, name, value) {
    try { if (store) { store.setItem(k(name), value); } } catch (error) { /* abaikan */ }
  }

  function erase(store, name) {
    try { if (store) { store.removeItem(k(name)); } } catch (error) { /* abaikan */ }
  }

  // ============================================================
  // 3. SESSION FUNCTIONS
  // ============================================================

  /** Token aktif ("" bila belum masuk). Menyalin dari localStorage bila perlu. */
  function getToken() {
    const fromSession = read(session(), KEY_TOKEN);

    if (fromSession) { return fromSession; }

    const fromLocal = read(local(), KEY_TOKEN);

    if (fromLocal) {
      write(session(), KEY_TOKEN, fromLocal);
      const user = read(local(), KEY_USER);
      if (user) { write(session(), KEY_USER, user); }
      return fromLocal;
    }

    return "";
  }

  function getUser() {
    getToken();

    try {
      const raw = read(session(), KEY_USER);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function isLoggedIn() { return !!getToken(); }

  /** Menyimpan sesi. remember=true: simpan juga di localStorage. */
  function setSession(token, user, remember) {
    const userText = JSON.stringify(user || {});

    write(session(), KEY_TOKEN, token);
    write(session(), KEY_USER, userText);

    if (remember) {
      write(local(), KEY_TOKEN, token);
      write(local(), KEY_USER, userText);
    } else {
      erase(local(), KEY_TOKEN);
      erase(local(), KEY_USER);
    }
  }

  /** Menghapus seluruh sesi dan cache. */
  function clear() {
    [session(), local()].forEach(function (store) {
      erase(store, KEY_TOKEN);
      erase(store, KEY_USER);
    });

    if (JKS.cache) { JKS.cache.clearAll(); }
  }

  /** ID tab (acak, tetap selama tab hidup). Dipakai untuk kunci edit. */
  function clientId() {
    let id = read(session(), KEY_CLIENT);

    if (id) { return id; }

    let hex = "";

    if (root.crypto && root.crypto.getRandomValues) {
      const bytes = new Uint8Array(CLIENT_RANDOM_BYTES);
      root.crypto.getRandomValues(bytes);
      bytes.forEach(function (b) { hex += ("0" + b.toString(16)).slice(-2); });
    } else {
      for (let i = 0; i < CLIENT_RANDOM_BYTES * 2; i++) { hex += Math.floor(Math.random() * 16).toString(16); }
    }

    id = CLIENT_PREFIX + hex;
    write(session(), KEY_CLIENT, id);

    return id;
  }

  // ============================================================
  // 4. NAVIGATION HELPERS
  // ============================================================

  /** Alamat halaman sekarang (relatif), mis. dokumen-detail.html?id=CAT003 */
  function currentRelative() {
    const path = root.location.pathname.split("/").pop() || JKS.config.PAGES.home;
    return path + (root.location.search || "");
  }

  /** Tujuan setelah login: hanya halaman JKS (menghindari pengalihan ke situs lain). */
  function safeTarget(raw) {
    const value = String(raw || "");

    if (SAFE_TARGET_PATTERN.test(value) && value.indexOf(JKS.config.PAGES.login) !== 0) {
      return value;
    }

    return JKS.config.PAGES.home;
  }

  function loginUrl(extra) {
    return JKS.config.PAGES.login + (extra ? "?" + extra : "");
  }

  // ============================================================
  // 5. PUBLIC FLOWS
  // ============================================================

  /** Login. Mengembalikan respons API; bila berhasil, sesi tersimpan. */
  async function login(username, password, remember) {
    const response = await JKS.api.call(
      "auth.login",
      { username: String(username || "").trim(), password: String(password || "") },
      { auth: false }
    );

    if (response.ok && response.data && response.data.token) {
      const user = response.data.user || { username: String(username).trim() };
      setSession(response.data.token, user, remember === true);
    }

    return response;
  }

  /** Keluar: cabut sesi di server (sebisanya), bersihkan, lalu ke Login. */
  async function logout() {
    try {
      await JKS.api.call("auth.logout", {}, { handleSession: false });
    } catch (error) { /* abaikan */ }

    clear();
    JKS.go(loginUrl());
  }

  /** Sesi ditolak server: bersihkan lalu ke Login dengan tujuan semula. */
  function handleSessionExpired() {
    if (currentRelative().indexOf(JKS.config.PAGES.login) === 0) { return; }

    const target = currentRelative();

    clear();
    JKS.go(loginUrl("alasan=sesi&kembali=" + encodeURIComponent(target)));
  }

  JKS.auth = {
    getToken: getToken,
    getUser: getUser,
    isLoggedIn: isLoggedIn,
    setSession: setSession,
    clear: clear,
    clientId: clientId,
    currentRelative: currentRelative,
    safeTarget: safeTarget,
    loginUrl: loginUrl,
    login: login,
    logout: logout,
    handleSessionExpired: handleSessionExpired
  };
})(window);
