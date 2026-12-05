/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : HALAMAN 11 - STATUS SISTEM
 * FILE         : assets/js/pages/status.js
 * VERSION      : 0.1.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-11-24
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Kesehatan backend dan waktu respons terakhir. Sudah berfungsi pada rangka.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - api.js
 * - auth.js
 * - guard.js
 * - ui.js
 * - nav.js
 * Used By
 * - status (halamannya)
 ******************************************************************/

(function () {
  "use strict";

  if (!JKS.guard.protect()) { return; }

  JKS.nav.init();

  const main = document.getElementById("jks-main");

  const el = JKS.ui.el;

  function hostOf(url) {
    try { return new URL(url).host; } catch (error) { return url; }
  }

  const statusBadge = el("span", { class: "badge", id: "status-badge", text: "belum diuji" });
  const detail = el("p", { class: "muted", id: "status-detail", text: "Tekan Uji koneksi." });
  const callsBody = el("tbody", { id: "status-calls" });
  const testButton = el("button", { class: "btn btn-primary", type: "button", id: "status-test", text: "Uji koneksi" });

  function renderCalls() {
    callsBody.textContent = "";

    JKS.api.lastCalls.slice(0, 10).forEach(function (call) {
      callsBody.appendChild(el("tr", {}, [
        el("td", { text: call.action }),
        el("td", { text: call.ms + " ms" }),
        el("td", { text: call.serverMs === null ? "-" : call.serverMs + " ms" }),
        el("td", { text: call.ok ? "ok" : (call.code || "gagal") })
      ]));
    });
  }

  async function runTest() {
    JKS.ui.setBusy(testButton, true, "Menguji\u2026");

    const response = await JKS.api.health();

    JKS.ui.setBusy(testButton, false);
    statusBadge.className = "badge " + (response.ok ? "badge-success" : "badge-danger");
    statusBadge.textContent = response.ok ? "sehat" : "bermasalah";
    detail.textContent = response.ok
      ? "Backend menjawab dalam " + response.ms + " ms" + (response.serverMs === null ? "." : " (server " + response.serverMs + " ms).")
      : JKS.ui.errorText(response);
    renderCalls();
  }

  testButton.addEventListener("click", runTest);

  main.textContent = "";
  main.appendChild(el("h1", { text: "Status Sistem" }));

  main.appendChild(el("section", { class: "card stack" }, [
    el("div", { class: "row" }, [el("span", { text: "Backend:" }), statusBadge]),
    detail,
    el("div", { class: "row" }, [testButton])
  ]));

  main.appendChild(el("section", { class: "card" }, [
    el("div", { class: "card-title", text: "Panggilan terakhir" }),
    el("table", { class: "table" }, [
      el("thead", {}, [el("tr", {}, [el("th", { text: "Action" }), el("th", { text: "Total" }), el("th", { text: "Server" }), el("th", { text: "Hasil" })])]),
      callsBody
    ])
  ]));

  main.appendChild(el("section", { class: "card stack" }, [
    el("div", { class: "card-title", text: "Tentang" }),
    el("p", { text: JKS.config.APP_FULL_NAME + " \u2022 aplikasi versi " + JKS.config.APP_VERSION }),
    el("p", { class: "muted small", text: "Server: " + hostOf(JKS.config.apiUrl()) })
  ]));

  renderCalls();
})();
