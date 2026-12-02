/* v2.6.0 DR Preparation: Daily Report of Mail Agent (DR) and Error Reports (ER) for the current Set.
   Work is kept in memory until Save (Generate PDF / Print ER save first). English text only. */
let drSavedDr = "", drTab = "dr", drSet = null, drWork = null, erWork = null, drBase = "", erBase = "", drSug = { headings: [], paragraphs: [], cells: [] };
const DR_ASCII = [[/[   ]/g, " "], [/[‘’‛′]/g, "'"], [/[“”″]/g, '"'], [/[–—−]/g, "-"], [/…/g, "..."], [/[​-‍﻿]/g, ""], [/\r\n?/g, "\n"], [/\t/g, " "]];
const drAscii = (t) => DR_ASCII.reduce((s, [re, v]) => s.replace(re, v), String(t ?? ""));
const drDate = () => S.date.split("-").reverse().join("/");
const drSuggestOffice = () => { const m = /([0-9]+[A-Za-z]?)\s*$/.exec(S.name || ""); return m ? "MA TIRUR RMS/" + m[1].toUpperCase() : "MA TIRUR RMS"; };
const drNewId = () => (typeof uid === "function" ? uid() : crypto.randomUUID().replaceAll("-", ""));
function drLoad(force) {
  const savedDr = JSON.stringify(S.extras?.dr || null), savedEr = JSON.stringify(S.extras?.er || []);
  if (!force && drSet === S.id && drWork && (drDirty() || (drSavedDr === savedDr && erBase === savedEr))) return;
  drSavedDr = savedDr;
  drSet = S.id;
  drWork = clone(S.extras?.dr || { office: drSuggestOffice(), reports: [] });
  if (!drWork.office) drWork.office = drSuggestOffice();
  erWork = clone(S.extras?.er || []);
  drBase = JSON.stringify(S.extras?.dr || { office: drWork.office, reports: [] });
  erBase = JSON.stringify(S.extras?.er || []);
}
function drDirty() { return !!drWork && drSet === S?.id && (JSON.stringify(drWork) !== drBase || JSON.stringify(erWork) !== erBase); }
window.addEventListener("beforeunload", (e) => { if (drDirty()) { e.preventDefault(); e.returnValue = ""; } });

// ---- styled text <-> HTML ----
function runsToHtml(runs) {
  return (runs || []).map((r) => {
    let h = esc(r.text).replace(/\n/g, "<br>");
    if (r.u) h = "<u>" + h + "</u>"; if (r.i) h = "<i>" + h + "</i>"; if (r.b) h = "<b>" + h + "</b>";
    return h;
  }).join("");
}
function domToRuns(root) {
  const runs = [];
  const push = (text, st) => { text = drAscii(text); if (!text) return; const l = runs[runs.length - 1]; if (l && l.b === st.b && l.i === st.i && l.u === st.u) l.text += text; else runs.push({ text, b: st.b, i: st.i, u: st.u }); };
  const walk = (node, st) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { push(n.nodeValue, st); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName, cs = n.style || {};
      if (tag === "BR") { push("\n", st); continue; }
      const s2 = { b: st.b || tag === "B" || tag === "STRONG" || /^(bold|[6-9]00)$/.test(cs.fontWeight || ""), i: st.i || tag === "I" || tag === "EM" || cs.fontStyle === "italic", u: st.u || tag === "U" || /underline/.test(cs.textDecoration || cs.textDecorationLine || "") };
      if ((tag === "DIV" || tag === "P") && runs.length && !/\n$/.test(runs[runs.length - 1].text)) push("\n", st);
      walk(n, s2);
    }
  };
  walk(root, { b: false, i: false, u: false });
  const last = runs[runs.length - 1];
  if (last) { last.text = last.text.replace(/\n+$/, ""); if (!last.text) runs.pop(); }
  return runs;
}
const plainRuns = (runs) => (runs || []).map((r) => r.text).join("");

// ---- rendering ----
function drBlockHtml(kind, ri, bi, b, lock) {
  const ctl = `<span class="dr-block-ctl"><button data-bmove="-1" title="Move up" ${lock}>▲</button><button data-bmove="1" title="Move down" ${lock}>▼</button><button data-bdel title="Delete this block" ${lock}>✕</button></span>`;
  const at = `data-kind="${kind}" data-r="${ri}" data-b="${bi}"`;
  if (b.t === "p") {
    const al = b.align || "left";
    return `<div class="dr-block dr-para" ${at}><div class="dr-tools"><button data-cmd="bold" title="Bold" ${lock}><b>B</b></button><button data-cmd="italic" title="Italic" ${lock}><i>I</i></button><button data-cmd="underline" title="Underline" ${lock}><u>U</u></button><span class="dr-sep"></span>${["left", "center", "right"].map((a) => `<button data-align="${a}" class="${al === a ? "on" : ""}" title="Align ${a}" ${lock}>${{ left: "⟸", center: "≡", right: "⟹" }[a]}</button>`).join("")}<button data-list class="${b.list ? "on" : ""}" title="Bullet list" ${lock}>• List</button><select data-size title="Font size" ${lock}><option value="normal">Normal</option><option value="large" ${b.size === "large" ? "selected" : ""}>Large</option></select>${ctl}</div><div class="dr-edit size-${b.size || "normal"} ${b.list ? "list" : ""}" style="text-align:${al}" contenteditable="${lock ? "false" : "true"}" spellcheck="true" data-placeholder="Type the report text…">${runsToHtml(b.runs)}</div><div class="dr-suggest" hidden></div></div>`;
  }
  const n = b.rows[0].length;
  return `<div class="dr-block dr-table" ${at}><div class="dr-tools"><strong>Table</strong> <small>first row is the header</small><span class="dr-sep"></span><button data-addrow ${lock}>+ Row</button><button data-addcol ${lock}>+ Column</button>${ctl}</div><div class="dr-table-wrap"><table><thead><tr>${b.rows[0].map((_, c) => `<th class="dr-colctl"><button tabindex="-1" data-delcol="${c}" title="Delete column ${c + 1}" ${lock || n < 2 ? "disabled" : ""}>✕</button></th>`).join("")}<th></th></tr></thead><tbody>${b.rows.map((row, r) => `<tr class="${r ? "" : "dr-head"}">${row.map((c, ci) => `<td><input data-cell="${r},${ci}" value="${esc(c)}" list="drCellList" ${lock}></td>`).join("")}<td class="dr-rowctl"><button tabindex="-1" data-delrow="${r}" title="Delete row ${r + 1}" ${lock || b.rows.length < 2 ? "disabled" : ""}>✕</button></td></tr>`).join("")}</tbody></table></div></div>`;
}
function drBlocksHtml(kind, ri, rep, lock) {
  return `<div class="dr-blocks">${(rep.blocks || []).map((b, bi) => drBlockHtml(kind, ri, bi, b, lock)).join("")}</div><div class="dr-add"><button data-addpara ${lock}>+ Paragraph</button><button data-addtable ${lock}>+ Table</button></div>`;
}
function drReportHtml(rep, ri, lock) {
  const n = drWork.reports.length, er = rep.er && erWork.find((e) => e.id === rep.er);
  return `<section class="panel dr-report" data-kind="dr" data-r="${ri}"><div class="dr-report-top"><span class="dr-sl">${ri + 1}</span><label class="dr-heading">Heading<input data-heading value="${esc(rep.heading)}" list="drHeadList" maxlength="200" placeholder="OFFICIAL REPORT DATED ${drDate()}" ${lock}></label>
    <div class="dr-report-ctl"><button data-rmove="-1" ${lock || !ri ? "disabled" : ""} title="Move up">▲</button><button data-rmove="1" ${lock || ri === n - 1 ? "disabled" : ""} title="Move down">▼</button><button data-rdup ${lock}>Duplicate</button><button data-rdel ${lock}>Delete</button>${isDrAdmin() ? `<button data-rdefault>Save as Default</button>` : ""}<button data-rer class="primary" ${lock}>${er ? "Update ER" : "Create ER"}</button></div></div>
    ${drBlocksHtml("dr", ri, rep, lock)}
    <label class="dr-srm">Orders by SRM <small>(optional — leave empty for the SRM to write)</small><textarea data-srm rows="2" maxlength="1000" ${lock}>${esc(rep.srm || "")}</textarea></label>
    ${er ? `<p class="hint dr-er-link">Error Report: ${esc(er.title)}</p>` : ""}</section>`;
}
function drErHtml(e, ri, lock) {
  const n = erWork.length, src = drWork.reports.findIndex((r) => r.id === e.src);
  return `<section class="panel dr-report dr-er" data-kind="er" data-r="${ri}"><div class="dr-report-top"><span class="dr-sl">ER</span><label class="dr-heading">ER line (printed bold and underlined above the heading)<input data-title value="${esc(e.title)}" maxlength="200" ${lock}></label>
    <div class="dr-report-ctl"><button data-rmove="-1" ${lock || !ri ? "disabled" : ""}>▲</button><button data-rmove="1" ${lock || ri === n - 1 ? "disabled" : ""}>▼</button><button data-rdel ${lock}>Delete</button></div></div>
    <label class="dr-heading">Heading<input data-heading value="${esc(e.heading)}" list="drHeadList" maxlength="200" ${lock}></label>
    ${drBlocksHtml("er", ri, e, lock)}<p class="hint">${src >= 0 ? "Created from DR report " + (src + 1) + ". Changes here do not change the DR." : "Its DR report was deleted; this ER is kept."}</p></section>`;
}
function isDrAdmin() { return typeof isAdmin !== "function" || isAdmin(); }
async function renderDR() {
  drLoad();
  const lock = S.locked ? "disabled" : "", dirty = drDirty();
  const history = (await api("prints", { id: S.id })).filter((p) => p.scope === "dr" || p.scope === "er");
  try { drSug = await api("dr-suggest"); } catch { /* suggestions are optional */ }
  if (page !== "dr") return;
  const heads = drSug.headings.map((h) => h.key.replaceAll("{DATE}", drDate()));
  const defs = S.extras?.drDefaults || [];
  const tabs = `<div class="entry-tabs dr-tabs"><button data-drtab="dr" class="${drTab === "dr" ? "active" : ""}">Daily Report (DR)</button><button data-drtab="er" class="${drTab === "er" ? "active" : ""}">Error Reports (ER) · ${erWork.length}</button></div>`;
  const top = `<div class="panel dr-top"><label>Name of the Mail Office/Section<input id="drOffice" value="${esc(drWork.office)}" maxlength="80" ${lock}></label><label>Dated<input value="${drDate()}" disabled title="The Set Date. Change it in Set details."></label>
    <div class="toolbar"><button id="drSave" ${lock || !dirty ? "disabled" : ""}>Save</button>${drTab === "dr" ? `<button id="drPdf" class="primary">Generate DR PDF</button>` : `<button id="erPdf" class="primary">Print ER</button>`}</div><p id="drState" class="hint ${dirty ? "warning" : ""}">${dirty ? "Unsaved changes — press Save (Generate PDF also saves first)." : "All changes saved on this computer."}</p></div>`;
  let body;
  if (drTab === "dr") {
    body = drWork.reports.map((r, i) => drReportHtml(r, i, lock)).join("") || `<p class="empty">No reports yet. Press “+ Add Report”.</p>`;
    body += `<div class="toolbar dr-addrep"><button id="drAddReport" class="primary" ${lock}>+ Add Report</button></div>`;
    if (isDrAdmin()) body += `<section class="panel dr-defaults"><h2>Default reports <small>(admin) — added automatically to every new Set's DR; tables keep the header row and first column</small></h2>${defs.length ? `<table class="dr-deflist"><tbody>${defs.map((d, i) => `<tr data-d="${i}"><td>${i + 1}</td><td><strong>${esc(d.name)}</strong><br><small>${esc(d.heading)}</small></td><td class="actions"><button data-dmove="-1" ${!i ? "disabled" : ""}>▲</button><button data-dmove="1" ${i === defs.length - 1 ? "disabled" : ""}>▼</button><button data-drename>Rename</button><button data-duse ${lock}>Add to this DR</button><button data-ddel>Delete</button></td></tr>`).join("")}</tbody></table>` : `<p class="hint">No default reports. Use “Save as Default” on a report.</p>`}</section>`;
  } else {
    body = erWork.map((e, i) => drErHtml(e, i, lock)).join("") || `<p class="empty">No Error Reports. Use “Create ER” on a report in the DR tab.</p>`;
  }
  const hist = history.length ? `<section class="panel"><h2>DR / ER PDF history</h2><table><tbody>${history.map((h) => `<tr><td>${h.scope.toUpperCase()}</td><td>${esc(h.name)}</td><td>${esc(new Date(h.created).toLocaleString("en-GB"))}</td><td>${h.current ? "Current" : "<small>Older version</small>"}</td><td><a href="pdf/${esc(h.id)}" target="_blank" rel="noopener">Open</a></td></tr>`).join("")}</tbody></table></section>` : "";
  $("#view").innerHTML = (S.locked ? '<p class="lockedbanner">Set is locked. Reopen it in Saved sets to make changes.</p>' : "") + tabs + top + `<div id="drList">${body}</div>` + hist +
    `<datalist id="drHeadList">${heads.map((h) => `<option value="${esc(h)}"></option>`).join("")}</datalist><datalist id="drCellList">${drSug.cells.map((c) => `<option value="${esc(c.value)}"></option>`).join("")}</datalist>`;
  drBind();
}
function drMark() {
  const dirty = drDirty(), st = $("#drState"), sv = $("#drSave");
  if (st) { st.textContent = dirty ? "Unsaved changes — press Save (Generate PDF also saves first)." : "All changes saved on this computer."; st.classList.toggle("warning", dirty); }
  if (sv) sv.disabled = !!S.locked || !dirty;
}
const drList = (kind) => (kind === "er" ? erWork : drWork.reports);
function drCtx(el) {
  const blk = el.closest("[data-b]"), rep = el.closest("[data-r]");
  const kind = rep.dataset.kind, ri = +rep.dataset.r, r = drList(kind)[ri];
  return { kind, ri, r, bi: blk ? +blk.dataset.b : -1, b: blk ? r.blocks[+blk.dataset.b] : null, blk };
}
function drRerender() { const y = scrollY; run(async () => { await renderDR(); scrollTo(0, y); }); }
function drSwap(list, i, d) { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; }

function drBind() {
  $$("[data-drtab]").forEach((b) => (b.onclick = () => { drTab = b.dataset.drtab; drRerender(); }));
  const office = $("#drOffice"); if (office) office.oninput = () => { drWork.office = drAscii(office.value); drMark(); };
  $("#drSave") && ($("#drSave").onclick = () => run(async () => { await drSave(); drRerender(); notice("DR saved."); }));
  $("#drPdf") && ($("#drPdf").onclick = () => run(() => drMakePdf("dr")));
  $("#erPdf") && ($("#erPdf").onclick = () => run(() => drMakePdf("er")));
  $("#drAddReport") && ($("#drAddReport").onclick = drAddReportModal);
  $$("[data-heading]").forEach((i) => (i.oninput = () => { drCtx(i).r.heading = drAscii(i.value); drMark(); }));
  $$("[data-title]").forEach((i) => (i.oninput = () => { drCtx(i).r.title = drAscii(i.value); drMark(); }));
  $$("[data-srm]").forEach((i) => (i.oninput = () => { drCtx(i).r.srm = drAscii(i.value); drMark(); }));
  $$("[data-rmove]").forEach((b) => (b.onclick = () => { const c = drCtx(b); drSwap(drList(c.kind), c.ri, +b.dataset.rmove); drRerender(); }));
  $$("[data-rdup]").forEach((b) => (b.onclick = () => { const c = drCtx(b), copy = clone(c.r); copy.id = drNewId(); delete copy.er; drWork.reports.splice(c.ri + 1, 0, copy); drRerender(); }));
  $$("[data-rdel]").forEach((b) => (b.onclick = () => { const c = drCtx(b); if (!confirm((c.kind === "er" ? "Delete this Error Report" : "Delete report " + (c.ri + 1)) + "? (Not saved until you press Save.)")) return; drList(c.kind).splice(c.ri, 1); if (c.kind === "er") drWork.reports.forEach((r) => { if (r.er === c.r.id) delete r.er; }); drRerender(); }));
  $$("[data-rdefault]").forEach((b) => (b.onclick = () => drSaveDefaultModal(drCtx(b).r)));
  $$("[data-rer]").forEach((b) => (b.onclick = () => drCreateEr(drCtx(b))));
  $$("[data-addpara]").forEach((b) => (b.onclick = () => { const c = drCtx(b); c.r.blocks.push({ t: "p", runs: [], align: "left", size: "normal", list: false }); drRerender(); setTimeout(() => $$(`[data-kind="${c.kind}"][data-r="${c.ri}"] .dr-edit`).pop()?.focus(), 60); }));
  $$("[data-addtable]").forEach((b) => (b.onclick = () => drAddTableModal(drCtx(b))));
  $$("[data-bmove]").forEach((b) => (b.onclick = () => { const c = drCtx(b); drSwap(c.r.blocks, c.bi, +b.dataset.bmove); drRerender(); }));
  $$("[data-bdel]").forEach((b) => (b.onclick = () => { const c = drCtx(b); if (!confirm("Delete this " + (c.b.t === "p" ? "paragraph" : "table") + "?")) return; c.r.blocks.splice(c.bi, 1); drRerender(); }));
  // paragraphs
  try { document.execCommand("styleWithCSS", false, false); } catch {}
  $$(".dr-edit").forEach((ed) => {
    const sync = () => { const c = drCtx(ed); c.b.runs = domToRuns(ed); drMark(); return c; };
    ed.oninput = () => { sync(); drShowSuggest(ed); };
    ed.onkeydown = (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); document.execCommand("insertLineBreak"); }
      if (e.key === "Escape") ed.parentElement.querySelector(".dr-suggest").hidden = true;
      if (e.ctrlKey && ["b", "i", "u"].includes(e.key.toLowerCase())) { e.preventDefault(); document.execCommand({ b: "bold", i: "italic", u: "underline" }[e.key.toLowerCase()]); sync(); }
    };
    ed.onpaste = (e) => { e.preventDefault(); const t = drAscii(e.clipboardData.getData("text/plain")); document.execCommand("insertText", false, t); };
    ed.onblur = () => setTimeout(() => { if (!ed.parentElement.contains(document.activeElement)) ed.parentElement.querySelector(".dr-suggest").hidden = true; }, 200);
  });
  $$("[data-cmd]").forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { const ed = b.closest(".dr-block").querySelector(".dr-edit"); if (document.activeElement !== ed) ed.focus(); document.execCommand(b.dataset.cmd); const c = drCtx(ed); c.b.runs = domToRuns(ed); drMark(); }; });
  $$("[data-align]").forEach((b) => (b.onclick = () => { const c = drCtx(b); c.b.align = b.dataset.align; c.blk.querySelector(".dr-edit").style.textAlign = c.b.align; c.blk.querySelectorAll("[data-align]").forEach((x) => x.classList.toggle("on", x === b)); drMark(); }));
  $$("[data-list]").forEach((b) => (b.onclick = () => { const c = drCtx(b); c.b.list = !c.b.list; b.classList.toggle("on", c.b.list); c.blk.querySelector(".dr-edit").classList.toggle("list", c.b.list); drMark(); }));
  $$("[data-size]").forEach((s) => (s.onchange = () => { const c = drCtx(s); c.b.size = s.value; const ed = c.blk.querySelector(".dr-edit"); ed.classList.toggle("size-large", s.value === "large"); ed.classList.toggle("size-normal", s.value !== "large"); drMark(); }));
  // tables
  $$("[data-cell]").forEach((i) => (i.oninput = () => { const c = drCtx(i), [r, k] = i.dataset.cell.split(",").map(Number); c.b.rows[r][k] = drAscii(i.value); drMark(); }));
  $$("[data-addrow]").forEach((b) => (b.onclick = () => { const c = drCtx(b); if (c.b.rows.length >= 60) return notice("A table can have up to 60 rows.", true); c.b.rows.push(c.b.rows[0].map(() => "")); drRerender(); }));
  $$("[data-addcol]").forEach((b) => (b.onclick = () => { const c = drCtx(b); if (c.b.rows[0].length >= 12) return notice("A table can have up to 12 columns.", true); c.b.rows.forEach((r) => r.push("")); drRerender(); }));
  $$("[data-delrow]").forEach((b) => (b.onclick = () => { const c = drCtx(b), r = +b.dataset.delrow; if (c.b.rows[r].some((x) => x.trim()) && !confirm("Delete row " + (r + 1) + "?")) return; c.b.rows.splice(r, 1); drRerender(); }));
  $$("[data-delcol]").forEach((b) => (b.onclick = () => { const c = drCtx(b), k = +b.dataset.delcol; if (c.b.rows.some((r) => r[k].trim()) && !confirm("Delete column " + (k + 1) + "?")) return; c.b.rows.forEach((r) => r.splice(k, 1)); drRerender(); }));
  // defaults (admin)
  const defs = () => clone(S.extras?.drDefaults || []);
  const saveDefs = async (list, msg) => { await change("drDefaults", { defaults: list }); notice(msg); drRerender(); };
  $$("[data-dmove]").forEach((b) => (b.onclick = () => run(async () => { const l = defs(), i = +b.closest("[data-d]").dataset.d; drSwap(l, i, +b.dataset.dmove); await saveDefs(l, "Default reports reordered."); })));
  $$("[data-drename]").forEach((b) => (b.onclick = () => run(async () => { const l = defs(), i = +b.closest("[data-d]").dataset.d, n = prompt("Name of this default report", l[i].name); if (!n || !n.trim()) return; l[i].name = drAscii(n.trim()).slice(0, 80); await saveDefs(l, "Default report renamed."); })));
  $$("[data-ddel]").forEach((b) => (b.onclick = () => run(async () => { const l = defs(), i = +b.closest("[data-d]").dataset.d; if (!confirm('Delete the default report "' + l[i].name + '"? Reports already in Sets stay.')) return; l.splice(i, 1); await saveDefs(l, "Default report deleted."); })));
  $$("[data-duse]").forEach((b) => (b.onclick = () => { const d = (S.extras?.drDefaults || [])[+b.closest("[data-d]").dataset.d]; drWork.reports.push(drFromDefault(d)); drRerender(); notice("Default report added — remember to Save."); }));
}

// ---- paragraph suggestions ----
function drShowSuggest(ed) {
  const box = ed.parentElement.querySelector(".dr-suggest"), text = plainRuns(domToRuns(ed)).trim().toLowerCase();
  if (text.length < 3 || text.length > 60) { box.hidden = true; return; }
  const hits = drSug.paragraphs.filter((p) => p.key.toLowerCase().startsWith(text) && p.key.toLowerCase() !== text).slice(0, 6);
  if (!hits.length) { box.hidden = true; return; }
  box.innerHTML = `<small>Previously typed — click to use (then edit), Esc to ignore</small>` + hits.map((h, i) => `<div class="dr-sug-item"><button data-sug="${i}" title="Use this text">${esc(h.key.length > 180 ? h.key.slice(0, 180) + "…" : h.key)}</button><button data-sughide="${i}" title="Do not suggest this again">✕</button></div>`).join("");
  box.hidden = false;
  box.querySelectorAll("[data-sug]").forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { const h = hits[+b.dataset.sug], c = drCtx(ed); Object.assign(c.b, { runs: clone(h.value.runs), align: h.value.align, size: h.value.size, list: h.value.list }); drRerender(); }; });
  box.querySelectorAll("[data-sughide]").forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => run(async () => { drSug = await api("dr-suggest", { hide: hits[+b.dataset.sughide].key }); drShowSuggest(ed); }); });
}

// ---- modals and actions ----
function drFromDefault(d) {
  const blocks = clone(d.blocks || []).map((b) => (b.t === "table" ? { ...b, rows: b.rows.map((row, i) => (i ? row.map((c, j) => (j ? "" : c)) : row)) } : b));
  return { id: drNewId(), heading: String(d.heading || "").replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, drDate()), blocks, srm: "", fromDefault: d.id };
}
function drAddReportModal() {
  const defs = S.extras?.drDefaults || [];
  modal("Add Report", `<form id="drAddForm" class="form"><label>Heading<input id="drNewHeading" list="drHeadList" maxlength="200" value="OFFICIAL REPORT DATED ${drDate()}" required></label><p class="hint">Edit the heading or pick a previously used one. Dates become the Set Date (${drDate()}).</p>${defs.length ? `<label>Start from<select id="drNewFrom"><option value="">Empty report</option>${defs.map((d, i) => `<option value="${i}">Default: ${esc(d.name)}</option>`).join("")}</select></label>` : ""}<div class="actions"><button class="primary">Add Report</button></div></form>`);
  const from = $("#drNewFrom"), h = $("#drNewHeading");
  if (from) from.onchange = () => { if (from.value !== "") h.value = drFromDefault(defs[+from.value]).heading; };
  setTimeout(() => { h.focus(); h.select(); }, 30);
  $("#drAddForm").onsubmit = (e) => { e.preventDefault(); const rep = from && from.value !== "" ? drFromDefault(defs[+from.value]) : { id: drNewId(), heading: "", blocks: [{ t: "p", runs: [], align: "left", size: "normal", list: false }], srm: "" }; rep.heading = drAscii(h.value.trim()); drWork.reports.push(rep); closeModal(); drTab = "dr"; run(async () => { await renderDR(); $$(".dr-report").pop()?.scrollIntoView({ block: "start" }); $$(".dr-report").pop()?.querySelector(".dr-edit")?.focus(); }); };
}
function drAddTableModal(c) {
  modal("Add Table", `<form id="drTableForm" class="form"><div class="entry-grid"><label>Rows (including header)<input id="drTRows" type="number" min="1" max="60" value="3" required></label><label>Columns<input id="drTCols" type="number" min="1" max="12" value="3" required></label></div><div class="actions"><button class="primary">Add Table</button></div></form>`);
  $("#drTableForm").onsubmit = (e) => { e.preventDefault(); const r = Math.min(60, Math.max(1, +$("#drTRows").value || 1)), k = Math.min(12, Math.max(1, +$("#drTCols").value || 1)); c.r.blocks.push({ t: "table", rows: Array.from({ length: r }, () => Array(k).fill("")) }); closeModal(); drRerender(); };
}
function drSaveDefaultModal(rep) {
  const defs = S.extras?.drDefaults || [];
  modal("Save as Default", `<form id="drDefForm" class="form"><label>Save as<select id="drDefTarget"><option value="">New default report</option>${defs.map((d, i) => `<option value="${i}">Replace: ${esc(d.name)}</option>`).join("")}</select></label><label>Name<input id="drDefName" maxlength="80" required value="${esc(rep.heading.replace(/\s*DATED\s*\d{2}\/\d{2}\/\d{4}\s*$/i, "").trim() || "Report")}"></label><p class="hint">Every new Set's DR gets this report automatically: the date in the heading becomes that Set's date; tables keep the header row and the first column, other cells start empty. The SRM orders are not saved.</p><div class="actions"><button class="primary">Save Default</button></div></form>`);
  $("#drDefTarget").onchange = () => { const i = $("#drDefTarget").value; if (i !== "") $("#drDefName").value = defs[+i].name; };
  $("#drDefForm").onsubmit = (e) => { e.preventDefault(); run(async () => {
    const list = clone(defs), i = $("#drDefTarget").value, d = { id: i === "" ? drNewId() : list[+i].id, name: drAscii($("#drDefName").value.trim()), heading: rep.heading, blocks: clone(rep.blocks) };
    if (i === "") list.push(d); else list[+i] = d;
    await change("drDefaults", { defaults: list }); closeModal(); notice('Default report "' + d.name + '" saved.'); drRerender();
  }); };
}
function drCreateEr(c) {
  const r = c.r, title = "ER " + (c.ri + 1) + " of DR of " + (drWork.office || drSuggestOffice()) + " Dated " + drDate();
  const old = r.er ? erWork.findIndex((e) => e.id === r.er) : -1;
  if (old >= 0 && !confirm("An Error Report already exists for this report. Replace it with the current report (your changes on the ER page will be lost)?")) return;
  const er = { id: old >= 0 ? r.er : drNewId(), title, heading: r.heading, blocks: clone(r.blocks), src: r.id };
  if (old >= 0) erWork[old] = er; else erWork.push(er);
  r.er = er.id; drTab = "er"; drRerender(); notice("Error Report created. Edit it here and press Save, then Print ER.");
}
async function drSave() {
  if (S.locked) throw Error("This set is locked. Reopen it before editing.");
  const dr = clone(drWork), er = clone(erWork);
  if (JSON.stringify(dr) !== drBase) { await change("dr", { dr }); drBase = JSON.stringify(dr); drSavedDr = JSON.stringify(S.extras?.dr || null); }
  if (JSON.stringify(er) !== erBase) { await change("er", { er }); erBase = JSON.stringify(er); }
}
async function drMakePdf(scope) {
  if (printing) throw Error("Wait for the current operation to finish.");
  if (drDirty()) await drSave();
  printing = true;
  try {
    notice("Preparing the " + (scope === "dr" ? "DR" : "ER") + " PDF…");
    const snap = await api("print-data", { id: S.id, scope }), st = snap.state;
    const data = scope === "dr" ? await DRPDF.buildDR(st) : await DRPDF.buildER(st);
    const name = safeName((scope === "dr" ? "DR_" : "ER_") + (st.extras?.dr?.office || st.name) + "_" + st.date) + ".pdf";
    const saved = await api("save-print", { id: st.id, scope, fingerprint: snap.fingerprint, name, data: base64(data) });
    modal(scope === "dr" ? "DR ready" : "Error Reports ready", `<p>${esc(name)}</p><p>Saved in PDF history. Use the PDF viewer to print.</p><div class="actions"><button id="savePDFFile">Download PDF</button><button id="openPDFFile" class="primary">Open PDF / Print</button></div>`);
    $("#savePDFFile").onclick = () => download(data, name, "application/pdf");
    $("#openPDFFile").onclick = () => window.open("pdf/" + saved.id, "_blank", "noopener");
    notice("PDF saved.");
  } finally { printing = false; }
  if (page === "dr") { const y = scrollY; await renderDR(); scrollTo(0, y); }
}

// ---- page wiring ----
const drPrevRender = render;
render = function () {
  if (page !== "dr") return drPrevRender();
  if (drSet && drSet !== S.id) drWork = null;
  document.body.dataset.page = "dr";
  updateTop();
  $$("nav button").forEach((b) => b.classList.toggle("active", b.dataset.page === "dr"));
  $("#title").textContent = "DR Preparation";
  run(renderDR);
};
