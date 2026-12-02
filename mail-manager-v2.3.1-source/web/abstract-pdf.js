/* v2.3.0 Abstract PDFs (Receipt MMS / Section-RTN, MMS Despatch, Handover ML Despatch) in the
   Handover Mail List style. Wide tables switch to A4 landscape; long tables continue on new pages. */
window.AbstractPDF = (() => {
  const PAD = 5, LEAD = 13.5, BOTTOM = 104;
  async function build(spec) {
    const { PDFDocument, StandardFonts } = PDFLib, S = MailStyle;
    const landscape = spec.columns.length > 9;
    const W = landscape ? 841.89 : 595.28, H = landscape ? 595.28 : 841.89, L = 36, R = W - 36;
    const doc = await PDFDocument.create(), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    doc.setTitle(spec.title + " - " + spec.set.date + " - " + spec.set.name);
    doc.setAuthor(spec.set.dispatch);
    let p, y;
    const width = (t, size) => bold.widthOfTextAtSize(String(t), size);
    const text = (t, x, yy, size = S.BODY) => S.draw(p, t, x, yy, size, bold);
    const wrap = (t, w, size = S.BODY) => S.wrap(t, bold, size, w);
    const rule = (yy) => p.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: S.BORDER, color: S.BLACK });
    const box = (x, top, w, h, fill) => p.drawRectangle({ x, y: top - h, width: w, height: h, borderWidth: S.BORDER, borderColor: S.BLACK, ...(fill ? { color: S.GREY } : {}) });
    const date = spec.set.date.split("-").reverse().join("-");
    // Column widths: first (name) column gets the rest; numeric columns sized to their header.
    const n = spec.columns.length, numW = Math.max(46, Math.min(78, (R - L) * 0.55 / Math.max(1, n - 1)));
    const X = [L, R - numW * (n - 1)];
    for (let i = 1; i < n; i++) X.push(X[i] + numW);
    function newPage() {
      p = doc.addPage([W, H]);
      if (doc.getPageCount() > 1) {
        text(spec.title + " (continued) - Set Date : " + date + ", " + spec.set.name, L, H - 36, 10.5);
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
    function row(values, fill) {
      const cells = values.map((v, i) => wrap(String(v ?? ""), X[i + 1] - X[i] - PAD * 2));
      const h = Math.max(...cells.map((c) => c.length)) * LEAD + 10;
      return { h, draw() {
        cells.forEach((lines, i) => {
          const x = X[i], w = X[i + 1] - x;
          box(x, y, w, h, fill);
          lines.forEach((t, j) => text(t, i ? x + w - PAD - width(t, S.BODY) : x + PAD, y - 15 - j * LEAD));
        });
        y -= h;
      } };
    }
    newPage();
    const head = row(spec.columns, true);
    head.draw();
    const body = spec.rows.length ? spec.rows : [["No entries", ...Array(n - 1).fill("")]];
    for (const r of [...body, ...(spec.total ? [spec.total] : [])]) {
      const isTotal = r === spec.total, x = row(r, isTotal);
      if (y - x.h < BOTTOM) { newPage(); row(spec.columns, true).draw(); }
      x.draw();
    }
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
  return { build };
})();
