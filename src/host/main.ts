import type { GameMode, GameState, ActiveQuestion } from "../core/types";
import { remainingThemes } from "../modules/final-round/final-logic";
import { GameClient, apiGet, apiPost } from "../shared/ws-client";
import { renderScoreboard, renderTimer } from "../shared/components";
import { playSound, stopSound, setupAudioUnlock, unlockAudio } from "../shared/audio";
import {
  appendQuestionBody,
  buildHostAnswerPanel,
} from "../shared/question-view";
import {
  getSpecialLabel,
  isCatInBag,
  isModifierSpecial,
} from "../modules/special-questions/assign-specials";

const app = document.getElementById("app")!;
const scoreboard = document.getElementById("scoreboard")!;
const client = new GameClient("host");

setupAudioUnlock();

let timerCleanup: (() => void) | undefined;
let prevTimerRunning = false;
let lastCatQuestionId: number | null = null;

client.connect().then(() => renderSetup()).catch(() => {
  app.innerHTML = `
    <div class="host-panel">
      <h2>Нет связи с сервером</h2>
      <p>Страница открыта, но игра не подключилась к backend.</p>
      <ol>
        <li>В терминале в папке <code>~/SVO</code> выполните: <code>npm run dev</code></li>
        <li>Дождитесь строки <code>SVO server http://localhost:3847</code></li>
        <li>Откройте именно <a href="http://localhost:5173/host.html">http://localhost:5173/host.html</a> (не файл с диска)</li>
      </ol>
      <p>Если порт занят: <code>lsof -ti :3847 | xargs kill -9</code> и снова <code>npm run dev</code></p>
      <button class="btn btn-primary" onclick="location.reload()">Повторить подключение</button>
    </div>`;
});

client.onState((state) => {
  const q = state.activeQuestion;
  if (
    q?.special === "cat-in-bag" &&
    state.phase === "regular-question" &&
    q.questionId !== lastCatQuestionId
  ) {
    playSound("catInBag");
    lastCatQuestionId = q.questionId;
  }
  if (state.phase !== "setup") {
    renderScoreboard(scoreboard, state.players, state.currentPickerId);
    renderGame(state);
  }
});

async function renderSetup(): Promise<void> {
  const files = await apiGet<{
    regular: string[];
    rounds?: string[];
    legacy?: string[];
    final: string[];
    themes?: string[];
  }>("/api/files");
  const roundOptions = [
    ...(files.rounds ?? []),
    ...(files.legacy ?? files.regular.filter((f) => !f.includes("/"))),
  ];
  const uniqueRounds = [...new Set(roundOptions)];
  let savedPlayers: { name: string; score?: number }[] = [];
  try {
    const pf = await apiGet<{ players: typeof savedPlayers }>("/api/players");
    savedPlayers = pf.players;
  } catch {
    /* empty */
  }

  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel host-setup";
  panel.innerHTML = `<h1>Настройка игры — Ведущий</h1>`;

  const modeSel = selectField("Режим игры", [
    { v: "classic", l: "Классический (раунды + финал)" },
    { v: "regular-only", l: "Только обычные раунды" },
  ]);

  const roundsInp = document.createElement("label");
  roundsInp.innerHTML = `Количество раундов: <input type="number" id="rounds" min="1" max="20" value="1" />`;

  const roundFilesWrap = document.createElement("div");
  roundFilesWrap.className = "round-files-wrap";
  roundFilesWrap.innerHTML = "<strong>Файл раунда для каждого раунда (rounds/*.json):</strong>";

  function buildRoundFileSelectors(): void {
    roundFilesWrap
      .querySelectorAll("label.round-file-row")
      .forEach((el) => el.remove());
    const n = Math.max(1, Number((document.getElementById("rounds") as HTMLInputElement)?.value) || 1);
    for (let i = 0; i < n; i++) {
      const label = document.createElement("label");
      label.className = "round-file-row";
      const opts = uniqueRounds
        .map(
          (f, idx) =>
            `<option value="${f}" ${idx === i % uniqueRounds.length ? "selected" : ""}>${f}</option>`
        )
        .join("");
      label.innerHTML = `Раунд ${i + 1}: <select class="round-pack-file">${opts}</select>`;
      roundFilesWrap.appendChild(label);
    }
  }
  buildRoundFileSelectors();
  roundsInp.querySelector("input")?.addEventListener("input", buildRoundFileSelectors);

  const finalSel = document.createElement("label");
  finalSel.innerHTML = `Файл финала: <select id="final-pack"><option value="">—</option>${files.final.map((f) => `<option value="${f}">${f}</option>`).join("")}</select>`;

  const specialInp = document.createElement("p");
  specialInp.className = "setup-hint";
  specialInp.textContent =
    "Спецвопросы — строка «Уловки» в файле раунда (specialThemePaths). Кот в мешке каждый раз случайный из обычных тем.";

  const resetLabel = document.createElement("label");
  resetLabel.innerHTML = `<input type="checkbox" id="reset-scores" checked /> Обнулить очки`;

  const testLabel = document.createElement("label");
  testLabel.innerHTML = `<input type="checkbox" id="test-mode" /> Тестовый режим (обрезать темы и вопросы)`;
  const testLimitLabel = document.createElement("label");
  testLimitLabel.id = "test-limit-wrap";
  testLimitLabel.innerHTML = `До скольки (тем и вопросов в теме): <input type="number" id="test-limit" min="1" max="5" value="3" disabled />`;
  testLabel.querySelector("input")?.addEventListener("change", (e) => {
    const on = (e.target as HTMLInputElement).checked;
    (document.getElementById("test-limit") as HTMLInputElement).disabled = !on;
  });

  const playersArea = document.createElement("div");
  playersArea.innerHTML = "<h3>Игроки</h3>";
  const list = document.createElement("div");
  list.id = "player-list";

  const addBtn = document.createElement("button");
  addBtn.className = "btn";
  addBtn.textContent = "+ Игрок";
  addBtn.onclick = () => addPlayerRow(list, "");

  const loadBtn = document.createElement("button");
  loadBtn.className = "btn";
  loadBtn.textContent = "Загрузить из players.json";
  loadBtn.onclick = () => {
    list.innerHTML = "";
    savedPlayers.forEach((p) => addPlayerRow(list, p.name));
  };

  const saveBtn = document.createElement("button");
  saveBtn.className = "btn";
  saveBtn.textContent = "Сохранить в players.json";
  saveBtn.onclick = async () => {
    const players = collectPlayers(list);
    await apiPost("/api/players", { players });
    alert("Сохранено");
  };

  if (savedPlayers.length) {
    savedPlayers.forEach((p) => addPlayerRow(list, p.name));
  } else {
    addPlayerRow(list, "");
  }

  playersArea.append(list, addBtn, loadBtn, saveBtn);

  const startBtn = document.createElement("button");
  startBtn.className = "btn btn-primary";
  startBtn.textContent = "Начать игру";
  startBtn.onclick = async () => {
    unlockAudio();
    const players = collectPlayers(list).filter((p) => p.name.trim());
    if (players.length < 1) {
      alert("Добавьте хотя бы одного игрока");
      return;
    }
    const gameMode = (document.getElementById("mode") as HTMLSelectElement)
      .value as GameMode;
    const totalRegularRounds = Number(
      (document.getElementById("rounds") as HTMLInputElement).value
    );
    const regularPackFiles = [
      ...document.querySelectorAll<HTMLSelectElement>(".round-pack-file"),
    ].map((sel) => sel.value);
    const finalPack = (document.getElementById("final-pack") as HTMLSelectElement)
      .value;
    const resetScores = (document.getElementById("reset-scores") as HTMLInputElement)
      .checked;
    const testMode = (document.getElementById("test-mode") as HTMLInputElement).checked;
    const testModeLimit = Number(
      (document.getElementById("test-limit") as HTMLInputElement).value
    );

    if (regularPackFiles.length < totalRegularRounds) {
      alert(`Выберите файл для каждого из ${totalRegularRounds} раундов`);
      return;
    }

    await apiPost("/api/start-game", {
      gameMode,
      totalRegularRounds,
      regularPackFiles,
      finalPackFile:
        gameMode === "classic"
          ? finalPack || "themes/финальный раунд/финал.json"
          : undefined,
      players,
      resetScores,
      testMode,
      testModeLimit,
    });
  };

  panel.append(
    modeSel,
    roundsInp,
    roundFilesWrap,
    finalSel,
    specialInp,
    resetLabel,
    testLabel,
    testLimitLabel,
    playersArea,
    startBtn
  );
  app.appendChild(panel);

  const modeSelect = document.getElementById("mode") as HTMLSelectElement;
  modeSelect?.addEventListener("change", () => {
    finalSel.style.display =
      modeSelect.value === "classic" ? "block" : "none";
  });
}

function selectField(
  label: string,
  options: { v: string; l: string }[]
): HTMLElement {
  const el = document.createElement("label");
  el.innerHTML = `${label}: <select id="mode">${options.map((o) => `<option value="${o.v}">${o.l}</option>`).join("")}</select>`;
  return el;
}

function addPlayerRow(list: HTMLElement, name: string): void {
  const row = document.createElement("div");
  row.innerHTML = `<input type="text" placeholder="Имя" value="${name}" class="player-name" />`;
  const rm = document.createElement("button");
  rm.className = "btn";
  rm.textContent = "×";
  rm.onclick = () => row.remove();
  row.appendChild(rm);
  list.appendChild(row);
}

function collectPlayers(list: HTMLElement): { name: string; score?: number }[] {
  return [...list.querySelectorAll<HTMLInputElement>(".player-name")].map((inp) => ({
    name: inp.value.trim(),
  }));
}

function renderGame(state: GameState): void {
  timerCleanup?.();
  timerCleanup = undefined;

  if (state.timer?.running && !prevTimerRunning) {
    /* host started timer locally via UI */
  }
  if (state.timer && !state.timer.running && state.timer.remainingMs === 0 && prevTimerRunning) {
    playSound("timerEnd");
  }
  prevTimerRunning = !!state.timer?.running;

  switch (state.phase) {
    case "regular-grid":
      renderHostGrid(state);
      break;
    case "regular-question":
      renderHostQuestion(state);
      break;
    case "regular-scoring":
      renderHostGrid(state);
      break;
    case "regular-round-summary":
      renderRoundSummary(state);
      break;
    case "final-theme-pick":
      renderHostFinalThemes(state);
      break;
    case "final-betting":
      renderHostFinalBetting(state);
      break;
    case "final-question":
      renderHostFinalQuestion(state);
      break;
    case "final-scoring":
      renderHostFinalScoring(state);
      break;
    case "final-winner":
      renderHostWinner(state);
      break;
    case "game-over":
      renderRoundSummary(state, true);
      break;
    default:
      break;
  }
}

function endRoundEarlyBtn(): HTMLButtonElement {
  return btn("Завершить раунд", () => client.dispatch({ type: "END_ROUND_EARLY" }));
}

function renderHostGrid(state: GameState): void {
  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";

  const picker = document.createElement("label");
  picker.innerHTML = `Кто выбирает: <select id="picker">${state.players.map((p) => `<option value="${p.id}" ${p.id === state.currentPickerId ? "selected" : ""}>${p.name}</option>`).join("")}</select>`;
  const pickerSelect = picker.querySelector("select")!;
  pickerSelect.onchange = () => {
    client.dispatch({
      type: "SET_PICKER",
      payload: { playerId: pickerSelect.value },
    });
  };

  const table = buildGridTable(state, true, (ti, qi) => {
    client.dispatch({ type: "SELECT_CELL", payload: { themeIndex: ti, questionIndex: qi } });
  });

  const endRound = endRoundEarlyBtn();

  if (state.testMode) {
    const badge = document.createElement("div");
    badge.className = "special-banner";
    badge.textContent = `ТЕСТ: до ${state.testModeLimit} тем × ${state.testModeLimit} вопросов`;
    panel.appendChild(badge);
  }

  panel.append(
    el(
      "h2",
      `Раунд ${state.currentRegularRound} / ${state.totalRegularRounds}${state.regularPackFile ? ` — ${state.regularPackFile}` : ""}`
    ),
    picker,
    table,
    endRound
  );
  app.appendChild(panel);
}

function renderHostQuestion(state: GameState): void {
  const q = state.activeQuestion!;
  if (isModifierSpecial(q.special)) {
    renderHostModifier(state, q);
    return;
  }

  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";

  if (isCatInBag(q.special)) {
    const cat = document.createElement("div");
    cat.className = "cat-overlay-fullscreen";
    cat.style.position = "relative";
    cat.style.inset = "auto";
    cat.style.marginBottom = "1rem";
    cat.style.borderRadius = "12px";
    cat.style.minHeight = "120px";
    cat.innerHTML =
      "<h1>Кот в мешке</h1><p>Вопрос нужно отдать другому игроку</p>";
    panel.appendChild(cat);
  }

  const split = document.createElement("div");
  split.className = "host-question-split";

  const questionCol = document.createElement("div");
  questionCol.className = "host-question-col";
  const questionLabel = document.createElement("div");
  questionLabel.className = "host-col-label";
  questionLabel.textContent = "Вопрос";
  questionCol.append(questionLabel);
  const questionBody = document.createElement("div");
  questionBody.className = "host-question-body";
  appendQuestionBody(questionBody, q);
  questionCol.appendChild(questionBody);

  const answerCol = document.createElement("div");
  answerCol.className = "host-answer-col";
  answerCol.appendChild(buildHostAnswerPanel(q));

  split.append(questionCol, answerCol);

  const questionHidden = isCatInBag(q.special) && !state.questionVisibleToPlayers;

  panel.append(
    el("h2", `${q.themeTitle} — ${q.value}`),
    state.lastMessage ? el("p", state.lastMessage) : document.createDocumentFragment(),
    split
  );

  if (questionHidden) {
    const showQ = btn("Показать вопрос игрокам", () =>
      client.dispatch({ type: "SHOW_QUESTION_TO_PLAYERS" })
    );
    showQ.className = "btn btn-primary";
    panel.append(showQ, endRoundEarlyBtn());
  } else {
    appendHostTimerControls(panel, state, { playEndSound: true });

    const showAns = btn("Показать ответ игрокам", () =>
      client.dispatch({ type: "SHOW_ANSWER_TO_PLAYERS" })
    );

    const controls = document.createElement("div");
    controls.className = "host-controls";
    for (const p of state.players) {
      const b = btn(
        p.id === state.selectedAnswerPlayerId ? `✓ ${p.name}` : p.name,
        () => {
          client.dispatch({
            type: "SET_SCORING_PLAYER",
            payload: { playerId: p.id, points: state.scoringPoints },
          });
        }
      );
      controls.appendChild(b);
    }

    const pointsInp = document.createElement("label");
    pointsInp.innerHTML = `Очки: <input type="number" id="points" value="${state.scoringPoints}" step="100" />`;

    const apply = btn("Верно — начислить", () => {
      const pts = Number((document.getElementById("points") as HTMLInputElement).value);
      const pid = state.selectedAnswerPlayerId;
      if (pid) {
        client.dispatch({
          type: "SET_SCORING_PLAYER",
          payload: { playerId: pid, points: pts },
        });
      }
      client.dispatch({ type: "APPLY_SCORE" });
    });

    const wrong = btn("Неверно — списать очки", () => {
      const pts = Number((document.getElementById("points") as HTMLInputElement).value);
      const pid = state.selectedAnswerPlayerId;
      if (!pid) {
        alert("Выберите игрока");
        return;
      }
      client.dispatch({
        type: "APPLY_WRONG_ANSWER",
        payload: { playerId: pid, points: pts },
      });
    });
    wrong.className = "btn btn-danger";

    const nobody = btn("Никто не ответил", () =>
      client.dispatch({ type: "NO_ONE_ANSWERED" })
    );

    panel.append(showAns, pointsInp, controls, apply, wrong, nobody, endRoundEarlyBtn());
  }

  app.appendChild(panel);
}

function renderHostModifier(state: GameState, q: ActiveQuestion): void {
  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel modifier-panel";

  const picker = state.players.find((p) => p.id === state.currentPickerId);
  panel.append(
    el("h2", "Специальный вопрос"),
    el("p", state.lastMessage ?? getSpecialLabel(q.special!)),
    el(
      "p",
      picker
        ? `Действует на: ${picker.name} (выбиравший вопрос)`
        : "Выберите игрока в списке «кто выбирает»"
    )
  );

  const apply = btn("Применить", () => client.dispatch({ type: "APPLY_SCORE" }));
  apply.className = "btn btn-primary";
  panel.appendChild(apply);
  panel.appendChild(endRoundEarlyBtn());
  app.appendChild(panel);
}


function renderRoundSummary(state: GameState, gameOver = false): void {
  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";
  panel.innerHTML = gameOver
    ? "<h2>Итоги</h2>"
    : `<h2>Итоги раунда ${state.currentRegularRound}</h2>`;
  const ul = document.createElement("ul");
  for (const p of state.players) {
    const li = document.createElement("li");
    li.textContent = `${p.name}: ${p.score}`;
    ul.appendChild(li);
  }
  panel.appendChild(ul);
  if (!gameOver && state.currentRegularRound < state.totalRegularRounds) {
    panel.appendChild(
      btn("Следующий раунд", () => client.dispatch({ type: "NEXT_REGULAR_ROUND" }))
    );
  }
  if (state.gameMode === "classic" && !gameOver) {
    panel.appendChild(btn("Перейти к финалу", () => client.dispatch({ type: "GO_TO_FINAL" })));
  }
  if (gameOver) {
    panel.appendChild(btn("Завершить", () => client.dispatch({ type: "END_GAME" })));
  }
  panel.appendChild(btn("Пропустить финал / завершить", () => client.dispatch({ type: "END_GAME" })));
  app.appendChild(panel);
}

function renderHostFinalThemes(state: GameState): void {
  const f = state.final!;
  const left = remainingThemes(f);
  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";
  panel.innerHTML = "<h2>Финал — исключение тем</h2>";

  if (left.length === 0) {
    panel.appendChild(
      el("p", "Все темы исключены. Перезапустите финал или начните игру заново.")
    );
    app.appendChild(panel);
    return;
  }

  const list = document.createElement("div");
  list.className = "final-themes";
  for (const t of left) {
    const card = document.createElement("div");
    card.className = "theme-card";
    card.textContent = t;
    if (left.length > 1) {
      const off = btn("Отключить", () =>
        client.dispatch({ type: "FINAL_ELIMINATE_THEME", payload: { theme: t } })
      );
      card.appendChild(off);
    }
    list.appendChild(card);
  }

  if (f.selectedTheme || left.length === 1) {
    panel.appendChild(
      btn("К ставкам", () => client.dispatch({ type: "FINAL_GO_TO_BETTING" }))
    );
  }

  panel.appendChild(list);
  app.appendChild(panel);
}

function renderHostFinalBetting(state: GameState): void {
  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";
  panel.innerHTML = `<h2>Ставки (тема: ${state.final?.selectedTheme})</h2>`;
  panel.appendChild(
    btn("Показать вопрос игрокам", () => {
      client.dispatch({ type: "FINAL_CONFIRM_THEME" });
    })
  );
  app.appendChild(panel);
}

function renderHostFinalQuestion(state: GameState): void {
  const f = state.final!;
  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";
  const answerBox = document.createElement("div");
  answerBox.className = "host-answer-box";
  answerBox.textContent = `Ответ: ${f.answer}`;
  panel.append(
    el("h2", f.selectedTheme ?? "Финал"),
    el("p", f.question),
    answerBox
  );
  appendHostTimerControls(panel, state, {
    playEndSound: true,
    onStart: () => playSound("finalRound", true),
    onStop: () => stopSound("finalRound"),
  });
  panel.append(
    btn("К результатам", () => {
      stopSound("finalRound");
      client.dispatch({ type: "STOP_TIMER" });
      client.dispatch({ type: "FINAL_BEGIN_SCORING" });
    })
  );
  app.appendChild(panel);
}

function renderHostFinalScoring(state: GameState): void {
  const f = state.final!;
  const idx = f.scoringIndex;
  const players = state.players;

  app.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "host-panel";
  panel.innerHTML = "<h2>Результаты финала</h2>";

  if (idx >= players.length) {
    panel.appendChild(el("p", "Все игроки подсчитаны. Переход к победителю…"));
    app.appendChild(panel);
    return;
  }

  const p = players[idx];
  const answerBox = document.createElement("div");
  answerBox.className = "host-answer-box";
  answerBox.textContent = `Ответ: ${f.answer}`;

  panel.append(
    el("p", `Игрок ${idx + 1} из ${players.length}: ${p.name}`),
    answerBox,
    el("p", "Введите ставку, озвучьте ответ игрока, затем отметьте верно или неверно.")
  );

  const betInp = document.createElement("input");
  betInp.type = "number";
  betInp.min = "0";
  betInp.placeholder = "Ставка";
  betInp.value = String(f.bets[p.id] ?? 0);
  betInp.style.marginRight = "0.75rem";
  panel.appendChild(betInp);

  const btnRow = document.createElement("div");
  btnRow.style.marginTop = "1rem";
  btnRow.style.display = "flex";
  btnRow.style.gap = "0.75rem";

  const scorePlayer = (correct: boolean) => {
    client.dispatch({
      type: "FINAL_SCORE_PLAYER",
      payload: {
        playerId: p.id,
        bet: Number(betInp.value) || 0,
        correct,
      },
    });
  };

  const correctBtn = btn("Верно", () => scorePlayer(true));
  correctBtn.classList.add("btn-correct");
  const wrongBtn = btn("Неверно", () => scorePlayer(false));
  wrongBtn.classList.add("btn-wrong");
  btnRow.append(correctBtn, wrongBtn);
  panel.appendChild(btnRow);

  if (f.results.length > 0) {
    const done = document.createElement("div");
    done.className = "host-final-done";
    done.innerHTML = "<strong>Уже подсчитано:</strong>";
    const ul = document.createElement("ul");
    for (const r of f.results) {
      const li = document.createElement("li");
      const sign = r.delta >= 0 ? "+" : "";
      li.textContent = `${r.name}: ${r.correct ? "верно" : "неверно"}, ${sign}${r.delta} → ${r.scoreAfter}`;
      ul.appendChild(li);
    }
    done.appendChild(ul);
    panel.appendChild(done);
  }

  app.appendChild(panel);
}

function renderHostWinner(state: GameState): void {
  renderRoundSummary(state, true);
}

function buildGridTable(
  state: GameState,
  clickable: boolean,
  onCell?: (ti: number, qi: number) => void
): HTMLTableElement {
  const table = document.createElement("table");
  table.className = "grid-table";
  const maxCols = Math.max(...state.grid.map((r) => r.length), 0);

  const header = document.createElement("tr");
  header.appendChild(document.createElement("th"));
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
      } else {
        td.className = "cell-value cell-selectable";
        td.textContent = String(cell.value);
        if (cell.special) td.title = cell.special;
        if (clickable && onCell) {
          td.onclick = () => onCell(ti, ci);
        }
      }
      tr.appendChild(td);
    }
    table.appendChild(tr);
  });
  return table;
}

function appendHostTimerControls(
  panel: HTMLElement,
  state: GameState,
  options: { playEndSound?: boolean; onStart?: () => void; onStop?: () => void } = {}
): void {
  const wrap = document.createElement("div");
  wrap.className = "host-timer-controls";

  wrap.appendChild(
    btn("▶ Запустить таймер", () => {
      options.onStart?.();
      client.dispatch({ type: "START_TIMER" });
    })
  );
  wrap.appendChild(
    btn("■ Остановить таймер", () => {
      options.onStop?.();
      client.dispatch({ type: "STOP_TIMER" });
    })
  );

  const timerHost = document.createElement("div");
  wrap.appendChild(timerHost);
  panel.appendChild(wrap);

  if (state.timer) {
    timerCleanup = renderTimer(timerHost, state.timer, () => {
      options.onStop?.();
      client.dispatch({ type: "STOP_TIMER" });
      if (options.playEndSound) playSound("timerEnd");
    });
  }
}

function btn(text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "btn";
  b.textContent = text;
  b.onclick = onClick;
  return b;
}

function el(tag: string, text: string): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
