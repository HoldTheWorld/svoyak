import type { FinalGamePack, Theme } from "../themes/theme-types";

function clampTestLimit(limit: number): number {
  return Math.min(5, Math.max(1, Math.round(limit)));
}

export function trimRegularThemes(themes: Theme[], limit: number): Theme[] {
  const n = clampTestLimit(limit);
  return themes.slice(0, n).map((theme) => ({
    ...theme,
    questions: theme.questions.slice(0, n),
  }));
}

export function trimFinalPack(pack: FinalGamePack, limit: number): FinalGamePack {
  const n = clampTestLimit(limit);
  const themeNames = [...new Set(pack.final_round.map((e) => e.theme))].slice(0, n);
  const allowed = new Set(themeNames);
  return {
    ...pack,
    final_round: pack.final_round.filter((e) => allowed.has(e.theme)),
  };
}
