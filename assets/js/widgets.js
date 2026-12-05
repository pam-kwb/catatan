/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : KOMPONEN BERSAMA
 * FILE         : assets/js/widgets.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-12-02
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Potongan tampilan yang dipakai banyak halaman: lencana status,
 * baris dokumen, daftar kategori (dengan cache singkat), kolom isian,
 * dan formulir serta baris pengingat.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.4.0 - Dibuat saat halaman fungsional dibangun.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js, format.js, cache.js, api.js, ui.js
 * Used By
 * - Halaman dokumen, detail, cari, pengingat, kategori, trash
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};
  const el = function () { return JKS.ui.el.apply(null, arguments); };

  const CATEGORY_CACHE_KEY = "categories";
  const CATEGORY_CACHE_MS = 60 * 1000;
  const REMINDER_USERS = ["jimmy", "yewul"];

  // ---- Lencana ----
  function statusBadge(status) {
    const value = String(status || "").toLowerCase();
    const map = {
      draft: ["Draf", "badge-warning"],
      active: ["Aktif", "badge-success"],
      archived: ["Arsip", ""],
      inactive: ["Nonaktif", ""],
      completed: ["Selesai", "badge-success"],
      cancelled: ["Dibatalkan", ""],
      COMPLETED: ["Selesai", "badge-success"],
      FAILED: ["Gagal", "badge-danger"],
      RUNNING: ["Berjalan", "badge-warning"]
    };
    const found = map[value] || map[status] || [String(status || "-"), ""];
    return el("span", { class: "badge " + found[1], text: found[0] });
  }

  function typeLabel(type) {
    const info = JKS.format.docTypeInfo(type);
    return el("span", { class: "doc-type", text: info.icon + " " + info.label });
  }

  // ---- Kategori ----
  async function loadCategories(force) {
    if (!force) {
      const cached = JKS.cache.get(CATEGORY_CACHE_KEY, CATEGORY_CACHE_MS);
      if (cached) { return cached; }
    }
    const response = await JKS.api.call("categories.list", { filters: { includeInactive: true } });
    if (!response.ok) { return []; }
    const items = Array.isArray(response.data) ? response.data : [];
    JKS.cache.set(CATEGORY_CACHE_KEY, items);
    return items;
  }

  function categoryName(list, id) {
    if (!id) { return ""; }
    const found = (list || []).filter(function (c) { return String(c.category_id) === String(id); })[0];
    return found ? found.name : "";
  }

  function categorySelect(list, selectedId, includeAll, allLabel) {
    const select = el("select", { class: "select" });
    select.appendChild(el("option", { value: "", text: allLabel || (includeAll ? "Semua kategori" : "Tanpa kategori") }));
    (list || []).forEach(function (c) {
      const active = String(c.status || "").toLowerCase() === "active";
      if (!active && String(c.category_id) !== String(selectedId)) { return; }
      select.appendChild(el("option", { value: c.category_id, text: c.name + (active ? "" : " (nonaktif)") }));
    });
    select.value = selectedId || "";
    return select;
  }

  // ---- Isian ----
  function field(label, control, hint) {
    return el("div", { class: "field" }, [
      el("label", { text: label }),
      control,
      hint ? el("div", { class: "muted small", text: hint }) : null
    ]);
  }

  function empty(text) { return el("p", { class: "muted empty", text: text }); }

  function errorBox(response, retry) {
    const box = el("div", { class: "notice notice-danger" }, [
      el("span", { text: JKS.ui.errorText(response) + " " })
    ]);
    if (retry) {
      box.appendChild(el("button", { class: "btn btn-sm", type: "button", text: "Coba lagi", on: { click: retry } }));
    }
    return box;
  }

  // ---- Baris dokumen ----
  function documentRow(item, categories) {
    const id = item.document_id || item.id;
    const lock = item.edit_lock;
    const lockedByOther = lock && !lock.held_by_me;
    const meta = [];

    const catName = categoryName(categories, item.category_id);
    if (catName) { meta.push(catName); }
    meta.push(item.author ? "oleh " + item.author : "");
    meta.push(JKS.format.relative(item.updated_at));

    return el("li", { class: "doc-row" }, [
      el("div", { class: "doc-row-main" }, [
        el("a", { class: "doc-row-title", href: JKS.config.PAGES.detail + "?id=" + encodeURIComponent(id), text: item.title || "(Tanpa judul)" }),
        el("div", { class: "doc-row-meta muted small" }, [
          el("span", { class: "doc-row-id", text: id }),
          " \u2022 ",
          meta.filter(Boolean).join(" \u2022 ")
        ]),
        (item.tags && item.tags.length)
          ? el("div", { class: "tag-row" }, item.tags.slice(0, 6).map(function (t) { return el("span", { class: "tag", text: "#" + t }); }))
          : null
      ]),
      el("div", { class: "doc-row-side" }, [
        typeLabel(item.type),
        statusBadge(item.status),
        lockedByOther ? el("span", { class: "badge badge-info", text: "\u270E " + lock.locked_by }) : null
      ])
    ]);
  }

  // ---- Pengingat ----
  function toLocalInput(iso) {
    const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60 * 1000);
    if (isNaN(d.getTime())) { return ""; }
    const pad = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  /** Formulir buat/ubah pengingat. options: reminder, relatedDocumentId, onSaved */
  function reminderForm(options) {
    const opts = options || {};
    const current = opts.reminder || null;
    const title = el("input", { class: "input", type: "text", maxlength: "200", value: current ? current.title : "", placeholder: "Apa yang perlu diingat?" });
    const due = el("input", { class: "input", type: "datetime-local", value: toLocalInput(current ? current.due_at : null) });
    const target = el("select", { class: "select" }, [el("option", { value: "", text: "Untuk saya" })].concat(
      REMINDER_USERS.map(function (u) { return el("option", { value: u, text: u }); })
    ));
    target.value = current && current.target_user ? current.target_user : "";
    const note = el("textarea", { class: "textarea", rows: "2", placeholder: "Keterangan (opsional)" });
    note.value = current ? (current.description || "") : "";
    const save = el("button", { class: "btn btn-primary", type: "button", text: current ? "Simpan perubahan" : "Tambah pengingat" });

    save.addEventListener("click", async function () {
      if (!title.value.trim()) { JKS.ui.toast("Judul pengingat wajib diisi.", "warning"); title.focus(); return; }
      const when = new Date(due.value);
      if (!due.value || isNaN(when.getTime())) { JKS.ui.toast("Tanggal dan jam wajib diisi.", "warning"); due.focus(); return; }

      const payload = { title: title.value.trim(), description: note.value, due_at: when.toISOString(), target_user: target.value };
      JKS.ui.setBusy(save, true, "Menyimpan\u2026");

      const response = current
        ? await JKS.api.call("reminders.update", { reminder_id: current.reminder_id, updates: payload })
        : await JKS.api.call("reminders.create", { reminder: Object.assign({}, payload, opts.relatedDocumentId ? { related_document_id: opts.relatedDocumentId } : {}) });

      JKS.ui.setBusy(save, false);

      if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }
      JKS.ui.toast(current ? "Pengingat diperbarui." : "Pengingat ditambahkan.", "success");
      if (opts.onSaved) { opts.onSaved(response.data); }
    });

    const wrap = el("div", { class: "stack" }, [
      field("Judul", title),
      el("div", { class: "grid grid-2" }, [field("Jatuh tempo", due), field("Untuk", target)]),
      field("Keterangan", note),
      save
    ]);
    return { node: wrap, titleInput: title, reset: function () { title.value = ""; note.value = ""; due.value = toLocalInput(null); } };
  }

  /** Baris pengingat dengan tombol selesai/buka lagi/batal/ubah. */
  function reminderRow(item, handlers) {
    const h = handlers || {};
    const status = String(item.status || "").toLowerCase();
    const overdue = status === "active" && item.due_at && new Date(item.due_at) < new Date();
    const buttons = [];

    if (status === "active") {
      buttons.push(el("button", { class: "btn btn-sm btn-primary", type: "button", text: "Selesai", on: { click: function () { h.act("reminders.complete", item); } } }));
      if (h.edit) { buttons.push(el("button", { class: "btn btn-sm", type: "button", text: "Ubah", on: { click: function () { h.edit(item); } } })); }
      buttons.push(el("button", { class: "btn btn-sm btn-ghost", type: "button", text: "Batalkan", on: { click: function () { h.act("reminders.cancel", item); } } }));
    } else if (status === "completed") {
      buttons.push(el("button", { class: "btn btn-sm", type: "button", text: "Buka lagi", on: { click: function () { h.act("reminders.reopen", item); } } }));
    }

    return el("li", { class: "rem-row" + (overdue ? " is-overdue" : "") }, [
      el("div", { class: "rem-main" }, [
        el("div", { class: "rem-title", text: item.title }),
        el("div", { class: "muted small", text: JKS.format.dateTime(item.due_at) + (item.target_user ? " \u2022 untuk " + item.target_user : "") }),
        item.description ? el("div", { class: "small", text: item.description }) : null,
        (item.related_document_id && h.showDocument !== false)
          ? el("a", { class: "small", href: JKS.config.PAGES.detail + "?id=" + encodeURIComponent(item.related_document_id), text: "Dokumen " + item.related_document_id })
          : null
      ]),
      el("div", { class: "rem-side" }, [
        overdue ? el("span", { class: "badge badge-danger", text: "Terlambat" }) : statusBadge(item.status),
        el("div", { class: "rem-actions" }, buttons)
      ])
    ]);
  }

  JKS.widgets = {
    statusBadge: statusBadge,
    typeLabel: typeLabel,
    loadCategories: loadCategories,
    categoryName: categoryName,
    categorySelect: categorySelect,
    field: field,
    empty: empty,
    errorBox: errorBox,
    documentRow: documentRow,
    reminderForm: reminderForm,
    reminderRow: reminderRow,
    toLocalInput: toLocalInput
  };
})(window);
