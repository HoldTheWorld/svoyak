import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { spawn } from "child_process";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import {
  dispatch,
  getState,
  replaceState,
  resetEngine,
  setFinalPackCache,
} from "../src/core/game-engine.js";
import { createInitialState } from "../src/core/initial-state.js";
import type { GameAction, WsMessage } from "../src/core/types.js";
import type {
  FinalGamePack,
  GameMode,
  PlayersFile,
  RegularGamePack,
} from "../src/core/types.js";
import { loadRegularRoundPack } from "./load-round.js";
import { trimFinalPack } from "../src/modules/test-mode/trim-pack.js";
import {
  listFinalPackFiles,
  loadFinalPackFile,
} from "../src/modules/themes/load-final.js";
import {
  listRegularThemeFiles,
  loadThemePack,
} from "../src/modules/themes/load-theme.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = 3847;

const app = express();
app.use(express.json());

const dataDir = ROOT;
const publicQuestions = path.join(ROOT, "questions");
const IMAGE_EXTS = [".jpg", ".jpeg", ".webp", ".png"];

if (fs.existsSync(publicQuestions)) {
  app.get("/questions/:id", (req, res, next) => {
    const id = String(req.params.id);
    if (id.includes(".")) return next();
    for (const ext of IMAGE_EXTS) {
      const file = path.join(publicQuestions, id + ext);
      if (fs.existsSync(file)) return res.sendFile(file);
    }
    next();
  });
  app.use("/questions", express.static(publicQuestions));
}

const soundsDir = path.join(ROOT, "sounds");
if (fs.existsSync(soundsDir)) {
  app.use("/sounds", express.static(soundsDir));
}

const themesDir = path.join(ROOT, "themes");
const roundsDir = path.join(ROOT, "rounds");

if (fs.existsSync(themesDir)) {
  app.use("/themes", express.static(themesDir));
}

if (!fs.existsSync(roundsDir)) {
  fs.mkdirSync(roundsDir, { recursive: true });
}

app.get("/api/themes", (_req, res) => {
  const files = listRegularThemeFiles(themesDir);
  const themes = files.map((rel) => {
    try {
      const t = loadThemePack(themesDir, rel);
      return {
        path: rel,
        title: t.title,
        format: t.format,
        questionCount: t.questions.length,
        description: t.description,
      };
    } catch {
      return { path: rel, title: rel, format: "unknown", questionCount: 0 };
    }
  });
  res.json({ themes });
});

app.get("/api/rounds", (_req, res) => {
  const rounds: string[] = [];
  if (fs.existsSync(roundsDir)) {
    rounds.push(
      ...fs
        .readdirSync(roundsDir)
        .filter((f) => f.endsWith(".json"))
        .sort()
    );
  }
  res.json({ rounds });
});

app.get("/api/files", (_req, res) => {
  const jsonFiles = fs
    .readdirSync(dataDir)
    .filter((f) => f.endsWith(".json") && !f.startsWith("players"));
  const legacy = jsonFiles.filter((f) => {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf-8"));
      return Array.isArray(d.themes) && typeof d.themes[0] === "object";
    } catch {
      return false;
    }
  });
  const rounds = fs.existsSync(roundsDir)
    ? fs.readdirSync(roundsDir).filter((f) => f.endsWith(".json"))
    : [];
  const final = listFinalPackFiles(dataDir);
  res.json({
    regular: [...rounds, ...legacy],
    rounds,
    legacy,
    final,
    themes: listRegularThemeFiles(themesDir),
  });
});

app.get("/api/pack/:file", (req, res) => {
  const file = path.join(dataDir, req.params.file);
  if (!fs.existsSync(file)) return res.status(404).send("Not found");
  res.type("json").send(fs.readFileSync(file, "utf-8"));
});

app.get("/api/players", (_req, res) => {
  const pf = path.join(dataDir, "players.json");
  if (!fs.existsSync(pf)) return res.json({ players: [] });
  res.type("json").send(fs.readFileSync(pf, "utf-8"));
});

app.post("/api/players", (req, res) => {
  const body = req.body as PlayersFile;
  fs.writeFileSync(
    path.join(dataDir, "players.json"),
    JSON.stringify(body, null, 2),
    "utf-8"
  );
  res.json({ ok: true });
});

app.post("/api/start-game", (req, res) => {
  const {
    gameMode,
    totalRegularRounds,
    regularPackFiles,
    regularPackFile,
    finalPackFile,
    players,
    resetScores,
    specialPercent,
    skipFinal,
    testMode,
    testModeLimit,
  } = req.body as {
    gameMode: GameMode;
    totalRegularRounds: number;
    regularPackFiles?: string[];
    regularPackFile?: string;
    finalPackFile?: string;
    players: PlayersFile["players"];
    resetScores: boolean;
    specialPercent: number;
    skipFinal?: boolean;
    testMode?: boolean;
    testModeLimit?: number;
  };

  const packFiles =
    regularPackFiles?.length
      ? regularPackFiles
      : regularPackFile
        ? [regularPackFile]
        : [];

  if (packFiles.length < totalRegularRounds) {
    return res.status(400).json({
      error: `Выберите файл для каждого раунда (${packFiles.length} из ${totalRegularRounds})`,
    });
  }

  resetEngine();

  let finalTimerSeconds = 37;
  if (finalPackFile) {
    const finalRaw = loadFinalPackFile(dataDir, finalPackFile);
    finalTimerSeconds = finalRaw.finalTimerSeconds;
    const finalPack = testMode
      ? trimFinalPack(finalRaw, testModeLimit ?? 3)
      : finalRaw;
    setFinalPackCache(finalPack);
  } else {
    setFinalPackCache(null);
  }

  const mappedPlayers = players.map((p, i) => ({
    id: `p-${i}-${Date.now()}`,
    name: p.name,
    score: resetScores ? 0 : (p.score ?? 0),
  }));

  const base = createInitialState();
  replaceState({
    ...base,
    gameMode,
    totalRegularRounds,
    currentRegularRound: 1,
    regularPackFiles: packFiles,
    roundFiles: packFiles,
    regularPackFile: packFiles[0] ?? null,
    finalPackFile: finalPackFile ?? null,
    players: mappedPlayers,
    specialPercent,
    skipFinal: skipFinal ?? false,
    testMode: testMode ?? false,
    testModeLimit: testModeLimit ?? 3,
    finalTimerSeconds,
    currentPickerId: mappedPlayers[0]?.id ?? null,
  });

  loadRegularRoundPack(dataDir, 1);
  broadcastState();
  res.json(getState());
});

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

const clients = new Set<{ ws: WebSocket; role: "host" | "display" | null }>();

function broadcastState(): void {
  const msg: WsMessage = { type: "state", payload: getState() };
  const data = JSON.stringify(msg);
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
  }
}

wss.on("connection", (ws) => {
  const client = { ws, role: null as "host" | "display" | null };
  clients.add(client);

  ws.send(JSON.stringify({ type: "state", payload: getState() } satisfies WsMessage));

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as WsMessage;
      if (msg.type === "role" && (msg.payload === "host" || msg.payload === "display")) {
        client.role = msg.payload;
        return;
      }
      if (msg.type === "action" && client.role === "host") {
        const action = msg.payload as GameAction;
        dispatch(action);
        if (action.type === "NEXT_REGULAR_ROUND") {
          const s = getState();
          if (s.currentRegularRound <= s.totalRegularRounds) {
            loadRegularRoundPack(dataDir, s.currentRegularRound);
          }
        }
        if (action.type === "SKIP_ROUND") {
          const s = getState();
          if (s.phase === "regular-grid" && s.currentRegularRound <= s.totalRegularRounds) {
            loadRegularRoundPack(dataDir, s.currentRegularRound);
          }
        }
        broadcastState();
      }
    } catch {
      /* ignore */
    }
  });

  ws.on("close", () => clients.delete(client));
});

httpServer.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\nПорт ${PORT} уже занят (старый сервер ещё работает).\n` +
        `Освободите его:  lsof -ti :${PORT} | xargs kill -9\n` +
        `Затем снова:     npm run dev\n`
    );
    process.exit(1);
  }
  throw err;
});

httpServer.listen(PORT, () => {
  console.log(`SVO server http://localhost:${PORT}`);
  checkSoundFiles();
  startVite();
});

function checkSoundFiles(): void {
  const expected = [
    "кот в мешке.mp3",
    "конце таймера обычный раунд.mp3",
    "время раздумий в финале.mp3",
  ];
  const missing = expected.filter((f) => !fs.existsSync(path.join(soundsDir, f)));
  if (missing.length > 0) {
    console.warn("\n⚠ Звуковые файлы не найдены в sounds/:");
    for (const f of missing) console.warn(`  — ${f}`);
    console.warn("Положите MP3 в папку sounds/ (см. sounds/README.md)\n");
  }
}

function startVite(): void {
  const isProd = process.env.NODE_ENV === "production";
  if (isProd) {
    const dist = path.join(ROOT, "dist");
    app.use(express.static(dist));
    app.get("/host", (_r, res) => res.sendFile(path.join(dist, "host.html")));
    app.get("/display", (_r, res) =>
      res.sendFile(path.join(dist, "display.html"))
    );
    console.log(`Open host:    http://localhost:${PORT}/host`);
    console.log(`Open display: http://localhost:${PORT}/display`);
    return;
  }

  const vite = spawn(
    "npx",
    ["vite", "--port", "5173", "--strictPort"],
    { cwd: ROOT, stdio: "inherit", shell: true }
  );
  vite.on("error", (e) => console.error("Vite failed:", e));
  console.log("\n=== Запуск ===");
  console.log("Экран игроков (проектор): http://localhost:5173/display.html");
  console.log("Панель ведущего:         http://localhost:5173/host.html\n");
}
