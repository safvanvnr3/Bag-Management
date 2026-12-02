/* Abstract PDFs (Receipt MMS / Section-RTN, MMS Despatch, Handover ML Despatch) in the Handover
   Mail List style.
   v2.4.0 column rule: the first column (From office / MMS / Destination) keeps a fixed width sized to
   its longest name (130-200 pt; longer names wrap) however many bag types there are. Bag-type columns
   share the remaining width (at least 38 pt each, 10.5 pt text is never reduced). If they do not fit
   in portrait the PDF uses landscape; if they still do not fit, the bag types are split into parts
   (Part 1 of N ...), each repeating the first column and the total column(s). */
window.AbstractPDF = (() => {
  const PAD = 5, LEAD = 13.5, BOTTOM = 104, MIN_NAME = 130, MAX_NAME = 200, MIN_NUM = 38, MAX_NUM = 78;
  function plan(spec, width) {
    const tail = spec.tail ?? 1, n = spec.columns.length, nTypes = n - 1 - tail;
    const all = [spec.columns, ...spec.rows, ...(spec.total ? [spec.total] : [])];
    const longest = Math.max(...all.map((r) => width(String(r[0] ?? ""))));
    const nameW = Math.min(MAX_NAME, Math.max(MIN_NAME, longest + PAD * 2 + 2));
    const need = (i) => Math.min(MAX_NUM, Math.max(MIN_NUM, ...all.map((r) => width(String(r[i] ?? "")) + PAD * 2),
      ...String(spec.columns[i]).split(/\s+/).map((w) => width(w) + PAD * 2)));
    const typeIdx = Array.from({ length: nTypes }, (_, k) => 1 + k), tailIdx = Array.from({ length: tail }, (_, k) => n - tail + k);
    const tailW = tailIdx.reduce((a, i) => a + need(i), 0);
    for (const landscape of [false, true]) {
      const tableW = (landscape ? 841.89 : 595.28) - 72, avail = tableW - nameW - tailW;
      const parts = [];
      let cur = [], used = 0;
      for (const i of typeIdx) {
        if (cur.length && used + need(i) > avail) { parts.push(cur); cur = []; used = 0; }
        cur.push(i); used += need(i);
      }
      parts.push(cur);
      if (parts.length === 1 || landscape) return { landscape, tableW, nameW, need, tailIdx, parts };
    }
  }
  async function build(spec) {
    const { PDFDocument, StandardFonts } = PDFLib, S = MailStyle;
    const doc = await PDFDocument.create(), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    doc.setTitle(spec.title + " - " + spec.set.date + " - " + spec.set.name);
    doc.setAuthor(spec.set.dispatch);
    const width = (t, size = S.BODY) => bold.widthOfTextAtSize(String(t), size);
    const P = plan(spec, width);
    const W = P.landscape ? 841.89 : 595.28, H = P.landscape ? 595.28 : 841.89, L = 36, R = W - 36;
    let p, y;
    const text = (t, x, yy, size = S.BODY) => S.draw(p, t, x, yy, size, bold);
    const wrap = (t, w, size = S.BODY) => S.wrap(t, bold, size, w);
    const rule = (yy) => p.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: S.BORDER, color: S.BLACK });
    const box = (x, top, w, h, fill) => p.drawRectangle({ x, y: top - h, width: w, height: h, borderWidth: S.BORDER, borderColor: S.BLACK, ...(fill ? { color: S.GREY } : {}) });
    const date = spec.set.date.split("-").reverse().join("-");
    let partLabel = "";
    function newPage() {
      p = doc.addPage([W, H]);
      if (doc.getPageCount() > 1) {
        text(spec.title + (partLabel ? " - " + partLabel : "") + " (continued) - Set Date : " + date + ", " + spec.set.name, L, H - 36, 10.5);
        y = H - 44; rule(y); y -= 20; return;
      }
      const c = (t, yy, size) => text(t, (W - width(t, size)) / 2, yy, size);
      c("Department of Posts, India", H - 42, 16);
      c(spec.set.dispatch, H - 64, 14);
      c(spec.title, H - 92, S.TITLE);
      rule(H - 105);
      text("Set Date : " + date, L, H - 126, 12);
      const st = "Set Name : " + spec.set.name;
      text(st, W / 2, H - 126, Math.min(12, (12 * (R - W / 2)) / width(st, 12)));
      let yy = H - 126;
      for (const l of spec.subtitle ? wrap(spec.subtitle, R - L, 10.5) : []) { yy -= 16; text(l, L, yy, 10.5); }
      yy -= 12; rule(yy); y = yy - 22;
    }
    function columnsFor(part) {
      const idx = [0, ...part, ...P.tailIdx];
      const base = idx.map((i, k) => (k === 0 ? P.nameW : P.need(i)));
      // Spread spare width over the number columns only (the first column keeps its fixed width).
      const spare = Math.max(0, P.tableW - base.reduce((a, b) => a + b, 0)), extra = idx.length > 1 ? spare / (idx.length - 1) : 0;
      const widths = base.map((w, k) => (k === 0 ? w : w + extra));
      const X = [L];
      widths.forEach((w) => X.push(X[X.length - 1] + w));
      return { idx, X };
    }
    function row(values, X, fill) {
      const cells = values.map((v, i) => wrap(String(v ?? ""), X[i + 1] - X[i] - PAD * 2));
      const h = Math.max(...cells.map((c) => c.length)) * LEAD + 10;
      return { h, draw() {
        cells.forEach((lines, i) => {
          const x = X[i], w = X[i + 1] - x;
          box(x, y, w, h, fill);
          lines.forEach((t, j) => text(t, i ? x + w - PAD - width(t) : x + PAD, y - 15 - j * LEAD));
        });
        y -= h;
      } };
    }
    const types = (part) => part.map((i) => spec.columns[i]).join(", ");
    P.parts.forEach((part, k) => {
      partLabel = P.parts.length > 1 ? "Part " + (k + 1) + " of " + P.parts.length : "";
      if (k === 0) newPage(); else { newPage(); }
      if (partLabel) { text(partLabel + (part.length ? " - bag types: " + types(part) : ""), L, y, 11.5); y -= 18; }
      const { idx, X } = columnsFor(part), pick = (r) => idx.map((i) => r[i]);
      const head = () => row(pick(spec.columns), X, true).draw();
      head();
      const body = spec.rows.length ? spec.rows : [["No entries", ...Array(spec.columns.length - 1).fill("")]];
      for (const r of [...body, ...(spec.total ? [spec.total] : [])]) {
        const x = row(pick(r), X, r === spec.total);
        if (y - x.h < BOTTOM) { newPage(); head(); }
        x.draw();
      }
    });
    if (spec.note) { if (y - 30 < BOTTOM) newPage(); for (const l of wrap(spec.note, R - L, 10)) { y -= 16; text(l, L, y, 10); } }
    const pages = doc.getPages();
    pages.forEach((pg, i) => {
      p = pg;
      p.drawLine({ start: { x: L, y: 86 }, end: { x: R, y: 86 }, thickness: S.BORDER, color: S.BLACK });
      text(spec.signLeft || "Prepared By", L, 62, 11.5);
      const right = spec.signRight || "Supervisor";
      text(right, R - width(right, 11.5), 62, 11.5);
      const label = "Page " + (i + 1) + " of " + pages.length;
      text(label, (W - width(label, 9)) / 2, 22, 9);
    });
    return doc.save();
  }
  return { build, plan };
})();
