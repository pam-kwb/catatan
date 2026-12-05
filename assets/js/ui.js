/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : UI
 * FILE         : assets/js/ui.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Komponen antarmuka bersama: pembuat elemen yang aman (tanpa HTML
 * mentah), notifikasi, pita pesan, jendela, dialog konfirmasi, tema,
 * penerjemah pesan galat, dan pemilih tipe dokumen baru.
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
 * - nav.js
 * - halaman-halaman
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 1. CONSTANTS
  // ============================================================
  const TOAST_MS = 4500;
  const THEME_KEY = "theme";
  const THEME_AUTO = "auto";
  const THEME_VALUES = ["auto", "light", "dark"];

  const ERROR_TEXT = {
    LOGIN_FAILED: "Nama pengguna atau password tidak sesuai.",
    NETWORK: "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.",
    NON_JSON: "Server memberi jawaban yang tidak dikenali. Coba lagi sebentar lagi.",
    TIMEOUT: "Server terlalu lama menjawab. Coba lagi.",
    DOCUMENT_LOCK_REQUIRED: "Dokumen harus dikunci dulu sebelum diedit.",
    DOCUMENT_LOCK_LOST: "Kunci edit Anda sudah tidak berlaku."
  };

  // ============================================================
  // 2. ELEMENT BUILDER (AMAN: TEKS TIDAK PERNAH MENJADI HTML)
  // ============================================================

  /**
   * Membuat elemen. attrs: class, text, dataset, on (peristiwa),
   * atribut lain. children: teks atau elemen.
   */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);

    Object.keys(attrs || {}).forEach(function (key) {
      const value = attrs[key];

      if (value === undefined || value === null || value === false) { return; }

      if (key === "class") { node.className = value; }
      else if (key === "text") { node.textContent = value; }
      else if (key === "dataset") { Object.keys(value).forEach(function (d) { node.dataset[d] = value[d]; }); }
      else if (key === "on") { Object.keys(value).forEach(function (ev) { node.addEventListener(ev, value[ev]); }); }
      else { node.setAttribute(key, value === true ? "" : String(value)); }
    });

    (children || []).forEach(function (child) {
      if (child === undefined || child === null || child === false) { return; }
      node.appendChild(typeof child === "object" ? child : document.createTextNode(String(child)));
    });

    return node;
  }

  function qs(selector, scope) { return (scope || document).querySelector(selector); }

  // ============================================================
  // 3. TOAST DAN PITA PESAN
  // ============================================================
  function toast(message, kind, ms) {
    let host = document.getElementById("jks-toasts");

    if (!host) {
      host = el("div", { id: "jks-toasts", "aria-live": "polite" });
      document.body.appendChild(host);
    }

    const node = el("div", { class: "toast" + (kind ? " toast-" + kind : ""), role: "status", text: message });
    host.appendChild(node);
    setTimeout(function () { node.remove(); }, ms || TOAST_MS);

    return node;
  }

  function bannerHost() {
    let host = document.getElementById("jks-banner");

    if (!host) {
      host = el("div", { id: "jks-banner" });
      document.body.insertBefore(host, document.body.firstChild);
    }

    return host;
  }

  /** Menampilkan pita pesan (satu per id). kind: info, success, warning, danger. */
  function banner(id, message, kind, actions) {
    clearBanner(id);

    const node = el("div", { class: "banner banner-" + (kind || "info"), role: "status", dataset: { bannerId: id } }, [
      el("span", { class: "banner-text", text: message })
    ]);

    (actions || []).forEach(function (a) {
      node.appendChild(el("button", { class: "btn", type: "button", text: a.label, on: { click: a.onClick } }));
    });

    bannerHost().appendChild(node);

    return node;
  }

  function clearBanner(id) {
    const host = document.getElementById("jks-banner");

    if (!host) { return; }

    Array.prototype.slice.call(host.children).forEach(function (child) {
      if (child.dataset && child.dataset.bannerId === id) { child.remove(); }
    });
  }

  // ============================================================
  // 4. TOMBOL SIBUK, JENDELA, DIALOG
  // ============================================================

  /** Menandai tombol sedang bekerja (dan mengembalikan teks semula). */
  function setBusy(button, busy, busyText) {
    if (!button) { return; }

    if (busy) {
      button.dataset.label = button.textContent;
      button.textContent = busyText || "Memproses\u2026";
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
    } else {
      if (button.dataset.label) { button.textContent = button.dataset.label; }
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }

  /** Jendela: {title, body(Node), actions:[{label, kind, onClick}], dismissible}. */
  function showModal(options) {
    const opts = options || {};
    const backdrop = el("div", { class: "modal-backdrop", role: "presentation" });
    const modal = el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": opts.title || "Jendela" });
    let closed = false;

    function close() {
      if (closed) { return; }
      closed = true;
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      if (opts.onClose) { opts.onClose(); }
    }

    function onKey(event) {
      if (event.key === "Escape" && opts.dismissible !== false) { close(); }
    }

    if (opts.title) { modal.appendChild(el("div", { class: "modal-title", text: opts.title })); }
    if (opts.body) { modal.appendChild(opts.body); }

    if (opts.actions && opts.actions.length) {
      const bar = el("div", { class: "modal-actions" });

      opts.actions.forEach(function (action) {
        bar.appendChild(el("button", {
          class: "btn" + (action.kind ? " btn-" + action.kind : ""),
          type: "button",
          text: action.label,
          on: { click: function () {
            if (action.onClick) { action.onClick(); }
            if (action.close !== false) { close(); }
          } }
        }));
      });

      modal.appendChild(bar);
    }

    backdrop.appendChild(modal);
    backdrop.addEventListener("mousedown", function (event) {
      if (event.target === backdrop && opts.dismissible !== false) { close(); }
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(backdrop);

    const first = modal.querySelector("input, select, textarea, button");
    if (first) { first.focus(); }

    return { node: modal, close: close };
  }

  /** Dialog ya/tidak. Mengembalikan Promise<boolean>. */
  function confirmDialog(options) {
    const opts = options || {};

    return new Promise(function (resolve) {
      let answered = false;
      const answer = function (value) { if (!answered) { answered = true; resolve(value); } };

      showModal({
        title: opts.title || "Konfirmasi",
        body: el("p", { text: opts.message || "" }),
        actions: [
          { label: opts.cancelText || "Batal", onClick: function () { answer(false); } },
          { label: opts.confirmText || "Ya", kind: opts.danger ? "danger" : "primary", onClick: function () { answer(true); } }
        ],
        onClose: function () { answer(false); }
      });
    });
  }

  // ============================================================
  // 5. PESAN GALAT
  // ============================================================

  /** Teks galat yang ramah untuk satu respons API. */
  function errorText(response) {
    if (!response) { return "Terjadi kesalahan."; }

    if (response.code === "DOCUMENT_LOCKED") {
      const who = response.data && response.data.locked_by ? response.data.locked_by : "pengguna lain";
      return "Dokumen sedang diedit oleh " + who + ".";
    }

    return ERROR_TEXT[response.code] || response.message || "Terjadi kesalahan.";
  }

  // ============================================================
  // 6. TEMA
  // ============================================================
  function getTheme() {
    try {
      const value = root.localStorage.getItem(JKS.config.STORAGE_PREFIX + THEME_KEY);
      return THEME_VALUES.indexOf(value) !== -1 ? value : THEME_AUTO;
    } catch (error) {
      return THEME_AUTO;
    }
  }

  function applyTheme() {
    const theme = getTheme();

    if (theme === THEME_AUTO) { document.documentElement.removeAttribute("data-theme"); }
    else { document.documentElement.setAttribute("data-theme", theme); }
  }

  function setTheme(theme) {
    try { root.localStorage.setItem(JKS.config.STORAGE_PREFIX + THEME_KEY, theme); } catch (error) { /* abaikan */ }
    applyTheme();
  }

  // ============================================================
  // 7. HALAMAN BELUM DIISI
  // ============================================================

  /** Kartu penjelas untuk halaman yang masih rangka. */
  function renderPlaceholder(main, config) {
    main.textContent = "";

    const card = el("section", { class: "card stack" }, [
      el("h1", { text: config.title }),
      el("p", { class: "muted", text: config.summary })
    ]);

    if (config.bullets && config.bullets.length) {
      card.appendChild(el("div", { class: "card-title", text: "Yang akan ada di halaman ini" }));
      card.appendChild(el("ul", {}, config.bullets.map(function (text) { return el("li", { text: text }); })));
    }

    card.appendChild(el("p", {}, [
      el("span", { class: "badge badge-warning", text: "Tahap " + config.phase }),
      " ",
      el("span", { class: "muted small", text: "Halaman ini masih rangka." })
    ]));

    if (config.extra) { card.appendChild(config.extra); }

    main.appendChild(card);

    return card;
  }

  // ============================================================
  // 8. DOKUMEN BARU (PEMILIH TIPE)
  // ============================================================

  /** Jendela pilihan sembilan tipe; memilih tipe langsung membuat dokumen. */
  function openNewDocumentPicker() {
    const grid = el("div", { class: "type-grid" });
    const buttons = [];

    JKS.config.DOC_TYPES.forEach(function (type) {
      const button = el("button", {
        type: "button",
        dataset: { type: type.label },
        on: { click: function () {
          // Tidak ada permintaan ke Google di sini: dokumen baru dibuat saat Simpan pertama.
          JKS.go(JKS.config.PAGES.detail + "?new=" + encodeURIComponent(type.label));
        } }
      }, [
        el("span", { class: "type-icon", text: type.icon }),
        el("span", { text: type.label })
      ]);
      buttons.push(button);
      grid.appendChild(button);
    });

    return showModal({
      title: "Dokumen baru: pilih tipe",
      body: el("div", {}, [el("p", { class: "muted small", text: "Dokumen baru tersimpan setelah Anda menekan Simpan." }), grid])
    });
  }

  applyTheme();

  JKS.ui = {
    el: el,
    qs: qs,
    toast: toast,
    banner: banner,
    clearBanner: clearBanner,
    setBusy: setBusy,
    showModal: showModal,
    confirmDialog: confirmDialog,
    errorText: errorText,
    getTheme: getTheme,
    setTheme: setTheme,
    applyTheme: applyTheme,
    renderPlaceholder: renderPlaceholder,
    openNewDocumentPicker: openNewDocumentPicker
  };
})(window);
