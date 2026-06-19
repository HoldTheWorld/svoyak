import type { FinalGamePack, FinalState } from "../../core/types";

export function initFinalState(pack: FinalGamePack): FinalState {
  const themes = [...new Set(pack.final_round.map((e) => e.theme))];
  return {
    themes,
    eliminated: [],
    selectedTheme: null,
    question: "",
    answer: "",
    bets: {},
    scoringIndex: 0,
    results: [],
  };
}

export function remainingThemes(final: FinalState): string[] {
  return final.themes.filter((t) => !final.eliminated.includes(t));
}

export function pickRandomQuestion(
  pack: FinalGamePack,
  theme: string
): { question: string; answer: string } {
  const pool = pack.final_round.filter((e) => e.theme === theme);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return { question: pick.question, answer: pick.answer };
}
