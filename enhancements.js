(() => {
  "use strict";
  const GRADES = ["高3", "高2", "高1", "中3", "中2", "中1"];
  const $ = (id) => document.getElementById(id);
  const intValue = (id) => { const value = Number($(id)?.value ?? 0); return Number.isFinite(value) ? value : 0; };
  const pct = (n, d) => d > 0 ? `${(n / d * 100).toFixed(1)}％` : "0.0％";
  function readOperationalSummary() {
    const groups = intValue("totalGroups"), visitors = Number($("visitors")?.textContent || 0), tour = Number($("tourVisitors")?.textContent || 0), consultations = intValue("consultations"), departures = intValue("departures");
    return [["総来場", `${groups}組・${visitors}人`],["校内見学", `${tour}人（${pct(tour, visitors)}）`],["個別相談", `${consultations}人（${pct(consultations, visitors)}）`],["帰宅", `${departures}人（${pct(departures, visitors)}）`]];
  }
  function readCurrentAllocationCards() {
    const rows = new Map();
    document.querySelectorAll("#allocation .allocation-card").forEach((card) => {
      const grade = card.querySelector(".allocation-grade")?.textContent?.trim(); if (!grade) return;
      rows.set(grade, {regular: card.querySelector(".allocation-values")?.textContent?.trim() || "", beginner: card.querySelector(".allocation-beginner strong")?.textContent?.trim() || ""});
    });
    return rows;
  }
  function buildRows(cards) {
    return GRADES.map((grade, index) => {
      const total = intValue(`s${index}-total`), trainees = intValue(`s${index}-trainees`), allocation = cards.get(grade) || { regular: "", beginner: "" };
      return {grade, regular: allocation.regular || "なし", beginner: allocation.beginner || "なし", trainees: trainees ? `${trainees}名` : "なし", total: `${total}名`, hasData: total > 0 || trainees > 0 || Boolean(allocation.regular || allocation.beginner)};
    }).filter((row) => row.hasData);
  }
  function createGradeTable(rows) {
    const wrap = document.createElement("div"); wrap.className = "grade-summary-table-wrap";
    const table = document.createElement("table"); table.className = "grade-summary-table";
    const thead = document.createElement("thead"), headRow = document.createElement("tr");
    ["学年", "割当", "初心者", "研修生", "学年合計"].forEach((label) => { const th = document.createElement("th"); th.textContent = label; headRow.append(th); }); thead.append(headRow);
    const tbody = document.createElement("tbody");
    rows.forEach((row) => { const tr = document.createElement("tr"); [["学年", row.grade],["割当", row.regular],["初心者", row.beginner],["研修生", row.trainees],["学年合計", row.total]].forEach(([label, value], index) => { const td = document.createElement("td"); td.dataset.label = label; td.textContent = value; if (index === 0) td.className = "grade-cell"; if (index === 4) td.className = "total-cell"; tr.append(td); }); tbody.append(tr); });
    table.append(thead, tbody); wrap.append(table); return wrap;
  }
  function renderPreviewSummary() {
    const preview = $("preview"); if (!preview) return; let summary = $("preview-ops-summary");
    if (!summary) { summary = document.createElement("div"); summary.id = "preview-ops-summary"; summary.className = "preview-ops-summary"; preview.querySelector(".preview-hero")?.after(summary); }
    summary.replaceChildren();
    readOperationalSummary().forEach(([label, value]) => { const item = document.createElement("div"); item.className = "preview-ops-item"; const name = document.createElement("span"); name.textContent = label; const number = document.createElement("strong"); number.textContent = value; item.append(name, number); summary.append(item); });
  }
  function enhanceStudentAllocation() {
    const mode = document.querySelector('[name="mode"]:checked')?.value; if (mode !== "student") { $("preview-ops-summary")?.remove(); return; }
    const cards = readCurrentAllocationCards(); if (!cards.size && !GRADES.some((_, index) => intValue(`s${index}-total`) > 0)) return;
    const rows = buildRows(cards), allocation = $("allocation"), previewBody = $("preview-body"); if (allocation) allocation.replaceChildren(createGradeTable(rows)); if (previewBody) previewBody.replaceChildren(createGradeTable(rows));
    const previewTrainees = $("preview-trainees"); if (previewTrainees) previewTrainees.replaceChildren(); const trainees = $("trainees"); if (trainees) trainees.replaceChildren(); renderPreviewSummary();
  }
  const metrics = $("metrics"); if (metrics) new MutationObserver(() => queueMicrotask(enhanceStudentAllocation)).observe(metrics, { childList: true }); queueMicrotask(enhanceStudentAllocation);
})();