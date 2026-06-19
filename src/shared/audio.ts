/** Файлы в папке sounds/ в корне проекта */
const SOUND_FILES = {
  timerEnd: "конце таймера обычный раунд.mp3",
  catInBag: "кот в мешке.mp3",
  finalRound: "время раздумий в финале.mp3",
} as const;

export type SoundKey = keyof typeof SOUND_FILES;

function soundUrl(file: string): string {
  return `/sounds/${encodeURIComponent(file)}`;
}

const cache = new Map<string, HTMLAudioElement>();
let audioUnlocked = false;
const loadErrors = new Set<string>();

function getAudio(key: SoundKey): HTMLAudioElement {
  const file = SOUND_FILES[key];
  const src = soundUrl(file);
  let audio = cache.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = "auto";
    audio.addEventListener("error", () => {
      loadErrors.add(file);
      console.warn(`[SVO] Звук не найден: sounds/${file}`);
    });
    cache.set(src, audio);
  }
  return audio;
}

/** Браузер блокирует звук без жеста пользователя — вызываем при первом клике */
export function unlockAudio(): void {
  if (audioUnlocked) return;
  audioUnlocked = true;
  hideAudioUnlockHint();

  for (const key of Object.keys(SOUND_FILES) as SoundKey[]) {
    const audio = getAudio(key);
    audio.volume = 0;
    const p = audio.play();
    if (p) {
      p.then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 1;
      }).catch(() => {
        audio.volume = 1;
      });
    }
  }
}

export function playSound(key: SoundKey, loop = false): void {
  const file = SOUND_FILES[key];
  if (loadErrors.has(file)) return;

  const audio = getAudio(key);
  audio.loop = loop;
  audio.volume = 1;
  audio.currentTime = 0;
  audio.play().catch((err) => {
    if (!audioUnlocked) {
      showAudioUnlockHint();
    }
    console.warn(`[SVO] Не удалось воспроизвести «${file}»:`, err);
  });
}

export function stopSound(key: SoundKey): void {
  const audio = cache.get(soundUrl(SOUND_FILES[key]));
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
}

export function stopAllSounds(): void {
  for (const audio of cache.values()) {
    audio.pause();
    audio.currentTime = 0;
  }
}

export function preloadSounds(): void {
  for (const key of Object.keys(SOUND_FILES) as SoundKey[]) {
    getAudio(key).load();
  }
}

function showAudioUnlockHint(): void {
  if (document.getElementById("audio-unlock-hint")) return;
  const el = document.createElement("div");
  el.id = "audio-unlock-hint";
  el.className = "audio-unlock-hint";
  el.textContent = "Нажмите на экран, чтобы включить звук";
  el.onclick = () => unlockAudio();
  document.body.appendChild(el);
}

function hideAudioUnlockHint(): void {
  document.getElementById("audio-unlock-hint")?.remove();
}

/** Подключить разблокировку звука по первому клику/касанию */
export function setupAudioUnlock(): void {
  preloadSounds();
  const unlock = () => unlockAudio();
  document.addEventListener("click", unlock, { once: true });
  document.addEventListener("keydown", unlock, { once: true });
  document.addEventListener("touchstart", unlock, { once: true, passive: true });
}
