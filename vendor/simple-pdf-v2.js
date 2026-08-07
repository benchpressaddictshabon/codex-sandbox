/* SimplePDF V2 - 学年別表と来場サマリーを追加。教員モードは従来版へ委譲する。 */
(function (global) {
  "use strict";
  const legacy = global.SimplePDF;
  const PAGE = { width: 1240, height: 1754, top: 56, footer: 1660 };
  const GRADES = ["高3", "高2", "高1", "中3", "中2", "中1"];
  function bytes(text) { return new TextEncoder().encode(text); }
  function concat(parts) { const output = new Uint8Array(parts.reduce((size, part) => size + part.length, 0)); let offset = 0; parts.forEach((part) => { output.set(part, offset); offset += part.length; }); return output; }
  function dataBytes(url) { const raw = atob(url.split(",")[1]); const output = new Uint8Array(raw.length); for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index); return output; }
  function buildPdf(jpeg, width, height) {
    const chunks = [], offsets = [0];
    const add = (value) => chunks.push(typeof value === "string" ? bytes(value) : value);
    const size = () => chunks.reduce((total, chunk) => total + chunk.length, 0);
    const object = (number, body) => { offsets[number] = size(); add(`${number} 0 obj\n${body}\nendobj\n`); };
    add("%PDF-1.4\n%âãÏÓ\n"); object(1, "<< /Type /Catalog /Pages 2 0 R >>"); object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>"); object(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
    offsets[4] = size(); add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); add(jpeg); add("\nendstream\nendobj\n");
    const command = "q 595 0 0 842 0 0 cm /Im0 Do Q"; object(5, `<< /Length ${command.length} >>\nstream\n${command}\nendstream`); const xref = size(); add("xref\n0 6\n0000000000 65535 f \n"); for (let index = 1; index <= 5; index += 1) add(`${String(offsets[index]).padStart(10, "0")} 00000 n \n`); add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`); return new Blob([concat(chunks)], { type: "application/pdf" });
  }
  async function waitForFonts() { if (!document.fonts) return; try { await Promise.race([Promise.all([document.fonts.load("400 16px NotoJP"), document.fonts.load("700 16px NotoJP")]), new Promise((resolve) => setTimeout(resolve, 1500))]); } catch (error) { console.warn("Noto Sans JPの読み込みを待機できませんでした。", error); } }
  function pct(n, d) { return d > 0 ? `${(n / d * 100).toFixed(1)}％` : "0.0％"; }
  function intInput(id) { const value = Number(document.getElementById(id)?.value ?? 0); return Number.isFinite(value) ? value : 0; }
  function numberText(id) { const value = Number(document.getElementById(id)?.textContent ?? 0); return Number.isFinite(value) ? value : 0; }
  function formatParts(parts) { return (parts || []).length ? parts.map((part) => `${part.people}人 × ${part.staff}名`).join(" ｜ ") : "なし"; }
  function collectStudentRows(data) {
    return GRADES.map((grade, index) => { const group = (data.assignmentGroups || []).find((item) => item.grade === grade) || { regular: [], beginners: [] }; const total = intInput(`s${index}-total`), trainees = intInput(`s${index}-trainees`); return { grade, regular: formatParts(group.regular), beginner: formatParts(group.beginners), trainees: trainees ? `${trainees}名` : "なし", total: `${total}名`, hasData: total > 0 || trainees > 0 || group.regular.length > 0 || group.beginners.length > 0 }; }).filter((row) => row.hasData);
  }
  function collectOps(data) { const groups = intInput("totalGroups"), visitors = numberText("visitors"), tour = Number(data.count || 0), consultations = intInput("consultations"), departures = intInput("departures"); return [["総来場", `${groups}組・${visitors}人`],["校内見学", `${tour}人（${pct(tour, visitors)}）`],["個別相談", `${consultations}人（${pct(consultations, visitors)}）`],["帰宅", `${departures}人（${pct(departures, visitors)}）`]]; }
  function calculateLayout(rowCount) { const tableHeaderY = 525, firstRowY = 575, rowHeight = 72, tableBottom = firstRowY + rowCount * rowHeight, summaryY = tableBottom + 28; return { tableHeaderY, firstRowY, rowHeight, tableBottom, summaryY, footerY: PAGE.footer, pageCount: 1, fits: summaryY + 70 < 1575 }; }
  async function create(data) {
    const isStudent = /校内案内担当：生徒/.test(data.meta || "");
    if (!isStudent) { if (!legacy?.create) throw new Error("従来PDF生成処理を利用できません。"); return legacy.create(data); }
    await waitForFonts(); const rows = collectStudentRows(data), ops = collectOps(data), layout = calculateLayout(rows.length); if (!layout.fits) throw new Error("学年別割当表がA4縦1ページの描画領域を超えています。");
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d"); canvas.width = PAGE.width; canvas.height = PAGE.height; context.fillStyle = "#fff"; context.fillRect(0, 0, PAGE.width, PAGE.height); context.textBaseline = "top";
    const setFont = (size, bold = false) => { context.font = `${bold ? 700 : 400} ${size}px NotoJP, 'Noto Sans JP', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', Meiryo, sans-serif`; };
    const drawFit = (text, x, y, maxWidth, baseSize, minSize = 17, bold = false, align = "left") => { let size = baseSize; setFont(size, bold); while (size > minSize && context.measureText(text).width > maxWidth) { size -= 1; setFont(size, bold); } context.textAlign = align; context.fillText(text, x, y); };
    context.fillStyle = "#16202a"; context.textAlign = "center"; setFont(48, true); context.fillText(data.title, PAGE.width / 2, PAGE.top); setFont(23); context.fillStyle = "#53606b"; context.fillText(data.meta, PAGE.width / 2, 122);
    context.fillStyle = "#16202a"; setFont(31, true); context.fillText("校内見学参加者", PAGE.width / 2, 190); setFont(96, true); context.fillText(String(data.count), PAGE.width / 2 - 18, 238); context.textAlign = "left"; setFont(34, true); context.fillText("名", PAGE.width / 2 + 112, 305);
    const summaryBoxes = [{ x: 82, y: 375, w: 520, item: ops[0] },{ x: 638, y: 375, w: 520, item: ops[1] },{ x: 82, y: 432, w: 520, item: ops[2] },{ x: 638, y: 432, w: 520, item: ops[3] }];
    summaryBoxes.forEach(({ x, y, w, item }) => { context.fillStyle = "#f6f8fa"; context.fillRect(x, y, w, 46); context.fillStyle = "#53606b"; drawFit(item[0], x + 12, y + 10, 95, 19, 17, true); context.fillStyle = "#16202a"; drawFit(item[1], x + 112, y + 8, w - 126, 22, 18, true); });
    const columns = [{ label: "学年", x: 90, width: 90 },{ label: "割当", x: 188, width: 405 },{ label: "初心者", x: 610, width: 270 },{ label: "研修生", x: 895, width: 140 },{ label: "学年合計", x: 1045, width: 120 }];
    context.fillStyle = "#eef2f5"; context.fillRect(82, layout.tableHeaderY - 8, 1076, 42); context.fillStyle = "#53606b"; columns.forEach((col) => drawFit(col.label, col.x, layout.tableHeaderY, col.width, 20, 17, true));
    rows.forEach((row, index) => { const y = layout.firstRowY + index * layout.rowHeight; context.strokeStyle = "#d5dce2"; context.lineWidth = 2; context.beginPath(); context.moveTo(82, y + 51); context.lineTo(1158, y + 51); context.stroke(); context.fillStyle = "#173f69"; drawFit(row.grade, 90, y, 82, 26, 21, true); context.fillStyle = "#16202a"; drawFit(row.regular, 188, y, 405, 23, 17, true); drawFit(row.beginner, 610, y, 270, 21, 17, true); drawFit(row.trainees, 895, y, 140, 22, 18, true); drawFit(row.total, 1158, y, 110, 24, 19, true, "right"); });
    context.fillStyle = "#16202a"; drawFit(data.summary || "", 82, layout.summaryY, 1076, 22, 18, true); context.fillStyle = "#53606b"; drawFit(data.footer || "", 80, layout.footerY, 1080, 20, 17, false);
    return buildPdf(dataBytes(canvas.toDataURL("image/jpeg", 0.94)), PAGE.width, PAGE.height);
  }
  global.SimplePDF = { ...(legacy || {}), create, calculateSummaryLayout: calculateLayout };
  global.SimplePDFV2 = { calculateLayout };
}(window));