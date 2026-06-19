import { createInitialState } from "./initial-state";
import { buildGridFromThemes, isPlayableCell, } from "../modules/regular-round/build-grid";
import { initFinalState, pickRandomQuestion, remainingThemes, } from "../modules/final-round/final-logic";
import { applySpecialModifier, getSpecialLabel, isCatInBag, isModifierSpecial, } from "../modules/special-questions/assign-specials";
let finalPackCache = null;
export function setFinalPackCache(pack) {
    finalPackCache = pack;
}
export function getState() {
    return state;
}
let state = createInitialState();
export function resetEngine() {
    state = createInitialState();
}
export function replaceState(next) {
    state = next;
}
export function dispatch(action) {
    state = reduce(state, action);
    return state;
}
function reduce(s, action) {
    switch (action.type) {
        case "SETUP_COMPLETE":
            return {
                ...s,
                ...action.payload,
                phase: s.grid.length > 0 ? "regular-grid" : "setup",
            };
        case "SET_PICKER": {
            const playerId = action.payload.playerId;
            if (!s.players.some((p) => p.id === playerId))
                return s;
            return { ...s, currentPickerId: playerId };
        }
        case "SELECT_CELL": {
            const { themeIndex, questionIndex } = action.payload;
            const cell = s.grid[themeIndex]?.[questionIndex];
            if (!isPlayableCell(cell))
                return s;
            const picker = s.currentPickerId;
            const isSpecial = !!cell.special;
            const isCat = isCatInBag(cell.special);
            return {
                ...s,
                phase: "regular-question",
                activeQuestion: {
                    ...cell,
                    gridThemeIndex: themeIndex,
                    gridColIndex: questionIndex,
                },
                questionVisibleToPlayers: !isSpecial,
                answerVisibleToPlayers: false,
                timer: null,
                scoringPoints: cell.value,
                selectedAnswerPlayerId: null,
                currentPickerId: picker,
                questionPickerId: picker,
                lastMessage: isCat
                    ? "Кот в мешке — вопрос нужно отдать!"
                    : cell.special
                        ? getSpecialLabel(cell.special)
                        : null,
            };
        }
        case "START_TIMER": {
            if (s.activeQuestion?.special &&
                isModifierSpecial(s.activeQuestion.special)) {
                return s;
            }
            const isFinal = s.phase === "final-question";
            const seconds = isFinal ? s.finalTimerSeconds : s.questionTimerSeconds;
            const totalMs = seconds * 1000;
            return {
                ...s,
                timer: { running: true, remainingMs: totalMs, totalMs },
            };
        }
        case "TICK_TIMER":
            return {
                ...s,
                timer: s.timer
                    ? {
                        ...s.timer,
                        remainingMs: action.payload.remainingMs,
                        running: action.payload.remainingMs > 0,
                    }
                    : null,
            };
        case "STOP_TIMER":
            return {
                ...s,
                timer: s.timer ? { ...s.timer, running: false, remainingMs: 0 } : null,
            };
        case "SHOW_QUESTION_TO_PLAYERS":
            if (s.activeQuestion?.special &&
                isModifierSpecial(s.activeQuestion.special)) {
                return s;
            }
            return { ...s, questionVisibleToPlayers: true };
        case "SHOW_ANSWER_TO_PLAYERS":
            return { ...s, answerVisibleToPlayers: true };
        case "SET_SCORING_PLAYER":
            return {
                ...s,
                selectedAnswerPlayerId: action.payload.playerId,
                scoringPoints: action.payload.points,
            };
        case "APPLY_SCORE": {
            if (!s.activeQuestion)
                return s;
            let players = [...s.players];
            const pickerId = s.currentPickerId;
            const special = s.activeQuestion.special;
            if (special && isModifierSpecial(special)) {
                if (pickerId) {
                    players = applySpecialModifier(players, pickerId, special);
                }
            }
            else if (s.selectedAnswerPlayerId) {
                players = applyPoints(players, s.selectedAnswerPlayerId, s.scoringPoints);
            }
            return finishRegularQuestion(s, players, pickerId);
        }
        case "APPLY_WRONG_ANSWER": {
            if (!s.activeQuestion || isModifierSpecial(s.activeQuestion.special)) {
                return s;
            }
            const { playerId, points } = action.payload;
            const delta = -Math.abs(points);
            const players = applyPoints([...s.players], playerId, delta);
            return finishRegularQuestion(s, players, s.currentPickerId, s.questionPickerId ?? s.currentPickerId);
        }
        case "NO_ONE_ANSWERED": {
            if (!s.activeQuestion)
                return s;
            const grid = markActiveQuestionPlayed(s);
            const nextPhase = allPlayed(grid) ? "regular-round-summary" : "regular-grid";
            return {
                ...s,
                grid,
                phase: nextPhase,
                activeQuestion: null,
                questionVisibleToPlayers: false,
                answerVisibleToPlayers: false,
                timer: null,
                currentPickerId: s.questionPickerId ?? s.currentPickerId,
                questionPickerId: null,
                selectedAnswerPlayerId: null,
                lastMessage: null,
            };
        }
        case "END_ROUND_EARLY":
            return {
                ...s,
                phase: "regular-round-summary",
                activeQuestion: null,
                questionVisibleToPlayers: false,
                answerVisibleToPlayers: false,
                timer: null,
                selectedAnswerPlayerId: null,
                lastMessage: null,
            };
        case "SKIP_ROUND":
            if (s.currentRegularRound >= s.totalRegularRounds) {
                if (s.gameMode === "classic" && !s.skipFinal) {
                    return startFinal(s);
                }
                return { ...s, phase: "game-over" };
            }
            return {
                ...s,
                currentRegularRound: s.currentRegularRound + 1,
                phase: "regular-grid",
                ...rebuildGrid(s),
                activeQuestion: null,
            };
        case "NEXT_REGULAR_ROUND":
            if (s.currentRegularRound < s.totalRegularRounds) {
                return {
                    ...s,
                    currentRegularRound: s.currentRegularRound + 1,
                    ...rebuildGrid(s),
                    phase: "regular-grid",
                    activeQuestion: null,
                };
            }
            return { ...s, phase: "regular-round-summary" };
        case "GO_TO_FINAL":
            if (s.gameMode === "classic" && !s.skipFinal) {
                return startFinal(s);
            }
            return { ...s, phase: "game-over" };
        case "FINAL_ELIMINATE_THEME": {
            if (!s.final)
                return s;
            const leftBefore = remainingThemes(s.final);
            if (leftBefore.length <= 1)
                return s;
            const eliminated = [...s.final.eliminated, action.payload.theme];
            const left = s.final.themes.filter((t) => !eliminated.includes(t));
            if (left.length === 1) {
                return {
                    ...s,
                    final: { ...s.final, eliminated, selectedTheme: left[0] },
                    phase: "final-betting",
                    lastMessage: `Тема финала: ${left[0]}`,
                };
            }
            return {
                ...s,
                final: { ...s.final, eliminated },
                lastMessage: `Исключена тема: ${action.payload.theme}`,
            };
        }
        case "FINAL_GO_TO_BETTING": {
            if (!s.final)
                return s;
            const left = remainingThemes(s.final);
            const theme = s.final.selectedTheme ?? left[0] ?? null;
            return {
                ...s,
                phase: "final-betting",
                final: { ...s.final, selectedTheme: theme },
            };
        }
        case "FINAL_CONFIRM_THEME": {
            if (!s.final || !finalPackCache)
                return s;
            const left = remainingThemes(s.final);
            const theme = s.final.selectedTheme ?? left[0];
            if (!theme)
                return s;
            const { question, answer } = pickRandomQuestion(finalPackCache, theme);
            return {
                ...s,
                final: {
                    ...s.final,
                    selectedTheme: theme,
                    question,
                    answer,
                    scoringIndex: 0,
                    results: [],
                },
                phase: "final-question",
            };
        }
        case "FINAL_START_QUESTION": {
            /* @deprecated — таймер запускается вручную через START_TIMER */
            return { ...s, phase: "final-question" };
        }
        case "FINAL_SET_BET": {
            if (!s.final)
                return s;
            return {
                ...s,
                final: {
                    ...s.final,
                    bets: { ...s.final.bets, [action.payload.playerId]: action.payload.bet },
                },
            };
        }
        case "FINAL_BEGIN_SCORING": {
            if (!s.final)
                return s;
            return {
                ...s,
                phase: "final-scoring",
                timer: s.timer ? { ...s.timer, running: false, remainingMs: 0 } : null,
                final: { ...s.final, scoringIndex: 0, results: [] },
            };
        }
        case "FINAL_SCORE_PLAYER": {
            if (!s.final)
                return s;
            const { playerId, bet, correct } = action.payload;
            const player = s.players.find((p) => p.id === playerId);
            if (!player)
                return s;
            const delta = correct ? bet : -bet;
            const players = s.players.map((p) => p.id === playerId ? { ...p, score: p.score + delta } : p);
            const scoreAfter = players.find((p) => p.id === playerId).score;
            const result = {
                playerId,
                name: player.name,
                bet,
                correct,
                delta,
                scoreAfter,
            };
            const results = [...s.final.results, result];
            const scoringIndex = s.final.scoringIndex + 1;
            const final = {
                ...s.final,
                bets: { ...s.final.bets, [playerId]: bet },
                results,
                scoringIndex,
            };
            if (scoringIndex >= s.players.length) {
                return { ...s, players, final, phase: "final-winner" };
            }
            return { ...s, players, final };
        }
        case "END_GAME":
            return { ...s, phase: "game-over" };
        default:
            return s;
    }
}
function startFinal(s) {
    const final = finalPackCache ? initFinalState(finalPackCache) : null;
    if (!final) {
        return { ...s, phase: "game-over", final: null, activeQuestion: null };
    }
    const left = remainingThemes(final);
    if (left.length === 1) {
        return {
            ...s,
            phase: "final-betting",
            final: { ...final, selectedTheme: left[0] },
            activeQuestion: null,
            lastMessage: `Тема финала: ${left[0]}`,
        };
    }
    return {
        ...s,
        phase: "final-theme-pick",
        final,
        activeQuestion: null,
    };
}
function finishRegularQuestion(s, players, pickerId, nextPickerOverride) {
    const nextPicker = nextPickerOverride ??
        s.selectedAnswerPlayerId ??
        s.questionPickerId ??
        pickerId ??
        s.players[0]?.id ??
        null;
    const grid = markActiveQuestionPlayed(s);
    const nextPhase = allPlayed(grid) ? "regular-round-summary" : "regular-grid";
    return {
        ...s,
        players,
        grid,
        phase: nextPhase,
        activeQuestion: null,
        questionVisibleToPlayers: false,
        answerVisibleToPlayers: false,
        timer: null,
        currentPickerId: nextPicker,
        questionPickerId: null,
        selectedAnswerPlayerId: null,
        lastMessage: null,
    };
}
function markActiveQuestionPlayed(s) {
    const q = s.activeQuestion;
    if (!q ||
        q.gridThemeIndex === undefined ||
        q.gridColIndex === undefined) {
        return s.grid;
    }
    return markPlayed(s.grid, q.gridThemeIndex, q.gridColIndex);
}
function markPlayed(grid, ti, qi) {
    return grid.map((row, ri) => row.map((cell, ci) => ri === ti && ci === qi ? { ...cell, played: true } : cell));
}
function applyPoints(players, id, delta) {
    return players.map((p) => p.id === id ? { ...p, score: p.score + delta } : p);
}
function allPlayed(grid) {
    return grid.every((row) => row.every((c) => c.isPadding || c.played));
}
function rebuildGrid(s) {
    const built = buildGridFromThemes(s.themes);
    return {
        grid: built.grid,
        columnValues: built.columnValues,
        gridColumnCount: built.columnCount,
    };
}
export function initRegularRound(themes, pickerId) {
    const built = buildGridFromThemes(themes);
    return {
        themes,
        grid: built.grid,
        columnValues: built.columnValues,
        gridColumnCount: built.columnCount,
        phase: "regular-grid",
        currentPickerId: pickerId,
        activeQuestion: null,
        questionVisibleToPlayers: false,
        answerVisibleToPlayers: false,
        timer: null,
    };
}
