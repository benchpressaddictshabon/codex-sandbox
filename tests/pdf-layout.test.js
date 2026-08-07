const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const sandbox = { window: {}, TextEncoder, Blob, console, setTimeout };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync("vendor/simple-pdf.js", "utf8"), sandbox);
const grades = ["高3", "高2", "高1", "中3", "中2", "中1"];
const assignmentGroups = grades.map((grade) => ({
  grade,
  regular: [{ people: 3, staff: 7 }, { people: 4, staff: 3 }],
  beginners: [{ people: 2, staff: 1 }],
}));
const layout = sandbox.window.SimplePDF.calculateLayout({
  assignmentGroups,
  traineesLine: grades.map((grade) => `${grade} 1名`).join(" ｜ "),
});
assert.equal(layout.pageCount, 1);
assert.equal(layout.rows.length, 12);
assert.equal(layout.fits, true);
assert.ok(layout.rows.every((row, index, rows) => index === 0 || row.y - rows[index - 1].y >= 58));
assert.ok(layout.summaryY < layout.footerY);
console.log("PDF最大ケースレイアウトテスト: A4縦1ページ内に重なりなく収まります");
