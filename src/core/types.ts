/** Режим всей игры */
export type GameMode = "classic" | "regular-only";

export type {
  QuestionFormat,
  SpecialType,
  Theme,
  ThemeQuestion,
  ThemePackRaw,
  ThemeQuestionRaw,
  RoundCompositionFile,
  GameCompositionFile,
  RegularGamePack,
  LegacyTheme,
  ActiveQuestion,
  FinalThemeEntry,
  FinalGamePack,
  GridCell,
} from "../modules/themes/theme-types";

export interface Player {
  id: string;
  name: string;
  score: number;
}

export interface PlayersFile {
  players: Array<{ name: string; score?: number }>;
}

export type GamePhase =
  | "setup"
  | "regular-grid"
  | "regular-question"
  | "regular-scoring"
  | "regular-round-summary"
  | "final-theme-pick"
  | "final-betting"
  | "final-question"
  | "final-scoring"
  | "final-winner"
  | "game-over";

export interface TimerState {
  running: boolean;
  remainingMs: number;
  totalMs: number;
}

export interface FinalPlayerResult {
  playerId: string;
  name: string;
  bet: number;
  correct: boolean;
  delta: number;
  scoreAfter: number;
}

export interface FinalState {
  themes: string[];
  eliminated: string[];
  selectedTheme: string | null;
  question: string;
  answer: string;
  bets: Record<string, number>;
  /** Индекс игрока, для которого ведущий вводит ставку и ответ */
  scoringIndex: number;
  /** Уже подсчитанные игроки (показываются на экране по одному) */
  results: FinalPlayerResult[];
}

export interface GameState {
  phase: GamePhase;
  gameMode: GameMode;
  totalRegularRounds: number;
  currentRegularRound: number;
  /** Файлы раундов (rounds/*.json или legacy game*.json) */
  roundFiles: string[];
  /** @deprecated используйте roundFiles */
  regularPackFiles: string[];
  regularPackFile: string | null;
  finalPackFile: string | null;
  questionTimerSeconds: number;
  finalTimerSeconds: number;
  gridColumnCount: number;
  /** Баллы по столбцам сетки (шапка и ячейки) */
  columnValues: number[];
  players: Player[];
  currentPickerId: string | null;
  /** Кто выбрал текущий вопрос (для возврата хода при «никто не ответил») */
  questionPickerId: string | null;
  grid: import("../modules/themes/theme-types").ActiveQuestion[][];
  themes: import("../modules/themes/theme-types").Theme[];
  activeQuestion: import("../modules/themes/theme-types").ActiveQuestion | null;
  /** Вопрос на экране игроков (для спецвопросов — после кнопки ведущего) */
  questionVisibleToPlayers: boolean;
  answerVisibleToPlayers: boolean;
  timer: TimerState | null;
  scoringPoints: number;
  selectedAnswerPlayerId: string | null;
  specialPercent: number;
  skipFinal: boolean;
  testMode: boolean;
  testModeLimit: number;
  final: FinalState | null;
  lastMessage: string | null;
}

export type GameAction =
  | { type: "SETUP_COMPLETE"; payload: Partial<GameState> }
  | { type: "SET_PICKER"; payload: { playerId: string } }
  | { type: "SELECT_CELL"; payload: { themeIndex: number; questionIndex: number } }
  | { type: "START_TIMER" }
  | { type: "TICK_TIMER"; payload: { remainingMs: number } }
  | { type: "STOP_TIMER" }
  | { type: "SHOW_QUESTION_TO_PLAYERS" }
  | { type: "SHOW_ANSWER_TO_PLAYERS" }
  | { type: "SET_SCORING_PLAYER"; payload: { playerId: string | null; points: number } }
  | { type: "APPLY_SCORE" }
  | { type: "APPLY_WRONG_ANSWER"; payload: { playerId: string; points: number } }
  | { type: "NO_ONE_ANSWERED" }
  | { type: "END_ROUND_EARLY" }
  | { type: "SKIP_ROUND" }
  | { type: "NEXT_REGULAR_ROUND" }
  | { type: "GO_TO_FINAL" }
  | { type: "FINAL_ELIMINATE_THEME"; payload: { theme: string } }
  | { type: "FINAL_CONFIRM_THEME" }
  | { type: "FINAL_START_QUESTION" }
  | { type: "FINAL_GO_TO_BETTING" }
  | { type: "FINAL_SET_BET"; payload: { playerId: string; bet: number } }
  | { type: "FINAL_BEGIN_SCORING" }
  | {
      type: "FINAL_SCORE_PLAYER";
      payload: { playerId: string; bet: number; correct: boolean };
    }
  | { type: "END_GAME" };

export type ClientRole = "host" | "display";

export interface WsMessage {
  type: "state" | "action" | "role";
  payload?: unknown;
}
