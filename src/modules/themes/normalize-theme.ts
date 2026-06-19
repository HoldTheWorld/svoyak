import path from "path";
import type {
  QuestionFormat,
  Theme,
  ThemePackRaw,
  ThemeQuestion,
  ThemeQuestionRaw,
} from "./theme-types";
import { assignStandardValuesIfNeeded } from "./normalize-theme-values.js";

const IMAGE_EXTS = [".jpg", ".jpeg", ".webp", ".png", ".gif"];

export function inferQuestionFormat(pack: ThemePackRaw): QuestionFormat {
  if (pack.format) return pack.format;

  const sample = pack.questions[0];
  if (!sample) return "text-text";

  if (pack.type === "image" || sample.question_image) {
    if (sample.answer_text || sample.answer) return "image-text-from-name";
    if (sample.answer_image) return "image-image";
    return "image-image";
  }

  return "text-text";
}

export function answerFromImageFilename(filename: string): string {
  const base = path.basename(filename, path.extname(filename));
  const withoutId = base.replace(/^\d+[-_.]?/, "");
  return decodeURIComponent(withoutId.replace(/_/g, " ").trim()) || base;
}

export function themeAssetUrl(themeSlug: string, filename: string): string {
  if (!filename) return "";
  if (filename.startsWith("/") || filename.startsWith("http")) return filename;
  const themeParts = themeSlug.split("/").map(encodeURIComponent);
  const fileParts = filename.split("/").map(encodeURIComponent);
  return `/themes/${themeParts.join("/")}/${fileParts.join("/")}`;
}

export function normalizeThemePack(
  raw: ThemePackRaw,
  sourcePath: string
): Theme {
  const slug = path.dirname(sourcePath).replace(/\\/g, "/") || sourcePath;
  const format = inferQuestionFormat(raw);

  const questions = assignStandardValuesIfNeeded(
    raw.questions.map((q, index) => normalizeQuestion(q, format, slug, index))
  );

  const normalizedPath = sourcePath.replace(/\\/g, "/").replace(/\.json$/i, "");

  return {
    id: normalizedPath,
    slug,
    title: raw.title,
    description: raw.description,
    format,
    questions,
    sourcePath,
  };
}

function normalizeQuestion(
  q: ThemeQuestionRaw,
  themeFormat: QuestionFormat,
  themeSlug: string,
  index: number
): ThemeQuestion {
  const format = themeFormat;
  const questionText = q.question ?? "";
  let answerText = q.answer ?? q.answer_text ?? "";
  let questionImage = q.question_image;
  let answerImage = q.answer_image;

  if (format === "image-text-from-name") {
    if (!answerText && q.answer_image) {
      answerText = answerFromImageFilename(q.answer_image);
    }
    if (!answerText && q.question_image) {
      answerText = answerFromImageFilename(q.question_image);
    }
  }

  if (format === "image-image" && !answerText && q.answer_image) {
    answerText = answerFromImageFilename(q.answer_image);
  }

  if (!questionImage && format !== "text-text") {
    questionImage = guessImageById(themeSlug, q.id, "q", index);
  }
  if (!answerImage && format === "image-image") {
    answerImage = guessImageById(themeSlug, q.id, "a", index);
  }

  return {
    id: q.id,
    value: q.value,
    format,
    questionText,
    answerText,
    questionImage: questionImage
      ? themeAssetUrl(themeSlug, questionImage)
      : undefined,
    answerImage: answerImage ? themeAssetUrl(themeSlug, answerImage) : undefined,
    special: q.special,
  };
}

/** Заглушка: если в JSON пустые поля картинок — ищем {id}.ext в папке темы на клиенте не видно; в JSON лучше указать явно */
function guessImageById(
  _slug: string,
  id: number,
  _kind: "q" | "a",
  index: number
): string | undefined {
  void index;
  for (const ext of IMAGE_EXTS) {
    return `${id}${ext}`;
  }
  return undefined;
}

export function gridColumnCount(themes: Theme[]): number {
  const max = Math.max(0, ...themes.map((t) => t.questions.length));
  return Math.min(7, Math.max(5, max || 5));
}
