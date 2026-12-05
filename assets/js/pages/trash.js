/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN TRASH
 * FILE         : assets/js/pages/trash.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Dokumen yang dibuang: lihat dan pulihkan.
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
 * - halaman trash
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");

  const LIMIT = 20;
  let offset = 0;
  let categories = [];
  const list = el("ul", { class: "list doc-list" });
  const more = el("button", { class: "btn", type: "button", text: "Muat lebih banyak", hidden: true });
  const info = el("p", { class: "muted small" });

  async function restore(item, button) {
    const yes = await JKS.ui.confirmDialog({
      title: "Pulihkan dokumen?",
      message: "Dokumen " + item.document_id + " (" + (item.title || "tanpa judul") + ") dikembalikan ke Daftar Dokumen.",
      confirmText: "Pulihkan"
    });
    if (!yes) { return; }

    JKS.ui.setBusy(button, true, "Memulihkan\u2026");
    const response = await JKS.api.call("trash.restore", { document_id: item.document_id });
    JKS.ui.setBusy(button, false);

    if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }
    JKS.ui.toast("Dokumen dipulihkan.", "success");
    load(true);
  }

  function row(item) {
    const button = el("button", { class: "btn btn-sm", type: "button", text: "Pulihkan" });
    button.addEventListener("click", function () { restore(item, button); });

    return el("li", { class: "doc-row" }, [
      el("div", { class: "doc-row-main" }, [
        el("span", { class: "doc-row-title", text: item.title || "(Tanpa judul)" }),
        el("div", { class: "doc-row-meta muted small", text: item.document_id + " \u2022 dibuang " + JKS.format.relative(item.deleted_at) + (item.author ? " \u2022 oleh " + item.author : "") })
      ]),
      el("div", { class: "doc-row-side" }, [W.typeLabel(item.type), button])
    ]);
  }

  async function load(reset) {
    if (reset) { offset = 0; list.textContent = ""; }
    more.hidden = true;
    info.textContent = "Memuat\u2026";

    const response = await JKS.api.call("trash.list", { limit: LIMIT, offset: offset });

    if (!response.ok) { info.textContent = ""; list.appendChild(el("li", {}, [W.errorBox(response, function () { load(reset); })])); return; }

    const data = response.data || {};
    (data.items || []).forEach(function (item) { list.appendChild(row(item)); });
    offset += (data.items || []).length;

    const total = data.pagination ? data.pagination.total : offset;
    if (!list.children.length) { list.appendChild(el("li", {}, [W.empty("Trash kosong.")])); info.textContent = ""; }
    else { info.textContent = offset + " dari " + total + " dokumen di Trash"; }

    more.hidden = !(data.pagination && data.pagination.has_more);
  }

  more.addEventListener("click", function () { load(false); });

  main.textContent = "";
  main.appendChild(el("h1", { text: "Trash" }));
  main.appendChild(el("p", { class: "muted", text: "Dokumen yang dibuang bisa dipulihkan dari sini." }));
  main.appendChild(el("section", { class: "card" }, [list]));
  main.appendChild(el("div", { class: "list-foot" }, [info, more]));

  load(true);
})();
