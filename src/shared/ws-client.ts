import type { GameAction, GameState, WsMessage } from "../core/types";

type Listener = (state: GameState) => void;

export class GameClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private lastState: GameState | null = null;

  constructor(private role: "host" | "display") {}

  connect(): Promise<void> {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const host = location.hostname || "localhost";
    // В dev ходим через прокси Vite (тот же порт, что и страница) → сервер :3847
    const port = import.meta.env.DEV ? location.port || "5173" : String(location.port || "3847");
    const url = `${proto}//${host}:${port}/ws`;

    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        this.ws?.close();
        reject(new Error("timeout"));
      }, 5000);

      this.ws = new WebSocket(url);
      this.ws.onopen = () => {
        window.clearTimeout(timeout);
        this.send({ type: "role", payload: this.role });
        resolve();
      };
      this.ws.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error("WebSocket failed"));
      };
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data as string) as WsMessage;
        if (msg.type === "state" && msg.payload) {
          this.lastState = msg.payload as GameState;
          this.listeners.forEach((l) => l(this.lastState!));
        }
      };
    });
  }

  onState(fn: Listener): () => void {
    this.listeners.add(fn);
    if (this.lastState) fn(this.lastState);
    return () => this.listeners.delete(fn);
  }

  dispatch(action: GameAction): void {
    this.send({ type: "action", payload: action });
  }

  private send(msg: WsMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }
}

function apiBase(): string {
  return import.meta.env.DEV ? "" : "";
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`);
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json() as Promise<T>;
}
