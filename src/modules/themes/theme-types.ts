/**
 * Формат показа вопроса/ответа:
 * - text-text — текст вопроса, затем текст ответа (цитатник, АНАЛоги)
 * - image-image — картинка вопроса, затем картинка ответа; текст ответа игрокам не показываем
 * - image-text-from-name — картинка вопроса; ответ для ведущего из имени файла (задрот или нет)
 */
export type QuestionFormat =
  | "text-text"
  | "image-image"
  | "image-text-from-name";

export type SpecialType =
  | "cat-in-bag"
  | "modifier-free-500"
  | "modifier-minus-600"
  | "modifier-invert-sign"
  /** @deprecated legacy ids in JSON */
  | "modifier-free-1000"
  | "modifier-minus-1000";

/** Один вопрос внутри файла темы (themes/…/*.json) */
export interface ThemeQuestionRaw {
  id: number;
  value: number;
  question?: string;
  answer?: string;
  question_image?: string;
  answer_image?: string;
  /** Явный текст ответа для ведущего (если не выводится из имени файла) */
  answer_text?: string;
  special?: SpecialType;
}

/** Файл темы в папке themes/{название}/…json */
export interface ThemePackRaw {
  id: number | string;
  /** legacy: "text" | "image"; предпочтительно поле format */
  type?: string;
  format?: QuestionFormat;
  title: string;
  description?: string;
  questions: ThemeQuestionRaw[];
}

/** Нормализованный вопрос темы */
export interface ThemeQuestion {
  id: number;
  value: number;
  format: QuestionFormat;
  questionText: string;
  /** Текст для панели ведущего (всегда) */
  answerText: string;
  questionImage?: string;
  answerImage?: string;
  special?: SpecialType;
}

/** Тема, загруженная из themes/ и готовая к сетке */
export interface Theme {
  id: number | string;
  slug: string;
  title: string;
  description?: string;
  format: QuestionFormat;
  questions: ThemeQuestion[];
  /** Относительный путь к JSON темы, напр. "цитатник/цитатник.json" */
  sourcePath: string;
}

/** Состав раунда: список тем + таймер (файл в rounds/) */
export interface RoundCompositionFile {
  questionTimerSeconds: number;
  /** Пути к JSON тем относительно папки themes/ */
  themePaths: string[];
  /** Дополнительные темы со спецвопросами (отдельная строка сетки, не заменяют обычные) */
  specialThemePaths?: string[];
}

/** Legacy: старый монолитный пакет game1.json */
export interface RegularGamePack {
  questionTimerSeconds: number;
  themes: LegacyTheme[];
}

export interface LegacyTheme {
  id: number;
  type?: string;
  title: string;
  questions: Array<{
    id: number;
    value: number;
    mode?: string;
    question: string;
    answer: string;
    image?: string;
    special?: SpecialType;
  }>;
}

/** Конфиг всей игры: раунды из файлов + финал (файл в корне или games/) */
export interface GameCompositionFile {
  title?: string;
  /** Пути к файлам раундов относительно rounds/ */
  rounds: string[];
  finalPackFile?: string;
}

export interface FinalThemeEntry {
  theme: string;
  question: string;
  answer: string;
}

export interface FinalGamePack {
  finalTimerSeconds: number;
  final_round: FinalThemeEntry[];
}

export interface ActiveQuestion {
  themeId: number | string;
  themeTitle: string;
  themeDescription?: string;
  themeSlug: string;
  questionId: number;
  value: number;
  format: QuestionFormat;
  /** Текст вопроса (может быть пустым для image-форматов) */
  text: string;
  /** Текст ответа для ведущего */
  answer: string;
  questionImageUrl?: string;
  answerImageUrl?: string;
  /** Показывать текст ответа на экране игроков */
  showAnswerText: boolean;
  /** Показывать картинку ответа на экране игроков */
  showAnswerImage: boolean;
  special?: SpecialType;
  played: boolean;
  /** Позиция в сетке (id темы/вопроса в JSON могут повторяться) */
  gridThemeIndex?: number;
  gridColIndex?: number;
  /** Пустая ячейка-пadding (разное число вопросов в темах) */
  isPadding?: boolean;
}

export type GridCell = ActiveQuestion;
