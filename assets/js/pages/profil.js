/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN 10 - PROFIL DAN KEAMANAN
 * FILE         : assets/js/pages/profil.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Identitas, tampilan, dan keluar. Ganti password diisi pada tahap 3.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 * 0.4.0 - Ganti password berfungsi (auth.changePassword).
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - api.js
 * - auth.js
 * - guard.js
 * - ui.js
 * - nav.js
 * Used By
 * - profil (halamannya)
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const main = document.getElementById("jks-main");

  const el = JKS.ui.el;
  const user = JKS.auth.getUser() || {};

  // ---- 1. TEMA ----
  const current = JKS.ui.getTheme();
  const themeBox = el("div", { class: "stack", role: "radiogroup", "aria-label": "Tampilan" });

  [["auto", "Otomatis (ikuti perangkat)"], ["light", "Terang"], ["dark", "Gelap"]].forEach(function (option) {
    const input = el("input", { type: "radio", name: "theme", value: option[0], checked: option[0] === current });

    input.addEventListener("change", function () { JKS.ui.setTheme(option[0]); });
    themeBox.appendChild(el("label", { class: "check" }, [input, option[1]]));
  });

  // ---- 2. KELUAR ----
  const logoutButton = el("button", { class: "btn btn-danger", type: "button", id: "logout-button", text: "Keluar" });

  logoutButton.addEventListener("click", async function () {
    JKS.ui.setBusy(logoutButton, true, "Keluar\u2026");
    await JKS.auth.logout();
  });


  // ---- 4. GANTI PASSWORD ----
  function passwordCard() {
    const current = el("input", { class: "input", type: "password", autocomplete: "current-password", id: "pw-current" });
    const next = el("input", { class: "input", type: "password", autocomplete: "new-password", id: "pw-new" });
    const again = el("input", { class: "input", type: "password", autocomplete: "new-password", id: "pw-again" });
    const save = el("button", { class: "btn btn-primary", type: "button", text: "Ganti password" });

    save.addEventListener("click", async function () {
      const name = String(user.username || "").toLowerCase();

      if (!current.value) { JKS.ui.toast("Isi password saat ini.", "warning"); current.focus(); return; }
      if (next.value.length < 10 || !/[A-Za-z]/.test(next.value) || !/[0-9]/.test(next.value)) {
        JKS.ui.toast("Password baru minimal 10 karakter, berisi huruf dan angka.", "warning"); next.focus(); return;
      }
      if (name && next.value.toLowerCase().indexOf(name) !== -1) { JKS.ui.toast("Password baru tidak boleh memuat nama pengguna.", "warning"); next.focus(); return; }
      if (next.value === current.value) { JKS.ui.toast("Password baru harus berbeda dari yang lama.", "warning"); next.focus(); return; }
      if (next.value !== again.value) { JKS.ui.toast("Ulangi password baru dengan sama persis.", "warning"); again.focus(); return; }

      JKS.ui.setBusy(save, true, "Menyimpan\u2026");
      const response = await JKS.api.call("auth.changePassword", { current_password: current.value, new_password: next.value });
      JKS.ui.setBusy(save, false);

      if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger", 8000); return; }

      current.value = ""; next.value = ""; again.value = "";

      const data = response.data || {};
      if (data.token && !data.relogin_required) {
        let remember = false;
        try { remember = !!window.localStorage.getItem("jks.token"); } catch (error) { /* abaikan */ }
        JKS.auth.setSession(data.token, data.user || user, remember);
        JKS.ui.toast("Password berhasil diganti. Sesi lain otomatis keluar.", "success", 7000);
      } else {
        JKS.ui.toast("Password berhasil diganti. Silakan masuk lagi.", "success", 7000);
        JKS.auth.clear();
        setTimeout(function () { JKS.go(JKS.config.PAGES.login); }, 1200);
      }
    });

    return el("section", { class: "card stack" }, [
      el("div", { class: "card-title", text: "Ganti password" }),
      JKS.widgets.field("Password saat ini", current),
      JKS.widgets.field("Password baru", next, "Minimal 10 karakter, ada huruf dan angka, berbeda dari yang lama, tidak memuat nama pengguna."),
      JKS.widgets.field("Ulangi password baru", again),
      el("div", {}, [save])
    ]);
  }

  // ---- 3. RENDER ----
  main.textContent = "";
  main.appendChild(el("h1", { text: "Profil dan Keamanan" }));

  main.appendChild(el("section", { class: "card stack" }, [
    el("div", { class: "card-title", text: "Akun" }),
    el("p", {}, [el("strong", { text: user.username || "-" }), " ", el("span", { class: "badge", text: user.role || "ADMIN" })]),
    el("p", { class: "muted small", text: "Sesi berlaku sampai Anda keluar (atau menutup tab bila Ingat saya tidak dipilih)." })
  ]));

  main.appendChild(el("section", { class: "card stack" }, [el("div", { class: "card-title", text: "Tampilan" }), themeBox]));

  main.appendChild(passwordCard());
  main.appendChild(el("section", { class: "card" }, [logoutButton]));
})();
