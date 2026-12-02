/* v2.6.0 DR (Daily Report of Mail Agent) and ER (Error Report) PDFs, A4, plain black text as in the
   supplied sample: headings bold + underlined, body regular, styled runs (bold / italic / underline),
   alignment, bullets, Normal / Large size, inner tables with borders.
   DR: SL.No | REPORT | ORDERS BY SRM; a long report continues on the next page.
   ER: each ER = title (bold, underlined) + heading + content + space for the Mail Agent's signature and
   the office seal; an ER that fits on one page is never split, the next ER starts after the seal space. */
window.DRPDF = (() => {
  const W = 595.28, H = 841.89, L = 36, R = W - 36, TOP = 806, BOTTOM = 46, PAD = 5;
  const BLACK = () => PDFLib.rgb(0, 0, 0);
  async function fontsFor(doc) {
    const F = PDFLib.StandardFonts;
    return { r: await doc.embedFont(F.Helvetica), b: await doc.embedFont(F.HelveticaBold), i: await doc.embedFont(F.HelveticaOblique), bi: await doc.embedFont(F.HelveticaBoldOblique) };
  }
  const pick = (f, b, i) => (b && i ? f.bi : b ? f.b : i ? f.i : f.r);

  // Styled text -> lines of segments that fit `width`.
  function layoutRuns(f, runs, width, opt = {}) {
    const size = opt.size || 10.5, lead = size * 1.36, lines = [];
    let line = [], lw = 0, bullet = !!opt.list;
    const indent = opt.list ? 12 : 0;
    const newLine = (hard) => { lines.push({ segs: line, w: lw, indent: bullet || !opt.list ? (opt.list ? indent : 0) : indent, bullet: opt.list && bullet }); line = []; lw = 0; bullet = hard ? !!opt.list : false; };
    const avail = () => width - (opt.list ? indent : 0);
    const add = (text, st) => {
      const font = pick(f, st.b || opt.bold, st.i), w = font.widthOfTextAtSize(text, size);
      const last = line[line.length - 1];
      if (last && last.font === font && last.u === (st.u || opt.underline)) { last.text += text; last.w += w; } else line.push({ text, font, size, u: !!(st.u || opt.underline), w });
      lw += w;
    };
    for (const run of runs) {
      const parts = String(run.text || "").split("\n");
      parts.forEach((part, pi) => {
        if (pi) newLine(true);
        for (const tok of part.split(/(\s+)/)) {
          if (!tok) continue;
          const font = pick(f, run.b || opt.bold, run.i), tw = font.widthOfTextAtSize(tok, size);
          if (/^\s+$/.test(tok)) { if (line.length) add(" ", run); continue; }
          if (lw + tw > avail() && line.length) { while (line.length && /^\s+$/.test(line[line.length - 1].text.slice(-1)) && line[line.length - 1].text.trim() === "") { lw -= line.pop().w; } newLine(false); }
          if (tw > avail()) { let chunk = ""; for (const ch of tok) { if (font.widthOfTextAtSize(chunk + ch, size) > avail() && chunk) { add(chunk, run); newLine(false); chunk = ch; } else chunk += ch; } if (chunk) add(chunk, run); }
          else add(tok, run);
        }
      });
    }
    newLine(true);
    for (const l of lines) { // trailing spaces do not count for alignment
      const t = l.segs[l.segs.length - 1];
      if (t && /\s$/.test(t.text)) { const trimmed = t.text.replace(/\s+$/, ""); const d = t.w - t.font.widthOfTextAtSize(trimmed, t.size); t.text = trimmed; t.w -= d; l.w -= d; }
    }
    return { lines, lead, size };
  }
  function drawLine(page, l, x, base, width, align, f) {
    let x0 = x + (l.indent || 0);
    const free = width - (l.indent || 0) - l.w;
    if (align === "center") x0 += free / 2; else if (align === "right") x0 += free;
    if (l.bullet) page.drawText("•", { x: x + 2, y: base, size: (l.segs[0]?.size || 10.5), font: f.r, color: BLACK() });
    for (const s of l.segs) {
      if (s.text) page.drawText(s.text, { x: x0, y: base, size: s.size, font: s.font, color: BLACK() });
      if (s.u && s.text.trim()) page.drawLine({ start: { x: x0, y: base - 1.6 }, end: { x: x0 + s.w, y: base - 1.6 }, thickness: 0.6, color: BLACK() });
      x0 += s.w;
    }
  }
  // Content of a report (heading + blocks) as a list of items {h, draw(page, x, top)} for `width`.
  function contentItems(f, report, width, opts = {}) {
    const items = [], gap = (h) => items.push({ h, draw() {} });
    const textItems = (runs, o) => {
      const t = layoutRuns(f, runs, width, o);
      t.lines.forEach((l) => items.push({ h: t.lead, draw(p, x, top) { drawLine(p, l, x, top - t.size, width, o.align || "left", f); } }));
    };
    for (const title of opts.titles || []) { textItems([{ text: title }], { bold: true, underline: true, size: 11 }); gap(3); }
    if (report.heading) { textItems([{ text: report.heading }], { bold: true, underline: true }); gap(2); }
    (report.blocks || []).forEach((b) => {
      if (b.t === "p") { textItems(b.runs || [], { size: b.size === "large" ? 13 : 10.5, align: b.align, list: b.list }); gap(4); }
      else if (b.t === "table") { tableItems(f, b, width - 8).forEach((it) => items.push({ h: it.h, draw: (p, x, top) => it.draw(p, x + 4, top) })); gap(8); }
    });
    return items;
  }
  function tableItems(f, b, width) {
    const rows = b.rows, n = rows[0].length, size = 10, lead = 13, cp = 4;
    const font = (ri) => (ri === 0 ? f.b : f.r);
    const minW = [], natW = [];
    for (let c = 0; c < n; c++) {
      let mn = 26, nat = 26;
      rows.forEach((row, ri) => {
        const t = String(row[c] || "");
        for (const w of t.split(/\s+/)) mn = Math.max(mn, Math.min(110, font(ri).widthOfTextAtSize(w, size) + cp * 2));
        nat = Math.max(nat, ...t.split("\n").map((s) => font(ri).widthOfTextAtSize(s, size) + cp * 2));
      });
      minW.push(mn); natW.push(Math.max(mn, nat));
    }
    let widths = minW.slice(), sumMin = minW.reduce((a, b) => a + b, 0);
    if (sumMin >= width) widths = minW.map((w) => (w * width) / sumMin);
    else {
      const extra = width - sumMin, want = natW.map((w, i) => w - minW[i]), sumWant = want.reduce((a, b) => a + b, 0);
      widths = minW.map((w, i) => w + (sumWant ? Math.min(want[i], (extra * want[i]) / sumWant) : 0));
      const left = width - widths.reduce((a, b) => a + b, 0);
      widths = widths.map((w) => w + left / n);
    }
    const X = [0]; widths.forEach((w) => X.push(X[X.length - 1] + w));
    return rows.map((row, ri) => {
      const cells = row.map((t, c) => layoutRuns(f, [{ text: String(t || ""), b: ri === 0 }], widths[c] - cp * 2, { size }).lines);
      const h = Math.max(...cells.map((ls) => ls.length)) * lead + cp * 2 + 2;
      return { h, draw(p, x, top) {
        cells.forEach((ls, c) => {
          p.drawRectangle({ x: x + X[c], y: top - h, width: widths[c], height: h, borderWidth: 0.7, borderColor: BLACK() });
          ls.forEach((l, j) => drawLine(p, l, x + X[c] + cp, top - cp - 1 - size - j * lead, widths[c] - cp * 2, ri === 0 ? "center" : "left", f));
        });
      } };
    });
  }
  function pageNumbers(doc, f) {
    const pages = doc.getPages();
    pages.forEach((p, i) => { const t = "Page " + (i + 1) + " of " + pages.length; p.drawText(t, { x: (W - f.r.widthOfTextAtSize(t, 8.5)) / 2, y: 20, size: 8.5, font: f.r, color: BLACK() }); });
  }
  const ddmmyyyy = (d) => d.split("-").reverse().join("/");

  async function buildDR(state) {
    const dr = state.extras?.dr || {}, reports = dr.reports || [];
    if (!reports.length) throw Error("Add at least one report before generating the DR PDF.");
    const doc = await PDFLib.PDFDocument.create(), f = await fontsFor(doc);
    doc.setTitle("Daily Report of Mail Agent - " + (dr.office || "") + " - " + state.date);
    const X = [L, L + 48, L + 48 + 342, R], cw = X[2] - X[1] - PAD * 2, sw = X[3] - X[2] - PAD * 2;
    let page = doc.addPage([W, H]), y;
    const center = (segs, base) => { const tw = segs.reduce((a, s) => a + s.font.widthOfTextAtSize(s.text, s.size), 0); let x = (W - tw) / 2; for (const s of segs) { page.drawText(s.text, { x, y: base, size: s.size, font: s.font, color: BLACK() }); x += s.font.widthOfTextAtSize(s.text, s.size); } };
    center([{ text: "DAILY REPORT OF MAIL AGENT", font: f.b, size: 14 }], 790);
    center([{ text: "NAME OF THE MAIL OFFICE/SECTION: ", font: f.r, size: 10.5 }, { text: dr.office || "", font: f.b, size: 10.5 }, { text: "  DATED: ", font: f.r, size: 10.5 }, { text: ddmmyyyy(state.date), font: f.b, size: 10.5 }], 764);
    y = 744;
    const heads = ["SL.No", "REPORT", "ORDERS BY SRM"];
    heads.forEach((t, i) => { page.drawRectangle({ x: X[i], y: y - 22, width: X[i + 1] - X[i], height: 22, borderWidth: 0.8, borderColor: BLACK() }); page.drawText(t, { x: X[i] + (X[i + 1] - X[i] - f.b.widthOfTextAtSize(t, 9.5)) / 2, y: y - 15, size: 9.5, font: f.b, color: BLACK() }); });
    y -= 22;
    reports.forEach((rep, idx) => {
      const content = contentItems(f, rep, cw), srm = rep.srm ? layoutRuns(f, [{ text: rep.srm }], sw, { size: 10 }) : { lines: [], lead: 13, size: 10 };
      const srmItems = srm.lines.map((l) => ({ h: srm.lead, draw(p, x, top) { drawLine(p, l, x, top - srm.size, sw, "left", f); } }));
      let ci = 0, si = 0, first = true;
      while (ci < content.length || si < srmItems.length || first) {
        if (y - 40 < BOTTOM) { page = doc.addPage([W, H]); y = TOP; }
        const top = y, room = y - BOTTOM - PAD * 2;
        let used = 0, usedS = 0;
        const startC = ci; while (ci < content.length && used + content[ci].h <= room) used += content[ci++].h;
        if (ci === startC && ci < content.length && y < TOP) { page = doc.addPage([W, H]); y = TOP; continue; }  // not even one line fits: new page
        if (ci === startC && ci < content.length) { used += content[ci].h; ci++; }                                // taller than a page (safety)
        const startS = si; while (si < srmItems.length && usedS + srmItems[si].h <= room) usedS += srmItems[si++].h;
        const h = Math.max(used, usedS, first ? 20 : 0) + PAD * 2;
        for (let c = 0; c < 3; c++) page.drawRectangle({ x: X[c], y: top - h, width: X[c + 1] - X[c], height: h, borderWidth: 0.8, borderColor: BLACK() });
        if (first) { const n = String(idx + 1); page.drawText(n, { x: X[0] + (X[1] - X[0] - f.r.widthOfTextAtSize(n, 10.5)) / 2, y: top - PAD - 11, size: 10.5, font: f.r, color: BLACK() }); }
        let yy = top - PAD; for (let k = startC; k < ci; k++) { content[k].draw(page, X[1] + PAD, yy); yy -= content[k].h; }
        yy = top - PAD; for (let k = startS; k < si; k++) { srmItems[k].draw(page, X[2] + PAD, yy); yy -= srmItems[k].h; }
        y = top - h; first = false;
        if (ci < content.length || si < srmItems.length) { page = doc.addPage([W, H]); y = TOP; }
      }
    });
    pageNumbers(doc, f);
    return doc.save();
  }

  async function buildER(state) {
    const ers = state.extras?.er || [];
    if (!ers.length) throw Error("No Error Reports yet. Use Create ER on a DR report.");
    const doc = await PDFLib.PDFDocument.create(), f = await fontsFor(doc);
    doc.setTitle("Error Reports - " + (state.extras?.dr?.office || "") + " - " + state.date);
    const width = R - L, SIGN = 104, USABLE = TOP - BOTTOM;
    let page = doc.addPage([W, H]), y = TOP;
    const signItem = { h: SIGN, draw(p, x, top) {
      const seal = 132, base = top - 18;
      p.drawRectangle({ x, y: base - 62, width: seal, height: 62, borderWidth: 0.6, borderColor: BLACK(), borderDashArray: [3, 3] });
      p.drawText("Office Seal", { x: x + 6, y: base - 74, size: 9.5, font: f.r, color: BLACK() });
      const sx = R - 190; p.drawLine({ start: { x: sx, y: base - 50 }, end: { x: R, y: base - 50 }, thickness: 0.6, color: BLACK() });
      p.drawText("Signature of Mail Agent", { x: sx, y: base - 62, size: 10, font: f.b, color: BLACK() });
      p.drawLine({ start: { x: L, y: top - SIGN + 6 }, end: { x: R, y: top - SIGN + 6 }, thickness: 0.4, color: BLACK() });
    } };
    ers.forEach((er) => {
      const items = [...contentItems(f, er, width, { titles: [er.title] }), signItem];
      const total = items.reduce((a, it) => a + it.h, 0);
      // Keep an ER on one page: start a new page unless it fits here; split only if taller than a page.
      if (total > y - BOTTOM && y < TOP) { page = doc.addPage([W, H]); y = TOP; }
      for (const it of items) {
        if (it.h > y - BOTTOM) { page = doc.addPage([W, H]); y = TOP; }
        it.draw(page, L, y); y -= it.h;
      }
      y -= 10;
    });
    pageNumbers(doc, f);
    void USABLE;
    return doc.save();
  }
  return { buildDR, buildER, layoutRuns };
})();
