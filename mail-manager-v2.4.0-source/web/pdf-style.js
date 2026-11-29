/* v2.3.0 shared "Handover Mail List" print style: Helvetica-Bold in pure black with a thin outline
   (heavier on office printers), 10.5 pt body, grey table headers, 0.9 pt black borders. */
window.MailStyle = (() => {
  const P = PDFLib;
  const BLACK = P.rgb(0, 0, 0), GREY = P.rgb(0.9, 0.9, 0.9), BORDER = 0.9, BODY = 10.5, TITLE = 17;
  function draw(page, text, x, y, size, font) {
    page.pushOperators(P.pushGraphicsState(), P.setTextRenderingMode(P.TextRenderingMode.FillAndOutline),
      P.setLineWidth(Math.min(0.32, size * 0.027)), P.setStrokingRgbColor(0, 0, 0));
    page.drawText(String(text), { x, y, size, font, color: BLACK });
    page.pushOperators(P.popGraphicsState());
  }
  function wrap(value, font, size, width) {
    const lines = [];
    for (const para of String(value ?? "").split(/\n/)) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if (font.widthOfTextAtSize(word, size) > width) {
          if (line) lines.push(line);
          line = "";
          for (const c of word) {
            if (line && font.widthOfTextAtSize(line + c, size) > width) { lines.push(line); line = c; } else line += c;
          }
        } else if (line && font.widthOfTextAtSize(line + " " + word, size) > width) { lines.push(line); line = word; }
        else line += (line ? " " : "") + word;
      }
      lines.push(line);
    }
    return lines.length ? lines : [""];
  }
  return { draw, wrap, BLACK, GREY, BORDER, BODY, TITLE };
})();
