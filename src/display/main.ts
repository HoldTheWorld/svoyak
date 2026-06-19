import type { GameState } from "../core/types";
import { GameClient } from "../shared/ws-client";
import { renderScoreboard, renderTimer } from "../shared/components";
import { playSound, stopSound, setupAudioUnlock, unlockAudio } from "../shared/audio";
import { fillDisplayStage } from "../shared/question-view";
import { isCatInBag, isModifierSpecial } from "../modules/special-questions/assign-specials";

const app = document.getElementById("app")!;
const scoreboard = document.getElementById("scoreboard")!;
const client = new GameClient("display");

setupAudioUnlock();

app.innerHTML = `<div class="display-center-screen"><h1>Ожидание начала игры</h1><p>Ведущий настраивает игру…</p></div>`;

let timerCleanup: (() => void) | undefined;
let prevFinalMusicPlaying = false;
let lastCatQuestionId: number | null = null;

client.connect().catch(() => {
  app.innerHTML = `<div class="display-center-screen">
    <h2>Нет связи с сервером</h2>
    <p>Запустите в терминале <code>npm run dev</code>, затем откройте
    <a href="http://localhost:5173/display.html">http://localhost:5173/display.html</a></p>
    <button class="btn" onclick="location.reload()">Обновить</button>
  </div>`;
});

client.onState((state) => {
  renderScoreboard(scoreboard, state.players, state.currentPickerId);
  renderTestBadge(state);
  handleSounds(state);
  render(state);
});

function renderTestBadge(state: GameState): void {
  let el = document.getElementById("test-mode-badge");
  if (!state.testMode) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = "test-mode-badge";
    el.className = "test-mode-badge";
    document.body.appendChild(el);
  }
  el.textContent = `ТЕСТ · ${state.testModeLimit}×${state.testModeLimit}`;
}

function handleSounds(state: GameState): void {
  const q = state.activeQuestion;
  if (
    q?.special === "cat-in-bag" &&
    state.phase === "regular-question" &&
    q.questionId !== lastCatQuestionId
  ) {
    playSound("catInBag");
    lastCatQuestionId = q.questionId;
  }
  if (state.phase === "final-question" && state.timer?.running) {
    if (!prevFinalMusicPlaying) playSound("finalRound", true);
    prevFinalMusicPlaying = true;
  } else if (prevFinalMusicPlaying) {
    stopSound("finalRound");
    prevFinalMusicPlaying = false;
  }
}

function render(state: GameState): void {
  timerCleanup?.();
  timerCleanup = undefined;

  if (state.phase !== "regular-question") {
    document.querySelectorAll(".cat-overlay-fullscreen").forEach((el) => el.remove());
  }

  switch (state.phase) {
    case "setup":
      app.innerHTML = `<div class="display-center-screen"><h1>Ожидание начала игры</h1><p>Ведущий настраивает игру…</p></div>`;
      break;
    case "regular-grid":
      renderGrid(state, false);
      break;
    case "regular-question":
    case "regular-scoring":
      renderQuestion(state);
      break;
    case "regular-round-summary":
      renderSummary(state, `Итоги раунда ${state.currentRegularRound}`);
      break;
    case "final-theme-pick":
      renderFinalThemes(state);
      break;
    case "final-betting":
      app.innerHTML = `<div class="display-center-screen"><h2>Финальный раунд</h2><p>Тема: <strong>${state.final?.selectedTheme ?? ""}</strong></p><p>Сделайте ставки (устно, не показывайте).</p></div>`;
      break;
    case "final-question":
      renderFinalQuestion(state);
      break;
    case "final-scoring":
      renderFinalScoring(state);
      break;
    case "final-winner":
      renderWinner(state);
      break;
    case "game-over":
      renderSummary(state, "Игра окончена");
      break;
    default:
      app.innerHTML = "";
  }

  if (
    state.lastMessage &&
    state.phase === "regular-grid" &&
    !state.activeQuestion
  ) {
    const banner = document.createElement("div");
    banner.className = "special-banner";
    banner.textContent = state.lastMessage;
    const mc = app.querySelector(".main-content");
    if (mc && !mc.querySelector(".special-banner")) mc.prepend(banner);
  }
}

function renderGrid(state: GameState, interactive: boolean): void {
  const table = document.createElement("table");
  table.className = "grid-table";
  const header = document.createElement("tr");
  header.appendChild(document.createElement("th"));
  const maxCols = Math.max(...state.grid.map((r) => r.length), 0);
  for (let c = 0; c < maxCols; c++) {
    const th = document.createElement("th");
    th.textContent = String(state.columnValues[c] ?? "");
    header.appendChild(th);
  }
  table.appendChild(header);

  state.themes.forEach((theme, ti) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.textContent = theme.title;
    tr.appendChild(th);
    const row = state.grid[ti] ?? [];
    for (let ci = 0; ci < maxCols; ci++) {
      const cell = row[ci];
      const td = document.createElement("td");
      if (!cell || cell.played || cell.isPadding) {
        td.className = "cell-empty";
        td.textContent = " ";
      } else {
        td.className = "cell-value";
        td.textContent = String(cell.value);
        if (interactive) td.classList.add("cell-selectable");
      }
      tr.appendChild(td);
    }
    table.appendChild(tr);
  });

  const wrap = document.createElement("div");
  wrap.className = "main-content display-grid-view";
  const picker = state.players.find((p) => p.id === state.currentPickerId);
  if (picker) {
    const hint = document.createElement("div");
    hint.className = "picker-inline";
    hint.textContent = `Выбирает: ${picker.name}`;
    wrap.appendChild(hint);
  }
  wrap.appendChild(table);
  app.innerHTML = "";
  app.appendChild(wrap);
}

function renderQuestion(state: GameState): void {
  const q = state.activeQuestion;
  if (!q) {
    app.innerHTML = `<div class="main-content"><p>Ожидание…</p></div>`;
    return;
  }

  document.querySelectorAll(".cat-overlay-fullscreen").forEach((el) => el.remove());

  const wrap = document.createElement("div");
  wrap.className = "main-content question-screen display-question-view";

  if (isModifierSpecial(q.special)) {
    const sp = document.createElement("div");
    sp.className = "special-announcement";
    sp.textContent = state.lastMessage ?? "";
    wrap.appendChild(sp);
    app.innerHTML = "";
    app.appendChild(wrap);
    return;
  }

  const showQuestion = state.questionVisibleToPlayers;

  if (!showQuestion && isCatInBag(q.special)) {
      const overlay = document.createElement("div");
      overlay.className = "cat-overlay-fullscreen";
      overlay.innerHTML =
        "<h1>Кот в мешке</h1><p>Вопрос нужно отдать другому игроку</p>";
      document.body.appendChild(overlay);
    app.innerHTML = "";
    app.appendChild(wrap);
    return;
  }

  if (state.lastMessage && isCatInBag(q.special)) {
    const sp = document.createElement("div");
    sp.className = "special-banner";
    sp.textContent = state.lastMessage;
    wrap.appendChild(sp);
  }

  const badge = document.createElement("div");
  badge.className = "value-badge";
  badge.textContent = `${q.themeTitle} — ${q.value}`;
  wrap.appendChild(badge);

  const stage = document.createElement("div");
  stage.className = "display-stage";
  fillDisplayStage(stage, q, state.answerVisibleToPlayers);
  wrap.appendChild(stage);

  if (q.themeDescription) {
    const desc = document.createElement("div");
    desc.className = "theme-description";
    desc.textContent = q.themeDescription;
    wrap.appendChild(desc);
  }

  const timerEl = document.createElement("div");
  timerEl.className = "display-timer";
  wrap.appendChild(timerEl);
  if (state.timer && showQuestion) {
    timerCleanup = renderTimer(timerEl, state.timer, () => {
      playSound("timerEnd");
    });
  }

  app.innerHTML = "";
  app.appendChild(wrap);
}

function renderFinalThemes(state: GameState): void {
  const f = state.final;
  if (!f) return;
  const wrap = document.createElement("div");
  wrap.className = "display-center-screen";
  wrap.innerHTML = "<h2>Финальный раунд — выбор темы</h2>";
  const list = document.createElement("div");
  list.className = "final-themes";
  for (const t of f.themes) {
    const card = document.createElement("div");
    card.className = "theme-card";
    if (f.eliminated.includes(t)) card.classList.add("eliminated");
    card.textContent = t;
    list.appendChild(card);
  }
  wrap.appendChild(list);
  app.innerHTML = "";
  app.appendChild(wrap);
}

function renderFinalQuestion(state: GameState): void {
  const f = state.final;
  const wrap = document.createElement("div");
  wrap.className = "main-content question-screen display-question-view";

  const badge = document.createElement("div");
  badge.className = "value-badge";
  badge.textContent = f?.selectedTheme ?? "Финал";
  wrap.appendChild(badge);

  const stage = document.createElement("div");
  stage.className = "display-stage";
  const text = document.createElement("div");
  text.className = "question-text";
  text.textContent = f?.question ?? "";
  stage.appendChild(text);
  wrap.appendChild(stage);

  const timerEl = document.createElement("div");
  timerEl.className = "display-timer";
  wrap.appendChild(timerEl);
  if (state.timer) {
    timerCleanup = renderTimer(timerEl, state.timer, () => {
      playSound("timerEnd");
      stopSound("finalRound");
    });
  }

  app.innerHTML = "";
  app.appendChild(wrap);
}

function renderFinalScoring(state: GameState): void {
  const f = state.final;
  const wrap = document.createElement("div");
  wrap.className = "display-center-screen";
  wrap.innerHTML = "<h2>Подведение итогов финала</h2>";

  const list = document.createElement("ul");
  list.className = "final-results-list";
  for (const r of f?.results ?? []) {
    const li = document.createElement("li");
    li.className = r.correct ? "final-result-correct" : "final-result-wrong";
    const sign = r.delta >= 0 ? "+" : "";
    li.innerHTML = `<span class="final-result-name">${r.name}</span>
      <span class="final-result-verdict">${r.correct ? "Верно" : "Неверно"}</span>
      <span class="final-result-delta">${sign}${r.delta}</span>
      <span class="final-result-score">${r.scoreAfter}</span>`;
    list.appendChild(li);
  }
  wrap.appendChild(list);

  app.innerHTML = "";
  app.appendChild(wrap);
}

function renderSummary(state: GameState, title: string): void {
  const wrap = document.createElement("div");
  wrap.className = "display-center-screen";
  wrap.innerHTML = `<h1>${title}</h1>`;
  const ul = document.createElement("ul");
  ul.className = "summary-list";
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  for (const p of sorted) {
    const li = document.createElement("li");
    li.textContent = `${p.name}: ${p.score}`;
    ul.appendChild(li);
  }
  wrap.appendChild(ul);
  app.innerHTML = "";
  app.appendChild(wrap);
}

function renderWinner(state: GameState): void {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  const win = sorted[0];
  app.innerHTML = `<div class="display-center-screen"><h1>Победитель</h1><p style="font-size:2.5rem">${win?.name ?? "—"}</p><p style="font-size:2rem;color:var(--cell-points)">${win?.score ?? 0} очков</p></div>`;
}
