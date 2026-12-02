/* v2.2.0 Mail List Handover: Section / RTN / Office destinations and a Mail List Creation page per
   destination. Default ML / bag entries carry only From, To (and Bag Type) to new sets; counts,
   bag numbers and notes start blank. Save replaces the saved values (server op handoverSave), so a
   repeated Save or an edited count can never be added twice. */
"use strict";
let handoverDest = null;
const handoverDrafts = new Map(); // "dest|kind|id" -> {values, base}
const HANDOVER_GROUPS = [["section", "Section"], ["rtn", "RTN"], ["office", "Office"]];
const handoverKey = (f, t) => String(f ?? "").trim().toUpperCase() + "|" + String(t ?? "").trim().toUpperCase();
function handoverDirty(dest) {
  return [...handoverDrafts.keys()].some((k) => !dest || k.startsWith(dest + "|"));
}
function destGroup(key) {
  const g = S.extras?.destinationGroups?.[key];
  if (g) return g;
  const n = String(S.destinations[key] || "");
  if (/\bRTN\b/i.test(n)) return "rtn";
  if (/\b(ICH|NSH|HO|SO|PO|BO|PH|SPC|BPC|NDC|OFFICE)\b/i.test(n)) return "office";
  return "section";
}
function handoverMLDefaults(scope) {
  const ex = S.extras || {},
    list = (ex.defaultMLs || []).filter((d) => d.scope === scope).map((d) => ({ ...d }));
  const seen = new Set(list.map((d) => handoverKey(d.from_office, d.to_office)));
  // Regular ML templates saved by v2.0.16-2.1.0 appear as default ML entries.
  for (const t of ex.templates || [])
    if (t.scope === scope && !seen.has(handoverKey(t.from_office, t.to_office))) {
      seen.add(handoverKey(t.from_office, t.to_office));
      list.push({ id: "tpl-" + t.id, template: t.id, scope, from_office: t.from_office, to_office: t.to_office });
    }
  return list;
}
function handoverBagDefaults(scope) {
  return (S.extras?.defaultBags || []).filter((d) => d.scope === scope && S.offices.some((o) => o.id === d.office));
}
const handoverBagMatch = (scope, d) => (b) => b.scope === scope && b.office === d.office && b.type === d.type && b.closed === d.closed;
function handoverSavedML(scope, d) {
  const rows = S.mls.filter((m) => m.scope === scope && handoverKey(m.from_office, m.to_office) === handoverKey(d.from_office, d.to_office));
  if (!rows.length) return { mls: "", bags: "", note: "" };
  const note = (S.extras?.mlNotes || []).find((n) => rows.some((r) => r.id === n.id))?.note || "";
  return { mls: String(sum(rows, "mls")), bags: String(sum(rows, "bags")), note };
}
function handoverSavedBag(scope, d) {
  const rows = S.bags.filter(handoverBagMatch(scope, d));
  const note = (S.extras?.bagNotes || []).find((n) => n.scope === scope && n.office === d.office && n.type === d.type && n.closed === d.closed)?.note || "";
  return {
    numbers: rows.filter((b) => b.number).map((b) => b.number.toUpperCase()).join("\n"),
    total: rows.length ? String(sum(rows)) : "",
    note,
  };
}
const handoverSplit = (text) => String(text || "").toUpperCase().split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
function handoverValues(kind, scope, d) {
  const draft = handoverDrafts.get(scope + "|" + kind + "|" + d.id);
  return draft ? draft.values : kind === "ml" ? handoverSavedML(scope, d) : handoverSavedBag(scope, d);
}
function handoverOtherMLs(scope) {
  const keys = new Set(handoverMLDefaults(scope).map((d) => handoverKey(d.from_office, d.to_office)));
  return S.mls.filter((m) => m.scope === scope && !keys.has(handoverKey(m.from_office, m.to_office)));
}
function handoverOtherBags(scope) {
  const defaults = handoverBagDefaults(scope);
  return S.bags.filter((b) => b.scope === scope && !defaults.some((d) => handoverBagMatch(scope, d)(b)));
}
function handoverDefaultClash(from, to) {
  if (page !== "handover" || !handoverDest) return;
  const d = handoverMLDefaults(handoverDest).find((d) => handoverKey(d.from_office, d.to_office) === handoverKey(from, to));
  if (d) throw Error("A default ML entry already exists for " + d.from_office + " → " + d.to_office + ". Enter its counts in Default ML Entries.");
}
const handoverInt = (v) => (String(v ?? "").trim() === "" ? null : Number(v));
function handoverTotals(scope) {
  let mls = 0, mlBags = 0, loose = 0;
  for (const d of handoverMLDefaults(scope)) {
    const v = handoverValues("ml", scope, d);
    mls += Number(v.mls) || 0;
    mlBags += Number(v.bags) || 0;
  }
  for (const m of handoverOtherMLs(scope)) { mls += m.mls; mlBags += m.bags; }
  for (const d of handoverBagDefaults(scope)) {
    const v = handoverValues("bag", scope, d), t = handoverInt(v.total);
    loose += t === null || !Number.isFinite(t) ? handoverSplit(v.numbers).length : t;
  }
  loose += sum(handoverOtherBags(scope));
  return { mls, mlBags, loose, total: mlBags + loose };
}

function renderHandover() {
  if (handoverDest && !S.destinations[handoverDest]) handoverDest = null;
  if (!handoverDest) return renderHandoverHub();
  scope = handoverDest;
  renderHandoverDestination();
}
function renderHandoverHub() {
  const groups = Object.fromEntries(HANDOVER_GROUPS.map(([g]) => [g, []]));
  for (const [k, name] of Object.entries(S.destinations)) groups[destGroup(k)].push([k, name]);
  $("#view").innerHTML =
    (S.locked ? '<p class="lockedbanner">Set is locked. Reopen it in Saved sets to make changes.</p>' : "") +
    `<p class="hint handover-intro">Choose a destination to open its Mail List Creation page. Default entries carry to new sets; counts, bag numbers and notes start blank.</p><div class="handover-groups">${HANDOVER_GROUPS.map(
      ([g, label]) =>
        `<section class="panel handover-group" data-group="${g}"><div class="panel-top"><h2>${label}</h2><button data-add-dest="${g}" ${S.locked ? "disabled" : ""}>+ Add</button></div><div class="dest-buttons">${
          groups[g]
            .map(([k, name]) => {
              const bags = S.bags.filter((b) => b.scope === k), mls = S.mls.filter((m) => m.scope === k);
              return `<button class="dest-button" data-open-dest="${esc(k)}"><strong>${esc(name)}</strong><small>${sum(bags) + sum(mls, "bags")} bags · ${sum(mls, "mls")} MLs</small></button>`;
            })
            .join("") || `<p class="hint">No ${label} destinations yet. Use + Add.</p>`
        }</div></section>`,
    ).join("")}</div><div class="toolbar handover-manage"><button id="manageDest" ${S.locked ? "disabled" : ""}>Rename, move or delete destinations</button></div>`;
  $$("[data-open-dest]").forEach((b) => (b.onclick = () => { handoverDest = b.dataset.openDest; selected.clear(); filter = ""; recordPage = 0; renderHandover(); window.scrollTo(0, 0); }));
  $$("[data-add-dest]").forEach((b) => (b.onclick = () => handoverAddDestination(b.dataset.addDest)));
  $("#manageDest").onclick = () => manageDestinations();
}
function handoverGroupSelect(id, value) {
  return `<label>Group<select id="${id}">${HANDOVER_GROUPS.map(([g, l]) => `<option value="${g}" ${g === value ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
}
function handoverAddDestination(group) {
  modal(
    "Add destination",
    `<form id="handoverDestForm" class="form"><label>Destination name<input id="handoverDestName" maxlength="70" placeholder="e.g. MA Tirur RMS/2C" required></label>${handoverGroupSelect("handoverDestGroup", group)}<div class="actions"><button class="primary">+ Add destination</button></div></form>`,
  );
  $("#handoverDestForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const key = uid();
      await change("destination", { operation: "add", key, name: $("#handoverDestName").value.trim(), group: $("#handoverDestGroup").value });
      closeModal();
      renderHandover();
      notice("Destination added. Click its button to open the Mail List Creation page.");
    });
  };
}
// Edit Destination now also moves a destination between Section / RTN / Office.
editHandoverDestination = function (key) {
  const name = S.destinations[key];
  if (!name) return notice("Destination no longer exists.", true);
  modal(
    "Edit Destination",
    `<form id="destinationEditForm" class="form"><p>Rename this destination or change its group. Existing loose bags and ML entries remain linked to it.</p><label>Destination name<input id="destinationEditName" value="${esc(name)}" maxlength="70" required></label>${handoverGroupSelect("destinationEditGroup", destGroup(key))}<div class="actions"><button id="destinationCancel" type="button">Back to destinations</button><button class="primary">Save destination</button></div></form>`,
  );
  $("#destinationCancel").onclick = () => manageDestinations();
  $("#destinationEditForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      await change("destination", { operation: "edit", key, name: $("#destinationEditName").value.trim(), group: $("#destinationEditGroup").value });
      refreshDestinationsView();
      manageDestinations();
      notice("Destination saved. Regenerate its PDF if the name changed.");
    });
  };
};

function handoverDateLabel() {
  return new Date(S.date + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
function renderHandoverDestination() {
  const key = handoverDest, name = S.destinations[key], lock = S.locked ? "disabled" : "";
  const mlDefaults = handoverMLDefaults(key), bagDefaults = handoverBagDefaults(key), others = handoverOtherMLs(key);
  const types = new Map(S.types.map((t) => [t.id, t]));
  const mlRow = (d) => {
    const v = handoverValues("ml", key, d);
    return `<tr data-row="ml|${esc(d.id)}"><td>${esc(d.from_office)}</td><td>${esc(d.to_office)}</td><td><input data-f="mls" type="number" min="1" max="1000000" step="1" inputmode="numeric" value="${esc(v.mls)}" aria-label="No. of MLs" ${lock}></td><td><input data-f="bags" type="number" min="0" max="1000000" step="1" inputmode="numeric" value="${esc(v.bags)}" aria-label="No. of Bags in ML" ${lock}></td><td><input data-f="note" maxlength="120" value="${esc(v.note)}" aria-label="Notes" ${lock}></td><td class="order-cell">${handoverOrderTools("ml", d.id, lock)}${handoverIsAdmin() ? `<button class="small" data-remove-default="ml|${esc(d.id)}" title="Remove this default entry" ${lock}>Remove</button>` : ""}</td></tr>`;
  };
  const bagRow = (d) => {
    const v = handoverValues("bag", key, d);
    return `<tr data-row="bag|${esc(d.id)}"><td>${esc(d.closed)}</td><td>${esc(officeName(d.office))}</td><td>${esc(types.get(d.type)?.code || d.type)}</td><td><textarea data-f="numbers" rows="${Math.min(8, Math.max(2, handoverSplit(v.numbers).length + 1))}" spellcheck="false" autocapitalize="characters" placeholder="One bag number per line" aria-label="Bag Number" ${lock}>${esc(v.numbers)}</textarea><small class="hint" data-hint></small></td><td><input data-f="total" type="number" min="0" max="1000000" step="1" inputmode="numeric" value="${esc(v.total)}" placeholder="auto" aria-label="No. of Bags" ${lock}></td><td><input data-f="note" maxlength="120" value="${esc(v.note)}" aria-label="Notes" ${lock}></td><td class="order-cell">${handoverOrderTools("bag", d.id, lock)}${handoverIsAdmin() ? `<button class="small" data-remove-default="bag|${esc(d.id)}" title="Remove this default entry" ${lock}>Remove</button>` : ""}</td></tr>`;
  };
  $("#view").innerHTML =
    (S.locked ? '<p class="lockedbanner">Set is locked. Reopen it in Saved sets to make changes.</p>' : "") +
    `<section class="panel handover-head"><div class="panel-top"><div><button id="handoverBack" class="small">← Back to Section/RTN ML</button><h2>${esc(name)}</h2><p class="hint">${esc(HANDOVER_GROUPS.find(([g]) => g === destGroup(key))[1])} · Mail List Creation</p></div><div class="toolbar"><button id="handoverDate" ${lock} title="Set Date">Set Date: <strong>${esc(handoverDateLabel())}</strong></button>${handoverFormatToggle()}${timeToggle()}<button id="handoverSave" ${lock}>Save</button><button id="handoverPDF" class="primary">Generate PDF</button></div></div><div class="statrow handover-stats">${[
      ["mls", "No. of MLs"], ["mlBags", "Bags in MLs"], ["loose", "Loose bags"], ["total", "Total bags"],
    ].map(([k, l]) => `<div class="stat"><strong data-stat="${k}">0</strong><span>${l}</span></div>`).join("")}</div><p id="handoverState" class="hint" role="status"></p></section>
<section class="panel"><div class="panel-top"><h2>Default ML Entries</h2>${handoverIsAdmin() ? `<button id="addDefaultML" ${lock}>+ Add Default ML Entry</button>` : '<span class="hint">Default entries: admin only</span>'}</div><div class="tablewrap"><table class="handover-table"><thead><tr><th>From</th><th>To</th><th>No. of MLs</th><th>No. of Bags in ML</th><th>Notes</th><th></th></tr></thead><tbody>${mlDefaults.map(mlRow).join("") || '<tr><td colspan="6" class="empty">No default ML entries. Add one; it will appear in every new set.</td></tr>'}</tbody></table></div></section>
<section class="panel"><div class="panel-top"><h2>Default Bag Entries</h2>${handoverIsAdmin() ? `<button id="addDefaultBag" ${lock}>+ Add Default Bag Entry</button>` : '<span class="hint">Default entries: admin only</span>'}</div><p class="hint">Bag Number: one per line (uppercase, 3 letters + 10 digits). No. of Bags is the total for the row; leave it blank to count the numbers. Bags without numbers = No. of Bags − numbers entered.</p><div class="tablewrap"><table class="handover-table"><thead><tr><th>From</th><th>To</th><th>Bag Type</th><th>Bag Number</th><th>No. of Bags</th><th>Notes</th><th></th></tr></thead><tbody>${bagDefaults.map(bagRow).join("") || '<tr><td colspan="7" class="empty">No default bag entries. Add one; it will appear in every new set.</td></tr>'}</tbody></table></div></section>
<section class="panel"><div class="panel-top"><h2>Other ML entries</h2><button id="addML" class="primary" ${lock}>+ Add ML</button></div><p class="hint">MLs that are not defaults. Enter the total bags in these MLs; do not also enter the same bags as loose bags.</p><div class="tablewrap"><table><thead><tr><th>From office</th><th>To office</th><th>MLs</th><th>Total bags in MLs</th><th>Note</th><th></th></tr></thead><tbody>${others.map((m) => `<tr><td>${esc(m.from_office)}</td><td>${esc(m.to_office)}</td><td>${m.mls}</td><td>${m.bags}</td><td>${esc((S.extras?.mlNotes || []).find((n) => n.id === m.id)?.note || "")}</td><td><button class="small" data-ml="${m.id}" ${lock}>Edit</button><button class="small" data-ml-note="${m.id}" ${lock}>Note</button><button class="small" data-remove-ml="${m.id}" ${lock}>Remove</button></td></tr>`).join("") || '<tr><td colspan="6" class="empty">No other ML entries.</td></tr>'}</tbody></table></div></section>
<section class="handover-loose"><h2 class="handover-subhead">Other loose bags — Scan Bags / Upload List / Quantity Table</h2>${entryPanel()}</section>`;
  $("#handoverBack").onclick = () => {
    if (handoverDirty(key) && !confirm("Unsaved changes on this page will be kept until you return. Go back to Section/RTN ML?")) return;
    handoverDest = null;
    renderHandover();
  };
  $("#handoverDate").onclick = handoverDateModal;
  $("#handoverSave").onclick = () => run(() => handoverSave());
  $("#handoverPDF").onclick = () => run(async () => {
    if (handoverDirty(key)) await handoverSave();
    const t = handoverTotals(key);
    if (!t.total && !t.mls) throw Error("Enter bags or MLs for this destination before generating the PDF.");
    await generatePDF(key);
  });
  if ($("#addDefaultML")) $("#addDefaultML").onclick = handoverDefaultMLModal;
  if ($("#addDefaultBag")) $("#addDefaultBag").onclick = handoverDefaultBagModal;
  $("#addML").onclick = () => mlModal();
  $$("[data-ml]").forEach((b) => (b.onclick = () => mlModal(b.dataset.ml)));
  $$("[data-ml-note]").forEach((b) => (b.onclick = () => handoverNoteModal(b.dataset.mlNote)));
  $$("[data-remove-ml]").forEach((b) => (b.onclick = () => run(async () => {
    if (confirm("Remove this ML entry?")) { await change("ml", { record: b.dataset.removeMl, remove: true }); renderHandover(); }
  })));
  $$("[data-remove-default]").forEach((b) => (b.onclick = () => run(() => handoverRemoveDefault(b.dataset.removeDefault))));
  bindHandoverOrder();
  $("#handoverFormat").onchange = (e) => { try { localStorage.setItem("handover-pdf-format", e.target.checked ? "columns" : "existing"); } catch {} notice("Mail List PDF: " + (e.target.checked ? "New format (DUE / UNUSUAL MAILS columns)." : "Existing format.")); };
  $$("#view tr[data-row]").forEach((tr) => {
    tr.querySelectorAll("[data-f]").forEach((el) => (el.oninput = () => handoverEdited(tr, el)));
  });
  bindEntry();
  bindTimeToggle();
  handoverRefresh();
  loadFromUsage(key);
}
function handoverRowValues(tr) {
  return Object.fromEntries([...tr.querySelectorAll("[data-f]")].map((el) => [el.dataset.f, el.value]));
}
function handoverSame(kind, a, b) {
  if (kind === "ml") return String(a.mls).trim() === String(b.mls).trim() && String(a.bags).trim() === String(b.bags).trim() && a.note.trim() === b.note.trim();
  return handoverSplit(a.numbers).join("\n") === handoverSplit(b.numbers).join("\n") && String(a.total).trim() === String(b.total).trim() && a.note.trim() === b.note.trim();
}
function handoverFind(kind, id) {
  return (kind === "ml" ? handoverMLDefaults(handoverDest) : handoverBagDefaults(handoverDest)).find((d) => d.id === id);
}
function handoverEdited(tr, el) {
  const [kind, id] = tr.dataset.row.split("|"), d = handoverFind(kind, id);
  if (!d) return;
  if (el.dataset.f === "numbers") {
    const start = el.selectionStart, end = el.selectionEnd;
    el.value = el.value.replace(/[a-z]/g, (c) => c.toUpperCase());
    el.setSelectionRange(start, end);
  }
  const k = handoverDest + "|" + kind + "|" + id, saved = kind === "ml" ? handoverSavedML(handoverDest, d) : handoverSavedBag(handoverDest, d);
  const values = handoverRowValues(tr);
  if (handoverSame(kind, values, saved)) handoverDrafts.delete(k);
  else handoverDrafts.set(k, { values, base: handoverDrafts.get(k)?.base || saved });
  tr.classList.toggle("unsaved", handoverDrafts.has(k));
  handoverRefresh();
}
// Keeps the page in step with saved data (e.g. a bag scanned below) without discarding typing.
function handoverRefresh() {
  if (page !== "handover" || !handoverDest || !$("#view .handover-stats")) return;
  const key = handoverDest;
  $$("#view tr[data-row]").forEach((tr) => {
    const [kind, id] = tr.dataset.row.split("|"), d = handoverFind(kind, id);
    if (!d) return;
    const k = key + "|" + kind + "|" + id, draft = handoverDrafts.get(k);
    const saved = kind === "ml" ? handoverSavedML(key, d) : handoverSavedBag(key, d);
    if (!draft) {
      for (const el of tr.querySelectorAll("[data-f]")) if (document.activeElement !== el && el.value !== saved[el.dataset.f]) el.value = saved[el.dataset.f];
    } else if (kind === "bag" && !handoverSame("bag", draft.base, saved)) {
      // New bags saved elsewhere for this row: add them to the draft instead of losing them on Save.
      const have = new Set(handoverSplit(draft.values.numbers)), before = new Set(handoverSplit(draft.base.numbers));
      const added = handoverSplit(saved.numbers).filter((n) => !before.has(n) && !have.has(n));
      const area = tr.querySelector('[data-f="numbers"]'), total = tr.querySelector('[data-f="total"]');
      if (added.length) area.value = [...handoverSplit(area.value), ...added].join("\n");
      const grew = (Number(saved.total) || 0) - (Number(draft.base.total) || 0);
      if (total.value.trim() !== "" && grew > 0) total.value = String(Number(total.value) + grew);
      draft.base = saved;
      draft.values = handoverRowValues(tr);
    }
    tr.classList.toggle("unsaved", handoverDrafts.has(k));
    if (kind === "bag") {
      const v = handoverRowValues(tr), n = handoverSplit(v.numbers).length, t = handoverInt(v.total);
      const hint = tr.querySelector("[data-hint]");
      hint.textContent = t === null ? (n ? n + " numbered" : "") : t >= n ? n + " numbered + " + (t - n) + " without number" : "No. of Bags is less than the numbers entered";
      hint.classList.toggle("error", t !== null && t < n);
    }
  });
  const t = handoverTotals(key);
  for (const [k, v] of Object.entries(t)) { const el = $(`#view [data-stat="${k}"]`); if (el) el.textContent = v; }
  const dirty = handoverDirty(key);
  $("#handoverState").textContent = dirty ? "Unsaved changes — press Save (Generate PDF also saves first)." : "All entries saved on this computer.";
  $("#handoverState").classList.toggle("warning", dirty);
}
updateHandoverStats = handoverRefresh;

function handoverCollect() {
  const key = handoverDest, mls = [], bags = [], seen = new Map();
  // Numbers already saved elsewhere in this set (other destinations, MMS, other rows).
  for (const [k, draft] of handoverDrafts) {
    if (!k.startsWith(key + "|")) continue;
    const [, kind, id] = k.split("|"), d = handoverFind(kind, id);
    if (!d) { handoverDrafts.delete(k); continue; }
    const v = draft.values;
    if (kind === "ml") {
      const label = d.from_office + " → " + d.to_office;
      const m = handoverInt(v.mls), b = handoverInt(v.bags), note = v.note.trim();
      if (m === null && b === null && !note) { mls.push({ from_office: d.from_office, to_office: d.to_office, mls: null, bags: null, note: "" }); continue; }
      if (m === null) throw Error("Enter No. of MLs for " + label + ".");
      if (!Number.isSafeInteger(m) || m < 1 || m > 1000000) throw Error("No. of MLs for " + label + " must be a whole number from 1.");
      if (b !== null && (!Number.isSafeInteger(b) || b < 0 || b > 1000000)) throw Error("No. of Bags in ML for " + label + " must be a whole number.");
      if (/[^\x20-\x7e]/.test(note)) throw Error("Notes must use English letters, digits or punctuation.");
      mls.push({ from_office: d.from_office, to_office: d.to_office, mls: m, bags: b ?? 0, note });
    } else {
      const label = d.closed + " → " + officeName(d.office), saved = new Set(handoverSplit(handoverSavedBag(key, d).numbers));
      const numbers = [];
      for (const raw of handoverSplit(v.numbers)) {
        let n = raw;
        if (!saved.has(raw)) {
          try { n = BagRules.scanNumber(raw); } catch (e) { throw Error(label + ": " + raw + " — " + e.message); }
        }
        if (numbers.includes(n)) throw Error(label + ": bag " + n + " is entered twice.");
        if (seen.has(n)) throw Error("Bag " + n + " is entered in two rows (" + seen.get(n) + " and " + label + ").");
        seen.set(n, label);
        numbers.push(n);
      }
      const t = handoverInt(v.total), note = v.note.trim();
      if (t !== null && (!Number.isSafeInteger(t) || t < 0 || t > 1000000)) throw Error("No. of Bags for " + label + " must be a whole number.");
      if (t !== null && t < numbers.length) throw Error(label + ": No. of Bags (" + t + ") is less than the " + numbers.length + " bag numbers entered.");
      if (note && !(t ?? numbers.length)) throw Error(label + ": enter bags before adding a note.");
      if (/[^\x20-\x7e]/.test(note)) throw Error("Notes must use English letters, digits or punctuation.");
      bags.push({ closed: d.closed, office: d.office, type: d.type, numbers, total: t, note });
    }
  }
  return { mls, bags };
}
async function handoverSave() {
  const key = handoverDest;
  if (!key) return;
  if (S.locked) throw Error("This set is locked. Reopen it before editing.");
  const payload = handoverCollect();
  if (!payload.mls.length && !payload.bags.length) { notice("No unsaved changes. Saved values are already current."); return; }
  await change("handoverSave", { scope: key, ...payload });
  for (const k of [...handoverDrafts.keys()]) if (k.startsWith(key + "|")) handoverDrafts.delete(k);
  renderHandover();
  notice("Saved. Entered counts replace earlier values for these entries; nothing was added twice.");
}
function handoverDateModal() {
  modal(
    "Set Date",
    `<form id="handoverDateForm" class="form"><label>Set date (duty began)<input id="handoverDateInput" type="date" value="${esc(S.date)}" required></label><p class="hint">Changes the date of the whole set "${esc(S.name)}". Existing PDFs remain in history.</p><div class="actions"><button class="primary">Save date</button></div></form>`,
  );
  $("#handoverDateForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      await change("setup", { date: $("#handoverDateInput").value, name: S.name, dispatch: S.dispatch });
      closeModal();
      const b = $("#handoverDate strong");
      if (b) b.textContent = handoverDateLabel();
      notice("Set date saved. Unsaved entries on this page were kept.");
    });
  };
}
function handoverDefaultMLModal() {
  modal(
    "Add Default ML Entry",
    `<form id="defaultMLForm" class="form">${fromList()}<datalist id="mlOffices">${[...ICH_FROM_OFFICES, ...S.offices.map((o) => o.name)].map((n) => '<option value="' + esc(n) + '"></option>').join("")}</datalist><label>From<input id="defaultMLFrom" list="fromList" value="${esc(S.dispatch)}" maxlength="70" required></label><label>To<input id="defaultMLTo" list="mlOffices" maxlength="70" required></label><p class="hint">Only From and To are kept for the next sets. Counts and notes are entered each set.</p><div class="actions"><button class="primary">Add Default ML Entry</button></div></form>`,
  );
  $("#defaultMLForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      await change("handoverDefault", { operation: "add", kind: "ml", scope: handoverDest, from_office: $("#defaultMLFrom").value.trim(), to_office: $("#defaultMLTo").value.trim() });
      closeModal();
      renderHandover();
      notice("Default ML entry added. Enter today's counts in its row, then Save.");
    });
  };
}
function handoverDefaultBagModal() {
  modal(
    "Add Default Bag Entry",
    `<form id="defaultBagForm" class="form">${fromList()}${officeList()}<label>From<input id="defaultBagFrom" list="fromList" value="${esc(S.types[0]?.closed || S.dispatch)}" maxlength="70" required></label><label>To (office)<input id="defaultBagTo" list="officeList" placeholder="Select an office" required></label><label>Bag Type<select id="defaultBagType">${options(S.types, S.types[0]?.id, "code")}</select></label><p class="hint">Only From, To and Bag Type are kept for the next sets. Bag numbers, counts and notes are entered each set.</p><div class="actions"><button class="primary">Add Default Bag Entry</button></div></form>`,
  );
  $("#defaultBagType").onchange = () => {
    const t = S.types.find((t) => t.id === $("#defaultBagType").value);
    if (t?.closed) $("#defaultBagFrom").value = t.closed;
  };
  $("#defaultBagForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const office = resolveOffice($("#defaultBagTo").value);
      if (!office) throw Error("Choose the To office from the list. New offices can be added in Settings.");
      await change("handoverDefault", { operation: "add", kind: "bag", scope: handoverDest, closed: $("#defaultBagFrom").value.trim(), office, type: $("#defaultBagType").value });
      closeModal();
      renderHandover();
      notice("Default bag entry added. Enter bag numbers or No. of Bags in its row, then Save.");
    });
  };
}
async function handoverRemoveDefault(ref) {
  const [kind, id] = ref.split("|"), d = handoverFind(kind, id);
  if (!d) return;
  if (!confirm("Remove this default entry? It will not appear in new sets. Counts already saved in this set stay as other entries.")) return;
  if (d.template) {
    const ex = extras();
    ex.templates = (ex.templates || []).filter((t) => t.id !== d.template);
    await saveExtras(ex);
  } else await change("handoverDefault", { operation: "remove", kind, scope: handoverDest, default: id });
  handoverDrafts.delete(handoverDest + "|" + kind + "|" + id);
  renderHandover();
  notice("Default entry removed.");
}
function handoverNoteModal(id) {
  modal(
    "ML note",
    `<form id="handoverNoteForm" class="form"><label>Note (English, up to 120 characters)<input id="handoverNote" maxlength="120" value="${esc((S.extras?.mlNotes || []).find((n) => n.id === id)?.note || "")}"></label><div class="actions"><button class="primary">Save note</button></div></form>`,
  );
  $("#handoverNoteForm").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const ex = extras(), note = $("#handoverNote").value.trim();
      ex.mlNotes = (ex.mlNotes || []).filter((n) => n.id !== id);
      if (note) ex.mlNotes.push({ id, note });
      await saveExtras(ex);
      closeModal();
      renderHandover();
    });
  };
}
document.addEventListener("keydown", (e) => {
  if (page === "handover" && handoverDest && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && $("#overlay").hidden) {
    e.preventDefault();
    run(() => handoverSave());
  }
});

// v2.3.1: Default ML / Bag entries are added or removed by an admin only (also enforced by the server).
function handoverIsAdmin() {
  return typeof isAdmin !== "function" || isAdmin();
}
// v2.3.1: on every Section/RTN ML page, From office suggestions list the most used From offices of that
// destination first (all saved Sets, by number of entries), then the remaining names.
const handoverUsage = new Map();
async function loadFromUsage(dest) {
  try {
    handoverUsage.set(dest, (await api("from-usage", { scope: dest })).map((x) => x.name));
  } catch {}
  if (page === "handover" && handoverDest === dest) fromList();
}
function handoverFromNames(preferred = "") {
  const used = handoverUsage.get(handoverDest) || [], seen = new Set(used.map((n) => n.toUpperCase()));
  return [...used, ...fromNames(preferred).filter((n) => !seen.has(n.toUpperCase()))];
}
const handoverBaseFromList = fromList;
fromList = function (preferred = "") {
  if (page !== "handover" || !handoverDest) return handoverBaseFromList(preferred);
  const list = $("#fromList");
  if (list) list.innerHTML = handoverFromNames(preferred).map((n) => '<option value="' + esc(n) + '"></option>').join("");
  return "";
};

// v2.4.0: admins can change the order of Default ML / Bag Entries (▲ ▼ or drag the ⠿ handle).
// The order is kept for new Sets and is followed in the Mail List PDF. Unsaved counts are kept.
function handoverOrderTools(kind, id, lock) {
  if (!handoverIsAdmin()) return "";
  const ref = kind + "|" + esc(id);
  return `<span class="order-tools"><span class="drag-handle" data-drag="${ref}" title="Drag to change the order" aria-hidden="true">⠿</span><button class="small" data-move="${ref}|-1" title="Move up" aria-label="Move up" ${lock}>▲</button><button class="small" data-move="${ref}|1" title="Move down" aria-label="Move down" ${lock}>▼</button></span>`;
}
function handoverRowIds(kind) {
  return $$(`#view tr[data-row^="${kind}|"]`).map((tr) => tr.dataset.row.split("|")[1]);
}
async function handoverReorder(kind, ids) {
  if (S.locked) throw Error("This set is locked. Reopen it before editing.");
  const r = await change("handoverDefault", { operation: "order", kind, scope: handoverDest, ids });
  for (const [oldId, newId] of Object.entries(r.mapping || {})) {
    const k = handoverDest + "|" + kind + "|" + oldId, d = handoverDrafts.get(k);
    if (d) { handoverDrafts.delete(k); handoverDrafts.set(handoverDest + "|" + kind + "|" + newId, d); }
  }
  renderHandover();
  notice("Order saved. New Sets and the Mail List PDF use this order.");
}
function clearDropMarks(tr) {
  tr.classList.toggle("drop-before", false);
  tr.classList.toggle("drop-after", false);
}
function bindHandoverOrder() {
  $$("[data-move]").forEach((b) => (b.onclick = () => run(async () => {
    const [kind, id, step] = b.dataset.move.split("|"), ids = handoverRowIds(kind), i = ids.indexOf(id), j = i + Number(step);
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await handoverReorder(kind, ids);
  })));
  let dragging = null;
  $$("[data-drag]").forEach((h) => {
    const tr = h.closest("tr");
    h.onmousedown = () => { if (!S.locked) tr.draggable = true; };
    tr.ondragstart = (e) => { dragging = tr.dataset.row; tr.classList.toggle("dragging", true); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragging); };
    tr.ondragend = () => { tr.draggable = false; tr.classList.toggle("dragging", false); $$("#view tr[data-row]").forEach(clearDropMarks); dragging = null; };
  });
  $$("#view tr[data-row]").forEach((tr) => {
    const kind = tr.dataset.row.split("|")[0];
    tr.ondragover = (e) => {
      if (!dragging || dragging.split("|")[0] !== kind || dragging === tr.dataset.row) return;
      e.preventDefault();
      const r = tr.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
      tr.classList.toggle("drop-after", after);
      tr.classList.toggle("drop-before", !after);
    };
    tr.ondragleave = () => clearDropMarks(tr);
    tr.ondrop = (e) => {
      e.preventDefault();
      if (!dragging || dragging.split("|")[0] !== kind) return;
      const from = dragging.split("|")[1], to = tr.dataset.row.split("|")[1], after = tr.classList.contains("drop-after");
      clearDropMarks(tr);
      const ids = handoverRowIds(kind).filter((x) => x !== from);
      ids.splice(ids.indexOf(to) + (after ? 1 : 0), 0, from);
      run(() => handoverReorder(kind, ids));
    };
  });
}

// v2.5.0: Existing format (current Mail List) or New format (MAIL_LIST.xlsx columns) for Generate PDF.
function handoverPdfFormat() {
  try { return localStorage.getItem("handover-pdf-format") === "columns" ? "columns" : "existing"; } catch { return "existing"; }
}
function handoverFormatToggle() {
  return `<label class="time-toggle" title="New format: DUE MAILS / UNUSUAL MAILS columns (Admin > New format columns)"><span>Existing format</span> <input type="checkbox" role="switch" id="handoverFormat" aria-label="New format" ${handoverPdfFormat() === "columns" ? "checked" : ""}> <span>New format</span></label>`;
}
