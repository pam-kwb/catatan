/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN 2 - BERANDA
 * FILE         : assets/js/pages/beranda.js
 * VERSION      : 0.3.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-01
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Layar menu (launcher): tombol lebar untuk aksi utama dan petak ikon
 * untuk semua halaman, gaya aplikasi mobile bank. Ada uji koneksi kecil.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 * 0.3.0 - Beranda berupa launcher petak ikon (peta tahap dihapus).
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
 * - beranda (halamannya)
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const main = document.getElementById("jks-main");

  const el = JKS.ui.el;
  const user = JKS.auth.getUser() || {};
  const page = function (key) { return JKS.config.PAGES[key]; };

  // ---- 1. DAFTAR MENU ----
  const BIG_BUTTONS = [
    { icon: "plus", label: "Dokumen baru", onClick: function () { JKS.ui.openNewDocumentPicker(); } },
    { icon: "documents", label: "Daftar dokumen", page: "documents" },
    { icon: "search", label: "Cari", page: "search" }
  ];

  const TILES = [
    { icon: "documents", label: "Dokumen", page: "documents" },
    { icon: "search", label: "Cari", page: "search" },
    { icon: "reminders", label: "Pengingat", page: "reminders" },
    { icon: "categories", label: "Kategori", page: "categories" },
    { icon: "finance", label: "Keuangan", page: "finance" },
    { icon: "trash", label: "Trash", page: "trash" },
    { icon: "backup", label: "Backup", page: "backup" },
    { icon: "profile", label: "Profil", page: "profile" },
    { icon: "status", label: "Status", page: "status" }
  ];

  // ---- 2. PEMBANGUN ----
  function bigButton(item) {
    const children = [
      el("span", { class: "ico" }, [JKS.icons.make(item.icon)]),
      el("span", { text: item.label })
    ];

    return item.page
      ? el("a", { class: "big-btn", href: page(item.page) }, children)
      : el("button", { class: "big-btn", type: "button", on: { click: item.onClick } }, children);
  }

  function tile(item) {
    const children = [
      el("span", { class: "tile-icon" }, [JKS.icons.make(item.icon)]),
      el("span", { text: item.label })
    ];

    return item.page
      ? el("a", { class: "tile", href: page(item.page) }, children)
      : el("button", { class: "tile", type: "button", on: { click: item.onClick } }, children);
  }

  // ---- 3. UJI KONEKSI ----
  const result = el("div", { id: "connection-result", text: "Koneksi belum diuji." });
  const testButton = el("button", { class: "btn", type: "button", id: "connection-test", text: "Uji koneksi" });

  testButton.addEventListener("click", async function () {
    JKS.ui.setBusy(testButton, true, "Menguji\u2026");

    const response = await JKS.api.health();

    JKS.ui.setBusy(testButton, false);
    result.textContent = response.ok
      ? "Tersambung \u2022 " + response.ms + " ms"
      : "Tidak tersambung: " + JKS.ui.errorText(response);
  });

  // ---- 4. RENDER ----
  main.textContent = "";

  main.appendChild(el("section", { class: "launcher", "aria-label": "Menu utama" }, [
    el("div", { class: "launcher-side" }, [
      el("div", { class: "launcher-brand" }, [el("b", { text: "JKS" }), el("span", { text: "knowledge" })]),
      el("p", { class: "launcher-hello", text: "Halo, " + (user.username || "pengguna") }),
      BIG_BUTTONS.map(bigButton),
      el("div", { class: "launcher-foot" }, [testButton, result])
    ].flat()),
    el("div", { class: "launcher-grid", id: "launcher-grid" }, TILES.map(tile))
  ]));

  // ---- 5. ANGKA PENGINGAT ----
  (async function () {
    const response = await JKS.api.call("reminders.summary", {});
    if (!response.ok) { return; }

    const overdue = Number(response.data && response.data.overdue) || 0;
    JKS.nav.setReminderBadge(overdue);
    if (!overdue) { return; }

    const link = document.querySelector('#launcher-grid a[href^="' + page("reminders") + '"] .tile-icon');
    if (link) { link.appendChild(el("span", { class: "tile-badge", text: overdue > 99 ? "99+" : String(overdue), "aria-label": overdue + " pengingat terlambat" })); }
  })();
})();
