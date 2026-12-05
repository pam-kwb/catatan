/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN DETAIL DOKUMEN
 * FILE         : assets/js/pages/detail.js
 * VERSION      : 0.6.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-03
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Baca, edit, dan buat dokumen. Mode edit memakai kunci edit backend
 * (ambil, detak 60 detik, lepas), simpan otomatis 30 detik, batas
 * diam 15 menit. Juga: komentar, pengingat terkait, buang ke Trash.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 * 0.4.0 - Fungsional penuh.
 * 0.6.0 - Dokumen baru dibuat di Google hanya saat Simpan pertama; editor
 *         terbuka seketika, ada cadangan lokal dan tombol Batal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js, format.js, cache.js, api.js, auth.js, guard.js
 * - ui.js, widgets.js, nav.js
 * Used By
 * - halaman detail
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");
  const params = new URLSearchParams(window.location.search);
  let documentId = (params.get("id") || "").trim();
  const newType = (params.get("new") || "").trim();
  const DRAFT_PREFIX = "jks.draft.new:";
  const FRESH_MS = 20 * 1000;

  // ---- Keadaan ----
  const state = {
    doc: null,
    categories: [],
    mode: "baca",
    dirty: false,
    version: 0,
    saving: false,
    statusTouched: false,
    lastActivity: Date.now(),
    loadedAt: 0
  };
  let editor = null;
  let lockMgr = null;
  let autosaveTimer = null;
  let idleTimer = null;
  let ui = {};

  // ============================================================
  // 1. MUAT DOKUMEN
  // ============================================================
  async function load() {
    if (newType) { startNew(); return; }

    main.textContent = "";
    main.appendChild(el("p", { class: "muted", text: "Memuat dokumen\u2026" }));

    if (!documentId) {
      main.textContent = "";
      main.appendChild(el("section", { class: "card stack" }, [
        el("h1", { text: "Dokumen tidak dipilih" }),
        el("p", { class: "muted", text: "Buka dokumen dari Daftar Dokumen, atau buat dokumen baru." }),
        el("a", { class: "btn btn-primary", href: JKS.config.PAGES.documents, text: "Ke Daftar Dokumen" })
      ]));
      return;
    }

    const results = await Promise.all([
      JKS.api.call("documents.get", { document_id: documentId }),
      W.loadCategories()
    ]);
    const response = results[0];
    state.categories = results[1];

    if (!response.ok) {
      if (response.sessionExpired) { return; }
      main.textContent = "";
      main.appendChild(el("section", { class: "card stack" }, [
        el("h1", { text: "Dokumen tidak dapat dibuka" }),
        W.errorBox(response, load),
        el("a", { class: "btn", href: JKS.config.PAGES.documents, text: "Ke Daftar Dokumen" })
      ]));
      return;
    }

    // Buku kas dibuka lewat halaman Keuangan, bukan editor teks (agar datanya tidak rusak).
    if (response.data.content && response.data.content.bukukas && params.get("raw") !== "1") {
      window.location.replace(JKS.config.PAGES.financeBook + "?id=" + encodeURIComponent(documentId));
      return;
    }

    state.doc = response.data;
    state.loadedAt = Date.now();
    state.mode = "baca";
    document.title = (state.doc.title || documentId) + " \u2014 JKS";

    renderRead();

    if (params.get("mode") === "edit") { enterEdit(false, true); }
  }

  // ============================================================
  // 2. MODE BACA
  // ============================================================
  function lockNotice(doc) {
    const lock = doc.edit_lock;
    if (!lock || lock.held_by_me) { return null; }

    return el("div", { class: "notice notice-warning" }, [
      lock.same_user
        ? "Dokumen ini sedang dibuka untuk diedit di tab atau perangkat lain milik Anda."
        : "Sedang diedit oleh " + lock.locked_by + " sejak " + JKS.format.relative(lock.since) + ". Anda bisa membacanya, tetapi belum bisa mengedit."
    ]);
  }

  function actionBar(buttons) {
    return el("div", { class: "doc-actions" }, buttons.filter(Boolean));
  }

  function renderRead() {
    stopTimers();
    const doc = state.doc;
    const lock = doc.edit_lock;
    const lockedByOther = lock && !lock.held_by_me && !lock.same_user;
    const sameUserOther = lock && !lock.held_by_me && lock.same_user;

    const editButton = lockedByOther
      ? el("button", { class: "btn btn-primary", type: "button", disabled: true, text: "Sedang diedit " + lock.locked_by })
      : el("button", { class: "btn btn-primary", type: "button", text: sameUserOther ? "Ambil alih & edit" : "Edit", on: { click: function () { enterEdit(!!sameUserOther, false); } } });

    const body = el("div", { class: "doc-body doc-read" });
    JKS.editor.render(doc.content, body);

    const catName = W.categoryName(state.categories, doc.category_id);

    main.textContent = "";
    main.appendChild(el("div", { class: "doc-page" }, [
      el("div", { class: "doc-topbar" }, [
        el("a", { class: "btn btn-ghost btn-sm", href: JKS.config.PAGES.documents, text: "\u2190 Daftar dokumen" }),
        el("span", { class: "doc-row-id", text: doc.id || documentId })
      ]),
      el("article", { class: "card doc-card" }, [
        el("h1", { class: "doc-title", text: doc.title || "(Tanpa judul)" }),
        el("div", { class: "doc-meta" }, [
          W.typeLabel(doc.type),
          W.statusBadge(doc.status),
          catName ? el("span", { class: "badge", text: catName }) : null,
          el("span", { class: "muted small", text: "Ditulis " + doc.author + " \u2022 diubah " + JKS.format.relative(doc.updated_at) + " oleh " + doc.updated_by })
        ]),
        doc.description ? el("p", { class: "doc-desc", text: doc.description }) : null,
        (doc.tags && doc.tags.length) ? el("div", { class: "tag-row" }, doc.tags.map(function (t) { return el("span", { class: "tag", text: "#" + t }); })) : null,
        lockNotice(doc),
        actionBar([
          editButton,
          el("button", { class: "btn", type: "button", text: "Cetak / PDF", on: { click: function () { window.print(); } } }),
          el("button", { class: "btn btn-danger btn-ghost", type: "button", text: "Buang ke Trash", on: { click: trashDocument } })
        ]),
        body
      ]),
      el("div", { class: "grid grid-2 doc-side" }, [commentsCard(), remindersCard()])
    ]));

    loadComments();
    loadReminders();
  }

  // ============================================================
  // 3. MODE EDIT
  // ============================================================
  async function enterEdit(takeover, fresh) {
    if (state.mode === "edit") { return; }

    lockMgr = JKS.lock.create(documentId, { onLost: handleLockLost });
    const response = await lockMgr.acquire(takeover);

    if (!response.ok) {
      lockMgr = null;
      JKS.ui.toast(JKS.ui.errorText(response), "danger");
      if (fresh) { const g = await JKS.api.call("documents.get", { document_id: documentId }); if (g.ok) { state.doc = g.data; } renderRead(); }
      return;
    }

    // Ambil isi terbaru setelah kunci didapat (dilewati bila data baru saja dimuat).
    if (Date.now() - state.loadedAt > FRESH_MS) {
      const latest = await JKS.api.call("documents.get", { document_id: documentId });
      if (latest.ok) { state.doc = latest.data; state.loadedAt = Date.now(); }
    } else {
      state.doc = Object.assign({}, state.doc, { edit_lock: Object.assign({}, response.data, { held_by_me: true, same_user: true }) });
    }

    state.mode = "edit";
    state.dirty = false;
    state.statusTouched = false;
    renderEdit();
    startTimers();
  }

  function setSaveText(text, kind) {
    if (ui.saveState) {
      ui.saveState.textContent = text;
      ui.saveState.className = "save-state" + (kind ? " is-" + kind : "");
    }
  }

  function markDirty() {
    state.dirty = true;
    state.version += 1;
    state.lastActivity = Date.now();
    setSaveText("Belum disimpan", "dirty");
    if (!state.doc.id) { scheduleBackup(); }
  }

  function renderEdit() {
    const doc = state.doc;
    ui = {};

    ui.title = el("input", { class: "input doc-title-input", type: "text", maxlength: "250", placeholder: "Judul dokumen", value: doc.title === "(Tanpa judul)" ? "" : doc.title });
    ui.category = W.categorySelect(state.categories, doc.category_id, false);
    ui.status = el("select", { class: "select" }, [
      el("option", { value: "draft", text: "Draf" }),
      el("option", { value: "active", text: "Aktif" }),
      el("option", { value: "archived", text: "Arsip" })
    ]);
    ui.status.value = doc.status;
    ui.tags = el("input", { class: "input", type: "text", placeholder: "pisahkan dengan koma", value: (doc.tags || []).join(", ") });
    ui.description = el("textarea", { class: "textarea", rows: "2", placeholder: "Keterangan singkat (opsional)" });
    ui.description.value = doc.description || "";
    ui.saveState = el("span", { class: "save-state", text: state.doc.id ? "Tersimpan" : "Belum disimpan" });
    ui.saveButton = el("button", { class: "btn", type: "button", text: "Simpan", on: { click: function () { save(true); } } });
    ui.cancelButton = state.doc.id ? null : el("button", { class: "btn btn-ghost", type: "button", text: "Batal", on: { click: cancelNew } });
    ui.idBadge = el("span", { class: "doc-row-id", text: doc.id || "Belum disimpan" });
    ui.doneButton = el("button", { class: "btn btn-primary", type: "button", text: "Selesai", on: { click: finishEdit } });
    ui.banner = el("div", { id: "edit-banner" });

    const host = el("div", { class: "editor-host" });

    [ui.title, ui.category, ui.tags, ui.description].forEach(function (control) { control.addEventListener("input", markDirty); });
    ui.category.addEventListener("change", markDirty);
    ui.status.addEventListener("change", function () { state.statusTouched = true; markDirty(); });

    main.textContent = "";
    main.appendChild(el("div", { class: "doc-page" }, [
      el("div", { class: "doc-topbar" }, [
        el("span", { class: "badge badge-info", text: "Mode edit" }),
        ui.idBadge,
        ui.saveState
      ]),
      el("article", { class: "card doc-card" }, [
        ui.banner,
        el("div", { class: "doc-actions doc-actions-top" }, [ui.saveButton, ui.doneButton, ui.cancelButton]),
        ui.title,
        host,
        el("div", { class: "grid grid-2 props" }, [
          W.field("Kategori", ui.category),
          W.field("Status", ui.status),
          W.field("Tag", ui.tags, "Contoh: proyek, penting"),
          W.field("Keterangan", ui.description)
        ])
      ])
    ]));

    editor = JKS.editor.create(host, { onChange: markDirty, onSave: function () { save(true); } });
    editor.setJSON(doc.content);
    editor.focus();

    if (!doc.title || doc.title === "(Tanpa judul)") { ui.title.focus(); }
  }

  function collectUpdates(manual) {
    const title = ui.title.value.trim();
    const tags = ui.tags.value.split(",").map(function (t) { return t.trim().replace(/^#/, ""); }).filter(Boolean);
    const updates = {
      content: editor.getJSON(),
      description: ui.description.value,
      category_id: ui.category.value || null,
      tags: tags.slice(0, 30)
    };

    if (title) { updates.title = title; }

    let status = ui.status.value;
    // Draf yang sudah diberi judul dan isi otomatis menjadi aktif, kecuali pengguna memilih lain.
    if (status === "draft" && !state.statusTouched && title && editor.getText().trim()) { status = "active"; }
    updates.status = status;

    return { updates: updates, hasTitle: !!title };
  }

  async function save(manual) {
    if (state.mode !== "edit" || state.saving) { return state.saving ? false : true; }
    if (!state.doc.id) { return manual ? createFirst() : true; }
    if (!state.dirty && !manual) { return true; }

    const collected = collectUpdates(manual);

    if (!collected.hasTitle && manual) {
      JKS.ui.toast("Judul dokumen wajib diisi.", "warning");
      ui.title.focus();
      return false;
    }

    state.saving = true;
    const startedVersion = state.version;
    setSaveText("Menyimpan\u2026", "saving");

    const response = await JKS.api.call("documents.update", { document_id: documentId, updates: collected.updates });

    state.saving = false;

    if (!response.ok) {
      if (response.code === "DOCUMENT_LOCK_LOST" || response.code === "DOCUMENT_LOCK_REQUIRED") {
        handleLockLost(response);
      } else {
        setSaveText("Gagal menyimpan", "error");
        JKS.ui.toast(JKS.ui.errorText(response), "danger");
      }
      return false;
    }

    const keepLock = state.doc.edit_lock;
    state.doc = Object.assign({}, response.data, { edit_lock: keepLock });
    if (state.version === startedVersion) { state.dirty = false; }

    if (ui.status && ui.status.value !== state.doc.status) { ui.status.value = state.doc.status; }
    document.title = (state.doc.title || documentId) + " \u2014 JKS";

    const now = new Date();
    setSaveText(state.dirty ? "Belum disimpan" : "Tersimpan " + String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0"), state.dirty ? "dirty" : "ok");
    JKS.cache.remove("categories");

    return true;
  }

  // ============================================================
  // 3b. DOKUMEN BARU (DIBUAT DI GOOGLE SAAT SIMPAN PERTAMA)
  // ============================================================
  async function createFirst() {
    const collected = collectUpdates(true);

    if (!collected.hasTitle) {
      JKS.ui.toast("Judul dokumen wajib diisi sebelum disimpan.", "warning");
      ui.title.focus();
      return false;
    }

    state.saving = true;
    const startedVersion = state.version;
    setSaveText("Menyimpan\u2026", "saving");
    JKS.ui.setBusy(ui.saveButton, true, "Menyimpan\u2026");

    const payload = Object.assign({ type: newType }, collected.updates);
    if (!payload.category_id) { delete payload.category_id; }

    const response = await JKS.api.call("documents.create", { document: payload, open_for_edit: true });

    state.saving = false;
    JKS.ui.setBusy(ui.saveButton, false);

    if (!response.ok) {
      setSaveText("Gagal menyimpan", "error");
      JKS.ui.toast(JKS.ui.errorText(response) + " Tulisan Anda masih ada di layar.", "danger", 8000);
      return false;
    }

    const created = response.data && response.data.document ? response.data.document : response.data;
    const newId = created && (created.id || created.document_id);

    if (!newId) {
      setSaveText("Gagal menyimpan", "error");
      JKS.ui.toast("Dokumen dibuat, tetapi nomornya tidak terbaca. Cari di Daftar Dokumen sebelum menulis ulang.", "warning", 9000);
      return false;
    }

    documentId = newId;
    lockMgr = JKS.lock.create(documentId, { onLost: handleLockLost });

    const lock = (response.data && response.data.edit_lock) || created.edit_lock || null;
    if (lock) {
      lockMgr.adopt(lock);
    } else {
      const got = await lockMgr.acquire(false);
      if (!got.ok) { JKS.ui.toast("Dokumen tersimpan, tetapi kunci edit gagal diambil: " + JKS.ui.errorText(got), "warning", 9000); lockMgr = null; }
    }

    state.doc = Object.assign({}, created, { edit_lock: lock });
    state.loadedAt = Date.now();
    if (state.version === startedVersion) { state.dirty = false; }

    clearBackup();
    try { window.history.replaceState(null, "", JKS.config.PAGES.detail + "?id=" + encodeURIComponent(documentId) + "&mode=edit"); } catch (error) { /* abaikan */ }

    ui.idBadge.textContent = documentId;
    if (ui.cancelButton) { ui.cancelButton.remove(); ui.cancelButton = null; }
    if (ui.status.value !== state.doc.status) { ui.status.value = state.doc.status; }
    document.title = (state.doc.title || documentId) + " \u2014 JKS";

    const now = new Date();
    setSaveText(state.dirty ? "Belum disimpan" : "Tersimpan " + String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0"), state.dirty ? "dirty" : "ok");
    JKS.ui.toast("Dokumen " + documentId + " dibuat.", "success");

    return true;
  }

  // ---- Cadangan lokal (hanya di peramban ini) ----
  let backupTimer = null;

  function backupKey() { return DRAFT_PREFIX + newType; }

  function clearBackup() {
    if (backupTimer) { clearTimeout(backupTimer); backupTimer = null; }
    try { window.localStorage.removeItem(backupKey()); } catch (error) { /* abaikan */ }
  }

  function backupNow() {
    if (state.doc.id || !editor || !ui.title) { return; }

    const content = editor.getJSON();
    const hasText = editor.getText().trim() !== "";
    const title = ui.title.value;

    try {
      if (!hasText && !title.trim()) { window.localStorage.removeItem(backupKey()); return; }
      window.localStorage.setItem(backupKey(), JSON.stringify({
        title: title, content: content, description: ui.description.value, tags: ui.tags.value,
        category_id: ui.category.value || null, savedAt: Date.now()
      }));
    } catch (error) { /* penyimpanan penuh atau dimatikan: abaikan */ }
  }

  function scheduleBackup() {
    if (backupTimer) { clearTimeout(backupTimer); }
    backupTimer = setTimeout(backupNow, 2000);
  }

  function readBackup() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(backupKey()) || "null");
      if (!saved || !saved.content || Date.now() - Number(saved.savedAt || 0) > 7 * 24 * 3600 * 1000) { return null; }
      return saved;
    } catch (error) { return null; }
  }

  async function cancelNew() {
    if (state.dirty) {
      const yes = await JKS.ui.confirmDialog({ title: "Buang tulisan ini?", message: "Dokumen baru ini belum disimpan dan akan hilang.", confirmText: "Buang", cancelText: "Kembali menulis", danger: true });
      if (!yes) { return; }
    }
    state.dirty = false;
    clearBackup();
    JKS.go(JKS.config.PAGES.documents);
  }

  async function startNew() {
    const type = JKS.config.DOC_TYPES.filter(function (t) { return t.label === newType; })[0];

    if (!type) {
      main.textContent = "";
      main.appendChild(el("section", { class: "card stack" }, [
        el("h1", { text: "Tipe dokumen tidak dikenal" }),
        el("a", { class: "btn btn-primary", href: JKS.config.PAGES.documents, text: "Ke Daftar Dokumen" })
      ]));
      return;
    }

    state.categories = JKS.cache.get("categories", 60 * 60 * 1000) || [];
    state.doc = {
      id: "", type: newType, title: "", status: "draft", description: "", tags: [], category_id: null,
      content: JKS.editor.emptyDoc(), author: (JKS.auth.getUser() || {}).username || "", edit_lock: null
    };

    const saved = readBackup();
    if (saved) {
      const yes = await JKS.ui.confirmDialog({
        title: "Lanjutkan tulisan yang belum tersimpan?",
        message: "Ada tulisan " + newType + " yang belum disimpan, terakhir " + JKS.format.relative(new Date(saved.savedAt).toISOString()) + ". Cadangan ini hanya ada di peramban ini.",
        confirmText: "Lanjutkan", cancelText: "Mulai baru"
      });

      if (yes) {
        state.doc.title = saved.title || "";
        state.doc.description = saved.description || "";
        state.doc.tags = String(saved.tags || "").split(",").map(function (t) { return t.trim(); }).filter(Boolean);
        state.doc.category_id = saved.category_id || null;
        state.doc.content = saved.content;
      } else {
        clearBackup();
      }
    }

    state.mode = "edit";
    state.dirty = !!saved && state.doc.title !== "";
    document.title = "Dokumen baru \u2014 JKS";
    renderEdit();
    if (state.dirty) { markDirty(); }
    startTimers();

    // Kategori dimuat belakangan agar editor terbuka seketika.
    W.loadCategories().then(function (list) {
      state.categories = list;
      if (!ui.category) { return; }
      const keep = ui.category.value;
      const fresh = W.categorySelect(list, keep, false);
      ui.category.textContent = "";
      Array.prototype.slice.call(fresh.children).forEach(function (o) { ui.category.appendChild(o); });
      ui.category.value = keep;
    });
  }

  async function finishEdit() {
    JKS.ui.setBusy(ui.doneButton, true, "Menyimpan\u2026");
    const ok = await save(true);

    if (!ok) { JKS.ui.setBusy(ui.doneButton, false); return; }

    await leaveEdit();
    const fresh = await JKS.api.call("documents.get", { document_id: documentId });
    if (fresh.ok) { state.doc = fresh.data; }
    renderRead();
    JKS.ui.toast("Dokumen disimpan.", "success");
  }

  async function leaveEdit() {
    stopTimers();
    if (lockMgr) { await lockMgr.release(); lockMgr = null; }
    state.mode = "baca";
    state.dirty = false;
    editor = null;
  }

  // ---- Kunci hilang ----
  function handleLockLost(response) {
    stopTimers();
    setSaveText("Kunci edit hilang", "error");

    if (!ui.banner) { return; }

    ui.banner.textContent = "";
    ui.banner.appendChild(el("div", { class: "notice notice-danger" }, [
      el("div", { text: JKS.ui.errorText(response) + " Perubahan terakhir mungkin belum tersimpan. Teks Anda masih ada di layar." }),
      el("button", {
        class: "btn btn-sm btn-primary", type: "button", text: "Ambil kunci lagi",
        on: { click: async function () {
          if (!lockMgr) { lockMgr = JKS.lock.create(documentId, { onLost: handleLockLost }); }
          const again = await lockMgr.acquire(true);
          if (!again.ok) { JKS.ui.toast(JKS.ui.errorText(again), "danger"); return; }
          ui.banner.textContent = "";
          startTimers();
          markDirty();
          save(true);
        } }
      })
    ]));
  }

  // ============================================================
  // 4. PENGATUR WAKTU (SIMPAN OTOMATIS, DIAM)
  // ============================================================
  function startTimers() {
    stopTimers();
    autosaveTimer = setInterval(function () { if (state.dirty && state.doc.id) { save(false); } }, JKS.config.AUTOSAVE_SECONDS * 1000);
    idleTimer = setInterval(async function () {
      if (!state.doc.id) { return; }
      if (Date.now() - state.lastActivity < JKS.config.IDLE_LIMIT_MINUTES * 60 * 1000) { return; }
      if (state.dirty) { await save(false); }
      await leaveEdit();
      const fresh = await JKS.api.call("documents.get", { document_id: documentId });
      if (fresh.ok) { state.doc = fresh.data; }
      renderRead();
      JKS.ui.toast("Kunci edit dilepas karena lama tidak ada aktivitas.", "info", 8000);
    }, 30 * 1000);

    ["keydown", "mousedown", "touchstart"].forEach(function (name) {
      document.addEventListener(name, touch, true);
    });
  }

  function touch() { state.lastActivity = Date.now(); }

  function stopTimers() {
    if (autosaveTimer) { clearInterval(autosaveTimer); autosaveTimer = null; }
    if (idleTimer) { clearInterval(idleTimer); idleTimer = null; }
    ["keydown", "mousedown", "touchstart"].forEach(function (name) {
      document.removeEventListener(name, touch, true);
    });
  }

  window.addEventListener("beforeunload", function (event) {
    if (state.mode === "edit" && state.dirty && !state.doc.id) { backupNow(); }
    if (state.mode === "edit" && state.dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  // ============================================================
  // 5. BUANG KE TRASH
  // ============================================================
  async function trashDocument() {
    const yes = await JKS.ui.confirmDialog({
      title: "Buang ke Trash?",
      message: "Dokumen " + documentId + " dipindahkan ke Trash. Anda masih bisa memulihkannya dari halaman Trash.",
      confirmText: "Buang ke Trash",
      danger: true
    });

    if (!yes) { return; }

    const response = await JKS.api.call("documents.trash", { document_id: documentId });

    if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }

    JKS.ui.toast("Dokumen dipindahkan ke Trash.", "success");
    JKS.go(JKS.config.PAGES.documents);
  }

  // ============================================================
  // 6. KOMENTAR
  // ============================================================
  function commentsCard() {
    ui.commentList = el("ul", { class: "list comment-list" });
    ui.commentInput = el("textarea", { class: "textarea", rows: "2", placeholder: "Tulis komentar\u2026", maxlength: "2000" });
    const send = el("button", { class: "btn btn-primary", type: "button", text: "Kirim", on: { click: async function () {
      const text = ui.commentInput.value.trim();
      if (!text) { return; }
      JKS.ui.setBusy(send, true, "Mengirim\u2026");
      const response = await JKS.api.call("comments.create", { document_id: documentId, content: text });
      JKS.ui.setBusy(send, false);
      if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }
      ui.commentInput.value = "";
      loadComments();
    } } });

    return el("section", { class: "card stack" }, [
      el("div", { class: "card-title", text: "Komentar" }),
      ui.commentList,
      ui.commentInput,
      el("div", {}, [send])
    ]);
  }

  async function loadComments() {
    if (!ui.commentList) { return; }
    const list = ui.commentList;
    list.textContent = "";
    list.appendChild(el("li", { class: "muted small", text: "Memuat\u2026" }));

    const response = await JKS.api.call("comments.listByDocument", { document_id: documentId, limit: 100 });
    if (list !== ui.commentList) { return; }
    list.textContent = "";

    if (!response.ok) { list.appendChild(el("li", {}, [W.errorBox(response, loadComments)])); return; }

    const items = Array.isArray(response.data) ? response.data : [];
    if (!items.length) { list.appendChild(el("li", {}, [W.empty("Belum ada komentar.")])); return; }

    items.forEach(function (c) {
      list.appendChild(el("li", { class: "comment" }, [
        el("div", { class: "muted small", text: c.author + " \u2022 " + JKS.format.relative(c.created_at) }),
        el("div", { class: "comment-text", text: c.content }),
        el("button", { class: "btn btn-sm btn-ghost", type: "button", text: "Hapus", on: { click: async function () {
          const r = await JKS.api.call("comments.delete", { comment_id: c.comment_id });
          if (!r.ok) { JKS.ui.toast(JKS.ui.errorText(r), "danger"); return; }
          loadComments();
        } } })
      ]));
    });
  }

  // ============================================================
  // 7. PENGINGAT TERKAIT
  // ============================================================
  function remindersCard() {
    ui.reminderList = el("ul", { class: "list rem-list" });
    const form = W.reminderForm({ relatedDocumentId: documentId, onSaved: function () { form.reset(); loadReminders(); } });
    const details = el("details", { class: "rem-new" }, [el("summary", { text: "+ Tambah pengingat" }), form.node]);

    return el("section", { class: "card stack" }, [
      el("div", { class: "card-title", text: "Pengingat terkait" }),
      ui.reminderList,
      details
    ]);
  }

  async function loadReminders() {
    if (!ui.reminderList) { return; }
    const list = ui.reminderList;
    list.textContent = "";
    list.appendChild(el("li", { class: "muted small", text: "Memuat\u2026" }));

    const response = await JKS.api.call("reminders.list", { filters: { related_document_id: documentId } });
    if (list !== ui.reminderList) { return; }
    list.textContent = "";

    if (!response.ok) { list.appendChild(el("li", {}, [W.errorBox(response, loadReminders)])); return; }

    const items = Array.isArray(response.data) ? response.data : [];
    if (!items.length) { list.appendChild(el("li", {}, [W.empty("Belum ada pengingat untuk dokumen ini.")])); return; }

    items.forEach(function (item) {
      list.appendChild(W.reminderRow(item, {
        showDocument: false,
        act: async function (action, reminder) {
          const r = await JKS.api.call(action, { reminder_id: reminder.reminder_id });
          if (!r.ok) { JKS.ui.toast(JKS.ui.errorText(r), "danger"); return; }
          loadReminders();
        }
      }));
    });
  }

  load();
})();
