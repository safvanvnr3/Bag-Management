/* Handover "Mail List" PDF (v2.3.0 layout "handover-v6": title Mail List, totals only at the end).
   Same structure as the earlier handover list: Department of Posts heading, set / destination
   details, Loose Bags first, then Mail Lists Handed Over, subtotals, grand total and
   Prepared By / Received By on every page (v2.3.1). All text is Helvetica-Bold in pure black, drawn
   with a thin outline so it stays dark and readable on office printers. */
window.NextSetPDF = (() => {
  const { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, setTextRenderingMode,
    TextRenderingMode, setLineWidth, setStrokingRgbColor } = PDFLib;
  const W = 595.28, H = 841.89, L = 36, R = W - 36, BOTTOM = 104, BLACK = rgb(0, 0, 0);
  const LOOSE_HEADS = ["Closed By", "To Office", "No. of Bags", "Bag Type", "Bag Numbers"];  // v2.3.1 order
  const LOOSE_X = [L, 134, 252, 300, 360, R];
  const ML_HEADS = ["From Office", "To Office", "No. of MLs and Bags"];
  const ML_X = [L, 215, 394, R];
  const PAD = 5, SIZE = 10.5, LEAD = 13.5;

  // Rows from the stored records: one row per Closed By / To Office / Bag Type, with numbered and
  // unnumbered bags on separate rows so every count matches the bag numbers printed beside it.
  function looseRows(s, key) {
    const offices = new Map(s.offices.map((o, i) => [o.id, { o, i }]));
    if (Array.isArray(s.handoverBags)) {
      const types = new Map((s.handoverTypes || []).map((t, i) => [t.id, { t, i }]));
      const groups = new Map();
      for (const b of s.handoverBags) {
        if (b.scope !== key) continue;
        const k = JSON.stringify([b.office, b.type, b.closed]);
        if (!groups.has(k)) groups.set(k, { office: b.office, type: b.type, closed: b.closed, numbers: [], loose: 0 });
        const g = groups.get(k);
        if (b.number) g.numbers.push(String(b.number).toUpperCase());
        else g.loose += b.qty;
      }
      const notes = s.bagNotes || [];
      // v2.4.0: rows of Default Bag Entries come first, in their saved order; then the others.
      const dflt = new Map(((s.handoverDefaults || {}).defaultBags || []).filter((d) => d.scope === key).map((d, i) => [JSON.stringify([d.office, d.type, d.closed]), i]));
      const rank = (g) => dflt.get(JSON.stringify([g.office, g.type, g.closed])) ?? 1e9;
      return [...groups.values()]
        .sort((a, b) => rank(a) - rank(b) || (offices.get(a.office)?.i ?? 1e9) - (offices.get(b.office)?.i ?? 1e9) ||
          (types.get(a.type)?.i ?? 1e9) - (types.get(b.type)?.i ?? 1e9) || a.closed.localeCompare(b.closed))
        .map((g) => ({
          closed: g.closed,
          office: offices.get(g.office)?.o.name || g.office,
          type: types.get(g.type)?.t.label || g.type,
          numbers: g.numbers,
          loose: g.loose,
          note: notes.find((n) => n.scope === key && n.office === g.office && n.type === g.type && n.closed === g.closed)?.note || "",
        }));
    }
    // Older session format (entries / bagNumbers per print type).
    const data = NextSet.get(s, key), rows = [];
    for (const office of s.offices)
      for (const type of s.types) {
        const n = data.entries[office.id]?.[type.id] || 0;
        if (!n) continue;
        const numbers = (data.bagNumbers[office.id]?.[type.id] || []).map((x) => String(x).toUpperCase());
        rows.push({ closed: type.closed, office: office.name, type: type.label, numbers, loose: n - numbers.length, note: "" });
      }
    return rows;
  }

  async function build(s, key) {
    const destination = NextSet.list(s)[key];
    if (!destination) throw Error("Destination not found.");
    const rows = looseRows(s, key);
    const mailLists = (NextSet.get(s, key).mailLists || []).slice();
    // v2.4.0: Default ML Entries first, in their saved order (older templates after them); then the others.
    const hd = s.handoverDefaults || {}, mlKey = (f, t) => String(f).trim().toUpperCase() + "|" + String(t).trim().toUpperCase();
    const mlOrder = new Map();
    for (const d of [...(hd.defaultMLs || []), ...(hd.templates || [])]) if (d.scope === key && !mlOrder.has(mlKey(d.from_office, d.to_office))) mlOrder.set(mlKey(d.from_office, d.to_office), mlOrder.size);
    mailLists.forEach((m, i) => (m._i = i));
    mailLists.sort((a, b) => (mlOrder.get(mlKey(a.from, a.to)) ?? 1e9) - (mlOrder.get(mlKey(b.from, b.to)) ?? 1e9) || a._i - b._i);
    const loose = rows.reduce((n, r) => n + r.numbers.length + r.loose, 0),
      mls = mailLists.reduce((n, r) => n + r.mls, 0),
      covered = mailLists.reduce((n, r) => n + r.bags, 0),
      total = loose + covered;
    if (!loose && !mls) throw Error("Add bags or MLs for this destination before printing.");
    const doc = await PDFDocument.create();
    doc.setTitle("Mail List - " + destination + " - " + s.date + " - " + s.set);
    doc.setAuthor(s.dispatch);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    let page, y;
    const width = (t, size) => bold.widthOfTextAtSize(String(t), size);
    function text(t, x, top, size = SIZE) {
      // Fill + 0.28 pt outline: a heavier, solid black stroke without changing the font family.
      page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.FillAndOutline),
        setLineWidth(Math.min(0.32, size * 0.027)), setStrokingRgbColor(0, 0, 0));
      page.drawText(String(t), { x, y: top, size, font: bold, color: BLACK });
      page.pushOperators(popGraphicsState());
    }
    function wrap(value, w, size = SIZE) {
      const lines = [];
      for (const para of String(value ?? "").split(/\n/)) {
        let line = "";
        for (const word of para.split(/\s+/).filter(Boolean)) {
          if (width(word, size) > w) {
            if (line) lines.push(line);
            line = "";
            for (const c of word) {
              if (line && width(line + c, size) > w) { lines.push(line); line = c; } else line += c;
            }
          } else if (line && width(line + " " + word, size) > w) { lines.push(line); line = word; }
          else line += (line ? " " : "") + word;
        }
        lines.push(line);
      }
      return lines.length ? lines : [""];
    }
    const centered = (t, top, size) => text(t, (W - width(t, size)) / 2, top, size);
    const rule = (top, x1 = L, x2 = R, thickness = 0.9) =>
      page.drawLine({ start: { x: x1, y: top }, end: { x: x2, y: top }, thickness, color: BLACK });
    const box = (x, top, w, h, fill) =>
      page.drawRectangle({ x, y: top - h, width: w, height: h, borderWidth: 0.9, borderColor: BLACK, ...(fill ? { color: rgb(0.9, 0.9, 0.9) } : {}) });
    const date = s.date.split("-").reverse().join("-");
    function newPage() {
      page = doc.addPage([W, H]);
      if (doc.getPageCount() > 1) {
        const head = wrap("Mail List - To : " + destination + "   (Set Date : " + date + ", " + s.set + ")", R - L - 70, 10.5);
        head.forEach((t, i) => text(t, L, 806 - i * 13.5, 10.5));
        y = 806 - head.length * 13.5 - 4;
        rule(y);
        y -= 20;
        return;
      }
      centered("Department of Posts, India", 800, 16);
      const dispatch = wrap(s.dispatch, R - L, 14);
      dispatch.forEach((t, i) => centered(t, 777 - i * 17, 14));
      let top = 777 - (dispatch.length - 1) * 17 - 28;
      centered("Mail List", top, 17);
      top -= 13;
      rule(top);
      top -= 20;
      const dest = wrap("To : " + destination, R - L, 13);
      dest.forEach((t, i) => text(t, L, top - i * 16, 13));
      top -= dest.length * 16 + 6;
      text("Set Date : " + date, L, top, 12);
      const setText = "Set Name : " + s.set;
      text(setText, 300, top, Math.min(12, (12 * (R - 300)) / width(setText, 12)));
      const time = MailPDF.generatedLabel(s);
      if (time) { top -= 17; text(time, L, top, 10); }
      // v2.3.0: no summary lines under the header; totals are printed once, at the end.
      top -= 12;
      rule(top);
      y = top - 24;
    }
    function heading(title, heads, xs, continued) {
      text(title + (continued ? " (continued)" : ""), L, y, 12.5);
      y -= 9;
      const cells = heads.map((h, i) => wrap(h, xs[i + 1] - xs[i] - PAD * 2, 10.5));
      const h = Math.max(...cells.map((c) => c.length)) * 12.5 + 11;
      heads.forEach((_, i) => {
        box(xs[i], y, xs[i + 1] - xs[i], h, true);
        cells[i].forEach((t, j) => text(t, xs[i] + PAD, y - 15 - j * 12.5, 10.5));
      });
      y -= h;
    }
    function ensure(h, title, heads, xs) {
      if (y - h < BOTTOM) { newPage(); heading(title, heads, xs, true); return true; }
      return false;
    }
    function noteRow(note, xs) {
      const lines = wrap("Note : " + note, R - L - PAD * 2, 10);
      const h = lines.length * 13 + 9;
      return { h, draw() { box(L, y, R - L, h); lines.forEach((t, i) => text(t, L + PAD, y - 14 - i * 13, 10)); y -= h; } };
    }
    newPage();

    if (loose) {
      const title = "Loose Bags";
      heading(title, LOOSE_HEADS, LOOSE_X, false);
      const numberWidth = LOOSE_X[5] - LOOSE_X[4] - PAD * 2, colGap = 8;
      const pairFits = (a, b) => width(a, SIZE) + colGap + width(b, SIZE) <= numberWidth;
      for (const r of rows) {
        const parts = [];
        if (r.numbers.length) {
          // Two numbers per line when they fit; otherwise one per line (wrapped if very long).
          const lines = [];
          for (let i = 0; i < r.numbers.length; ) {
            const a = r.numbers[i], b = r.numbers[i + 1];
            if (b !== undefined && pairFits(a, b) && width(a, SIZE) <= (numberWidth - colGap) / 2 && width(b, SIZE) <= (numberWidth - colGap) / 2) {
              lines.push({ cells: [a, b], count: 2 }); i += 2;
            } else {
              const w = wrap(a, numberWidth);
              w.forEach((t, j) => lines.push({ cells: [t], count: j === w.length - 1 ? 1 : 0 }));
              i += 1;
            }
          }
          parts.push({ lines, count: r.numbers.length });
        }
        if (r.loose) parts.push({ lines: [], count: r.loose });
        parts.forEach((part, partIndex) => {
          let remaining = part.lines.slice(), first = true;
          do {
            const fixed = [r.closed, r.office, "", r.type + (first ? "" : " (cont.)"), ""].map((v, i) => (i === 2 || i === 4 ? [] : wrap(v, LOOSE_X[i + 1] - LOOSE_X[i] - PAD * 2)));
            const fixedLines = Math.max(1, ...fixed.map((c) => c.length));
            // Fit as many bag-number lines as the page allows; continue the rest on the next page.
            let room = Math.floor((y - BOTTOM - 10) / LEAD);
            if (room < Math.max(fixedLines, Math.min(remaining.length, 3))) { newPage(); heading(title, LOOSE_HEADS, LOOSE_X, true); room = Math.floor((y - BOTTOM - 10) / LEAD); }
            const take = remaining.splice(0, Math.max(0, Math.min(remaining.length, room)));
            const count = part.lines.length ? take.reduce((n, l) => n + l.count, 0) : part.count;
            const h = Math.max(fixedLines, take.length, 1) * LEAD + 10;
            const values = [fixed[0], fixed[1], [String(count)], fixed[3], []];
            values.forEach((lines, i) => {
              box(LOOSE_X[i], y, LOOSE_X[i + 1] - LOOSE_X[i], h);
              lines.forEach((t, j) => text(t, LOOSE_X[i] + PAD, y - 15 - j * LEAD));
            });
            take.forEach((line, j) => line.cells.forEach((t, c) => text(t, LOOSE_X[4] + PAD + c * ((numberWidth + colGap) / 2), y - 15 - j * LEAD)));
            y -= h;
            first = false;
          } while (remaining.length);
          if (partIndex === parts.length - 1 && r.note) {
            const n = noteRow(r.note);
            ensure(n.h, title, LOOSE_HEADS, LOOSE_X);
            n.draw();
          }
        });
      }
      if (y - 26 < BOTTOM) newPage();
      text("Loose Bags Subtotal : " + loose, L, y - 18, 11.5);
      y -= 36;
    }

    if (mailLists.length) {
      const title = "Mail Lists Handed Over";
      if (y - 90 < BOTTOM) newPage();
      heading(title, ML_HEADS, ML_X, false);
      for (const row of mailLists) {
        const values = [row.from, row.to, row.mls + " ML" + (row.mls === 1 ? "" : "s") + " with (" + row.bags + ") Bags"].map((v, i) => wrap(v, ML_X[i + 1] - ML_X[i] - PAD * 2, 11));
        const h = Math.max(...values.map((v) => v.length)) * 14.5 + 12;
        const n = row.note ? noteRow(row.note) : null;
        ensure(h + (n ? n.h : 0), title, ML_HEADS, ML_X);
        values.forEach((lines, i) => {
          box(ML_X[i], y, ML_X[i + 1] - ML_X[i], h);
          lines.forEach((t, j) => text(t, ML_X[i] + PAD, y - 16 - j * 14.5, 11));
        });
        y -= h;
        if (n) n.draw();
      }
      if (y - 26 < BOTTOM) newPage();
      text("MLs Subtotal : " + mls + "     Bags in MLs : " + covered, L, y - 18, 11.5);
      y -= 38;
    }

    if (y - 28 < BOTTOM) newPage();
    rule(y + 14, L, R, 0.9);
    text("Total Bags Handed Over : " + total, L, y - 4, 13.5);
    text("(Loose Bags " + loose + " + Bags in MLs " + covered + ")", L, y - 21, 10.5);
    const pages = doc.getPages();
    pages.forEach((p, i) => {
      page = p;
      rule(86);
      text("Prepared By", L, 62, 11.5);
      text("Received By", R - width("Received By", 11.5), 62, 11.5);
      const label = "Page " + (i + 1) + " of " + pages.length;
      text(label, (W - width(label, 9)) / 2, 22, 9);
    });
    return MailPDF.finish(doc, bold, bold);
  }
  return { build, looseRows };
})();
