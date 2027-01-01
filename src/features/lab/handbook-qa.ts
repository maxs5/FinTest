import type { Exercise } from "./handbook-types.ts"

export const qaExercises: Exercise[] = [
  {
    id: "test-design",
    chapter: "manual",
    pages: [
      "guided-sprint",
      "practice",
      "requirements",
      "test-design",
      "test-cases",
      "qa-dashboard",
    ],
    title: [
      "From a requirement to useful test cases",
      "От требования к полезным тест-кейсам",
    ],
    preparation: [
      "Use a public requirement for normal transfer; do not use candidate answer keys.",
      "Возьми публичное требование обычного перевода; не используй ответы кандидата.",
    ],
    actions: [
      [
        "Guided sprint → Create sprint plan. Enter a descriptive name, select the relevant requirement or create one in Requirements.",
        "Практический спринт → Create sprint plan. Введи понятное название, выбери связанное требование или создай в Requirements.",
      ],
      [
        "Example requirement: amounts must be positive, two decimals maximum, not above available funds. Ask a mentor about unspecified rounding or limits; mark those questions.",
        "Пример требования: сумма положительная, максимум два знака, не больше доступных средств. Неясные правила округления/лимитов уточни у наставника.",
      ],
      [
        "Test design lab: start with equivalence classes valid/invalid and boundaries 0, 0.01, B, B+0.01. Use state transitions for card status and decision table for funds × card active × limit.",
        "Test design lab: начни с классов valid/invalid и границ 0, 0.01, B, B+0.01. Для статуса карты используй переходы состояний, для средств × статус × лимит — таблицу решений.",
      ],
      [
        "Select the designed row and create a test case linked to the requirement. Add setup/steps/expected result, mark priority; do not combine unrelated checks in one case.",
        "Выбери строку дизайна и создай ТК с привязкой к требованию. Добавь предусловия, шаги, ожидаемый результат и приоритет; не смешивай несвязанные проверки.",
      ],
    ],
    expected: [
      "A small set of test cases covers the identified risks and traces to the requirement. It does not imply any case is already passed.",
      "Небольшой набор ТК покрывает найденные риски и связан с требованием. Это не означает, что тесты уже пройдены.",
    ],
    evidence: [
      "Requirement ID, selected technique, cases and uncovered questions.",
      "ID требования, техника, ТК и оставшиеся вопросы.",
    ],
  },
  {
    id: "manual-run",
    chapter: "manual",
    pages: [
      "test-runs",
      "releases",
      "qa-dashboard",
      "practice",
      "guided-sprint",
      "reports",
    ],
    title: [
      "Run cases and record actual evidence",
      "Прогон ТК и фиксация фактических результатов",
    ],
    preparation: [
      "At least one saved case plus an identified environment/build and release plan.",
      "Есть хотя бы один сохранённый ТК, известное окружение/сборка и план релиза.",
    ],
    actions: [
      [
        "Releases → Create release plan. Name it e.g. Transfer regression; describe scope. This is not a Vercel deployment.",
        "Релизы → Create release plan. Например, Transfer regression; опиши объём проверок. Это не деплой Vercel.",
      ],
      [
        "Test runs → Create manual run: enter title, choose environment and release plan. Execute each linked test case in the actual tool.",
        "Тестовые прогоны → Create manual run: введи название, выбери окружение и релиз. Выполни каждый ТК в соответствующем инструменте.",
      ],
      [
        "Record manual result: select run, case, PASSED/FAILED/BLOCKED/SKIPPED and observed evidence. Include Request ID if available, actual values and reason if blocked.",
        "Record manual result: выбери прогон, ТК, PASSED/FAILED/BLOCKED/SKIPPED и фактические доказательства. Добавь Request ID при наличии, реальные значения, причину BLOCKED.",
      ],
      [
        "Open Reports: select exact release/environment, verify linked outcomes and coverage; missing cases are not PASS.",
        "Открой Reports: выбери точный релиз/окружение, проверь связанные результаты и покрытие; отсутствие проверки не PASS.",
      ],
    ],
    expected: [
      "Results are recorded once per case/run and traceable. Read-only checks need no cleanup; changing scenarios describe restore or disposable fixture.",
      "Результаты записаны по одному на ТК/прогон и прослеживаются. Read-only без постусловий; для изменений — восстановление или одноразовые данные.",
    ],
    evidence: [
      "Artifacts: requirement → test case → run → actual result; test summary with incomplete checks and reasons.",
      "Артефакты: требование → ТК → прогон → фактический результат; сводка непроверенного и причин.",
    ],
  },
  {
    id: "blind-research",
    chapter: "candidate",
    pages: ["candidate", "practice"],
    title: [
      "Independent exploratory testing",
      "Самостоятельное исследовательское тестирование",
    ],
    preparation: [
      "Use Release candidate lab and public requirements only. Begin with a clearly recorded revision and state.",
      "Используй только Release candidate lab и публичные требования. Запиши версию и исходное состояние.",
    ],
    actions: [
      [
        "Choose candidate-v1. Read Requirements, then formulate a charter: verify transfer, cards or consistency within the published contract.",
        "Выбери candidate-v1. Прочитай Requirements; сформулируй чартер: проверить переводы, карты или целостность в рамках публичного контракта.",
      ],
      [
        "Select Operation, review Request JSON and edit a value derived from your test design. Send; inspect actual HTTP response, state and audit evidence.",
        "Выбери Operation, изучи Request JSON, измени поле по своему тест-дизайну. Отправь; изучи реальный HTTP-ответ, состояние и evidence.",
      ],
      [
        "Vary one input or state at a time; trace each observation to the public rule. Record uncertain behavior as question, not defect.",
        "Меняй один параметр или состояние за раз; сопоставляй наблюдение с публичным правилом. Неясность фиксируй вопросом, не багом.",
      ],
      [
        "If required, Reset candidate → Confirm candidate reset; verify selected revision only has reset. Candidate history and normal bank remain separate.",
        "При необходимости Reset candidate → Confirm candidate reset; сверяй сброшенное состояние именно выбранной версии. История кандидата и обычный банк разделены.",
      ],
    ],
    expected: [
      "You can justify expected behavior from requirements and obtain reproducible observations without knowing the hidden defect catalogue.",
      "Ты можешь обосновать ожидание требованиями и получить воспроизводимые наблюдения без знания каталога скрытых дефектов.",
    ],
    evidence: [
      "Revision, actual build, request IDs, before/after state, observed results; no answer-key access.",
      "Версия, фактическая сборка, Request ID, состояние до/после, наблюдения; без доступа к ответам.",
    ],
  },
  {
    id: "bug-retest",
    chapter: "candidate",
    pages: ["bugs", "test-runs", "candidate", "mentor-feedback"],
    title: [
      "Write a reproducible bug and retest it",
      "Баг-репорт и проверка исправления",
    ],
    preparation: [
      "A real discrepancy has been confirmed and linked to a FAILED manual result. Do not invent a defect to fill a field.",
      "Подтверждено реальное расхождение, связанное с FAILED-результатом. Не придумывай дефект ради заполнения формы.",
    ],
    actions: [
      [
        "Bugs → Create defect from failed result. Select your failed run result, use a title describing behavior and conditions, not a guessed cause.",
        "Баги → Create defect from failed result. Выбери свой FAILED-результат, заголовок описывает поведение и условия, не предполагаемую причину.",
      ],
      [
        "Reproduction steps: specify environment/build, starting data, exact actions and inputs. Expected: cite public requirement. Actual: include actual response/state. Select severity and save.",
        "Reproduction steps: окружение/сборка, тестовые данные, точные действия и ввод. Expected: правило. Actual: фактический ответ/состояние. Выбери severity и сохрани.",
      ],
      [
        "After triage and FIXED, reproduce the same case with fresh data on the appropriate newer revision. Capture new request ID, result and comparative evidence.",
        "После triage и FIXED воспроизведи тот же ТК с чистыми данными на подходящей новой версии. Получи новый Request ID и сравнительные доказательства.",
      ],
      [
        "Create a new retest run/result; link the same case. Verify only if actual outcome meets expected; reopen otherwise. Keep original defect evidence.",
        "Создай новый прогон ретеста/результат; свяжи тот же ТК. VERIFIED только при совпадении с ожиданием, иначе переоткрой. Старые доказательства сохрани.",
      ],
    ],
    expected: [
      "Bug reproducible by another tester; verification requires fresh actual evidence after fix, not a manually changed label alone.",
      "Другой тестировщик воспроизводит баг; VERIFIED требует новых фактических доказательств после исправления, а не просто смены статуса.",
    ],
    evidence: [
      "Title, preconditions, numbered steps, expected, actual, severity, build, Request ID, retest result. Exclude private keys and passwords.",
      "Заголовок, предусловия, нумерованные шаги, ожидаемый/фактический, severity, сборка, Request ID, ретест. Без ключей и паролей.",
    ],
  },
  {
    id: "network",
    chapter: "api",
    pages: ["api", "transfer", "logs", "trace"],
    title: ["DevTools and API Playground", "DevTools и API Playground"],
    preparation: [
      "Signed in to your learner; use browser Chrome on your computer.",
      "Войди под учеником; используй Chrome на компьютере.",
    ],
    actions: [
      [
        "F12 → Network → Fetch/XHR; clear search filter and existing log, keep panel open, refresh Accounts. Select GET /api/accounts.",
        "F12 → Network → Fetch/XHR; очисти поисковый фильтр и список, оставь панель открытой, обнови Accounts. Выбери GET /api/accounts.",
      ],
      [
        "Headers → verify method, URL, status, X-Request-ID. Response → inspect data.accounts and recipients. Compare balance to UI. Do not copy cookies.",
        "Headers → метод, URL, статус, X-Request-ID. Response → data.accounts, recipients. Сверь баланс с UI. Не копируй cookie.",
      ],
      [
        "In API Playground choose GET and input /api/accounts, then Send request. Observe the response and contract validation when available.",
        "В API Playground выбери GET, введи /api/accounts, нажми Send request. Изучи ответ и проверку контракта, если доступна.",
      ],
      [
        "Repeat for /api/transactions and /api/events. Determine whether a non-2xx is expected for a negative check before treating it as a bug.",
        "Повтори для /api/transactions и /api/events. При non-2xx определи, ожидаем ли этот код для негативного теста, прежде чем заводить баг.",
      ],
    ],
    expected: [
      "Actual method/status/body match the contract and owned UI data. GET has no debit or write. Contract validation tests shape, not correctness of business values.",
      "Метод/код/тело соответствуют контракту и своим данным UI. GET ничего не списывает. Проверка схемы не доказывает корректность бизнес-значений.",
    ],
    evidence: [
      "Sanitized request/response, request ID, status, endpoint and comparison with UI.",
      "Очищенный запрос/ответ, Request ID, статус, endpoint и сравнение с UI.",
    ],
  },
  {
    id: "postman-setup",
    chapter: "api",
    pages: ["api", "guided-sprint", "environments"],
    title: [
      "Postman workspace and session",
      "Postman: подготовка и авторизация",
    ],
    preparation: [
      "Download the provided Postman collection or use the desktop app without paid features.",
      "Скачай коллекцию Postman; используй бесплатные возможности desktop-приложения.",
    ],
    actions: [
      [
        "Download Postman collection from this guide. In Postman Import → select the JSON; choose the imported FinTest QA collection.",
        "Скачай коллекцию в этой инструкции. Postman → Import → выбери JSON и открой импортированную коллекцию FinTest QA.",
      ],
      [
        "Collection → Variables: baseUrl = http://127.0.0.1:4174 for disposable server; or https://fin-test-qa.vercel.app for your own hosted QA bank. Save only the non-secret variables.",
        "Collection → Variables: baseUrl = http://127.0.0.1:4174 для одноразового сервера или https://fin-test-qa.vercel.app для своего облачного банка. Сохрани только несекретные переменные.",
      ],
      [
        "Open 01 Health / build → Send. Check the environment. Open 02 Sign in → Body raw JSON; enter your synthetic email/password locally and Send once. Do not share/save credentials to a synced collection.",
        "Открой 01 Health / build → Send. Проверь окружение. 02 Sign in → Body raw JSON; введи учебный email/пароль только локально, нажми Send. Не сохраняй секреты в общей коллекции.",
      ],
      [
        "Cookie jar must be enabled. Open 03 Current session and 04 Accounts, Send separately. If 401, repeat login on the identical baseUrl and check cookie jar/domain.",
        "Cookie jar должен быть включён. Выполни отдельно 03 Current session и 04 Accounts. При 401 повтори вход с тем же baseUrl и проверь cookie jar/домен.",
      ],
    ],
    expected: [
      "Health 200, sign-in/current session 200 and Accounts 200 with your ids. A hosted session cookie cannot authorize a different hostname.",
      "Health 200, вход/current session 200, Accounts 200 с твоими ID. Сессионная cookie другого домена не авторизует этот.",
    ],
    evidence: [
      "Environment URL, HTTP codes, response structure with synthetic IDs. Hide password and session cookie.",
      "URL окружения, HTTP-коды, структура ответа с учебными ID. Скрывай пароль и cookie.",
    ],
  },
  {
    id: "postman-transfer",
    chapter: "api",
    pages: ["api", "transfer", "trace"],
    title: ["Postman transfer and replay", "Postman: перевод и повтор запроса"],
    preparation: [
      "Sign in as described above. Read Accounts and save actual source and recipient IDs; this example has placeholders and does not work unchanged.",
      "Войди по предыдущему упражнению. Прочитай Accounts, возьми фактические ID своего счёта и получателя; пример с плейсхолдерами сразу не работает.",
    ],
    actions: [
      [
        "Open 06 Transfer in Postman. Body → raw JSON. Replace sourceAccountId and destinationAccountId with accounts[0].id and recipients[0].id from your session; use a fresh unique idempotencyKey.",
        "Открой 06 Transfer в Postman. Body → raw JSON. Подставь sourceAccountId и destinationAccountId из accounts[0].id и recipients[0].id своей сессии, создай уникальный idempotencyKey.",
      ],
      [
        "Check POST {{baseUrl}}/api/transfers, Content-Type application/json, send once. Copy response header X-Request-ID into collection variable requestId.",
        "Проверь POST {{baseUrl}}/api/transfers, Content-Type application/json, отправь один раз. Скопируй X-Request-ID из заголовка ответа в переменную requestId.",
      ],
      [
        "Run 05 Transactions, 07 Events, 08 Trace by Request ID and 09 Audit logs by Request ID individually. Compare ledger, outbox and audit with transfer id.",
        "Выполни отдельно 05 Transactions, 07 Events, 08 Trace by Request ID, 09 Audit logs by Request ID. Сверь проводку, outbox и аудит с id перевода.",
      ],
      [
        "On disposable data, replay exact same JSON with same key; confirm there is no second debit. Save only sanitized evidence, not the filled session credentials.",
        "На одноразовых данных повтори тот же JSON с тем же ключом; проверь отсутствие второго дебета. Сохрани только обезличенное evidence, не заполненный пароль.",
      ],
    ],
    expected: [
      "First transfer 201, exact replay 200 and replayed=true. Transactions and Trace refer to one logical transfer. Events are not processed automatically.",
      "Первый перевод 201, точный повтор 200 и replayed=true. Transactions и Trace подтверждают один логический перевод. События не обрабатываются автоматически.",
    ],
    evidence: [
      "Payload, first and replay response, both request IDs, transfer ID, ledger, event and audit. Actual status from Postman, never assumed.",
      "Payload, первый ответ и повтор, оба Request ID, id перевода, проводки, событие, аудит. HTTP-код фактически из Postman.",
    ],
    cleanup: [
      "Use disposable bank or keep own deliberate training transaction. Do not run the collection in bulk.",
      "Используй одноразовую БД либо оставь свою сознательно созданную операцию. Не запускай коллекцию целиком.",
    ],
    snippet: {
      label: [
        "Transfer request template – replace placeholders",
        "Шаблон запроса — замени плейсхолдеры",
      ],
      language: "json",
      code: JSON.stringify(
        {
          sourceAccountId: "<own account UUID>",
          destinationAccountId: "<assigned recipient UUID>",
          amount: "12.34",
          idempotencyKey: "<unique key>",
          description: "QA Postman practice",
        },
        null,
        2,
      ),
    },
  },
  {
    id: "sql-verify",
    chapter: "sql",
    pages: ["sql-lab", "accounts", "activity"],
    title: [
      "SQL SELECT, filter and aggregate",
      "SQL SELECT, фильтрация и агрегация",
    ],
    preparation: [
      "Make a small ordinary bank transfer and record its id. Use SQL Lab, not direct Neon.",
      "Выполни небольшой обычный перевод, запиши его id. Используй SQL Lab, не прямой Neon.",
    ],
    actions: [
      [
        "Open SQL Lab → Load snapshot. In schema six projected tables are visible; observe capturedAt and any truncation warning.",
        "SQL Lab → Load snapshot. В схеме шесть проекций таблиц; изучи capturedAt и предупреждения об усечении.",
      ],
      [
        "Paste the first SELECT below and Run query. Compare account_role OWN and RECIPIENT; check currency, balance and available_balance.",
        "Вставь первый SELECT ниже, Run query. Сравни account_role OWN и RECIPIENT; валюту, balance и available_balance.",
      ],
      [
        "For transfer reconciliation, use the second query and select your actual id row. Independently compare amount, debited and credited; no floating point approximation needed.",
        "Для сверки перевода выполни второй запрос и выбери строку своего фактического id. Независимо сравни amount, debited и credited.",
      ],
      [
        "Perform another small transfer, rerun before refreshing: snapshot is unchanged. Click Refresh snapshot, then Run query again; compare new values.",
        "Выполни другой небольшой перевод, повтори запрос до обновления: снимок прежний. Нажми Refresh snapshot и Run query; сравни новые значения.",
      ],
    ],
    expected: [
      "SELECT returns own data, both ledger directions match amount and snapshot updates only after refresh. Truncated data limits conclusions.",
      "SELECT возвращает свои данные, обе проводки совпадают с суммой; снимок обновляется только по команде. Усечение ограничивает выводы.",
    ],
    evidence: [
      "Query text, capturedAt, transfer ID and actual query rows; screenshot/export with no personal data.",
      "SQL, capturedAt, id перевода и фактические строки; скрин/экспорт без персональных данных.",
    ],
    snippet: {
      label: ["Run each query separately", "Выполни каждый запрос отдельно"],
      language: "sql",
      code: "SELECT account_role, currency, balance, available_balance\nFROM accounts ORDER BY currency, account_role;\n\nSELECT t.id, t.amount,\n SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END) AS debited,\n SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END) AS credited\nFROM transfers t JOIN transactions l ON l.reference = t.id::text\nGROUP BY t.id, t.amount;",
    },
  },
  {
    id: "sql-safe",
    chapter: "sql",
    pages: ["sql-lab", "trace", "agent-qa"],
    title: [
      "Read-only SQL and event correlation",
      "Read-only SQL и корреляция событий",
    ],
    preparation: [
      "Snapshot loaded; a normal transfer has generated an outbox event.",
      "Снимок загружен; обычный перевод создал outbox-событие.",
    ],
    actions: [
      [
        "Open schema events and audit_logs. Select Event correlation, then Run query; find source request ID and event status.",
        "Открой схемы events и audit_logs. Выбери Event correlation → Run query; найди source Request ID и статус события.",
      ],
      [
        "Paste the SELECT below to filter transfers with audit. The ID in events is operation_id, not the request ID; compare it to transfer id.",
        "Вставь SELECT ниже для связи переводов с событиями и аудитом. operation_id в events — ID операции, не Request ID; сопоставь с id перевода.",
      ],
      [
        "Try a write statement only in the disposable SQL Lab, e.g. UPDATE accounts SET balance=0. It must be rejected by the read-only guard. Run SELECT again; no changes.",
        "Только в учебном SQL Lab попробуй UPDATE accounts SET balance=0. Read-only защита должна отклонить. Повтори SELECT, изменения отсутствуют.",
      ],
    ],
    expected: [
      "Own read-only data correlates; write is denied. The Lab cannot execute arbitrary SQL against Neon and does not expose another user's records.",
      "Свои read-only данные коррелируют; запись запрещена. Лаборатория не выполняет произвольный SQL в Neon и не показывает чужие данные.",
    ],
    evidence: [
      "SQL query, actual row IDs, read-only denial and unchanged snapshot. No postcondition for successful read-only checks.",
      "SQL, фактические ID строк, отказ на запись и неизменный снимок. Для успешных read-only проверок постусловие не требуется.",
    ],
    snippet: {
      label: [
        "Join operation, event and audit",
        "JOIN операции, события и аудита",
      ],
      language: "sql",
      code: "SELECT t.id AS transfer_id, e.status, e.source_request_id, a.action\nFROM transfers t\nJOIN events e ON e.operation_id = t.id\nLEFT JOIN audit_logs a ON a.request_id = e.source_request_id::text\nORDER BY t.created_at DESC;",
    },
  },
  {
    id: "event-cycle",
    chapter: "events",
    pages: ["events", "trace", "logs"],
    title: [
      "Outbox → consumer → notification",
      "Outbox → consumer → уведомление",
    ],
    preparation: [
      "Complete one small normal transfer; copy X-Request-ID and note own balance.",
      "Выполни небольшой обычный перевод; скопируй X-Request-ID и запиши свой баланс.",
    ],
    actions: [
      [
        "Async events → Refresh queue → choose WAITING. Locate the event whose correlation/source request ID equals your transfer's header.",
        "Асинхронные события → Refresh queue → WAITING. Найди событие, correlation/source Request ID которого совпадает с заголовком перевода.",
      ],
      [
        "Click Process event. Observe status/attempt count, Consumer attempts and Delivered notifications for its event ID.",
        "Нажми Process event. Изучи статус/число попыток, Consumer attempts и Delivered notifications для его event ID.",
      ],
      [
        "Click Replay delivery; compare notification count for that event and own balance. It may have a new HTTP request ID but one logical delivery.",
        "Нажми Replay delivery; сравни число уведомлений этого события и баланс. HTTP Request ID может быть новым, логическая доставка одна.",
      ],
      [
        "Request trace → paste the source ID → Find trace → Download evidence JSON; inspect original operation, event and attempt IDs.",
        "Request trace → вставь исходный ID → Find trace → Download evidence JSON; изучи исходную операцию, событие, ID попыток.",
      ],
    ],
    expected: [
      "WAITING → PROCESSED, one notification; replay is idempotent, no balance change beyond original transfer.",
      "WAITING → PROCESSED, одно уведомление; повтор идемпотентен, баланс не меняется сверх исходной операции.",
    ],
    evidence: [
      "Source request ID, event ID, attempt request ID, notification count before/after and evidence JSON.",
      "Source Request ID, event ID, Request ID попытки, число уведомлений до/после и evidence JSON.",
    ],
  },
  {
    id: "event-retry",
    chapter: "events",
    pages: ["events", "logs", "trace", "agent-qa"],
    title: [
      "Controlled retry and dead-letter recovery",
      "Управляемые retry и dead letter",
    ],
    preparation: [
      "Create a new disposable bank operation and identify its WAITING event. This is a documented controlled exercise, not a hidden defect.",
      "Создай новую операцию в одноразовом банке, найди её WAITING-событие. Это документированное упражнение, не скрытый баг.",
    ],
    actions: [
      [
        "Click Simulate failure once. Refresh the queue, inspect RETRY and attempts.",
        "Нажми Simulate failure один раз. Обнови очередь, изучи RETRY и attempts.",
      ],
      [
        "Repeat the offered failure action until the configured third failure reaches DEAD. Before recovery, check that no notification exists for the event.",
        "Повтори доступное действие ошибки до третьей попытки и DEAD. До восстановления проверь отсутствие уведомления по данному событию.",
      ],
      [
        "Click Redrive dead letter, then Process event successfully. Review attempt history and delivered notification.",
        "Нажми Redrive dead letter, затем Process event успешно. Изучи историю попыток и доставленное уведомление.",
      ],
      [
        "Open Audit logs and Request trace for the source ID. Compare attempt statuses, timestamps and original ledger; no second bank debit.",
        "Открой Audit logs и Request trace по source ID. Сверь статусы попыток, время и исходные проводки; второго списания нет.",
      ],
    ],
    expected: [
      "Retry / DEAD / requeue / success follow documented state transitions. Only successful delivery creates the notification; original financial state stays unchanged.",
      "Retry / DEAD / requeue / success соответствуют задокументированным переходам. Уведомление создаётся при успешной доставке; финансовое состояние не меняется.",
    ],
    evidence: [
      "Each attempt request ID, before/after event status, count of notifications and existing ledger. Record the intentional fault separately.",
      "Request ID каждой попытки, статус до/после, количество уведомлений и проводки. Намеренный сбой обозначь отдельно.",
    ],
  },
]
