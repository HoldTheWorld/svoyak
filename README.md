# Своя игра (SVO) — локальная викторина

Два интерфейса на одном компьютере: **экран игроков** (проектор) и **панель ведущего**. Синхронизация через локальный WebSocket-сервер.

## Запуск

```bash
npm install
npm run dev
```

Откройте в **разных окнах браузера**:

| Роль | URL |
|------|-----|
| Игроки (проектор) | http://localhost:5173/display.html |
| Ведущий | http://localhost:5173/host.html |

Сервер API/WebSocket: порт **3847**.

После сборки (`npm run build` → `npm run preview`) оба интерфейса доступны на http://localhost:3847/host и `/display`.

## Файлы данных

| Путь | Назначение |
|------|------------|
| `themes/` | Темы с вопросами |
| `rounds/round-1.json`, `round-2.json` | Состав раундов (`themePaths` + `specialThemePaths`) |
| `themes/финальный раунд/финал.json` | Финальный раунд |
| `games/game.json` | Описание всей игры |
| `sounds/` | Звуковые эффекты (см. `sounds/README.md`) |
| `players.json` | Сохранённые имена и очки игроков |

### Формат файла раунда

```json
{
  "questionTimerSeconds": 10,
  "themePaths": [
    "цитатник/цитатник.json"
  ],
  "specialThemePaths": [
    "спецвопросы/спецвопросы-раунд1.json"
  ]
}
```

`themePaths` — обычные темы (все вопросы обязательно сыгрываются).  
`specialThemePaths` — дополнительная строка «Уловки» в сетке; не заменяет обычные ячейки.  
«Кот в мешке» при каждой загрузке раунда получает случайный вопрос из обычных тем.

### Поле `special` в вопросе

```json
{
  "id": 101,
  "value": 300,
  "question": "Текст вопроса",
  "answer": "Ответ",
  "special": "cat-in-bag"
}
```

Типы: `cat-in-bag`, `modifier-free-500`, `modifier-minus-600`, `modifier-invert-sign` (legacy: `modifier-free-1000`, `modifier-minus-1000`).

## Звуки

См. [public/sounds/README.md](public/sounds/README.md).

## Архитектура

```
src/core/           — состояние, типы, движок (reducer)
src/modules/
  regular-round/    — сетка вопросов
  final-round/      — финал
  special-questions/— уловки
src/host/           — UI ведущего
src/display/        — UI игроков
src/shared/         — тема, звук, WebSocket-клиент
server/             — Express + WebSocket, раздача JSON и картинок
```

Состояние игры хранится на сервере; ведущий шлёт действия (`GameAction`), оба клиента получают обновлённый `GameState`.

## Сборка

```bash
npm run build
npm run preview
```
