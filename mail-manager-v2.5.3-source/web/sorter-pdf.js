/* MMS Bag Sorter PDFs in the v2.3.0 "Handover Mail List" style (bold black text, grey table headers,
   black borders, Handed Over By / Received By and Page X of Y on every page).
   - Mail List: SlNo | Bag Number | Closed By | Closed To, all accepted unique bags.
   - MMS-wise Bag Count Report: two columns per page (Office | Bag Count); MMS groups fill the left
     column, then the right column, then the next page. */
"use strict";
window.SorterPDF = (() => {
  const W = 595.28, H = 841.89, L = 36, R = W - 36, BOTTOM = 104, PAD = 5, LEAD = 13.5;
  async function build(kind, batch, master, header) {
    const model = MMSSorter.view(batch, master);
    if (model.review) throw Error("Resolve invalid rows and conflicting duplicates before generating a PDF.");
    if (batch.files.some((f) => f.error)) throw Error("Remove or successfully re-import failed files before generating a PDF.");
    if (!model.accepted.length) throw Error("No accepted bags to export.");
    if (kind === "mail" && (!header?.from?.trim() || !header?.to?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(header.date || "")))
      throw Error("From Office, To Office and Set Date are required.");
    if (kind !== "mail" && kind !== "counts") throw Error("Unknown PDF kind.");
    const { PDFDocument, StandardFonts } = PDFLib, S = MailStyle;
    const doc = await PDFDocument.create(), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const title = kind === "mail" ? "Mail List" : "MMS-wise Bag Count Report";
    let p, y;
    const width = (t, size) => bold.widthOfTextAtSize(String(t), size);
    const text = (t, x, yy, size = S.BODY) => {
      try { S.draw(p, t, x, yy, size, bold); }
      catch (e) { throw Error("PDF office names must use characters supported by the English print font. Check the source text."); }
    };
    const wrap = (t, w, size = S.BODY) => S.wrap(t, bold, size, w);
    const centered = (t, yy, size) => text(t, (W - width(t, size)) / 2, yy, size);
    const rule = (yy, x1 = L, x2 = R) => p.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: S.BORDER, color: S.BLACK });
    const box = (x, top, w, h, fill) => p.drawRectangle({ x, y: top - h, width: w, height: h, borderWidth: S.BORDER, borderColor: S.BLACK, ...(fill ? { color: S.GREY } : {}) });
    const date = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s.split("-").reverse().join("-") : s || "");
    const setDate = date(kind === "mail" ? header.date : master.date);
    function newPage() {
      p = doc.addPage([W, H]);
      if (doc.getPageCount() > 1) {
        const head = wrap(title + (kind === "mail" ? " - To : " + header.to : " - " + batch.name) + "   (Set Date : " + setDate + ")", R - L, 10.5);
        head.forEach((t, i) => text(t, L, 806 - i * 13.5, 10.5));
        y = 806 - head.length * 13.5 - 4;
        rule(y);
        y -= 20;
        return;
      }
      centered("Department of Posts, India", 800, 16);
      const disp = wrap(master.dispatch, R - L, 14);
      disp.forEach((t, i) => centered(t, 777 - i * 17, 14));
      let top = 777 - (disp.length - 1) * 17 - 28;
      centered(title, top, S.TITLE);
      top -= 13;
      rule(top);
      top -= 20;
      const lines = kind === "mail" ? ["From : " + header.from, "To : " + header.to] : ["Batch : " + batch.name];
      for (const l of lines) for (const t of wrap(l, R - L, 12.5)) { text(t, L, top, 12.5); top -= 16; }
      top -= 2;
      text("Set Date : " + setDate, L, top, 12);
      top -= 12;
      rule(top);
      y = top - 24;
    }
    newPage();

    if (kind === "mail") {
      const X = [L, L + 44, L + 166, L + 345, R], heads = ["SlNo", "Bag Number", "Closed By", "Closed To"];
      const head = () => { heads.forEach((h, i) => { box(X[i], y, X[i + 1] - X[i], 24, true); text(h, X[i] + PAD, y - 16); }); y -= 24; };
      head();
      model.accepted.forEach((r, i) => {
        const cells = [String(i + 1), r.bag, r.from, r.to].map((v, c) => wrap(v, X[c + 1] - X[c] - PAD * 2));
        const h = Math.max(...cells.map((c) => c.length)) * LEAD + 10;
        if (h > 600) throw Error("An office name is too long to print. Review the row.");
        if (y - h < BOTTOM) { newPage(); text(title + " (continued)", L, y, 12.5); y -= 9; head(); }
        cells.forEach((lines, c) => { box(X[c], y, X[c + 1] - X[c], h); lines.forEach((t, j) => text(t, X[c] + PAD, y - 15 - j * LEAD)); });
        y -= h;
      });
      if (y - 30 < BOTTOM) newPage();
      rule(y - 8);
      text("Total Bags : " + model.accepted.length, L, y - 28, 13.5);
    } else {
      // Two columns: [Office | Bag Count] on the left half and on the right half of each page.
      const GAP = 18, CW = (R - L - GAP) / 2, NUM = 62;
      const groups = [...model.groups.filter((g) => g.rows.length), ...(model.unmatched.length ? [{ name: "UNMATCHED OFFICES", rows: model.unmatched }] : [])];
      let col = 0, top0 = y, x0 = L;
      const nextColumn = () => {
        if (col === 0) { col = 1; x0 = L + CW + GAP; y = top0; }
        else { newPage(); col = 0; x0 = L; top0 = y; }
      };
      const fits = (h) => y - h >= BOTTOM;
      const cells = (a, b, fill, size = S.BODY) => {
        const lines = wrap(a, CW - NUM - PAD * 2, size), h = lines.length * LEAD + 10;
        if (!fits(h)) return false;
        box(x0, y, CW - NUM, h, fill); box(x0 + CW - NUM, y, NUM, h, fill);
        lines.forEach((t, j) => text(t, x0 + PAD, y - 15 - j * LEAD, size));
        text(String(b), x0 + CW - NUM + PAD, y - 15, size);
        y -= h;
        return true;
      };
      const heading = (name, cont) => {
        const lines = wrap(name + (cont ? " (continued)" : ""), CW, 11.5), h = lines.length * 14 + 6 + 24;
        if (!fits(h + 24)) nextColumn();
        lines.forEach((t, j) => text(t, x0, y - j * 14, 11.5));
        y -= lines.length * 14 + 4;
        cells("Office", "Bag Count", true);
      };
      for (const g of groups) {
        const counts = new Map();
        for (const r of g.rows) counts.set(r.officeName, (counts.get(r.officeName) || 0) + 1);
        heading(g.name, false);
        for (const [office, n] of counts) if (!cells(office, n, false)) { nextColumn(); heading(g.name, true); cells(office, n, false); }
        if (!cells("MMS TOTAL", g.rows.length, true)) { nextColumn(); heading(g.name, true); cells("MMS TOTAL", g.rows.length, true); }
        y -= 16;
      }
      if (!fits(46)) nextColumn();
      text("GRAND TOTAL : " + model.accepted.length + " BAGS", x0, y - 6, 13.5);
      text("Matched " + (model.accepted.length - model.unmatched.length) + " | Unmatched " + model.unmatched.length + " | Duplicates " + model.duplicates, x0, y - 24, 9.5);
    }
    const pages = doc.getPages();
    pages.forEach((pg, i) => {
      p = pg;
      rule(86);
      text("Handed Over By", L, 62, 11.5);
      text("Received By", R - width("Received By", 11.5), 62, 11.5);
      const label = "Page " + (i + 1) + " of " + pages.length;
      text(label, (W - width(label, 9)) / 2, 22, 9);
    });
    doc.setTitle(title);
    doc.setAuthor(master.dispatch);
    return doc.save();
  }
  return { build };
})();
