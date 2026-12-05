/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN KEUANGAN (DAFTAR BUKU KAS)
 * FILE         : assets/js/pages/keuangan.js
 * VERSION      : 0.5.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-12-03
 * LAST UPDATE  : 2026-12-03
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Daftar Buku Kas per bulan dan pembuatan buku bulan baru dengan saldo
 * awal yang diisi sendiri (atau mulai dari 0).
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.5.0 - Dibuat.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js, format.js, cache.js, api.js, auth.js, guard.js
 * - ui.js, widgets.js, nav.js, lock.js, keuangan-core.js
 * Used By
 * - halaman keuangan
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const K = JKS.kas;
  const main = document.getElementById("jks-main");
  const list = el("ul", { class: "list kas-books" });
  let books = [];

  function bookPage(id) { return JKS.config.PAGES.financeBook + "?id=" + encodeURIComponent(id); }

  function monthOf(item) {
    const tags = item.tags || [];
    for (let i = 0; i < tags.length; i += 1) { if (K.isMonthKey(tags[i])) { return tags[i]; } }
    return "";
  }

  function render() {
    list.textContent = "";

    if (!books.length) {
      list.appendChild(el("li", {}, [JKS.widgets.empty("Belum ada buku kas. Tekan \u201C+ Buku bulan baru\u201D untuk mulai.")]));
      return;
    }

    books.forEach(function (item) {
      list.appendChild(el("li", { class: "kas-book" }, [
        el("div", { class: "kas-book-icon", text: "\uD83D\uDCD2" }),
        el("div", { class: "doc-row-main" }, [
          el("a", { class: "doc-row-title", href: bookPage(item.document_id), text: item.title }),
          el("div", { class: "muted small", text: "Diubah " + JKS.format.relative(item.updated_at) })
        ]),
        el("a", { class: "btn btn-sm", href: bookPage(item.document_id), text: "Buka" })
      ]));
    });
  }

  async function load() {
    list.textContent = "";
    list.appendChild(el("li", { class: "muted small", text: "Memuat\u2026" }));

    const response = await JKS.api.call("documents.list", { filters: { type: "Keuangan", limit: 100 } });
    list.textContent = "";

    if (!response.ok) { list.appendChild(el("li", {}, [JKS.widgets.errorBox(response, load)])); return; }

    books = (Array.isArray(response.data) ? response.data : [])
      .filter(function (item) { return (item.tags || []).indexOf(K.TAG_BOOK) !== -1 && monthOf(item); })
      .sort(function (a, b) { return monthOf(a) < monthOf(b) ? 1 : -1; });

    render();
  }

  // ---- Buku bulan baru ----
  function openNew() {
    const now = new Date();
    const month = el("select", { class: "select", "aria-label": "Bulan" }, K.MONTHS.map(function (name, i) {
      return el("option", { value: String(i + 1).padStart(2, "0"), text: name });
    }));
    month.value = String(now.getMonth() + 1).padStart(2, "0");

    const year = el("select", { class: "select", "aria-label": "Tahun" });
    for (let y = now.getFullYear() - 3; y <= now.getFullYear() + 1; y += 1) { year.appendChild(el("option", { value: String(y), text: String(y) })); }
    year.value = String(now.getFullYear());

    const opening = el("input", { class: "input", type: "text", inputmode: "numeric", placeholder: "0", autocomplete: "off", "aria-label": "Saldo awal" });
    opening.addEventListener("input", function () {
      const n = K.parseAmount(opening.value);
      opening.value = n ? K.formatNumber(n) : "";
    });

    const body = el("div", { class: "stack" }, [
      el("div", { class: "grid grid-2" }, [JKS.widgets.field("Bulan", month), JKS.widgets.field("Tahun", year)]),
      JKS.widgets.field("Saldo awal (Rp)", opening, "Isi sisa uang bulan lalu, misalnya 750.000. Kosongkan kalau mulai dari 0.")
    ]);

    JKS.ui.showModal({
      title: "Buku bulan baru",
      body: body,
      actions: [
        { label: "Batal" },
        { label: "Buat buku", kind: "primary", close: false, onClick: async function (event) {
          const key = year.value + "-" + month.value;
          const existing = books.filter(function (b) { return monthOf(b) === key; })[0];

          if (existing) {
            JKS.ui.toast("Buku " + K.monthLabel(key) + " sudah ada. Saya buka untuk Anda.", "info");
            JKS.go(bookPage(existing.document_id));
            return;
          }

          const button = event && event.target;
          if (button) { JKS.ui.setBusy(button, true, "Membuat\u2026"); }

          const book = K.newBook(key, K.parseAmount(opening.value));
          const response = await JKS.api.call("documents.create", {
            document: { type: "Keuangan", title: K.bookTitle(key), status: "active", tags: [K.TAG_BOOK, key], content: K.buildContent(book) },
            open_for_edit: false
          });

          if (button) { JKS.ui.setBusy(button, false); }
          if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger", 8000); return; }

          const created = response.data && response.data.document ? response.data.document : response.data;
          const id = created && (created.id || created.document_id);
          if (!id) { JKS.ui.toast("Buku dibuat, tetapi nomornya tidak terbaca. Buka dari Daftar Dokumen.", "warning"); load(); return; }

          JKS.go(bookPage(id));
        } }
      ]
    });
  }

  main.textContent = "";
  main.appendChild(el("div", { class: "page-head" }, [
    el("h1", { text: "Keuangan" }),
    el("button", { class: "btn btn-primary", type: "button", text: "+ Buku bulan baru", on: { click: openNew } })
  ]));
  main.appendChild(el("p", { class: "muted", text: "Satu buku untuk satu bulan. Catat pemasukan dan pengeluaran, laporan tersusun otomatis." }));
  main.appendChild(el("section", { class: "card" }, [list]));

  load();
})();
