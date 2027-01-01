import type { Exercise } from "./handbook-types.ts"

export const bankExercises: Exercise[] = [
  {
    id: "start-env",
    chapter: "start",
    pages: ["overview", "settings", "environments"],
    title: [
      "Verify the stand before testing",
      "Проверяем окружение перед тестированием",
    ],
    preparation: [
      "You have an invited .test account; use only your own data.",
      "Есть приглашённый учебный аккаунт .test; работай со своими данными.",
    ],
    actions: [
      [
        "Open fin-test-qa.vercel.app and sign in. Confirm the header shows the current account.",
        "Открой fin-test-qa.vercel.app и авторизуйся. Убедись, что в шапке отображается твой аккаунт.",
      ],
      [
        "Open Settings → Environment health → run the check. In Environments compare LOCAL and QA; the latter is hosted PostgreSQL.",
        "Открой «Настройки» → проверка доступности окружения → запусти проверку. В «Окружениях» сравни LOCAL и QA: последний использует облачный PostgreSQL.",
      ],
      [
        "Open API playground, choose GET /api/health if available, or open the same public path in a browser. Record build.commit and build.environment.",
        "Открой API Playground, выбери GET /api/health, если доступен, либо открой публичный путь в браузере. Запиши build.commit и build.environment.",
      ],
      [
        "Switch RU ↔ EN; reload. Press Ctrl+K, search for Accounts / Счета and navigate to the result.",
        "Переключи RU ↔ EN; обнови страницу. Нажми Ctrl+K, найди «Счета» / Accounts и перейди к результату.",
      ],
    ],
    expected: [
      "Health 200, environment QA, correct account and language preserved; if health fails, stop before executing state-changing checks.",
      "Health 200, окружение QA, правильный аккаунт и сохранённый язык. Если health не проходит, не начинай изменяющие данные проверки.",
    ],
    evidence: [
      "Write down URL, build SHA, date/time, browser and health response. This is the environment block of a bug report.",
      "Запиши URL, SHA сборки, время, браузер и ответ health. Это блок окружения в баг-репорте.",
    ],
  },
  {
    id: "session",
    chapter: "start",
    pages: ["settings", "environments", "team-admin"],
    title: ["Session lifecycle and access", "Жизненный цикл сессии и доступ"],
    preparation: [
      "Use your own synthetic account; preserve unsaved work.",
      "Используй свой синтетический аккаунт; сохрани несохранённую работу.",
    ],
    actions: [
      [
        "Open a private browser window. Request GET /api/accounts without signing in.",
        "Открой приватное окно. Выполни GET /api/accounts без авторизации.",
      ],
      [
        "In your signed-in window confirm Accounts is accessible; sign out using Settings or the header. Try the protected address again.",
        "В основном окне проверь доступ к счетам; выйди через настройки или шапку. Повтори обращение к защищённому адресу.",
      ],
      [
        "Sign back in using the same learner. Compare account identifiers, language and QA workspace.",
        "Войди снова под тем же учеником. Сравни идентификаторы счёта, язык и QA Workspace.",
      ],
    ],
    expected: [
      "Anonymous and logged-out requests receive 401; sign-in restores access to your records, not another learner's.",
      "Без сессии и после выхода защищённый запрос даёт 401; после входа доступны свои записи, не чужие.",
    ],
    evidence: [
      "HTTP status, request ID, and own account ID. Do not capture Set-Cookie or credentials.",
      "HTTP-код, Request ID и ID своего счёта. Не сохраняй Set-Cookie и реквизиты входа.",
    ],
  },
  {
    id: "transfer-normal",
    chapter: "transfer",
    pages: ["overview", "accounts", "transfer", "activity", "trace"],
    title: [
      "Positive transfer: UI → API → ledger",
      "Обычный перевод: UI → API → проводки",
    ],
    preparation: [
      "Own EUR account with at least 125.05 available; note the starting balance B and recipient balance R from the Accounts view plus a fresh SQL Lab snapshot. Open F12 → Network.",
      "Свой EUR-счёт с остатком не менее 125.05; запиши B — свой баланс из Accounts, R — баланс получателя из свежего снимка SQL Lab. Открой F12 → Network.",
    ],
    actions: [
      [
        "Accounts → Transfer money. Set From account to your EUR account, Recipient to the assigned synthetic recipient, Amount 125.05, Reference QA-transfer-01.",
        "Счета → «Перевод». В From account выбери свой EUR-счёт, Recipient — назначенного учебного получателя, Amount 125.05, Reference QA-transfer-01.",
      ],
      [
        "Click Send transfer once. In Network select POST /api/transfers, inspect Payload and Response; copy the X-Request-ID from response headers and the transfer id from the response body.",
        "Нажми Send transfer один раз. В Network открой POST /api/transfers, изучи Payload и Response; скопируй X-Request-ID из заголовков ответа и id перевода из тела.",
      ],
      [
        "Open Transactions and Accounts; compare the actual debit. Find the same ID in Request trace. In SQL Lab refresh the snapshot and run Reconcile transfer ledger; locate the recorded transfer id.",
        "Открой Transactions и Accounts; сверяй фактическое списание. Найди тот же ID в Request trace. В SQL Lab обнови снимок, выполни Reconcile transfer ledger и найди id перевода.",
      ],
      [
        "Refresh or reopen the browser. Confirm the operation still exists and balances have not reverted.",
        "Обнови страницу или открой браузер снова. Проверь, что операция сохранилась, баланс не откатился.",
      ],
    ],
    expected: [
      "201, COMPLETED, one own debit 125.05, one recipient credit 125.05, B−125.05 and R+125.05; if the initial B is 100000.00, own balance is 99874.95. No duplicate transfer.",
      "201, COMPLETED, один дебет 125.05 и один кредит 125.05, B−125.05 и R+125.05. Если B=100000.00, свой остаток 99874.95. Дублей нет.",
    ],
    evidence: [
      "HTTP request ID, transfer ID, before/after balance, ledger rows and audit. Write actual numbers rather than the example.",
      "Request ID, id перевода, остатки до/после, обе проводки и аудит. Записывай фактические значения, а не цифры из примера.",
    ],
    cleanup: [
      "A transfer cannot be undone individually. Use a disposable workspace or explicitly agreed bank reset after saving evidence.",
      "Один перевод нельзя отменить. Используй одноразовый стенд или добровольный сброс своего банка после сохранения evidence.",
    ],
  },
  {
    id: "transfer-boundary",
    chapter: "transfer",
    pages: ["transfer", "accounts", "activity", "api"],
    title: [
      "Negative values and idempotency",
      "Негативные проверки и идемпотентность",
    ],
    preparation: [
      "Use a disposable bank; capture the balance and number of transfer entries.",
      "Используй одноразовый банк; зафиксируй баланс и число переводов.",
    ],
    actions: [
      [
        "Send 10.00 and copy the idempotency key and Request ID. Click Replay same request without changing fields.",
        "Отправь 10.00, скопируй ключ идемпотентности и Request ID. Не меняя поля, нажми Replay same request.",
      ],
      [
        "Check history: the repeated request has not created an additional debit. A genuinely new transfer requires a new key.",
        "Проверь историю: повтор не создал второго списания. Новой операции нужен новый ключ.",
      ],
      [
        "With a fresh key test amount 0, −1, 0.001 and an amount 0.01 higher than the actual available balance. If UI blocks the action, repeat through API Playground using the documented contract.",
        "С новым ключом проверь 0, −1, 0.001 и сумму на 0.01 больше фактического остатка. Если UI блокирует действие, проверь через API Playground по контракту.",
      ],
      [
        "After each rejected request compare both balances and transfer history, not just the error message.",
        "После каждого отклонённого запроса сверяй оба баланса и историю, а не только сообщение об ошибке.",
      ],
    ],
    expected: [
      "Replay 200 with replayed=true and no second debit; invalid decimal values 400, insufficient funds 409, unchanged financial state.",
      "Повтор 200 с replayed=true без второго дебета; недопустимые значения 400, недостаточно средств 409, финансовое состояние неизменно.",
    ],
    evidence: [
      "Record status, error and actual balances before/after for every case; separate tests for each input class.",
      "Зафиксируй код, ошибку и баланс до/после для каждого случая; отдельные ТК для классов входных данных.",
    ],
    cleanup: [
      "Use a disposable fixture. Do not reset an actively used bank just to clean one test.",
      "Используй одноразовые данные. Не сбрасывай рабочий учебный банк ради одного теста.",
    ],
  },
  {
    id: "card-lifecycle",
    chapter: "cards",
    pages: ["cards", "payments"],
    title: [
      "Create and change a virtual card",
      "Создание и состояния виртуальной карты",
    ],
    preparation: [
      "A synthetic EUR bank account with available funds. Note the card count.",
      "Есть синтетический EUR-счёт со средствами. Запиши число карт.",
    ],
    actions: [
      [
        "Cards → choose EUR account → Daily spending limit 100.00 → Create virtual card.",
        "Карты → выбери EUR-счёт → дневной лимит 100.00 → Create virtual card.",
      ],
      [
        "Observe card ID, last4, ACTIVE status, currency and spending limit. Refresh and verify persistence.",
        "Зафиксируй id карты, last4, ACTIVE, валюту и лимит. Обнови страницу и проверь сохранение.",
      ],
      [
        "Select Freeze, then attempt a 10.00 payment with that card. Return to Cards, Unfreeze, make a fresh payment.",
        "Нажми Freeze, затем попробуй платёж 10.00 этой картой. Вернись в Cards, Unfreeze, выполни новый платёж.",
      ],
      [
        "Change the daily limit to 50.00, reload, then restore 100.00 if this card was a shared test fixture.",
        "Измени лимит на 50.00, обнови страницу, затем верни 100.00, если это общие тестовые данные.",
      ],
    ],
    expected: [
      "Card persists, freeze prevents debit, unfreeze allows a valid payment; changed limit is retained. No actual payment network.",
      "Карта сохраняется, заморозка препятствует списанию, разморозка разрешает допустимый платёж; новый лимит сохраняется. Реальных платёжных сетей нет.",
    ],
    evidence: [
      "Card ID, status and limit before/after, payment HTTP response and no debit on rejection.",
      "ID карты, статус и лимит до/после, HTTP-ответ платежа и отсутствие дебета при отказе.",
    ],
    cleanup: [
      "Restore status and limit; use disposable bank if creating cards or payments that cannot be individually undone.",
      "Восстанови статус и лимит; создание карт и платежей с необратимым изменением выполняй на одноразовом банке.",
    ],
  },
  {
    id: "payment-limits",
    chapter: "cards",
    pages: ["payments", "cards", "activity", "agent-qa"],
    title: ["Daily limit and duplicate payment", "Лимит и повтор платежа"],
    preparation: [
      "Fresh ACTIVE EUR card with 100.00 daily limit, at least 100.00 funds; today's spending 0.00.",
      "Свежая ACTIVE EUR-карта с лимитом 100.00, баланс не менее 100.00; расход за сегодня 0.00.",
    ],
    actions: [
      [
        "Payments → select card, Merchant Training shop, Amount 25.50 → Make payment. Observe COMPLETED and saved transaction.",
        "Платежи → выбери карту, Merchant Training shop, Amount 25.50 → Make payment. Зафиксируй COMPLETED и сохранённую операцию.",
      ],
      [
        "Retry same payment. Inspect idempotency key, history and available balance; confirm spent remains 25.50.",
        "Нажми Retry same payment. Проверь ключ, историю и доступный баланс; расход остаётся 25.50.",
      ],
      [
        "New payment: attempt 74.51, then 74.50 with an independent new key. Finally attempt 0.01 using a new key.",
        "New payment: попробуй 74.51, затем 74.50 с независимым новым ключом. Затем 0.01 с новым ключом.",
      ],
      [
        "Compare daily_spent and ledger; rejected payments must not create debit entries. The daily limit is UTC-based.",
        "Сверь daily_spent и проводки; отклонённые платежи не создают дебет. Дневной лимит считается по UTC.",
      ],
    ],
    expected: [
      "25.50 + 74.50 exactly reaches limit, 74.51 and final 0.01 are rejected; replay does not count twice. The bank deducts only 100.00.",
      "25.50 + 74.50 ровно достигают лимита; 74.51 и последняя 0.01 отклоняются. Повтор не учитывается дважды. Банк списывает только 100.00.",
    ],
    evidence: [
      "HTTP statuses, IDs, card spend, balance and ledger. Record the actual daily date for repeatable work.",
      "HTTP-коды, ID, расход карты, баланс и проводки. Запиши фактическую дату UTC для повторяемости.",
    ],
    cleanup: [
      "Run on a fresh disposable fixture because spending history is intentionally persisted.",
      "Выполняй на свежем одноразовом стенде, так как история расходов сохраняется.",
    ],
  },
  {
    id: "fx",
    chapter: "cards",
    pages: ["exchange", "accounts", "activity"],
    title: [
      "Exchange calculation and history",
      "Обмен валют: расчёт и история",
    ],
    preparation: [
      "Own EUR account has 100.00 available; record EUR and USD balances before.",
      "Свой EUR-счёт содержит не менее 100.00; запиши остатки EUR и USD до операции.",
    ],
    actions: [
      [
        "Exchange → select EUR source → enter 100.00 → Exchange. Inspect the quote and confirmation.",
        "Обмен → выбери источник EUR → введи 100.00 → Exchange. Изучи котировку и подтверждение.",
      ],
      [
        "Calculate fee independently: 100 × 0.01 = 1.00 EUR. For rate 1.10, (100 − 1) × 1.10 = 108.90 USD; if quote changes, recompute with the displayed rate.",
        "Рассчитай комиссию: 100 × 0.01 = 1.00 EUR. Для курса 1.10: (100 − 1) × 1.10 = 108.90 USD; при иной котировке пересчитай по фактическому курсу.",
      ],
      [
        "Check Exchange history and Accounts, then Transactions. Retry the same exchange without changing fields; verify no extra debit or credit.",
        "Сверь Exchange history и Accounts, затем Transactions. Повтори тот же обмен без изменения полей; проверь отсутствие лишнего дебета/кредита.",
      ],
    ],
    expected: [
      "EUR decreases by 100.00, USD increases by the calculated received amount; fee and both ledger entries match, replay does not alter state.",
      "EUR уменьшается на 100.00, USD увеличивается на рассчитанную сумму; комиссия и обе проводки совпадают, повтор не меняет состояние.",
    ],
    evidence: [
      "Quote, calculation, both balances, receipt/Request ID and matching ledger.",
      "Котировка, расчёт, оба баланса, квитанция/Request ID и проводки.",
    ],
    cleanup: [
      "No individual reversal; use a disposable bank for this exercise.",
      "Отмена отдельной операции не предусмотрена; используй одноразовый банк.",
    ],
  },
]
