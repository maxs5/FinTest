import type { Language } from "../../i18n/Language"

type Copy = {
  en: string
  ru: string
}
type Assignment = {
  id: string
  title: Copy
  brief: Copy
  clarification: Copy
  change: Copy
}
// Public training briefs; never reference the hidden defect catalogue.
export const sprintAssignments: readonly Assignment[] = [
  {
    id: "QA-101",
    title: { en: "EUR transfers", ru: "Переводы в EUR" },
    brief: {
      en: "Check that a customer can send euros. We need confidence before the banking release.",
      ru: "Проверьте, что клиент может отправить евро. Нужно убедиться в готовности переводов к релизу.",
    },
    clarification: {
      en: "Use the published candidate Transfers contract as the source of truth. The initial scope is a new transfer: validation and account/ledger consistency. Select your own data and expected outcomes.",
      ru: "Источник ожидаемого поведения — опубликованный контракт «Переводы» кандидата. Сначала проверьте новый перевод: валидацию и согласованность счетов и проводок. Данные и ожидаемые результаты определите самостоятельно.",
    },
    change: {
      en: "The release scope has expanded: repeated requests and conflicts must also be assessed. Preserve the first requirement and its cases; write a new revision with the added scope, and decide which tests to repeat on candidate-v2. The business contract itself is unchanged.",
      ru: "Область релиза расширилась: требуется оценить повторные запросы и конфликты. Сохраните первое требование и его кейсы; оформите новую ревизию и решите, какие проверки повторить на candidate-v2. Сам бизнес-контракт не изменился.",
    },
  },
  {
    id: "QA-102",
    title: { en: "Card payments", ru: "Оплата картой" },
    brief: {
      en: "The team has updated the payment flow. Verify whether it is safe to release.",
      ru: "Команда обновила процесс оплаты картой. Проверьте, можно ли выпускать релиз.",
    },
    clarification: {
      en: "The published Cards and payments contract defines card state, limits, accepted and rejected transactions. Start with eligibility and ledger consistency. Write your own acceptance conditions; do not infer contract changes from observed behavior.",
      ru: "Опубликованный контракт «Карты и платежи» определяет состояние карты, лимиты, успешные и отклонённые операции. Начните с допустимости платежа и согласованности проводок. Сформулируйте свои условия приёмки; не выводите новые требования из фактического поведения.",
    },
    change: {
      en: "Add regression coverage across a sequence of payments and card state changes. Preserve the initial requirement; document the new scope separately and select tests to repeat against candidate-v2. The business contract itself is unchanged.",
      ru: "Добавьте регрессию последовательности платежей и смены состояния карты. Сохраните исходное требование; оформите расширенный объём отдельно и выберите проверки для candidate-v2. Сам бизнес-контракт не изменился.",
    },
  },
] as const
export function assignmentPrefix(id: string, revision: 1 | 2) {
  return `[${id}/v${revision}] `
}
export function assignmentDraft(
  assignment: Assignment,
  language: Language,
  revision: 1 | 2,
  questions: string,
  conditions: string,
  baselineId?: string,
) {
  const prefix = assignmentPrefix(assignment.id, revision)
  const labels =
    language === "ru"
      ? [
          "Задача",
          "Уточнение от учебного тимлида",
          "Изменение объёма",
          "Исходное требование",
          "Вопросы тестировщика",
          "Условия приёмки",
        ]
      : [
          "Brief",
          "Simulated lead clarification",
          "Scope change",
          "Baseline requirement",
          "Tester questions",
          "Acceptance conditions",
        ]
  return {
    title: prefix + assignment.title[language],
    specification: [
      `${labels[0]}: ${assignment.brief[language]}`,
      `${labels[1]}: ${assignment.clarification[language]}`,
      ...(revision === 2
        ? [
            `${labels[2]}: ${assignment.change[language]}`,
            `${labels[3]}: ${baselineId}`,
          ]
        : []),
      `${labels[4]}:\n${questions.trim()}`,
      `${labels[5]}:\n${conditions.trim()}`,
    ].join("\n\n"),
  }
}
