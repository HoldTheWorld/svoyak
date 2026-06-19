import type { ThemeQuestion } from "./theme-types";

/** Стандартная «лесенка» баллов — уникальное значение на столбец */
export function standardValues(count: number): number[] {
  const presets: Record<number, number[]> = {
    1: [100],
    2: [100, 200],
    3: [100, 200, 500],
    4: [100, 200, 500, 800],
    5: [100, 200, 500, 800, 1000],
    6: [100, 200, 300, 500, 800, 1000],
    7: [100, 200, 300, 500, 700, 800, 1000],
    8: [100, 200, 300, 400, 500, 600, 800, 1000],
    9: [100, 200, 300, 400, 500, 600, 700, 800, 1000],
    10: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
  };
  if (presets[count]) return presets[count];
  return Array.from({ length: count }, (_, i) =>
    Math.min(1000, 100 + Math.round((900 * i) / Math.max(count - 1, 1)))
  );
}

/** Если в теме повторяются баллы — переназначить по лесенке (как в классической сетке) */
export function assignStandardValuesIfNeeded(
  questions: ThemeQuestion[]
): ThemeQuestion[] {
  const values = questions.map((q) => q.value);
  if (new Set(values).size === values.length) return questions;
  const ladder = standardValues(questions.length);
  return questions.map((q, i) => ({ ...q, value: ladder[i] }));
}
