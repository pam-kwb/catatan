/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : NAVIGATION
 * FILE         : assets/js/nav.js
 * VERSION      : 0.3.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Kerangka menu yang sama di semua halaman: bilah atas, menu pengguna,
 * bilah bawah untuk HP, dan kaki halaman. Ditulis sekali di sini dan
 * dipasang ke elemen dengan id jks-nav.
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
 * - ui.js
 * Used By
 * - halaman-halaman (kecuali Login)
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 0. IKON (SVG garis; string tetap, bukan dari pengguna)
  // ============================================================
  const ICON_PATHS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    documents: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    reminders: '<path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21h4"/>',
    categories: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    backup: '<path d="M7 18a4.5 4.5 0 01-.5-9A6 6 0 0118 10a4 4 0 010 8z"/><path d="M12 17v-6M9.5 13.5L12 11l2.5 2.5"/>',
    profile: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6"/><circle cx="17" cy="16" r="2.2"/><path d="M17 11.8v1.2M17 19v1.2M13.4 13.9l1 .6M19.6 17.5l1 .6M13.4 18.1l1-.6M19.6 14.5l1-.6"/>',
    finance: '<path d="M3 7h15a3 3 0 013 3v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 7l12-4v4"/><circle cx="16.5" cy="14" r="1.3"/>',
    status: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    logout: '<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4M19 12H9"/>'
  };

  /** Mengembalikan elemen span berisi ikon SVG (24x24, garis). */
  function icon(name) {
    const span = document.createElement("span");
    span.className = "ico-svg";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + (ICON_PATHS[name] || "") + "</svg>";
    return span;
  }

  // ============================================================
  // 1. CONSTANTS
  // ============================================================
  const MAIN_ITEMS = [
    { key: "home", label: "Beranda", page: "home", icon: "\uD83C\uDFE0" },
    { key: "documents", label: "Dokumen", page: "documents", icon: "\uD83D\uDCC4" },
    { key: "search", label: "Cari", page: "search", icon: "\uD83D\uDD0E" },
    { key: "reminders", label: "Pengingat", page: "reminders", icon: "\u23F0" },
    { key: "categories", label: "Kategori", page: "categories", icon: "\uD83C\uDFF7\uFE0F" },
    { key: "finance", label: "Keuangan", page: "finance", icon: "\uD83D\uDCB0" },
    { key: "trash", label: "Trash", page: "trash", icon: "\uD83D\uDDD1\uFE0F" },
    { key: "backup", label: "Backup", page: "backup", icon: "\uD83D\uDCBE" }
  ];

  const USER_ITEMS = [
    { label: "Profil dan Keamanan", page: "profile" },
    { label: "Status Sistem", page: "status" }
  ];

  // Halaman yang menyalakan menu lain.
  const ACTIVE_ALIAS = {
    "finance-book": "finance", detail: "documents" };

  // ============================================================
  // 2. HELPERS
  // ============================================================
  function href(pageKey) { return JKS.config.PAGES[pageKey]; }

  function link(item, activeKey) {
    return JKS.ui.el("a", {
      href: href(item.page),
      text: item.label,
      "aria-current": item.key === activeKey ? "page" : false,
      dataset: { key: item.key }
    });
  }

  // ============================================================
  // 3. BUILDERS
  // ============================================================
  function buildHeader(activeKey) {
    const el = JKS.ui.el;
    const user = JKS.auth.getUser() || {};
    const name = user.username || "pengguna";

    const menu = el("nav", { class: "jks-menu", "aria-label": "Menu utama" },
      MAIN_ITEMS.map(function (item) { return link(item, activeKey); }));

    const popover = el("div", { class: "menu", hidden: true, role: "menu" });
    USER_ITEMS.forEach(function (item) {
      popover.appendChild(el("a", { href: href(item.page), text: item.label, role: "menuitem" }));
    });
    popover.appendChild(el("button", {
      type: "button", role: "menuitem", text: "Keluar",
      on: { click: function () { JKS.auth.logout(); } }
    }));

    const userButton = el("button", {
      class: "btn btn-ghost", type: "button", id: "jks-user-button",
      "aria-haspopup": "true", "aria-expanded": "false", text: name + " \u25BE"
    });

    function closeMenu() {
      popover.hidden = true;
      userButton.setAttribute("aria-expanded", "false");
    }

    userButton.addEventListener("click", function (event) {
      event.stopPropagation();
      popover.hidden = !popover.hidden;
      userButton.setAttribute("aria-expanded", String(!popover.hidden));
    });
    document.addEventListener("click", closeMenu);
    document.addEventListener("keydown", function (event) { if (event.key === "Escape") { closeMenu(); } });

    const newButton = el("button", {
      class: "btn btn-primary", type: "button", id: "jks-new-doc",
      on: { click: function () { JKS.ui.openNewDocumentPicker(); } }
    }, ["+ ", el("span", { class: "btn-label-wide", text: "Dokumen baru" })]);

    return el("header", { class: "jks-header" }, [
      el("a", { class: "jks-brand", href: href("home"), text: JKS.config.APP_NAME }),
      menu,
      el("div", { class: "jks-actions" }, [newButton, el("div", { class: "row" }, [userButton, popover])])
    ]);
  }

  function buildBottomBar(activeKey) {
    const el = JKS.ui.el;

    function barLink(item) {
      return el("a", { href: href(item.page), "aria-current": item.key === activeKey ? "page" : false }, [
        el("span", { class: "jks-bb-icon" }, [icon(item.key)]),
        el("span", { text: item.label })
      ]);
    }

    const byKey = {};
    MAIN_ITEMS.forEach(function (item) { byKey[item.key] = item; });

    const plus = el("button", {
      type: "button", class: "jks-bb-plus", "aria-label": "Dokumen baru",
      on: { click: function () { JKS.ui.openNewDocumentPicker(); } }
    }, [el("span", { class: "jks-bb-icon" }, [icon("plus")]), el("span", { text: "Baru" })]);

    const more = el("button", {
      type: "button", id: "jks-more",
      on: { click: openMoreSheet }
    }, [el("span", { class: "jks-bb-icon" }, [icon("categories")]), el("span", { text: "Menu" })]);

    return el("nav", { class: "jks-bottom-bar", "aria-label": "Menu bawah" },
      [barLink(byKey.home), barLink(byKey.documents), plus, barLink(byKey.search), more]);
  }

  /** Lembar menu untuk halaman yang tidak muat di bilah bawah. */
  function openMoreSheet() {
    const el = JKS.ui.el;
    const body = el("div", { class: "stack" });
    let modal = null;
    const items = [
      MAIN_ITEMS.filter(function (i) { return ["reminders", "categories", "finance", "trash", "backup"].indexOf(i.key) !== -1; })
        .map(function (i) { return { label: i.icon + "  " + i.label, page: i.page }; }),
      USER_ITEMS.map(function (i) { return { label: i.label, page: i.page }; })
    ];

    items.forEach(function (group) {
      group.forEach(function (item) {
        body.appendChild(el("a", { class: "btn btn-block", href: href(item.page), text: item.label }));
      });
    });

    body.appendChild(el("button", {
      class: "btn btn-block", type: "button", text: "Keluar",
      on: { click: function () { if (modal) { modal.close(); } JKS.auth.logout(); } }
    }));

    modal = JKS.ui.showModal({ title: "Menu", body: body });
  }

  // ============================================================
  // 4. PUBLIC
  // ============================================================

  /** Memasang kerangka menu. Panggil setelah guard.protect(). */
  function init() {
    const host = document.getElementById("jks-nav");

    if (!host) { return; }

    const page = document.body.dataset.page || "";
    const activeKey = ACTIVE_ALIAS[page] || page;

    host.textContent = "";
    host.appendChild(buildHeader(activeKey));
    host.appendChild(JKS.ui.el("div", { id: "jks-banner" }));
    host.appendChild(buildBottomBar(activeKey));

    if (!document.querySelector(".jks-footer")) {
      document.body.appendChild(JKS.ui.el("footer", {
        class: "jks-footer",
        text: JKS.config.APP_FULL_NAME + " \u2022 versi " + JKS.config.APP_VERSION + ""
      }));
    }
  }

  /** Angka pengingat terlambat di menu (diisi tahap 2). */
  function setReminderBadge(count) {
    const anchor = document.querySelector('.jks-menu a[data-key="reminders"]');

    if (!anchor) { return; }

    const old = anchor.querySelector(".badge");
    if (old) { old.remove(); }

    if (count > 0) {
      anchor.appendChild(JKS.ui.el("span", { class: "badge badge-danger", text: String(count) }));
    }
  }

  JKS.icons = { make: icon, names: Object.keys(ICON_PATHS) };
  JKS.nav = { init: init, setReminderBadge: setReminderBadge };
})(window);
