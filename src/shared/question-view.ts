import type { ActiveQuestion } from "../modules/themes/theme-types";

/** Текст и картинка вопроса (без шапки) */
export function appendQuestionBody(container: HTMLElement, q: ActiveQuestion): void {
  if (q.format === "text-text" || (q.text && !q.questionImageUrl)) {
    const text = document.createElement("div");
    text.className = "question-text";
    text.textContent = q.text;
    container.appendChild(text);
  }

  if (q.questionImageUrl) {
    const img = document.createElement("img");
    img.src = q.questionImageUrl;
    img.alt = q.themeTitle;
    img.className = "question-image";
    img.onerror = () => {
      img.style.display = "none";
    };
    container.appendChild(img);
  }
}

/** Текст и картинка ответа */
export function appendAnswerBody(
  container: HTMLElement,
  q: ActiveQuestion,
  options: { prefix?: boolean } = {}
): void {
  if (q.showAnswerImage && q.answerImageUrl) {
    const img = document.createElement("img");
    img.src = q.answerImageUrl;
    img.alt = "Ответ";
    img.className = "answer-image";
    container.appendChild(img);
  }

  if (q.showAnswerText && q.answer) {
    const ans = document.createElement("div");
    ans.className = "answer-text";
    ans.textContent = options.prefix ? `Ответ: ${q.answer}` : q.answer;
    container.appendChild(ans);
  }
}

/** Рендер тела вопроса (без таймера и ответа) */
export function appendQuestionContent(
  container: HTMLElement,
  q: ActiveQuestion,
  options: { showDescription?: string } = {}
): void {
  if (options.showDescription) {
    const desc = document.createElement("p");
    desc.className = "theme-description";
    desc.textContent = options.showDescription;
    container.appendChild(desc);
  }

  const badge = document.createElement("div");
  badge.className = "value-badge";
  badge.textContent = `${q.themeTitle} — ${q.value}`;
  container.appendChild(badge);

  appendQuestionBody(container, q);
}

/** Рендер ответа для экрана игроков (после нажатия «показать ответ») */
export function appendAnswerContent(container: HTMLElement, q: ActiveQuestion): void {
  appendAnswerBody(container, q, { prefix: true });
}

/** Центральная зона экрана игроков: вопрос или ответ (взаимозаменяемо) */
export function fillDisplayStage(
  stage: HTMLElement,
  q: ActiveQuestion,
  showAnswer: boolean
): void {
  stage.replaceChildren();
  if (showAnswer) {
    appendAnswerBody(stage, q);
  } else {
    appendQuestionBody(stage, q);
  }
}

/** Блок ответа для панели ведущего */
export function buildHostAnswerPanel(q: ActiveQuestion): HTMLElement {
  const panel = document.createElement("div");
  panel.className = "host-answer-box";

  const label = document.createElement("div");
  label.className = "host-answer-label";
  label.textContent = "Правильный ответ";
  panel.appendChild(label);

  const body = document.createElement("div");
  body.className = "host-answer-body";
  if (q.answer) {
    const text = document.createElement("div");
    text.className = "answer-text";
    text.textContent = q.answer;
    body.appendChild(text);
  } else if (!q.answerImageUrl) {
    body.textContent = "—";
  }
  if (q.answerImageUrl) {
    const img = document.createElement("img");
    img.src = q.answerImageUrl;
    img.className = "answer-image";
    img.alt = "Ответ";
    body.appendChild(img);
  }
  panel.appendChild(body);
  return panel;
}

