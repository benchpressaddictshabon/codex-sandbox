/* SimplePDF 1.1.0 - MIT License. A4縦1ページの運営票をCanvasからPDF化する。 */
(function (global) {
  "use strict";
  const PAGE = { width: 1240, height: 1754, top: 58, bottom: 1670 };

  function bytes(text) { return new TextEncoder().encode(text); }
  function concat(parts) {
    const output = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
    let offset = 0;
    parts.forEach((part) => { output.set(part, offset); offset += part.length; });
    return output;
  }
  function dataBytes(url) {
    const raw = atob(url.split(",")[1]);
    const output = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index);
    return output;
  }

  // PDFオブジェクトはPageを1つだけ作成し、2ページ目を構造上生成しない。
  function buildPdf(jpeg, width, height) {
    const chunks = [], offsets = [0];
    const add = (value) => chunks.push(typeof value === "string" ? bytes(value) : value);
    const size = () => chunks.reduce((total, chunk) => total + chunk.length, 0);
    const object = (number, body) => { offsets[number] = size(); add(`${number} 0 obj\n${body}\nendobj\n`); };
    add("%PDF-1.4\n%âãÏÓ\n");
    object(1, "<< /Type /Catalog /Pages 2 0 R >>");
    object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    object(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
    offsets[4] = size();
    add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    add(jpeg); add("\nendstream\nendobj\n");
    const command = "q 595 0 0 842 0 0 cm /Im0 Do Q";
    object(5, `<< /Length ${command.length} >>\nstream\n${command}\nendstream`);
    const xref = size();
    add("xref\n0 6\n0000000000 65535 f \n");
    for (let index = 1; index <= 5; index += 1) add(`${String(offsets[index]).padStart(10, "0")} 00000 n \n`);
    add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob([concat(chunks)], { type: "application/pdf" });
  }

  async function waitForFonts() {
    if (!document.fonts) return false;
    try {
      await Promise.race([
        Promise.all([document.fonts.load("400 16px NotoJP"), document.fonts.load("700 16px NotoJP")]),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      return document.fonts.check("400 16px NotoJP");
    } catch (error) {
      console.warn("Noto Sans JPを読み込めないため、日本語システムフォントを使用します。", error);
      return false;
    }
  }

  function calculateLayout(data) {
    const rows = [];
    (data.assignmentGroups || []).forEach((group) => {
      if (group.regular.length) rows.push({ kind: "regular", label: group.grade, parts: group.regular });
      if (group.beginners.length) rows.push({ kind: "beginner", label: "初心者", parts: group.beginners });
    });
    const rowHeight = 58;
    const startY = 535;
    const allocationBottom = startY + rows.length * rowHeight;
    const traineesY = data.traineesLine ? allocationBottom + 30 : allocationBottom;
    const summaryY = traineesY + (data.traineesLine ? 72 : 26);
    return {
      rows: rows.map((row, index) => ({ ...row, y: startY + index * rowHeight })),
      traineesY,
      summaryY,
      footerY: 1664,
      fits: summaryY + 54 < 1608,
      pageCount: 1,
    };
  }

  function formatParts(parts) {
    return parts.map((part) => `${part.people}人 × ${part.staff}名`).join("  ｜  ");
  }

  async function create(data) {
    await waitForFonts();
    const layout = calculateLayout(data);
    if (!layout.fits) throw new Error("割当内容がA4縦1ページの描画領域を超えています。");
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
    canvas.width = PAGE.width; canvas.height = PAGE.height;
    context.fillStyle = "#fff"; context.fillRect(0, 0, PAGE.width, PAGE.height);
    context.fillStyle = "#16202a"; context.textBaseline = "top";
    const font = (size, bold = false) => { context.font = `${bold ? 700 : 400} ${size}px NotoJP, 'Noto Sans JP', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', Meiryo, sans-serif`; };

    context.textAlign = "center";
    font(48, true); context.fillText(data.title, PAGE.width / 2, PAGE.top);
    font(24); context.fillStyle = "#48545e"; context.fillText(data.meta, PAGE.width / 2, 126);
    context.fillStyle = "#16202a";
    font(33, true); context.fillText("校内見学参加者", PAGE.width / 2, 205);
    font(104, true); context.fillText(String(data.count), PAGE.width / 2 - 22, 258);
    font(36, true); context.textAlign = "left"; context.fillText("名", PAGE.width / 2 + 102, 335);

    font(32, true); context.fillText("校内案内割当", 82, 465);
    layout.rows.forEach((row) => {
      const labelX = row.kind === "beginner" ? 128 : 90;
      font(row.kind === "beginner" ? 25 : 29, true);
      context.fillStyle = row.kind === "beginner" ? "#3f4c57" : "#173f69";
      context.fillText(row.label, labelX, row.y);
      font(28, true); context.fillStyle = "#16202a";
      context.fillText(formatParts(row.parts), 300, row.y);
      if (row.kind === "regular") {
        context.strokeStyle = "#d5dce2"; context.lineWidth = 2;
        context.beginPath(); context.moveTo(88, row.y + 48); context.lineTo(1152, row.y + 48); context.stroke();
      }
    });

    if (data.traineesLine) {
      font(27, true); context.fillStyle = "#173f69"; context.fillText("研修生", 90, layout.traineesY);
      font(25, true); context.fillStyle = "#16202a"; context.fillText(data.traineesLine, 230, layout.traineesY);
      font(20); context.fillStyle = "#5b6672"; context.fillText("来場者割当0人・帯同参加", 230, layout.traineesY + 35);
    }
    font(23, true); context.fillStyle = "#16202a"; context.fillText(data.summary, 90, layout.summaryY);
    font(21); context.fillStyle = "#4c5660"; context.fillText(data.footer, 80, layout.footerY);
    return buildPdf(dataBytes(canvas.toDataURL("image/jpeg", 0.94)), PAGE.width, PAGE.height);
  }

  global.SimplePDF = { create, calculateLayout, formatParts };
}(window));
