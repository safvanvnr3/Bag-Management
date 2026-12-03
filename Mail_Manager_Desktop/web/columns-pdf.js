/* v2.5.0 Section/RTN ML "New format" PDF, modelled on MAIL_LIST.xlsx:
   OFFICE OF DESPATCH | OFFICE OF DESTINATION | DUE MAILS (TB, MAIL BAG, B/O BAG, A/C BAG) |
   UNUSUAL MAILS (PRCL BAG, PKT BAG, SPL BAG, T/C). One row per From -> To -> bag type: the count sits in the
   bag type's column (admin mapping by bag-type code) and the details (type, bag numbers, note) follow to its
   right; MLs go in TB with "ML WITH ( n ) Bags". TOTAL row, totals box, DO / RO signatures and date stamps. */
window.ColumnsPDF = (() => {
  const W = 595.28, H = 841.89, L = 36, R = W - 36, BOTTOM = 118, PAD = 4, LEAD = 13;
  const COLS = [["TB", "TB"], ["MAIL", "MAIL BAG"], ["BO", "B/O BAG"], ["AC", "A/C BAG"], ["PRCL", "PRCL BAG"], ["PKT", "PKT BAG"], ["SPL", "SPL BAG"], ["TC", "T/C"]];
  const X = (() => { const x = [L, L + 108, L + 226]; const w = (R - x[2]) / 8; for (let i = 1; i <= 8; i++) x.push(x[2] + w * i); return x; })();
  const code = (v) => String(v || "").trim().toUpperCase();

  function rowsFor(s, key) {
    const mapping = Object.fromEntries(Object.entries(s.pdfOptions?.columns || {}).map(([k, v]) => [code(k), v]));
    const colIndex = Object.fromEntries(COLS.map(([k], i) => [k, i]));
    const offices = new Map(s.offices.map((o, i) => [o.id, { o, i }]));
    const types = new Map((s.handoverTypes || []).map((t, i) => [t.id, { t, i }]));
    const hd = s.handoverDefaults || {}, notes = s.bagNotes || [];
    const rows = [], unmapped = new Set();
    // Mail lists first (as in the Excel), default order first.
    const mlKey = (f, t) => code(f) + "|" + code(t), mlOrder = new Map();
    for (const d of [...(hd.defaultMLs || []), ...(hd.templates || [])]) if (d.scope === key && !mlOrder.has(mlKey(d.from_office, d.to_office))) mlOrder.set(mlKey(d.from_office, d.to_office), mlOrder.size);
    const mls = (NextSet.get(s, key).mailLists || []).map((m, i) => ({ ...m, _i: i }))
      .sort((a, b) => (mlOrder.get(mlKey(a.from, a.to)) ?? 1e9) - (mlOrder.get(mlKey(b.from, b.to)) ?? 1e9) || a._i - b._i);
    for (const m of mls)
      rows.push({ from: m.from, to: m.to, col: 0, count: m.mls, mlBags: m.bags, detail: (m.mls === 1 ? "ML" : "MLs") + " WITH ( " + m.bags + " ) Bags" + (m.note ? "   Note: " + m.note : "") });
    // Bags: one row per From -> To -> bag type, numbered and unnumbered together.
    const groups = new Map();
    for (const b of s.handoverBags || []) {
      if (b.scope !== key) continue;
      const k = JSON.stringify([b.office, b.type, b.closed]);
      if (!groups.has(k)) groups.set(k, { office: b.office, type: b.type, closed: b.closed, numbers: [], count: 0 });
      const g = groups.get(k);
      g.count += b.qty;
      if (b.number) g.numbers.push(String(b.number).toUpperCase());
    }
    const dflt = new Map((hd.defaultBags || []).filter((d) => d.scope === key).map((d, i) => [JSON.stringify([d.office, d.type, d.closed]), i]));
    const sorted = [...groups.values()].sort((a, b) => (dflt.get(JSON.stringify([a.office, a.type, a.closed])) ?? 1e9) - (dflt.get(JSON.stringify([b.office, b.type, b.closed])) ?? 1e9) ||
      (offices.get(a.office)?.i ?? 1e9) - (offices.get(b.office)?.i ?? 1e9) || (types.get(a.type)?.i ?? 1e9) - (types.get(b.type)?.i ?? 1e9) || a.closed.localeCompare(b.closed));
    for (const g of sorted) {
      const t = types.get(g.type)?.t || { code: g.type, label: g.type }, col = mapping[code(t.code)];
      if (!(col in colIndex)) { unmapped.add(t.code); continue; }
      const note = notes.find((n) => n.scope === key && n.office === g.office && n.type === g.type && n.closed === g.closed)?.note || "";
      rows.push({ from: g.closed, to: offices.get(g.office)?.o.name || g.office, col: colIndex[col], count: g.count,
        detail: t.label + (g.numbers.length ? " ( " + g.numbers.join(", ") + " )" : "") + (note ? "   Note: " + note : "") });
    }
    if (unmapped.size) throw Error("These bag types have no column in the New format: " + [...unmapped].join(", ") + ". Admin > New format columns.");
    return rows;
  }

  async function build(s, key) {
    const destination = NextSet.list(s)[key];
    if (!destination) throw Error("Destination not found.");
    const rows = rowsFor(s, key);
    if (!rows.length) throw Error("Add bags or MLs for this destination before printing.");
    const { PDFDocument, StandardFonts } = PDFLib, S = MailStyle;
    const doc = await PDFDocument.create(), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    doc.setTitle("Mail List - " + destination + " - " + s.date + " - " + s.set);
    doc.setAuthor(s.dispatch);
    let p, y;
    const width = (t, size = S.BODY) => bold.widthOfTextAtSize(String(t), size);
    const text = (t, x, yy, size = S.BODY) => S.draw(p, t, x, yy, size, bold);
    const wrap = (t, w, size = S.BODY) => S.wrap(t, bold, size, w);
    const centered = (t, yy, size, x1 = L, x2 = R) => text(t, x1 + (x2 - x1 - width(t, size)) / 2, yy, size);
    const rule = (yy) => p.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: S.BORDER, color: S.BLACK });
    const box = (x, top, w, h, fill) => p.drawRectangle({ x, y: top - h, width: w, height: h, borderWidth: S.BORDER, borderColor: S.BLACK, ...(fill ? { color: S.GREY } : {}) });
    const totals = COLS.map((_, i) => rows.filter((r) => r.col === i).reduce((n, r) => n + r.count, 0));
    // v2.5.3: the totals box shows Due Mails WITH the number of MLs (TB column included);
    // "Total Bags in this ML" uses due bags WITHOUT the ML count (dueBags).
    const due = totals.slice(0, 4).reduce((a, b) => a + b, 0), unusual = totals.slice(4).reduce((a, b) => a + b, 0);
    const dueBags = rows.filter((r) => r.col < 4 && r.mlBags === undefined).reduce((n, r) => n + r.count, 0);
    const date = s.date.split("-").reverse().join("-");
    function header() {
      const heads = [["OFFICE OF", "DESPATCH"], ["OFFICE OF", "DESTINATION"]];
      box(X[0], y, X[1] - X[0], 46, true); box(X[1], y, X[2] - X[1], 46, true);
      heads.forEach((h, i) => h.forEach((l, j) => centered(l, y - 20 - j * 12, 9.5, X[i], X[i + 1])));
      box(X[2], y, X[6] - X[2], 18, true); centered("DUE MAILS", y - 13, 10, X[2], X[6]);
      box(X[6], y, X[10] - X[6], 18, true); centered("UNUSUAL MAILS", y - 13, 10, X[6], X[10]);
      COLS.forEach(([, label], i) => {
        box(X[2 + i], y - 18, X[3 + i] - X[2 + i], 28, true);
        const parts = label.split(" ");
        parts.forEach((l, j) => centered(l, y - 30 - j * 10 + (parts.length === 1 ? -4 : 0), 8, X[2 + i], X[3 + i]));
      });
      y -= 46;
    }
    function newPage() {
      p = doc.addPage([W, H]);
      if (doc.getPageCount() > 1) {
        text("Mail List - To : " + destination + "   (Set Date : " + date + ", " + s.set + ") - continued", L, 806, 10.5);
        y = 798; rule(y); y -= 12; header(); return;
      }
      centered("Department of Posts, India", 800, 16);
      centered(s.dispatch, 778, 14);
      centered("Mail List", 752, S.TITLE);
      // totals box (top right), as H3 / H4 / I3 in the Excel
      const bx = R - 118, by = 806;
      [["DUE MAILS", due], ["UNUSUAL MAILS", unusual], ["TOTAL", due + unusual]].forEach(([l, v], i) => {
        box(bx, by - i * 17, 88, 17); box(bx + 88, by - i * 17, 30, 17);
        text(l, bx + PAD, by - i * 17 - 12.5, 8.5); centered(String(v), by - i * 17 - 12.5, 10, bx + 88, bx + 118);
      });
      rule(738);
      const dest = wrap("To : " + destination, 250, 12);
      dest.forEach((l, i) => text(l, L, 718 - i * 15, 12));
      text("Set Date : " + date, 300, 718, 11.5);
      const st = "Set Name : " + s.set;
      text(st, 430, 718, Math.min(11.5, (11.5 * (R - 430)) / width(st, 11.5)));
      let top = 718 - dest.length * 15;
      const time = MailPDF.generatedLabel(s);
      if (time) { text(time, L, top, 9); top -= 13; }
      top -= 8; rule(top);
      centered("DETAILS OF DUE MAILS AND UNUSUAL MAILS", top - 18, 11.5);
      y = top - 28; header();
    }
    newPage();
    for (const r of rows) {
      const fromL = wrap(r.from, X[1] - X[0] - PAD * 2, 10), toL = wrap(r.to, X[2] - X[1] - PAD * 2, 10);
      // Details sit to the right of the count (as in the Excel) when they fit on one line there;
      // otherwise they get a full-width line under the counts, so nothing is squeezed or cut.
      const spanStart = 2 + r.col + 1, spanW = X[10] - X[Math.min(spanStart, 10)] - PAD * 2;
      const inline = !r.detail || (spanStart < 10 && wrap(r.detail, spanW, 10).length === 1);
      const dx1 = inline ? X[Math.min(spanStart, 10)] : X[2], dx2 = X[10];
      const det = r.detail ? wrap(r.detail, dx2 - dx1 - PAD * 2, 10) : [];
      const top = inline ? 0 : LEAD + 8;                                        // detail under the counts
      // v2.7.0: the row is as tall as the longest of despatch office, destination office and details,
      // so long office names no longer run into the next row.
      const nameLines = Math.max(fromL.length, toL.length);
      const h = Math.max(nameLines * LEAD + 8, top + Math.max(1, det.length) * LEAD + 8, 24);
      if (y - h < BOTTOM) newPage();
      box(X[0], y, X[1] - X[0], h); box(X[1], y, X[2] - X[1], h);
      fromL.forEach((l, i) => text(l, X[0] + PAD, y - 14 - i * LEAD, 10));
      toL.forEach((l, i) => text(l, X[1] + PAD, y - 14 - i * LEAD, 10));
      const cellH = inline ? h : top;
      for (let i = 0; i < 8; i++) if (!inline || 2 + i < spanStart) box(X[2 + i], y, X[3 + i] - X[2 + i], cellH);
      centered(String(r.count), y - 14, 10.5, X[2 + r.col], X[3 + r.col]);
      if (inline && dx2 > dx1) box(dx1, y, dx2 - dx1, h);
      else box(X[2], y - top, X[10] - X[2], h - top);
      // v2.5.1: details on their own line (under the counts) are right-aligned.
      det.forEach((l, i) => text(l, inline ? dx1 + PAD : dx2 - PAD - width(l, 10), y - top - 14 - i * LEAD, 10));
      y -= h;
    }
    if (y - 24 < BOTTOM) newPage();
    box(X[0], y, X[2] - X[0], 22, true); text("TOTAL", X[0] + PAD, y - 15, 11);
    totals.forEach((v, i) => { box(X[2 + i], y, X[3 + i] - X[2 + i], 22, true); centered(String(v), y - 15, 10.5, X[2 + i], X[3 + i]); });
    y -= 22;
    // v2.5.1: Total Bags in this ML = Due Mails + Unusual Mails + bags entered in the MLs.
    const mlBags = rows.reduce((n, r) => n + (r.mlBags || 0), 0), grand = dueBags + unusual + mlBags;
    if (y - 30 < BOTTOM) newPage();
    const label = "Total Bags in this ML : " + grand;
    text(label, R - width(label, 13), y - 22, 13);
    y -= 40;
    const pages = doc.getPages();
    pages.forEach((pg, i) => {
      p = pg;
      text("DO Signature", L, 92, 11); text("RO Signature", R - width("RO Signature", 11), 92, 11);
      text("Date Stamp DO", L, 46, 11); text("Date Stamp RO", R - width("Date Stamp RO", 11), 46, 11);
      const label = "Page " + (i + 1) + " of " + pages.length;
      centered(label, 22, 9);
    });
    return doc.save();
  }
  return { build, rowsFor, COLS };
})();
