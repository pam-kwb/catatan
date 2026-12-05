/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN PENCARIAN
 * FILE         : assets/js/pages/cari.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Pencarian dokumen menurut kata kunci (judul, tag, isi) dan saringan
 * tipe, kategori, status. Tersedia pembangunan ulang indeks pencarian.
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
 * - halaman cari
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");

  let categories = [];
  const results = el("ul", { class: "list doc-list" });
  const info = el("p", { class: "muted small" });

  function option(value, label) { return el("option", { value: value, text: label }); }

  async function init() {
    categories = await W.loadCategories();

    const q = el("input", { class: "input", type: "search", placeholder: "Ketik kata kunci\u2026", autocomplete: "off", "aria-label": "Kata kunci" });
    const type = el("select", { class: "select" }, [option("", "Semua tipe")].concat(JKS.config.DOC_TYPES.map(function (t) { return option(t.label, t.icon + " " + t.label); })));
    const category = W.categorySelect(categories, "", true);
    const status = el("select", { class: "select" }, [option("", "Semua status"), option("draft", "Draf"), option("active", "Aktif"), option("archived", "Arsip")]);
    const go = el("button", { class: "btn btn-primary", type: "submit", text: "Cari" });

    const form = el("form", { class: "search-form", novalidate: true }, [
      el("div", { class: "search-line" }, [q, go]),
      el("div", { class: "filter-bar" }, [type, category, status])
    ]);

    let requestId = 0;

    async function run() {
      const options = { query: q.value.trim(), limit: 50 };
      if (type.value) { options.type = type.value; }
      if (category.value) { options.category_id = category.value; }
      if (status.value) { options.status = status.value; }

      if (!options.query && !options.type && !options.category_id && !options.status) {
        JKS.ui.toast("Ketik kata kunci atau pilih saringan dulu.", "info");
        q.focus();
        return;
      }

      const mine = ++requestId;
      JKS.ui.setBusy(go, true, "Mencari\u2026");
      results.textContent = "";
      info.textContent = "";

      const response = await JKS.api.call("search.query", options);

      JKS.ui.setBusy(go, false);
      if (mine !== requestId) { return; }

      if (!response.ok) { results.appendChild(el("li", {}, [W.errorBox(response, run)])); return; }

      const items = Array.isArray(response.data) ? response.data : [];

      if (!items.length) {
        results.appendChild(el("li", {}, [W.empty("Tidak ada dokumen yang cocok. Coba kata lain, atau bangun ulang indeks di bawah.")]));
        return;
      }

      info.textContent = items.length + " dokumen ditemukan";
      items.forEach(function (item) { results.appendChild(W.documentRow(item, categories)); });
    }

    form.addEventListener("submit", function (event) { event.preventDefault(); run(); });
    [type, category, status].forEach(function (c) { c.addEventListener("change", function () { if (q.value.trim() || c.value) { run(); } }); });

    const rebuild = el("button", { class: "btn btn-sm", type: "button", text: "Bangun ulang indeks", on: { click: async function (event) {
      const yes = await JKS.ui.confirmDialog({
        title: "Bangun ulang indeks pencarian?",
        message: "Seluruh indeks dibuat ulang dari dokumen yang ada. Ini aman, tetapi bisa memakan waktu beberapa saat.",
        confirmText: "Bangun ulang"
      });
      if (!yes) { return; }
      const button = event.target;
      JKS.ui.setBusy(button, true, "Membangun\u2026");
      const response = await JKS.api.call("search.rebuild", { confirmation: "REBUILD" });
      JKS.ui.setBusy(button, false);
      JKS.ui.toast(response.ok ? "Indeks pencarian selesai dibangun ulang." : JKS.ui.errorText(response), response.ok ? "success" : "danger");
    } } });

    main.textContent = "";
    main.appendChild(el("h1", { text: "Cari" }));
    main.appendChild(el("section", { class: "card stack" }, [form]));
    main.appendChild(info);
    main.appendChild(el("section", { class: "card" }, [results]));
    main.appendChild(el("details", { class: "card rem-new" }, [
      el("summary", { text: "Hasil kurang lengkap?" }),
      el("p", { class: "muted small", text: "Dokumen yang baru dipulihkan atau diimpor kadang belum masuk indeks pencarian." }),
      rebuild
    ]));

    q.focus();
  }

  init();
})();
