// Presentation strings only; API values and user content remain unchanged.
export const ruPractice: Record<string, string> = {
  "Transfer validation and ledger": "Проверка переводов и проводок",
  Banking: "Банк",
  Foundation: "Базовый",
  "Verify a EUR transfer, amount boundaries, insufficient funds, replay and consistent transaction history.":
    "Проверьте EUR-перевод, границы суммы, недостаток средств, повтор запроса и согласованность истории операций.",
  "Valid transfer: 201, exact debit and credit, two ledger entries.":
    "Корректный перевод: 201, точное списание и зачисление, две проводки.",
  "Zero, negative or >2 decimal places: 400; insufficient funds: 409; no balance change.":
    "Ноль, отрицательное значение или >2 знаков после запятой: 400; недостаток средств: 409; баланс не меняется.",
  "Identical idempotency key: 200 without another debit; changed payload: 409.":
    "Тот же ключ и тело: 200 без повторного списания; изменённое тело: 409.",
  "Record a manual result with request ID and expected/actual balances; link a defect if found.":
    "Запишите ручной результат с ID запроса и ожидаемыми/фактическими балансами; свяжите дефект, если найден.",
  "Payment rules and card states": "Правила платежей и состояния карт",
  Intermediate: "Средний",
  "Test payment eligibility, daily limit, freeze and unfreeze transitions.":
    "Проверьте возможность оплаты, дневной лимит, блокировку и разблокировку.",
  "Frozen card rejects payment; unfreeze restores eligibility.":
    "Заблокированная карта отклоняет оплату; разблокировка восстанавливает возможность оплаты.",
  "Total daily spend cannot exceed card limit; a rejected payment does not debit the account.":
    "Дневные расходы не превышают лимит карты; отклонённый платёж не списывает средства.",
  "An accepted payment is reflected in the transactions and logs.":
    "Принятый платёж отражается в транзакциях и логах.",
  "Create a state-transition or boundary case and record the actual result.":
    "Создайте кейс перехода состояний или граничных значений и запишите фактический результат.",
  "Exchange and precision": "Обмен валют и точность",
  "Compare API amounts, UI and ledger using currency precision and fixed exchange rules.":
    "Сопоставьте суммы API, интерфейса и проводок с учётом точности валюты и фиксированного курса.",
  "EUR→USD rate 1.10; fee = round(amount × 1%, 2).":
    "Курс EUR→USD 1.10; комиссия = round(amount × 1%, 2).",
  "USD credit = round((amount − fee) × 1.10, 2).":
    "Зачисление USD = round((amount − fee) × 1.10, 2).",
  "A retry must not create additional debit or credit.":
    "Повтор не должен создавать дополнительное списание или зачисление.",
  "Submit a result showing independent calculations and observed amounts.":
    "Приложите результат с независимыми расчётами и фактическими суммами.",
  "Asynchronous delivery and retry": "Асинхронная доставка и повтор",
  Backend: "Бэкенд",
  "Follow a bank operation from HTTP response to outbox, failed delivery, redrive and notification.":
    "Проследите банковскую операцию от HTTP-ответа до outbox, сбоя доставки, возврата в очередь и уведомления.",
  "New event starts WAITING, with zero attempts and no notification.":
    "Новое событие имеет статус WAITING, ноль попыток и нет уведомления.",
  "Three failed attempts result in DEAD; explicit requeue restores WAITING.":
    "Три неуспешные попытки дают DEAD; возврат в очередь восстанавливает WAITING.",
  "A successful consumer creates one notification; repeated delivery is harmless.":
    "Успешный обработчик создаёт одно уведомление; повторная доставка не дублирует эффект.",
  "Record IDs and evidence linking the original and consumer requests.":
    "Зафиксируйте ID и доказательства связи исходного запроса с запросом обработчика.",
  "Session and resource isolation": "Изоляция сессий и ресурсов",
  Security: "Безопасность",
  Advanced: "Продвинутый",
  "Verify authorization using only your own two synthetic training identities; never use another real learner’s data.":
    "Проверяйте авторизацию только на двух своих учебных аккаунтах; не используйте чужие реальные данные.",
  "Unauthenticated API requests are rejected with 401.":
    "Неавторизованные запросы API отклоняются с 401.",
  "A learner cannot access team administration.":
    "Ученик не имеет доступа к управлению командой.",
  "Foreign account identifiers are rejected and balances remain unchanged.":
    "Чужие ID счетов отклоняются, балансы не меняются.",
  "Record observed statuses; use an authorized second synthetic identity for cross-account checks.":
    "Зафиксируйте статусы; для проверки межаккаунтного доступа используйте разрешённый второй учебный аккаунт.",
  "Release candidate: retry behavior": "Релиз-кандидат: повтор запроса",
  "Incident investigation": "Расследование инцидента",
  "Investigate a payment release candidate. Use the contract to design tests; a defect may be present.":
    "Исследуйте релиз-кандидат платежа. Спроектируйте тесты по контракту; возможен дефект.",
  "Initial balance: 1000.00 EUR; accepted payment decreases balance by its amount.":
    "Исходный баланс: 1000.00 EUR; принятый платёж уменьшает баланс на сумму платежа.",
  "First valid request: 201; identical key and amount: 200 with unchanged balance.":
    "Первый корректный запрос: 201; тот же ключ и сумма: 200 без изменения баланса.",
  "Same key and different amount: 409. Invalid or insufficient amount must not debit.":
    "Тот же ключ и другая сумма: 409. Невалидная сумма или недостаток средств не должны списывать деньги.",
  "Reproduce a discrepancy, create a failed QA result with the sandbox request ID, and link a bug report.":
    "Воспроизведите расхождение, создайте результат FAILED с ID запроса песочницы и свяжите баг-репорт.",
  "Release candidate: exchange precision": "Релиз-кандидат: точность обмена",
  "Investigate an exchange release candidate using boundary values and independent calculations.":
    "Исследуйте релиз-кандидат обмена с помощью граничных значений и независимых расчётов.",
  "Initial EUR balance: 1000.00; USD balance: 0.00.":
    "Исходный баланс EUR: 1000.00; USD: 0.00.",
  "Fee = round(amount × 0.01, 2), half up; receive = round((amount − fee) × 1.10, 2), half up.":
    "Комиссия = round(amount × 0.01, 2), округление half-up; получение = round((amount − fee) × 1.10, 2), half-up.",
  "A valid new request debits the amount exactly; same key and payload does not change balances.":
    "Новый корректный запрос списывает точную сумму; тот же ключ и тело не меняют балансы.",
  "Document the mismatch, a failed result with the sandbox request ID, and a linked bug report.":
    "Задокументируйте расхождение, результат FAILED с ID запроса песочницы и связанный баг-репорт.",
}
