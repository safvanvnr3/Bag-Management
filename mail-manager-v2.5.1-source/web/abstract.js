/* v2.3.0 Abstract page: MMS Receipt · Section/RTN Receipt · MMS Despatch · Handover ML Despatch,
   each with its own Print (Handover-style PDF). Receipts carry a side: "mms" (default, also for old
   receipts) or "section". */
"use strict";
const RECEIPT_SIDES = [["mms", "MMS Side"], ["section", "Section / RTN"]];
let abstractTab = "mmsDespatch", receiptSide = "mms";
const receiptSideOf = (r) => (r.side === "section" ? "section" : "mms");

function receiptModel(side) {
  const rows = (S.extras?.receipts || []).filter((r) => receiptSideOf(r) === side);
  const types = S.types.filter((t) => rows.some((r) => r.type === t.id)), froms = [...new Set(rows.map((r) => r.from))];
  return {
    columns: ["From office", ...types.map((t) => t.code), "Total"],
    rows: froms.map((o) => [o, ...types.map((t) => sum(rows.filter((r) => r.from === o && r.type === t.id))), sum(rows.filter((r) => r.from === o))]),
    total: ["TOTAL", ...types.map((t) => sum(rows.filter((r) => r.type === t.id))), sum(rows)],
  };
}
function mmsDespatchModel() {
  const all = S.bags.filter((b) => b.scope === "mms");
  const sources = [...new Set(all.map((b) => String(b.closed || "").trim()))].sort((a, b) => a.localeCompare(b));
  const active = window.abstractFromFilter && sources.includes(window.abstractFromFilter) ? window.abstractFromFilter : "";
  const bags = active ? all.filter((b) => String(b.closed || "").trim() === active) : all;
  const cols = S.types.filter((t) => bags.some((b) => b.type === t.id));
  const byRoute = (r) => bags.filter((b) => S.offices.find((o) => o.id === b.office)?.routeId === r);
  const count = (rows, t) => sum(rows.filter((b) => b.type === t.id));
  return {
    sources, active,
    columns: ["MMS", ...cols.map((t) => t.code), "Total bags"],
    rows: S.routes.map((r) => { const d = byRoute(r.id); return [r.name, ...cols.map((t) => count(d, t)), sum(d)]; }),
    total: ["GRAND TOTAL", ...cols.map((t) => count(bags, t)), sum(bags)],
  };
}
function handoverDespatchModel() {
  const dests = Object.entries(S.destinations).filter(([k]) => S.bags.some((b) => b.scope === k) || S.mls.some((m) => m.scope === k));
  const loose = S.bags.filter((b) => b.scope !== "mms");
  const cols = S.types.filter((t) => loose.some((b) => b.type === t.id));
  const groupLabel = (k) => (typeof destGroup === "function" ? { section: "Section", rtn: "RTN", office: "Office" }[destGroup(k)] : "");
  const line = (k) => {
    const b = loose.filter((x) => x.scope === k), m = S.mls.filter((x) => x.scope === k);
    return [...cols.map((t) => sum(b.filter((x) => x.type === t.id))), sum(b), sum(m, "mls"), sum(m, "bags"), sum(b) + sum(m, "bags")];
  };
  const rows = dests.map(([k, name]) => [name + (groupLabel(k) ? " (" + groupLabel(k) + ")" : ""), ...line(k)]);
  const totals = cols.map((_, i) => rows.reduce((n, r) => n + r[i + 1], 0));
  const tail = [0, 1, 2, 3].map((j) => rows.reduce((n, r) => n + r[cols.length + 1 + j], 0));
  return {
    columns: ["Destination", ...cols.map((t) => t.code), "Loose bags", "MLs", "Bags in MLs", "Total bags"],
    rows, total: ["GRAND TOTAL", ...totals, ...tail],
  };
}
function abstractTable(m) {
  return `<div class="tablewrap"><table class="abstract-table"><thead><tr>${m.columns.map((c) => "<th>" + esc(c) + "</th>").join("")}</tr></thead><tbody>${
    m.rows.map((r) => "<tr>" + r.map((v, i) => (i ? '<td class="numbers">' + v + "</td>" : "<td><strong>" + esc(v) + "</strong></td>")).join("") + "</tr>").join("") || `<tr><td colspan="${m.columns.length}" class="empty">No entries yet.</td></tr>`
  }<tr>${m.total.map((v, i) => "<th>" + esc(v) + "</th>").join("")}</tr></tbody></table></div>`;
}
const ABSTRACTS = {
  mmsReceipt: { label: "MMS Receipt", title: "Receipt Abstract - MMS Side", model: () => receiptModel("mms") },
  sectionReceipt: { label: "Section / RTN Receipt", title: "Receipt Abstract - Section / RTN", model: () => receiptModel("section") },
  mmsDespatch: { label: "MMS Despatch", title: "MMS Despatch Abstract", model: mmsDespatchModel },
  handoverDespatch: { label: "Handover ML Despatch", title: "Handover MLs Despatch Abstract", model: handoverDespatchModel },
};
async function printAbstract(key) {
  if (printing) throw Error("Wait for the current PDF to finish.");
  printing = true;
  try {
    const a = ABSTRACTS[key], m = a.model();
    const subtitle = key === "mmsDespatch" ? "MMS bags only" + (m.active ? " · From office: " + m.active : " · all From offices") : key === "handoverDespatch" ? "Loose bags by bag type, and MLs, for each RMS / ICH / Section destination" : "";
    const data = await AbstractPDF.build({ title: a.title, set: { date: S.date, name: S.name, dispatch: S.dispatch }, subtitle: subtitle.replace(/·/g, "-"), columns: m.columns, rows: m.rows, total: m.total, tail: key === "handoverDespatch" ? 4 : 1 });
    const name = safeName(a.title.replace(/ - /g, "_").replace(/[ /]+/g, "_") + "_" + S.date + "_" + S.name) + ".pdf";
    modal("Abstract PDF ready", `<p>${esc(name)}</p><div class="actions"><button id="abstractDownload">Download PDF</button><button id="abstractOpen" class="primary">Open PDF / Print</button></div>`);
    $("#abstractDownload").onclick = () => download(data, name, "application/pdf");
    $("#abstractOpen").onclick = () => {
      const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 300000);
    };
  } finally {
    printing = false;
  }
}
renderAbstract = function () {
  const a = ABSTRACTS[abstractTab], m = a.model();
  const filter = abstractTab === "mmsDespatch"
    ? `<label>From office <select id="abstractFrom"><option value="">All From offices</option>${m.sources.map((f) => `<option value="${esc(f)}" ${f === m.active ? "selected" : ""}>${esc(f || "(Unspecified)")}</option>`).join("")}</select></label>`
    : abstractTab.endsWith("Receipt") ? `<button data-go="receipt">Prepare Receipt Abstract →</button>` : "";
  $("#view").innerHTML = `<div class="abstract-tabs">${Object.entries(ABSTRACTS).map(([k, v]) => `<button data-abstract-tab="${k}" class="${k === abstractTab ? "active" : ""}">${v.label}</button>`).join("")}</div>
<div class="panel"><div class="panel-top"><div><h2>${esc(a.title)} — ${esc(S.date)} / ${esc(S.name)}</h2><div class="toolbar">${filter}</div></div><button id="printAbstract" class="primary">Print (PDF)</button></div>${abstractTable(m)}</div>`;
  $$("[data-abstract-tab]").forEach((b) => (b.onclick = () => { abstractTab = b.dataset.abstractTab; renderAbstract(); }));
  if ($("#abstractFrom")) $("#abstractFrom").onchange = (e) => { window.abstractFromFilter = e.target.value; renderAbstract(); };
  $("#printAbstract").onclick = () => run(() => printAbstract(abstractTab));
};

renderReceipt = function () {
  let editing = null;
  fromList();
  const lock = S.locked ? "disabled" : "";
  const list = (side) => (S.extras?.receipts || []).filter((r) => receiptSideOf(r) === side);
  $("#view").innerHTML = `${S.locked ? '<p class="lockedbanner">Set is locked. Reopen it in Saved sets to make changes.</p>' : ""}<section class="panel"><h2>Prepare Receipt Abstract</h2><form id="receiptForm" class="entry-grid"><label>Receipt side<select id="receiptSide" ${lock}>${RECEIPT_SIDES.map(([k, l]) => `<option value="${k}" ${k === receiptSide ? "selected" : ""}>${l}</option>`).join("")}</select></label><label>From<input id="receiptFrom" list="fromList" maxlength="70" required ${lock}></label><label>Bag type<select id="receiptType" ${lock}>${options(S.types, "", "code")}</select></label><label>Bags<input id="receiptQty" type="number" min="1" max="1000000" required ${lock}></label><button class="primary" ${lock}>Add receipt</button></form><p class="hint">Choose MMS Side or Section / RTN for every receipt. Each side has its own table and Print on the Abstract page.</p></section>
${RECEIPT_SIDES.map(([side, label]) => `<section class="panel"><div class="panel-top"><h2>${label} receipts</h2><button data-print-receipt="${side}">Print (PDF)</button></div>${abstractTable(receiptModel(side))}<h3>Entries</h3>${list(side).map((r) => `<p>${esc(r.from)} · ${esc(typeName(r.type))} · ${r.qty} <button class="small" data-edit-receipt="${r.id}" ${lock}>Edit</button> <button class="small" data-remove-receipt="${r.id}" ${lock}>Remove</button></p>`).join("") || '<p class="hint">No entries.</p>'}</section>`).join("")}`;
  $("#receiptSide").onchange = (e) => (receiptSide = e.target.value);
  $("#receiptForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const from = $("#receiptFrom").value.trim(), type = $("#receiptType").value, n = qty($("#receiptQty").value, 1), side = $("#receiptSide").value, ex = extras();
      ex.receipts = (ex.receipts || []).filter((r) => r.id !== editing);
      ex.receipts.push({ id: editing || uid(), from, type, qty: n, side });
      await saveExtras(ex);
      await rememberFromOffice(from);
      receiptSide = side;
      renderReceipt();
      $("#receiptFrom").value = from;
      $("#receiptType").value = type;
      $("#receiptQty").focus();
    });
  };
  $$("[data-edit-receipt]").forEach((b) => (b.onclick = () => {
    const r = S.extras.receipts.find((r) => r.id === b.dataset.editReceipt);
    editing = r.id;
    $("#receiptSide").value = receiptSideOf(r);
    $("#receiptFrom").value = r.from;
    $("#receiptType").value = r.type;
    $("#receiptQty").value = r.qty;
    $("#receiptForm button").textContent = "Save changes";
    $("#receiptQty").focus();
  }));
  $$("[data-remove-receipt]").forEach((b) => (b.onclick = () => run(async () => {
    const ex = extras();
    ex.receipts = ex.receipts.filter((r) => r.id !== b.dataset.removeReceipt);
    await saveExtras(ex);
    renderReceipt();
  })));
  $$("[data-print-receipt]").forEach((b) => (b.onclick = () => run(() => printAbstract(b.dataset.printReceipt === "mms" ? "mmsReceipt" : "sectionReceipt"))));
};
