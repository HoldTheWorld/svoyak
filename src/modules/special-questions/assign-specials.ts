import type { Player } from "../../core/types";
import type { SpecialType, Theme, ThemeQuestion } from "../themes/theme-types";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isCatInBag(special?: SpecialType): boolean {
  return special === "cat-in-bag";
}

export function isModifierSpecial(special?: SpecialType): boolean {
  return !!special && special !== "cat-in-bag";
}

/** Случайно подставить в «кота в мешке» вопросы из обычных тем раунда (оригиналы не трогаем) */
export function assignRandomCatInBagQuestions(
  regularThemes: Theme[],
  specialThemes: Theme[]
): Theme[] {
  const pool: ThemeQuestion[] = regularThemes.flatMap((t) =>
    t.questions.map((q) => ({ ...q }))
  );
  if (!pool.length || !specialThemes.length) return specialThemes;

  const picks = shuffle(pool);

  return specialThemes.map((theme) => ({
    ...theme,
    questions: theme.questions.map((q) => {
      if (!isCatInBag(q.special) || !picks.length) return q;
      const pick = picks.pop()!;
      return {
        ...q,
        format: pick.format,
        questionText: pick.questionText,
        answerText: pick.answerText,
        questionImage: pick.questionImage,
        answerImage: pick.answerImage,
      };
    }),
  }));
}

export function getSpecialLabel(special: SpecialType): string {
  switch (special) {
    case "cat-in-bag":
      return "Кот в мешке — вопрос нужно отдать другому игроку";
    case "modifier-free-500":
    case "modifier-free-1000":
      return "Попроси до 500 халявных баллов — главное обоснуй";
    case "modifier-minus-600":
    case "modifier-minus-1000":
      return "Списывается 600 баллов";
    case "modifier-invert-sign":
      return "Знак баллов меняется на противоположный";
    default:
      return special;
  }
}

export function applySpecialModifier(
  players: Player[],
  targetId: string,
  special: SpecialType
): Player[] {
  const list = players.map((p) => ({ ...p }));
  switch (special) {
    case "modifier-invert-sign": {
      const p = list.find((x) => x.id === targetId);
      if (p) p.score = -p.score;
      return list;
    }
    case "modifier-minus-600":
    case "modifier-minus-1000":
      return applyPoints(list, targetId, -600);
    case "modifier-free-500":
    case "modifier-free-1000":
      return applyPoints(list, targetId, 500);
    default:
      return list;
  }
}

function applyPoints(players: Player[], id: string, delta: number): Player[] {
  return players.map((p) =>
    p.id === id ? { ...p, score: p.score + delta } : p
  );
}
