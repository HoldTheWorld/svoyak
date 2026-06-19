import { getState, replaceState } from "../src/core/game-engine.js";
import { initRegularRound } from "../src/core/game-engine.js";
import { assignRandomCatInBagQuestions } from "../src/modules/special-questions/assign-specials.js";
import { trimRegularThemes } from "../src/modules/test-mode/trim-pack.js";
import { loadRoundFromFile } from "../src/modules/themes/load-theme.js";
export function loadRegularRoundPack(
  dataDir: string,
  roundNumber: number
): boolean {
  const state = getState();
  const file =
    state.roundFiles[roundNumber - 1] ??
    state.regularPackFiles[roundNumber - 1];
  if (!file) return false;

  const { themes: rawThemes, specialThemes, questionTimerSeconds } =
    loadRoundFromFile(dataDir, file);

  let themeList = rawThemes;
  if (state.testMode) {
    themeList = trimRegularThemes(themeList, state.testModeLimit);
  }
  const specials = assignRandomCatInBagQuestions(themeList, specialThemes);
  const themes = [...themeList, ...specials];
  const roundInit = initRegularRound(themes, state.currentPickerId);

  replaceState({
    ...getState(),
    ...roundInit,
    currentRegularRound: roundNumber,
    themes,
    questionTimerSeconds,
    regularPackFile: file,
    activeQuestion: null,
    answerVisibleToPlayers: false,
    timer: null,
    lastMessage: null,
  });
  return true;
}
