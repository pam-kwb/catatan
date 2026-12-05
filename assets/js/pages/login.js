/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN 1 - LOGIN
 * FILE         : assets/js/pages/login.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Formulir masuk: validasi, panggilan auth.login, simpan sesi (Ingat saya),
 * lalu pindah ke tujuan yang aman.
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
 * - auth.js
 * - guard.js
 * - ui.js
 * Used By
 * - login.html
 ******************************************************************/

(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const target = JKS.auth.safeTarget(params.get("kembali"));

  // Sudah masuk: langsung ke tujuan.
  if (JKS.guard.redirectIfLoggedIn(target)) { return; }

  const form = document.getElementById("login-form");
  const username = document.getElementById("login-username");
  const password = document.getElementById("login-password");
  const remember = document.getElementById("login-remember");
  const toggle = document.getElementById("login-toggle");
  const errorBox = document.getElementById("login-error");
  const notice = document.getElementById("login-notice");
  const submit = document.getElementById("login-submit");

  if (params.get("alasan") === "sesi") {
    notice.textContent = "Sesi Anda berakhir. Silakan masuk lagi.";
    notice.hidden = false;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  }

  toggle.addEventListener("click", function () {
    const show = password.type === "password";

    password.type = show ? "text" : "password";
    toggle.textContent = show ? "Sembunyikan" : "Tampilkan";
    toggle.setAttribute("aria-pressed", String(show));
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    showError("");

    if (!username.value.trim() || !password.value) {
      showError("Isi nama pengguna dan password.");
      return;
    }

    JKS.ui.setBusy(submit, true, "Memeriksa\u2026");

    const response = await JKS.auth.login(username.value, password.value, remember.checked);

    if (response.ok && JKS.auth.isLoggedIn()) {
      JKS.go(target);
      return;
    }

    JKS.ui.setBusy(submit, false);
    showError(JKS.ui.errorText(response));
    password.value = "";
    password.focus();
  });
})();
