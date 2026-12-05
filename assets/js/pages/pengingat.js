/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN PENGINGAT
 * FILE         : assets/js/pages/pengingat.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Daftar pengingat dengan tab (aktif, terlambat, selesai, dibatalkan),
 * tambah, ubah, selesai, buka lagi, batalkan, dan angka di menu.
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
 * - halaman pengingat
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const el = JKS.ui.el;
  const W = JKS.widgets;
  const main = document.getElementById("jks-main");

  const TABS = [
    { key: "active", label: "Aktif", filters: { status: "active" } },
    { key: "overdue", label: "Terlambat", filters: { overdue: true } },
    { key: "completed", label: "Selesai", filters: { status: "completed" } },
    { key: "cancelled", label: "Dibatalkan", filters: { status: "cancelled" } }
  ];

  let tab = "active";
  const list = el("ul", { class: "list rem-list" });
  const tabBar = el("div", { class: "tabs", role: "tablist" });
  const summary = el("div", { class: "summary-row" });

  async function act(action, reminder) {
    const response = await JKS.api.call(action, { reminder_id: reminder.reminder_id });
    if (!response.ok) { JKS.ui.toast(JKS.ui.errorText(response), "danger"); return; }
    load();
  }

  function openForm(reminder) {
    const form = W.reminderForm({ reminder: reminder, onSaved: function () {
      const backdrop = document.querySelector(".modal-backdrop");
      if (backdrop) { backdrop.remove(); }
      if (!reminder) { tab = "active"; renderTabs(); }
      load();
    } });
    JKS.ui.showModal({ title: reminder ? "Ubah pengingat" : "Pengingat baru", body: form.node });
  }

  function renderTabs() {
    tabBar.textContent = "";
    TABS.forEach(function (t) {
      tabBar.appendChild(el("button", {
        class: "tab" + (t.key === tab ? " is-active" : ""), type: "button", role: "tab",
        "aria-selected": t.key === tab ? "true" : "false", text: t.label,
        on: { click: function () { tab = t.key; renderTabs(); load(); } }
      }));
    });
  }

  async function loadSummary() {
    const response = await JKS.api.call("reminders.summary", {});
    if (!response.ok) { return; }
    const s = response.data || {};
    summary.textContent = "";
    [["Aktif", s.active], ["Terlambat", s.overdue], ["Selesai", s.completed]].forEach(function (pair) {
      summary.appendChild(el("div", { class: "summary-chip" }, [el("b", { text: String(pair[1] || 0) }), el("span", { text: pair[0] })]));
    });
    JKS.nav.setReminderBadge(Number(s.overdue) || 0);
  }

  async function load() {
    list.textContent = "";
    list.appendChild(el("li", { class: "muted small", text: "Memuat\u2026" }));
    loadSummary();

    const current = TABS.filter(function (t) { return t.key === tab; })[0];
    const response = await JKS.api.call("reminders.list", { filters: Object.assign({ limit: 200 }, current.filters) });
    list.textContent = "";

    if (!response.ok) { list.appendChild(el("li", {}, [W.errorBox(response, load)])); return; }

    const items = Array.isArray(response.data) ? response.data : [];
    if (!items.length) { list.appendChild(el("li", {}, [W.empty("Tidak ada pengingat di tab ini.")])); return; }

    items.forEach(function (item) { list.appendChild(W.reminderRow(item, { act: act, edit: openForm })); });
  }

  main.textContent = "";
  main.appendChild(el("div", { class: "page-head" }, [
    el("h1", { text: "Pengingat" }),
    el("button", { class: "btn btn-primary", type: "button", text: "+ Pengingat baru", on: { click: function () { openForm(null); } } })
  ]));
  main.appendChild(summary);
  main.appendChild(tabBar);
  main.appendChild(el("section", { class: "card" }, [list]));

  renderTabs();
  load();
})();
