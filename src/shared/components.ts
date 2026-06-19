import type { GameState, Player } from "../core/types";

export function renderScoreboard(
  container: HTMLElement,
  players: Player[],
  pickerId: string | null
): void {
  container.innerHTML = "";
  for (const p of players) {
    const chip = document.createElement("div");
    chip.className = "player-chip";
    if (p.id === pickerId) chip.classList.add("picker");
    if (p.score < 0) chip.classList.add("negative");
    chip.textContent = `${p.name}: ${p.score}`;
    container.appendChild(chip);
  }
}

export function renderTimer(
  container: HTMLElement,
  timer: GameState["timer"],
  onEnd?: () => void
): () => void {
  container.innerHTML = "";
  if (!timer) return () => {};

  const digits = document.createElement("div");
  digits.className = "timer-digits";
  const bar = document.createElement("div");
  bar.className = "timer-bar";
  const fill = document.createElement("div");
  fill.className = "fill";
  bar.appendChild(fill);
  container.append(digits, bar);

  let remaining = timer.remainingMs;
  let interval: number | undefined;

  const update = () => {
    const sec = Math.ceil(remaining / 1000);
    digits.textContent = String(sec);
    fill.style.width = `${(remaining / timer.totalMs) * 100}%`;
  };
  update();

  if (timer.running) {
    interval = window.setInterval(() => {
      remaining -= 100;
      if (remaining <= 0) {
        remaining = 0;
        update();
        clearInterval(interval);
        onEnd?.();
        return;
      }
      update();
    }, 100);
  }

  return () => {
    if (interval) clearInterval(interval);
  };
}

export function showToast(message: string, ms = 4000): void {
  const el = document.createElement("div");
  el.className = "message-toast";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
