/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN DAFTAR DOKUMEN
 * FILE         : assets/js/pages/dokumen.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Daftar dokumen dengan saringan tipe, kategori, status, penulis dan
 * tombol Muat lebih banyak.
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
 * - halaman dokumen
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");

  const PAGE = JKS.config.LIST_PAGE_SIZE;
  let categories = [];
  let offset = 0;
  let requestId = 0;

  const controls = {};
  const list = el("ul", { class: "list doc-list" });
  const more = el("button", { class: "btn", type: "button", text: "Muat lebih banyak", hidden: true });
  const info = el("p", { class: "muted small" });

  function option(value, label) { return el("option", { value: value, text: label }); }

  function filters() {
    const f = { limit: PAGE, offset: offset };
    if (controls.type.value) { f.type = controls.type.value; }
    if (controls.category.value) { f.category_id = controls.category.value; }
    if (controls.status.value) { f.status = controls.status.value; }
    if (controls.author.value) { f.author = controls.author.value; }
    return f;
  }

  async function fetchPage(reset) {
    if (reset) { offset = 0; list.textContent = ""; }
    const mine = ++requestId;

    more.hidden = true;
    info.textContent = "Memuat\u2026";

    const response = await JKS.api.call("documents.list", { filters: filters() });
    if (mine !== requestId) { return; }

    if (!response.ok) {
      info.textContent = "";
      list.appendChild(el("li", {}, [W.errorBox(response, function () { fetchPage(reset); })]));
      return;
    }

    const items = Array.isArray(response.data) ? response.data : [];
    items.forEach(function (item) { list.appendChild(W.documentRow(item, categories)); });
    offset += items.length;

    if (!list.children.length) {
      list.appendChild(el("li", {}, [W.empty("Belum ada dokumen yang cocok. Tekan \u201C+ Dokumen baru\u201D untuk mulai menulis.")]));
    }

    more.hidden = items.length < PAGE;
    info.textContent = list.querySelectorAll(".doc-row").length ? list.querySelectorAll(".doc-row").length + " dokumen ditampilkan" : "";
  }

  async function init() {
    categories = await W.loadCategories();

    controls.type = el("select", { class: "select" }, [option("", "Semua tipe")].concat(JKS.config.DOC_TYPES.map(function (t) { return option(t.label, t.icon + " " + t.label); })));
    controls.category = W.categorySelect(categories, "", true);
    controls.status = el("select", { class: "select" }, [option("", "Semua status"), option("draft", "Draf"), option("active", "Aktif"), option("archived", "Arsip")]);
    controls.author = el("select", { class: "select" }, [option("", "Semua penulis"), option("jimmy", "jimmy"), option("yewul", "yewul")]);

    Object.keys(controls).forEach(function (key) { controls[key].addEventListener("change", function () { fetchPage(true); }); });
    more.addEventListener("click", function () { fetchPage(false); });

    main.textContent = "";
    main.appendChild(el("div", { class: "page-head" }, [
      el("h1", { text: "Dokumen" }),
      el("button", { class: "btn btn-primary", type: "button", text: "+ Dokumen baru", on: { click: function () { JKS.ui.openNewDocumentPicker(); } } })
    ]));
    main.appendChild(el("div", { class: "filter-bar" }, [controls.type, controls.category, controls.status, controls.author]));
    main.appendChild(el("section", { class: "card" }, [list]));
    main.appendChild(el("div", { class: "list-foot" }, [info, more]));

    fetchPage(true);
  }

  init();
})();
