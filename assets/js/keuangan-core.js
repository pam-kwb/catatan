/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : BUKU KAS - INTI PERHITUNGAN
 * FILE         : assets/js/keuangan-core.js
 * VERSION      : 0.5.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-12-03
 * LAST UPDATE  : 2026-12-03
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Aturan Buku Kas tanpa tampilan: nama bulan, format rupiah, saldo
 * berjalan, rincian kategori, dan pembuatan isi dokumen.
 *
 * Penyimpanan: satu buku = satu dokumen bertipe Keuangan. Isinya
 * tetap berbentuk dokumen Tiptap (paragraf ringkasan, sehingga bisa
 * dibaca dan dicari) ditambah satu bidang "bukukas" berisi data asli.
 * Data asli itulah yang menjadi sumber kebenaran.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.5.0 - Dibuat.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - (tidak ada; fungsi murni)
 * Used By
 * - pages/keuangan.js, pages/keuangan-buku.js
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const TAG_BOOK = "buku-kas";

  const DEFAULT_CATEGORIES = {
    in: ["Gaji", "Usaha", "Piutang kembali", "Hadiah", "Lain-lain"],
    out: ["Pajak", "Tagihan", "Makan", "Transport", "Belanja", "Kesehatan", "Pendidikan", "Sedekah", "Pinjaman", "Lain-lain"]
  };

  // ---- Bulan ("2026-01") ----
  function isMonthKey(value) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || "")); }

  function monthLabel(key) {
    return MONTHS[Number(key.slice(5, 7)) - 1] + " " + key.slice(0, 4);
  }

  function bookTitle(key) { return "Buku Kas " + monthLabel(key); }

  function daysInMonth(key) { return new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0).getDate(); }

  function monthRange(key) { return { min: key + "-01", max: key + "-" + String(daysInMonth(key)).padStart(2, "0") }; }

  function todayKey(now) {
    const d = now || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /** Tanggal awal untuk form: hari ini bila masih di bulan buku, selain itu tanggal 1. */
  function defaultDate(key, now) {
    const today = todayKey(now);
    return today.slice(0, 7) === key ? today : monthRange(key).min;
  }

  function dateLabel(iso) {
    return Number(iso.slice(8, 10)) + " " + MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3) + " " + iso.slice(0, 4);
  }

  function isDate(value, key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) { return false; }
    const r = monthRange(key);
    return value >= r.min && value <= r.max;
  }

  // ---- Uang ----
  function formatNumber(n) {
    const value = Math.round(Math.abs(Number(n) || 0));
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function rupiah(n) {
    const value = Math.round(Number(n) || 0);
    return (value < 0 ? "-" : "") + "Rp " + formatNumber(value);
  }

  /** Mengambil bilangan bulat dari ketikan ("1.500.000", "1500000", "Rp 1,5jt" tidak didukung). */
  function parseAmount(text) {
    const digits = String(text == null ? "" : text).replace(/[^0-9]/g, "");
    if (!digits || digits.length > 13) { return 0; }
    return Number(digits);
  }

  // ---- Buku ----
  function newBook(key, openingBalance) {
    return {
      version: 1,
      month: key,
      opening_balance: Math.max(0, Math.round(Number(openingBalance) || 0)) * 1,
      categories: { in: DEFAULT_CATEGORIES.in.slice(), out: DEFAULT_CATEGORIES.out.slice() },
      transactions: []
    };
  }

  function newId() { return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function sortTransactions(list) {
    return list.slice().sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.seq || 0) - (b.seq || 0) || (a.id < b.id ? -1 : 1);
    });
  }

  /** Laporan: baris berurutan dengan saldo berjalan, total, dan rincian kategori. */
  function report(book) {
    const rows = [];
    let balance = Number(book.opening_balance) || 0;
    let totalIn = 0;
    let totalOut = 0;
    const byCategory = { in: {}, out: {} };

    sortTransactions(book.transactions || []).forEach(function (t) {
      const amount = Math.round(Number(t.amount) || 0);
      if (t.kind === "in") { balance += amount; totalIn += amount; }
      else { balance -= amount; totalOut += amount; }

      const bucket = byCategory[t.kind === "in" ? "in" : "out"];
      const name = t.category || "Tanpa kategori";
      bucket[name] = (bucket[name] || 0) + amount;

      rows.push({ id: t.id, date: t.date, name: t.name, category: t.category || "", kind: t.kind === "in" ? "in" : "out", amount: amount, balance: balance });
    });

    function toList(map, total) {
      return Object.keys(map).map(function (name) {
        return { name: name, amount: map[name], percent: total ? Math.round((map[name] / total) * 100) : 0 };
      }).sort(function (a, b) { return b.amount - a.amount; });
    }

    return {
      opening: Number(book.opening_balance) || 0,
      totalIn: totalIn,
      totalOut: totalOut,
      closing: balance,
      rows: rows,
      categoriesIn: toList(byCategory.in, totalIn),
      categoriesOut: toList(byCategory.out, totalOut)
    };
  }

  /** Isi dokumen: ringkasan teks (agar terbaca dan bisa dicari) + data asli. */
  function buildContent(book) {
    const r = report(book);
    const paragraphs = [
      "Buku Kas " + monthLabel(book.month) + ". Saldo awal " + rupiah(r.opening) + "."
    ];

    r.rows.forEach(function (row) {
      paragraphs.push(dateLabel(row.date) + " - " + row.name + (row.category && row.category.toLowerCase() !== String(row.name).toLowerCase() ? " (" + row.category + ")" : "") + ": " + (row.kind === "in" ? "masuk " : "keluar ") + rupiah(row.amount));
    });

    paragraphs.push("Pemasukan " + rupiah(r.totalIn) + ". Pengeluaran " + rupiah(r.totalOut) + ". Saldo akhir " + rupiah(r.closing) + ".");

    return {
      type: "doc",
      content: paragraphs.map(function (text) { return { type: "paragraph", content: [{ type: "text", text: text }] }; }),
      bukukas: book
    };
  }

  /** Mengambil dan merapikan data buku dari isi dokumen; null bila bukan buku kas. */
  function readBook(content) {
    const raw = content && content.bukukas;
    if (!raw || typeof raw !== "object" || !isMonthKey(raw.month)) { return null; }

    const cats = raw.categories || {};
    return {
      version: 1,
      month: raw.month,
      opening_balance: Math.round(Number(raw.opening_balance) || 0),
      categories: {
        in: Array.isArray(cats.in) && cats.in.length ? cats.in.map(String) : DEFAULT_CATEGORIES.in.slice(),
        out: Array.isArray(cats.out) && cats.out.length ? cats.out.map(String) : DEFAULT_CATEGORIES.out.slice()
      },
      transactions: (Array.isArray(raw.transactions) ? raw.transactions : []).filter(function (t) {
        return t && typeof t === "object" && (t.kind === "in" || t.kind === "out") && isDate(t.date, raw.month) && Number(t.amount) > 0;
      }).map(function (t) {
        return { id: String(t.id || newId()), date: t.date, kind: t.kind, name: String(t.name || ""), amount: Math.round(Number(t.amount)), category: String(t.category || "") };
      })
    };
  }

  JKS.kas = {
    MONTHS: MONTHS, TAG_BOOK: TAG_BOOK, DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    isMonthKey: isMonthKey, monthLabel: monthLabel, bookTitle: bookTitle, monthRange: monthRange,
    todayKey: todayKey, defaultDate: defaultDate, dateLabel: dateLabel, isDate: isDate,
    formatNumber: formatNumber, rupiah: rupiah, parseAmount: parseAmount,
    newBook: newBook, newId: newId, report: report, buildContent: buildContent, readBook: readBook,
    sortTransactions: sortTransactions
  };
})(typeof window !== "undefined" ? window : globalThis);
