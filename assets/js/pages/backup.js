/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN BACKUP
 * FILE         : assets/js/pages/backup.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Membuat backup manual, melihat riwayat, dan memulihkan dari backup
 * (butuh ketikan konfirmasi RESTORE dan tidak ada dokumen yang sedang diedit).
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 * 0.4.0 - Fungsional penuh, tersambung ke backend.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js, format.js, cache.js, api.js, auth.js, guard.js
 * - ui.js, widgets.js, nav.js
 * Used By
 * - halaman backup
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");

  const LIMIT = 20;
  const summary = el("div", { class: "summary-row" });
  const list = el("ul", { class: "list backup-list" });

  function fileIdFrom(location) {
    const text = String(location || "");
    const m = text.match(/\/d\/([A-Za-z0-9_-]+)/) || text.match(/[?&]id=([A-Za-z0-9_-]+)/);
    return m ? m[1] : "";
  }

  function openRestore(item) {
    const fileId = fileIdFrom(item.file_location);
    const confirmation = el("input", { class: "input", type: "text", placeholder: "Ketik RESTORE", autocomplete: "off" });

    JKS.ui.showModal({
      title: "Pulihkan dari backup?",
      body: el("div", { class: "stack" }, [
        el("div", { class: "notice notice-danger", text: "Data saat ini akan DITIMPA dengan isi backup " + item.backup_id + ". Pastikan tidak ada dokumen yang sedang diedit. Tindakan ini tidak bisa dibatalkan." }),
        W.field("Ketik RESTORE untuk melanjutkan", confirmation)
      ]),
      actions: [
        { label: "Batal" },
        { label: "Pulihkan sekarang", kind: "danger", close: false, onClick: async function () {
          if (confirmation.value.trim() !== "RESTORE") { JKS.ui.toast("Ketik RESTORE persis untuk melanjutkan.", "warning"); return; }
          if (!fileId) { JKS.ui.toast("File backup tidak ditemukan pada catatan ini.", "danger"); return; }
          JKS.ui.toast("Memulihkan\u2026 proses ini bisa memakan waktu.", "info", 6000);
          const response = await JKS.api.call("backup.restore", { backupFileId: fileId, confirmation: "RESTORE" });
          if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger", 9000); return; }
          document.querySelector(".modal-backdrop").remove();
          JKS.cache.clearAll();
          JKS.ui.toast("Backup berhasil dipulihkan.", "success", 8000);
          load();
        } }
      ]
    });
  }

  async function loadSummary() {
    const response = await JKS.api.call("backup.summary", {});
    if (!response.ok) { return; }
    const s = response.data || {};
    summary.textContent = "";
    [["Total", s.total], ["Berhasil", s.completed], ["Gagal", s.failed]].forEach(function (pair) {
      summary.appendChild(el("div", { class: "summary-chip" }, [el("b", { text: String(pair[1] || 0) }), el("span", { text: pair[0] })]));
    });
    if (s.latestBackup) {
      summary.appendChild(el("div", { class: "summary-chip wide" }, [
        el("b", { text: JKS.format.relative(s.latestBackup.completed_at || s.latestBackup.started_at) }),
        el("span", { text: "Backup terakhir" })
      ]));
    }
  }

  async function load() {
    list.textContent = "";
    list.appendChild(el("li", { class: "muted small", text: "Memuat\u2026" }));
    loadSummary();

    const response = await JKS.api.call("backup.list", { limit: LIMIT, offset: 0 });
    list.textContent = "";

    if (!response.ok) { list.appendChild(el("li", {}, [W.errorBox(response, load)])); return; }

    const items = (response.data && response.data.items) || [];
    if (!items.length) { list.appendChild(el("li", {}, [W.empty("Belum ada backup. Tekan \u201CBuat backup sekarang\u201D.")])); return; }

    items.forEach(function (item) {
      const status = String(item.status || "").toUpperCase();
      list.appendChild(el("li", { class: "doc-row" }, [
        el("div", { class: "doc-row-main" }, [
          el("div", { class: "doc-row-title", text: item.backup_id }),
          el("div", { class: "muted small", text: item.backup_type + " \u2022 " + JKS.format.dateTime(item.started_at) + " \u2022 " + (item.file_count || 0) + " file" }),
          (item.notes && status === "FAILED") ? el("div", { class: "small", text: item.notes }) : null
        ]),
        el("div", { class: "doc-row-side" }, [
          W.statusBadge(status),
          item.file_location ? el("a", { class: "btn btn-sm", href: item.file_location, target: "_blank", rel: "noopener noreferrer", text: "Buka" }) : null,
          status === "COMPLETED" ? el("button", { class: "btn btn-sm btn-ghost", type: "button", text: "Pulihkan", on: { click: function () { openRestore(item); } } }) : null
        ])
      ]));
    });
  }

  const createButton = el("button", { class: "btn btn-primary", type: "button", text: "Buat backup sekarang" });
  createButton.addEventListener("click", async function () {
    const yes = await JKS.ui.confirmDialog({
      title: "Buat backup?",
      message: "Seluruh dokumen dan data disalin ke satu arsip di Google Drive. Prosesnya bisa memakan waktu beberapa saat.",
      confirmText: "Buat backup"
    });
    if (!yes) { return; }

    JKS.ui.setBusy(createButton, true, "Membuat backup\u2026");
    const response = await JKS.api.call("backup.create", { backupType: "MANUAL" });
    JKS.ui.setBusy(createButton, false);

    if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger", 9000); load(); return; }
    JKS.ui.toast("Backup selesai (" + (response.data.fileCount || 0) + " file).", "success");
    load();
  });

  main.textContent = "";
  main.appendChild(el("div", { class: "page-head" }, [el("h1", { text: "Backup" }), createButton]));
  main.appendChild(summary);
  main.appendChild(el("section", { class: "card" }, [list]));

  load();
})();
