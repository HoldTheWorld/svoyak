import type { ActiveQuestion, Theme, ThemeQuestion } from "../themes/theme-types";
import { gridColumnCount } from "../themes/normalize-theme.js";
import { standardValues } from "../themes/normalize-theme-values.js";

function resolveColumnCount(themes: Theme[]): number {
  const longest = themes.length
    ? Math.max(...themes.map((t) => t.questions.length))
    : 0;
  return Math.max(gridColumnCount(themes), longest);
}

export interface BuiltGrid {
  grid: ActiveQuestion[][];
  columnValues: number[];
  columnCount: number;
}

export function themeQuestionToActive(
  theme: Theme,
  q: ThemeQuestion,
  valueOverride?: number
): ActiveQuestion {
  const showAnswerText = q.format === "text-text" || q.format === "image-text-from-name";
  const showAnswerImage = q.format === "image-image";

  return {
    themeId: theme.id,
    themeTitle: theme.title,
    themeDescription: theme.description,
    themeSlug: theme.slug,
    questionId: q.id,
    value: valueOverride ?? q.value,
    format: q.format,
    text: q.questionText,
    answer: q.answerText,
    questionImageUrl: q.questionImage,
    answerImageUrl: q.answerImage,
    showAnswerText,
    showAnswerImage,
    special: q.special,
    played: false,
    isPadding: false,
  };
}

/** Сетка: в каждом столбце одни и те же баллы; короткие темы дополняются пустыми ячейками */
export function buildGridFromThemes(themes: Theme[]): BuiltGrid {
  const maxCols = resolveColumnCount(themes);
  const columnValues = standardValues(maxCols);

  const grid = themes.map((theme) => {
    const row: ActiveQuestion[] = theme.questions.map((q, colIndex) =>
      themeQuestionToActive(theme, q, columnValues[colIndex])
    );

    while (row.length < maxCols) {
      row.push(createPaddingCell(theme, row.length));
    }

    return row;
  });

  return { grid, columnValues, columnCount: maxCols };
}

function createPaddingCell(theme: Theme, colIndex: number): ActiveQuestion {
  return {
    themeId: theme.id,
    themeTitle: theme.title,
    themeDescription: theme.description,
    themeSlug: theme.slug,
    questionId: -1,
    value: 0,
    format: "text-text",
    text: "",
    answer: "",
    showAnswerText: false,
    showAnswerImage: false,
    played: true,
    isPadding: true,
  };
}

export function isPlayableCell(cell: ActiveQuestion | undefined): boolean {
  return !!cell && !cell.isPadding && !cell.played;
}
