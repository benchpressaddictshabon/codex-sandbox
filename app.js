"use strict";

// 保存先と評価項目を一か所に集約し、入力・表示処理で共通利用する。
const STORAGE_KEY = "sideBusinessIdeas";
const SCORE_FIELDS = [
  { key: "initialCost", label: "初期費用の低さ" },
  { key: "profitability", label: "収益性" },
  { key: "stockability", label: "ストック性" },
  { key: "sustainability", label: "継続しやすさ" },
  { key: "lowCompetition", label: "競争の少なさ" },
  { key: "automation", label: "自動化しやすさ" },
];

const form = document.querySelector("#idea-form");
const scoreFieldsContainer = document.querySelector("#score-fields");
const list = document.querySelector("#idea-list");
const emptyState = document.querySelector("#empty-state");
const tableWrapper = document.querySelector("#table-wrapper");
const submitButton = document.querySelector("#submit-button");
const cancelEditButton = document.querySelector("#cancel-edit");
const formStatus = document.querySelector("#form-status");

let ideas = loadIdeas();

// 評価項目の選択欄を同じ構造で生成する。
function createScoreFields() {
  SCORE_FIELDS.forEach(({ key, label }) => {
    const wrapper = document.createElement("div");
    wrapper.className = "score-field";

    const labelElement = document.createElement("label");
    labelElement.htmlFor = key;
    labelElement.textContent = label;

    const select = document.createElement("select");
    select.id = key;
    select.name = key;
    select.required = true;
    select.innerHTML = '<option value="">選択</option>';
    for (let score = 1; score <= 5; score += 1) {
      const option = document.createElement("option");
      option.value = String(score);
      option.textContent = `${score}点`;
      select.append(option);
    }

    const error = document.createElement("p");
    error.id = `${key}-error`;
    error.className = "error-message";

    wrapper.append(labelElement, select, error);
    scoreFieldsContainer.append(wrapper);
  });
}

// 壊れた保存データがあっても画面を利用できるよう、安全な配列だけを読み込む。
function loadIdeas() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    console.warn("保存データを読み込めませんでした。", error);
    return [];
  }
}

function saveIdeas() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ideas));
    return true;
  } catch (error) {
    console.warn("データを保存できませんでした。", error);
    formStatus.textContent = "ブラウザへの保存に失敗しました。空き容量や設定を確認してください。";
    return false;
  }
}

function getScores(source = form.elements) {
  return SCORE_FIELDS.map(({ key }) => Number(source[key].value));
}

function calculateScores(scores) {
  const total = scores.reduce((sum, score) => sum + score, 0);
  return { total, average: (total / SCORE_FIELDS.length).toFixed(1) };
}

function updateScorePreview() {
  const scores = getScores();
  const complete = scores.every((score) => score >= 1 && score <= 5);
  const result = complete ? calculateScores(scores) : { total: "—", average: "—" };
  document.querySelector("#total-preview").textContent = result.total;
  document.querySelector("#average-preview").textContent = result.average;
}

// 各入力欄に日本語の検証結果を表示する。
function validateForm() {
  let valid = true;
  const rules = [
    { id: "name", message: "アイデア名を入力してください。" },
    { id: "description", message: "概要を入力してください。" },
    ...SCORE_FIELDS.map(({ key, label }) => ({ id: key, message: `${label}を1～5点で選択してください。`, custom: (element) => /^[1-5]$/.test(element.value) })),
  ];

  rules.forEach(({ id, message, custom }) => {
    const element = document.getElementById(id);
    const hasValue = element.value.trim() !== "";
    const fieldValid = hasValue && (custom ? custom(element) : element.checkValidity());
    document.getElementById(`${id}-error`).textContent = fieldValid ? "" : message;
    element.setAttribute("aria-invalid", String(!fieldValid));
    valid = valid && fieldValid;
  });
  return valid;
}

function getFormIdea() {
  const scores = Object.fromEntries(SCORE_FIELDS.map(({ key }) => [key, Number(form.elements[key].value)]));
  return {
    id: form.elements["idea-id"].value || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: form.elements.name.value.trim(),
    description: form.elements.description.value.trim(),
    scores,
  };
}

function resetForm() {
  form.reset();
  form.elements["idea-id"].value = "";
  submitButton.textContent = "アイデアを登録";
  cancelEditButton.hidden = true;
  document.querySelectorAll("[aria-invalid]").forEach((element) => element.removeAttribute("aria-invalid"));
  document.querySelectorAll(".error-message").forEach((element) => { element.textContent = ""; });
  document.querySelector("#description-count").textContent = "0";
  updateScorePreview();
}

// textContentを使って、保存されたユーザー入力をHTMLとして解釈させずに表示する。
function createCell(content, className = "") {
  const cell = document.createElement("td");
  cell.textContent = content;
  if (className) cell.className = className;
  return cell;
}

function renderIdeas() {
  list.replaceChildren();
  emptyState.hidden = ideas.length > 0;
  tableWrapper.hidden = ideas.length === 0;
  document.querySelector("#idea-count").textContent = String(ideas.length);

  ideas.forEach((idea) => {
    const row = document.createElement("tr");
    const titleCell = document.createElement("td");
    const name = document.createElement("span");
    name.className = "idea-name";
    name.textContent = idea.name;
    const description = document.createElement("span");
    description.className = "idea-description";
    description.title = idea.description;
    description.textContent = idea.description;
    titleCell.append(name, description);

    const scoreValues = SCORE_FIELDS.map(({ key }) => idea.scores[key]);
    const { total, average } = calculateScores(scoreValues);
    row.append(titleCell);
    scoreValues.forEach((score) => row.append(createCell(String(score), "score-pill-cell")));
    row.querySelectorAll(".score-pill-cell").forEach((cell) => {
      const pill = document.createElement("span");
      pill.className = "score-pill";
      pill.textContent = cell.textContent;
      cell.replaceChildren(pill);
    });
    row.append(createCell(`${total}点`, "total-cell"), createCell(average));

    const actions = document.createElement("td");
    actions.className = "actions";
    [["編集", "edit"], ["削除", "delete"]].forEach(([text, action]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `action-button ${action === "delete" ? "delete-button" : ""}`;
      button.dataset.action = action;
      button.dataset.id = idea.id;
      button.textContent = text;
      button.setAttribute("aria-label", `${idea.name}を${text}`);
      actions.append(button);
    });
    row.append(actions);
    list.append(row);
  });
}

function startEdit(idea) {
  form.elements["idea-id"].value = idea.id;
  form.elements.name.value = idea.name;
  form.elements.description.value = idea.description;
  SCORE_FIELDS.forEach(({ key }) => { form.elements[key].value = idea.scores[key]; });
  submitButton.textContent = "変更を保存";
  cancelEditButton.hidden = false;
  formStatus.textContent = "編集中です。内容を変更して保存してください。";
  document.querySelector("#description-count").textContent = String(idea.description.length);
  updateScorePreview();
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  form.elements.name.focus({ preventScroll: true });
}

createScoreFields();
renderIdeas();
updateScorePreview();

form.addEventListener("input", (event) => {
  if (event.target.id === "description") document.querySelector("#description-count").textContent = String(event.target.value.length);
  if (event.target.matches("select")) updateScorePreview();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  formStatus.textContent = "";
  if (!validateForm()) {
    form.querySelector('[aria-invalid="true"]').focus();
    return;
  }

  const idea = getFormIdea();
  const existingIndex = ideas.findIndex(({ id }) => id === idea.id);
  const previousIdeas = [...ideas];
  if (existingIndex >= 0) ideas[existingIndex] = idea;
  else ideas.push(idea);

  if (!saveIdeas()) {
    ideas = previousIdeas;
    return;
  }
  renderIdeas();
  resetForm();
  formStatus.textContent = existingIndex >= 0 ? "変更を保存しました。" : "アイデアを登録しました。";
});

list.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const idea = ideas.find(({ id }) => id === button.dataset.id);
  if (!idea) return;

  if (button.dataset.action === "edit") {
    startEdit(idea);
    return;
  }
  if (window.confirm(`「${idea.name}」を削除しますか？`)) {
    const previousIdeas = ideas;
    ideas = ideas.filter(({ id }) => id !== idea.id);
    if (!saveIdeas()) {
      ideas = previousIdeas;
      return;
    }
    renderIdeas();
    if (form.elements["idea-id"].value === idea.id) resetForm();
    formStatus.textContent = "アイデアを削除しました。";
  }
});

cancelEditButton.addEventListener("click", () => {
  resetForm();
  formStatus.textContent = "編集を取り消しました。";
});
