import fs from "fs";
import path from "path";
import type { FinalGamePack } from "./theme-types";

export interface FinalThemePackRaw {
  id?: number;
  title?: string;
  description?: string;
  finalTimerSeconds?: number;
  themes: Array<{
    name: string;
    questions: Array<{
      id: number;
      question: string;
      answer: string;
    }>;
  }>;
}

export function isFinalThemePack(data: unknown): data is FinalThemePackRaw {
  if (typeof data !== "object" || data === null) return false;
  const d = data as FinalThemePackRaw;
  return (
    Array.isArray(d.themes) &&
    d.themes.length > 0 &&
    typeof d.themes[0].name === "string" &&
    Array.isArray(d.themes[0].questions)
  );
}

export function isLegacyFinalPack(data: unknown): data is FinalGamePack {
  return (
    typeof data === "object" &&
    data !== null &&
    Array.isArray((data as FinalGamePack).final_round)
  );
}

export function normalizeFinalThemePack(raw: FinalThemePackRaw): FinalGamePack {
  return {
    finalTimerSeconds: raw.finalTimerSeconds ?? 37,
    final_round: raw.themes.flatMap((theme) =>
      theme.questions.map((q) => ({
        theme: theme.name,
        question: q.question,
        answer: q.answer,
      }))
    ),
  };
}

export function loadFinalPackFile(rootDir: string, file: string): FinalGamePack {
  const candidates = [
    path.join(rootDir, file),
    path.join(rootDir, "themes", file),
    file.startsWith("themes/")
      ? path.join(rootDir, file)
      : path.join(rootDir, "themes", file),
  ];

  const full = candidates.find((p) => fs.existsSync(p));
  if (!full) {
    throw new Error(`Файл финала не найден: ${file}`);
  }

  const data = JSON.parse(fs.readFileSync(full, "utf-8"));
  if (isFinalThemePack(data)) return normalizeFinalThemePack(data);
  if (isLegacyFinalPack(data)) {
    const pack = data as FinalGamePack;
    if (!pack.finalTimerSeconds) pack.finalTimerSeconds = 37;
    return pack;
  }
  throw new Error(`Неизвестный формат финала: ${file}`);
}

export function listFinalPackFiles(rootDir: string): string[] {
  const result: string[] = [];
  const themesDir = path.join(rootDir, "themes");

  for (const f of fs.readdirSync(rootDir).filter((x) => x.endsWith(".json"))) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(rootDir, f), "utf-8"));
      if (isLegacyFinalPack(d) || isFinalThemePack(d)) result.push(f);
    } catch {
      /* skip */
    }
  }

  if (fs.existsSync(themesDir)) {
    function walk(dir: string, prefix: string): void {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        const rel = prefix ? `${prefix}/${name}` : name;
        if (fs.statSync(full).isDirectory()) walk(full, rel);
        else if (name.endsWith(".json")) {
          try {
            const d = JSON.parse(fs.readFileSync(full, "utf-8"));
            if (isFinalThemePack(d)) result.push(`themes/${rel}`);
          } catch {
            /* skip */
          }
        }
      }
    }
    walk(themesDir, "");
  }

  return [...new Set(result)].sort();
}
