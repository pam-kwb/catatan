/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN KATEGORI
 * FILE         : assets/js/pages/kategori.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Mengelola kategori: daftar, tambah, ubah, nonaktifkan, aktifkan.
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
 * - halaman kategori
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");

  const list = el("ul", { class: "list cat-list" });

  function openForm(category) {
    const name = el("input", { class: "input", type: "text", maxlength: "100", value: category ? category.name : "", placeholder: "Nama kategori" });
    const description = el("textarea", { class: "textarea", rows: "2", placeholder: "Keterangan (opsional)" });
    description.value = category ? (category.description || "") : "";
    const icon = el("input", { class: "input", type: "text", maxlength: "4", value: category ? (category.icon || "") : "", placeholder: "Emoji, mis. \uD83D\uDCBC" });
    const color = el("input", { class: "input color-input", type: "color", value: category && /^#[0-9a-f]{6}$/i.test(category.color || "") ? category.color : "#d81b79" });

    const body = el("div", { class: "stack" }, [
      W.field("Nama", name),
      W.field("Keterangan", description),
      el("div", { class: "grid grid-2" }, [W.field("Ikon", icon), W.field("Warna", color)])
    ]);

    JKS.ui.showModal({
      title: category ? "Ubah kategori" : "Kategori baru",
      body: body,
      actions: [
        { label: "Batal" },
        { label: "Simpan", kind: "primary", close: false, onClick: async function () {
          if (!name.value.trim()) { JKS.ui.toast("Nama kategori wajib diisi.", "warning"); name.focus(); return; }
          const payload = { name: name.value.trim(), description: description.value, icon: icon.value.trim(), color: color.value };
          const response = category
            ? await JKS.api.call("categories.update", { category_id: category.category_id, updates: payload })
            : await JKS.api.call("categories.create", { category: payload });
          if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }
          document.querySelector(".modal-backdrop").remove();
          JKS.cache.remove("categories");
          JKS.ui.toast(category ? "Kategori diperbarui." : "Kategori ditambahkan.", "success");
          load();
        } }
      ]
    });
  }

  async function toggle(category) {
    const active = String(category.status).toLowerCase() === "active";
    const response = await JKS.api.call(active ? "categories.deactivate" : "categories.activate", { category_id: category.category_id });
    if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }
    JKS.cache.remove("categories");
    JKS.ui.toast(active ? "Kategori dinonaktifkan." : "Kategori diaktifkan.", "success");
    load();
  }

  async function load() {
    list.textContent = "";
    list.appendChild(el("li", { class: "muted small", text: "Memuat\u2026" }));

    const response = await JKS.api.call("categories.list", { filters: { includeInactive: true } });
    list.textContent = "";

    if (!response.ok) { list.appendChild(el("li", {}, [W.errorBox(response, load)])); return; }

    const items = Array.isArray(response.data) ? response.data : [];
    JKS.cache.set("categories", items);

    if (!items.length) { list.appendChild(el("li", {}, [W.empty("Belum ada kategori. Tekan \u201C+ Kategori baru\u201D.")])); return; }

    items.forEach(function (c) {
      const active = String(c.status).toLowerCase() === "active";
      list.appendChild(el("li", { class: "cat-row" + (active ? "" : " is-inactive") }, [
        el("span", { class: "cat-dot", style: c.color ? "background:" + c.color : null, text: c.icon || "" }),
        el("div", { class: "cat-main" }, [
          el("div", { class: "cat-name", text: c.name }),
          c.description ? el("div", { class: "muted small", text: c.description }) : null
        ]),
        el("div", { class: "cat-actions" }, [
          W.statusBadge(c.status),
          el("button", { class: "btn btn-sm", type: "button", text: "Ubah", on: { click: function () { openForm(c); } } }),
          el("button", { class: "btn btn-sm btn-ghost", type: "button", text: active ? "Nonaktifkan" : "Aktifkan", on: { click: function () { toggle(c); } } })
        ])
      ]));
    });
  }

  main.textContent = "";
  main.appendChild(el("div", { class: "page-head" }, [
    el("h1", { text: "Kategori" }),
    el("button", { class: "btn btn-primary", type: "button", text: "+ Kategori baru", on: { click: function () { openForm(null); } } })
  ]));
  main.appendChild(el("section", { class: "card" }, [list]));

  load();
})();
