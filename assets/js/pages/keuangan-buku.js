/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN BUKU KAS
 * FILE         : assets/js/pages/keuangan-buku.js
 * VERSION      : 0.5.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-12-03
 * LAST UPDATE  : 2026-12-03
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Satu Buku Kas: ringkasan, tombol catat Pemasukan/Pengeluaran (form
 * sederhana: nama, nominal, tanggal, kategori), daftar transaksi, dan
 * laporan yang dibuat sistem. Kunci edit diambil saat perubahan pertama.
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
 * - halaman keuangan-buku
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const K = JKS.kas;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");
  const documentId = (new URLSearchParams(window.location.search).get("id") || "").trim();
  const IDLE_RELEASE_MS = 5 * 60 * 1000;

  const state = { doc: null, book: null, tab: "transaksi", busy: false, lastCommit: 0, loadedAt: 0 };
  const FRESH_MS = 20 * 1000;
  let lockMgr = null;
  let idleTimer = null;

  // ============================================================
  // 1. MUAT
  // ============================================================
  async function load() {
    main.textContent = "";
    main.appendChild(el("p", { class: "muted", text: "Memuat buku kas\u2026" }));

    if (!documentId) { showMessage("Buku tidak dipilih", "Buka dari halaman Keuangan.", null); return; }

    const response = await JKS.api.call("documents.get", { document_id: documentId });

    if (!response.ok) {
      if (response.sessionExpired) { return; }
      main.textContent = "";
      main.appendChild(el("section", { class: "card stack" }, [el("h1", { text: "Buku tidak dapat dibuka" }), W.errorBox(response, load), backLink()]));
      return;
    }

    state.doc = response.data;
    state.loadedAt = Date.now();
    state.book = K.readBook(state.doc.content);

    if (!state.book) {
      showMessage("Ini bukan Buku Kas", "Dokumen " + documentId + " tidak berisi data buku kas, jadi dibuka sebagai catatan biasa.", JKS.config.PAGES.detail + "?id=" + encodeURIComponent(documentId) + "&raw=1");
      return;
    }

    document.title = K.bookTitle(state.book.month) + " \u2014 JKS";
    render();
  }

  function backLink() { return el("a", { class: "btn btn-ghost btn-sm", href: JKS.config.PAGES.finance, text: "\u2190 Keuangan" }); }

  function showMessage(title, text, href) {
    main.textContent = "";
    main.appendChild(el("section", { class: "card stack" }, [
      el("h1", { text: title }),
      el("p", { class: "muted", text: text }),
      href ? el("a", { class: "btn btn-primary", href: href, text: "Buka sebagai catatan" }) : null,
      backLink()
    ]));
  }

  // ============================================================
  // 2. TAMPILAN
  // ============================================================
  function card(label, value, kind, extra) {
    return el("div", { class: "kas-card" + (kind ? " kas-" + kind : "") }, [
      el("div", { class: "kas-card-label", text: label }),
      el("div", { class: "kas-card-value", text: value }),
      extra || null
    ]);
  }

  function lockNotice() {
    const lock = state.doc.edit_lock;
    if (!lock || lock.held_by_me) { return null; }
    return el("div", { class: "notice notice-warning", text: lock.same_user
      ? "Buku ini sedang dibuka di tab lain milik Anda. Menyimpan perubahan akan meminta Anda menutup tab itu dulu."
      : "Buku ini sedang diubah oleh " + lock.locked_by + ". Anda tetap bisa melihatnya." });
  }

  function transactionList(r) {
    if (!r.rows.length) { return W.empty("Belum ada transaksi. Tekan \u201C+ Pemasukan\u201D atau \u201C\u2212 Pengeluaran\u201D."); }

    const groups = [];
    r.rows.slice().reverse().forEach(function (row) {
      const last = groups[groups.length - 1];
      if (last && last.date === row.date) { last.rows.push(row); } else { groups.push({ date: row.date, rows: [row] }); }
    });

    const wrap = el("div", { class: "kas-days" });
    groups.forEach(function (g) {
      wrap.appendChild(el("div", { class: "kas-day-title", text: K.dateLabel(g.date) }));
      g.rows.forEach(function (row) {
        wrap.appendChild(el("button", { class: "kas-tx", type: "button", on: { click: function () { openForm(row.kind, row.id); } } }, [
          el("span", { class: "kas-tx-main" }, [
            el("span", { class: "kas-tx-name", text: row.name }),
            (row.category && row.category.toLowerCase() !== String(row.name).toLowerCase()) ? el("span", { class: "kas-tx-cat", text: row.category }) : null
          ]),
          el("span", { class: "kas-tx-amount " + (row.kind === "in" ? "is-in" : "is-out"), text: (row.kind === "in" ? "+" : "\u2212") + K.rupiah(row.amount) })
        ]));
      });
    });
    return wrap;
  }

  function breakdown(title, items, kind) {
    return el("section", { class: "kas-break" }, [
      el("h3", { text: title }),
      items.length ? el("div", {}, items.map(function (c) {
        return el("div", { class: "kas-bar-row" }, [
          el("div", { class: "kas-bar-head" }, [el("span", { text: c.name }), el("span", { text: K.rupiah(c.amount) + " \u2022 " + c.percent + "%" })]),
          el("div", { class: "kas-bar" }, [el("div", { class: "kas-bar-fill is-" + kind, style: "width:" + Math.max(c.percent, 2) + "%" })])
        ]);
      })) : el("p", { class: "muted small", text: "Belum ada." })
    ]);
  }

  function reportView(r) {
    const body = el("tbody");
    body.appendChild(el("tr", { class: "is-open" }, [el("td", { text: "" }), el("td", { text: "Saldo awal" }), el("td", {}), el("td", {}), el("td", { class: "num", text: K.formatNumber(r.opening) })]));

    r.rows.forEach(function (row) {
      body.appendChild(el("tr", {}, [
        el("td", { text: K.dateLabel(row.date) }),
        el("td", { text: row.name + (row.category && row.category.toLowerCase() !== String(row.name).toLowerCase() ? " (" + row.category + ")" : "") }),
        el("td", { class: "num is-in", text: row.kind === "in" ? K.formatNumber(row.amount) : "" }),
        el("td", { class: "num is-out", text: row.kind === "out" ? K.formatNumber(row.amount) : "" }),
        el("td", { class: "num", text: (row.balance < 0 ? "-" : "") + K.formatNumber(row.balance) })
      ]));
    });

    body.appendChild(el("tr", { class: "is-total" }, [
      el("td", {}), el("td", { text: "Total / Saldo akhir" }),
      el("td", { class: "num is-in", text: K.formatNumber(r.totalIn) }),
      el("td", { class: "num is-out", text: K.formatNumber(r.totalOut) }),
      el("td", { class: "num", text: (r.closing < 0 ? "-" : "") + K.formatNumber(r.closing) })
    ]));

    return el("div", { class: "kas-report" }, [
      el("h2", { class: "kas-print-title", text: K.bookTitle(state.book.month) }),
      el("div", { class: "kas-table-wrap" }, [
        el("table", { class: "table kas-table" }, [
          el("thead", {}, [el("tr", {}, [el("th", { text: "Tanggal" }), el("th", { text: "Keterangan" }), el("th", { class: "num", text: "Masuk" }), el("th", { class: "num", text: "Keluar" }), el("th", { class: "num", text: "Saldo" })])]),
          body
        ])
      ]),
      el("div", { class: "grid grid-2 kas-breaks" }, [breakdown("Pemasukan per kategori", r.categoriesIn, "in"), breakdown("Pengeluaran per kategori", r.categoriesOut, "out")])
    ]);
  }

  function setTab(tab) { state.tab = tab; render(); }

  function render() {
    const book = state.book;
    const r = K.report(book);

    const tabs = el("div", { class: "tabs", role: "tablist" }, [["transaksi", "Transaksi"], ["laporan", "Laporan"]].map(function (t) {
      return el("button", { class: "tab" + (state.tab === t[0] ? " is-active" : ""), type: "button", role: "tab", "aria-selected": state.tab === t[0] ? "true" : "false", text: t[1], on: { click: function () { setTab(t[0]); } } });
    }));

    main.textContent = "";
    main.appendChild(el("div", { class: "kas-page" }, [
      el("div", { class: "doc-topbar" }, [backLink(), el("span", { class: "doc-row-id", text: state.doc.id || documentId })]),
      el("h1", { class: "kas-title", text: K.bookTitle(book.month) }),
      lockNotice(),
      el("div", { class: "kas-cards" }, [
        card("Saldo awal", K.rupiah(r.opening), "", el("button", { class: "kas-link", type: "button", text: "Ubah", on: { click: openOpening } })),
        card("Pemasukan", K.rupiah(r.totalIn), "in"),
        card("Pengeluaran", K.rupiah(r.totalOut), "out"),
        card("Saldo akhir", K.rupiah(r.closing), r.closing < 0 ? "neg" : "total")
      ]),
      el("div", { class: "kas-actions" }, [
        el("button", { class: "kas-add is-in", type: "button", text: "+ Pemasukan", on: { click: function () { openForm("in", null); } } }),
        el("button", { class: "kas-add is-out", type: "button", text: "\u2212 Pengeluaran", on: { click: function () { openForm("out", null); } } })
      ]),
      tabs,
      el("section", { class: "card" }, [state.tab === "laporan"
        ? el("div", {}, [reportView(r), el("div", { class: "kas-print-bar" }, [el("button", { class: "btn", type: "button", text: "Cetak / PDF", on: { click: function () { window.print(); } } })])])
        : transactionList(r)])
    ]));
  }

  // ============================================================
  // 3. SIMPAN (KUNCI DIAMBIL SAAT PERUBAHAN PERTAMA)
  // ============================================================
  function stopIdle() { if (idleTimer) { clearInterval(idleTimer); idleTimer = null; } }

  function startIdle() {
    stopIdle();
    idleTimer = setInterval(async function () {
      if (Date.now() - state.lastCommit < IDLE_RELEASE_MS || state.busy) { return; }
      stopIdle();
      if (lockMgr) { await lockMgr.release(); lockMgr = null; }
    }, 30 * 1000);
  }

  async function ensureLock() {
    if (lockMgr && lockMgr.isHeld()) { return { ok: true }; }

    lockMgr = JKS.lock.create(documentId, { onLost: function () { lockMgr = null; } });
    const response = await lockMgr.acquire(false);

    if (!response.ok) { lockMgr = null; return response; }

    // Ambil isi terbaru setelah terkunci, supaya perubahan terakhir orang lain tidak tertimpa.
    // Dilewati bila halaman baru saja dimuat (lebih cepat).
    if (Date.now() - state.loadedAt > FRESH_MS) {
      const latest = await JKS.api.call("documents.get", { document_id: documentId });
      if (latest.ok) {
        state.doc = latest.data;
        state.loadedAt = Date.now();
        const fresh = K.readBook(latest.data.content);
        if (fresh) { state.book = fresh; }
      }
    }

    startIdle();
    return { ok: true };
  }

  /** Menjalankan perubahan pada salinan buku lalu menyimpannya. mutate(book) mengembalikan teks galat atau kosong. */
  async function commit(mutate, doneText) {
    if (state.busy) { return false; }
    state.busy = true;

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const locked = await ensureLock();
        if (!locked.ok) { JKS.ui.toast(JKS.ui.errorText(locked), "danger", 8000); return false; }

        const draft = JSON.parse(JSON.stringify(state.book));
        const problem = mutate(draft);
        if (problem) { JKS.ui.toast(problem, "warning"); return false; }

        const response = await JKS.api.call("documents.update", { document_id: documentId, updates: { content: K.buildContent(draft) } });

        if (response.ok) {
          state.doc = Object.assign({}, response.data, { edit_lock: state.doc.edit_lock });
          state.book = K.readBook(response.data.content) || draft;
          state.lastCommit = Date.now();
          render();
          if (doneText) { JKS.ui.toast(doneText, "success"); }
          return true;
        }

        if ((response.code === "DOCUMENT_LOCK_LOST" || response.code === "DOCUMENT_LOCK_REQUIRED") && attempt === 0) { lockMgr = null; continue; }

        JKS.ui.toast(JKS.ui.errorText(response), "danger", 8000);
        return false;
      }
      return false;
    } finally {
      state.busy = false;
    }
  }

  // ============================================================
  // 4. FORM
  // ============================================================
  function closeModal() { const b = document.querySelector(".modal-backdrop"); if (b) { b.remove(); } }

  function moneyInput(initial) {
    const input = el("input", { class: "input kas-money", type: "text", inputmode: "numeric", placeholder: "0", autocomplete: "off", "aria-label": "Nominal" });
    if (initial) { input.value = K.formatNumber(initial); }
    input.addEventListener("input", function () { const n = K.parseAmount(input.value); input.value = n ? K.formatNumber(n) : ""; });
    return input;
  }

  function openForm(kind, txId) {
    const book = state.book;
    const existing = txId ? book.transactions.filter(function (t) { return t.id === txId; })[0] : null;
    if (txId && !existing) { return; }

    const range = K.monthRange(book.month);
    const isIn = (existing ? existing.kind : kind) === "in";
    const k = isIn ? "in" : "out";

    const name = el("input", { class: "input", type: "text", maxlength: "100", placeholder: isIn ? "Contoh: Gaji bulan ini" : "Contoh: Bayar pajak kendaraan", autocomplete: "off", "aria-label": "Nama" });
    name.value = existing ? existing.name : "";
    const amount = moneyInput(existing ? existing.amount : 0);
    const date = el("input", { class: "input", type: "date", min: range.min, max: range.max, "aria-label": "Tanggal" });
    date.value = existing ? existing.date : K.defaultDate(book.month);

    const cats = book.categories[k].slice();
    const category = el("select", { class: "select", "aria-label": "Kategori" });
    function fillCategories(selected) {
      category.textContent = "";
      category.appendChild(el("option", { value: "", text: "Tanpa kategori" }));
      cats.forEach(function (c) { category.appendChild(el("option", { value: c, text: c })); });
      category.appendChild(el("option", { value: "__new__", text: "+ Kategori baru\u2026" }));
      category.value = selected || "";
    }
    fillCategories(existing ? existing.category : "");
    if (existing && existing.category && cats.indexOf(existing.category) === -1) { cats.push(existing.category); fillCategories(existing.category); }

    let previous = category.value;
    category.addEventListener("change", function () {
      if (category.value !== "__new__") { previous = category.value; return; }
      const typed = (window.prompt("Nama kategori baru") || "").trim().slice(0, 30);
      if (typed && cats.map(function (c) { return c.toLowerCase(); }).indexOf(typed.toLowerCase()) === -1) { cats.push(typed); }
      const match = cats.filter(function (c) { return c.toLowerCase() === typed.toLowerCase(); })[0];
      fillCategories(match || previous);
      previous = category.value;
    });

    async function save() {
      const n = name.value.trim();
      const a = K.parseAmount(amount.value);
      if (!n) { JKS.ui.toast("Isi nama " + (isIn ? "pemasukan" : "pengeluaran") + "nya dulu.", "warning"); name.focus(); return; }
      if (!a) { JKS.ui.toast("Isi nominalnya dulu.", "warning"); amount.focus(); return; }
      if (!K.isDate(date.value, book.month)) { JKS.ui.toast("Tanggal harus di bulan " + K.monthLabel(book.month) + ".", "warning"); date.focus(); return; }

      const ok = await commit(function (b) {
        b.categories[k] = cats.slice();
        const row = { id: existing ? existing.id : K.newId(), date: date.value, kind: k, name: n, amount: a, category: category.value === "__new__" ? "" : category.value };
        if (existing) { b.transactions = b.transactions.map(function (t) { return t.id === existing.id ? row : t; }); }
        else { b.transactions.push(row); }
        return "";
      }, existing ? "Perubahan disimpan." : (isIn ? "Pemasukan dicatat." : "Pengeluaran dicatat."));

      if (ok) { closeModal(); }
    }

    [name, amount, date].forEach(function (input) { input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save(); } }); });

    const actions = [{ label: "Batal" }];
    if (existing) {
      actions.unshift({ label: "Hapus", kind: "danger", close: false, onClick: async function () {
        const yes = await JKS.ui.confirmDialog({ title: "Hapus transaksi?", message: "\u201C" + existing.name + "\u201D (" + K.rupiah(existing.amount) + ") dihapus dari buku ini.", confirmText: "Hapus", danger: true });
        if (!yes) { return; }
        const ok = await commit(function (b) { b.transactions = b.transactions.filter(function (t) { return t.id !== existing.id; }); return ""; }, "Transaksi dihapus.");
        if (ok) { closeModal(); }
      } });
    }
    actions.push({ label: "Simpan", kind: "primary", close: false, onClick: save });

    JKS.ui.showModal({
      title: (existing ? "Ubah " : "") + (isIn ? "Pemasukan" : "Pengeluaran"),
      body: el("div", { class: "stack kas-form is-" + k }, [
        W.field("Nama", name),
        W.field("Nominal (Rp)", amount),
        W.field("Tanggal", date),
        W.field("Kategori (boleh kosong)", category)
      ]),
      actions: actions
    });

    setTimeout(function () { (existing ? amount : name).focus(); }, 50);
  }

  function openOpening() {
    const input = moneyInput(state.book.opening_balance);

    async function save() {
      const ok = await commit(function (b) { b.opening_balance = K.parseAmount(input.value); return ""; }, "Saldo awal diperbarui.");
      if (ok) { closeModal(); }
    }
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save(); } });

    JKS.ui.showModal({
      title: "Saldo awal",
      body: el("div", { class: "stack" }, [W.field("Saldo awal (Rp)", input, "Sisa uang di awal bulan. Kosongkan untuk 0.")]),
      actions: [{ label: "Batal" }, { label: "Simpan", kind: "primary", close: false, onClick: save }]
    });
    setTimeout(function () { input.focus(); input.select(); }, 50);
  }

  load();
})();
