import fs from "fs";
import path from "path";
import type {
  LegacyTheme,
  RegularGamePack,
  RoundCompositionFile,
  Theme,
  ThemePackRaw,
} from "../themes/theme-types.js";
import { normalizeThemePack } from "./normalize-theme.js";
import { isFinalThemePack } from "./load-final.js";

export function listThemeFiles(themesDir: string): string[] {
  if (!fs.existsSync(themesDir)) return [];
  const result: string[] = [];

  function walk(dir: string, prefix: string): void {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      if (fs.statSync(full).isDirectory()) {
        walk(full, rel);
      } else if (name.endsWith(".json")) {
        result.push(rel.replace(/\\/g, "/"));
      }
    }
  }

  walk(themesDir, "");
  return result.sort();
}

/** Темы для обычных раундов (без файла финала) */
export function listRegularThemeFiles(themesDir: string): string[] {
  return listThemeFiles(themesDir).filter((rel) => {
    try {
      const raw = JSON.parse(
        fs.readFileSync(path.join(themesDir, rel), "utf-8")
      );
      return !isFinalThemePack(raw);
    } catch {
      return false;
    }
  });
}

export function loadThemePack(themesDir: string, relativePath: string): Theme {
  const full = path.join(themesDir, relativePath);
  if (!fs.existsSync(full)) {
    throw new Error(`Тема не найдена: ${relativePath}`);
  }
  const raw = JSON.parse(fs.readFileSync(full, "utf-8")) as ThemePackRaw;
  return normalizeThemePack(raw, relativePath);
}

export function loadThemesFromPaths(
  themesDir: string,
  paths: string[]
): Theme[] {
  return paths.map((p) => loadThemePack(themesDir, p));
}

export function isRoundComposition(data: unknown): data is RoundCompositionFile {
  return (
    typeof data === "object" &&
    data !== null &&
    Array.isArray((data as RoundCompositionFile).themePaths)
  );
}

export function isLegacyGamePack(data: unknown): data is RegularGamePack {
  return (
    typeof data === "object" &&
    data !== null &&
    Array.isArray((data as RegularGamePack).themes) &&
    typeof (data as RegularGamePack).themes[0] === "object"
  );
}

/** Legacy game1.json → Theme[] */
export function legacyPackToThemes(pack: RegularGamePack): Theme[] {
  return pack.themes.map((t: LegacyTheme) => ({
    id: t.id,
    slug: `legacy/${t.id}`,
    title: t.title,
    format: t.type === "image" ? "image-image" : "text-text",
    sourcePath: "",
    questions: t.questions.map((q) => ({
      id: q.id,
      value: q.value,
      format: (q.mode === "image" ? "image-image" : "text-text") as Theme["questions"][0]["format"],
      questionText: q.question,
      answerText: q.answer,
      questionImage:
        q.mode === "image" ? `/questions/${q.id}` : undefined,
      answerImage: undefined,
      special: q.special,
    })),
  }));
}

export function loadRoundFromFile(
  rootDir: string,
  roundFile: string
): {
  themes: Theme[];
  specialThemes: Theme[];
  questionTimerSeconds: number;
} {
  const themesDir = path.join(rootDir, "themes");
  const roundsDir = path.join(rootDir, "rounds");
  const full = path.join(roundsDir, roundFile);
  const legacyFull = path.join(rootDir, roundFile);

  const filePath = fs.existsSync(full)
    ? full
    : fs.existsSync(legacyFull)
      ? legacyFull
      : null;

  if (!filePath) {
    throw new Error(`Файл раунда не найден: ${roundFile}`);
  }

  const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));

  if (isRoundComposition(data)) {
    return {
      themes: loadThemesFromPaths(themesDir, data.themePaths),
      specialThemes: data.specialThemePaths?.length
        ? loadThemesFromPaths(themesDir, data.specialThemePaths)
        : [],
      questionTimerSeconds: data.questionTimerSeconds ?? 10,
    };
  }

  if (isLegacyGamePack(data)) {
    return {
      themes: legacyPackToThemes(data),
      specialThemes: [],
      questionTimerSeconds: data.questionTimerSeconds ?? 10,
    };
  }

  throw new Error(`Неизвестный формат файла раунда: ${roundFile}`);
}
