// Presentation strings only; API values and user content remain unchanged.
export const ruUi: Record<string, string> = {
  "HTTP → Kafka → Kibana correlation":
    "Сквозная трассировка HTTP → Kafka → Kibana",
  "Follow the same synthetic operation through real broker records, HTTP responses and indexed logs. The three services run locally, never on the hosted bank.":
    "Проследите одну учебную операцию через реальные сообщения брокера, HTTP-ответы и записи в индексе. Все три сервиса работают локально, не в облачном банке.",
  "Correlation lab setup and evidence":
    "Настройка и доказательства сквозной трассировки",
  "Load local correlation JSON report":
    "Загрузить локальный JSON-отчёт трассировки",
  "Invalid or incomplete correlation report.":
    "Некорректный или неполный отчёт трассировки.",
  "Indexed documents": "Записей в индексе",
  "Open the Data View in your running local Kibana before stopping the stack. IDs cannot be searched in the hosted bank.":
    "Откройте Data View в работающей локальной Kibana до остановки стека. Эти идентификаторы нельзя искать в облачном банке.",
  "Run the integrated local correlation suite or the individual labs. In the integrated run, search the same source Request ID in Kibana and match real Kafka topic, partition and offset. Their disposable IDs differ from the hosted bank. Import the JSON into this release.":
    "Запустите общий локальный набор трассировки или отдельные лаборатории. В общем прогоне найдите один source Request ID в Kibana и сопоставьте Kafka topic, partition и offset. Их одноразовые ID отличаются от облачного банка. Импортируйте JSON в этот релиз.",
  "Integrated correlation lab": "Сквозная трассировка",

  "Start here": "Начните здесь",
  "FinTest user guide": "Инструкция FinTest",
  "Follow the steps, open the working tools, and keep evidence. No hidden bug answers.":
    "Следуй шагам, открывай рабочие инструменты и сохраняй доказательства. Без ответов скрытых багов.",
  "Download complete guide": "Скачать полную инструкцию",
  "Guide chapters": "Разделы инструкции",
  "Training branch": "Учебная ветка",
  "Previous chapter": "Предыдущая глава",
  "Next chapter": "Следующая глава",
  "Guided QA sprint": "Практический QA-спринт",
  "Work like a tester on a release: investigate, design tests, collect facts, report real defects, retest and automate. No hidden answers.":
    "Работайте как тестировщик на релизе: исследуйте, проектируйте проверки, собирайте факты, оформляйте дефекты, ретестируйте и автоматизируйте. Без скрытых ответов.",
  "Simulated team lead assignments": "Учебные задачи от тимлида",
  "Choose a short ticket, write your questions, obtain the scripted clarification and record your own requirement. A scope change comes after the first draft; no defect answers are provided.":
    "Выберите краткую задачу, запишите вопросы, получите заранее подготовленное уточнение и оформите своё требование. После первого черновика доступно изменение объёма; ответы о дефектах не раскрываются.",
  "Training ticket": "Учебная задача",
  "Initial scope": "Первоначальный объём",
  "Scope change": "Изменение объёма",
  "Questions for the lead": "Вопросы тимлиду",
  "Read simulated clarification": "Получить учебное уточнение",
  "Your acceptance conditions": "Ваши условия приёмки",
  "Save requirement draft": "Сохранить черновик требования",
  "Use saved requirement": "Выбрать сохранённое требование",
  "Sprint brief": "Задача от тимлида",
  "Team lead: verify the banking release candidate against its published contract. Choose your own scenarios and boundaries. Do not assume every failure is a defect or every 200 is correct.":
    "Тимлид: проверьте релиз-кандидат банка по опубликованному контракту. Самостоятельно выберите сценарии и границы. Не каждый отказ — дефект, и не каждый 200 — корректный результат.",
  "Use only synthetic data. Candidate releases have independent state; bank SQL, Kafka and Kibana labs are a separate backend exercise, not evidence of the same candidate.":
    "Используйте только учебные данные. У версий кандидата отдельное состояние. SQL банка, Kafka и Kibana — отдельное backend-упражнение, а не доказательства по тому же кандидату.",
  "Select your sprint scope": "Выберите область спринта",
  "Select one existing release plan and requirement. Progress uses only those stored QA records; it is not a grade or release sign-off.":
    "Выберите план релиза и требование. Прогресс учитывает только связанные сохранённые QA-записи; это не оценка и не решение о выпуске.",
  "Choose release": "Выберите релиз",
  "Choose requirement": "Выберите требование",
  "New sprint release name": "Название нового плана спринта",
  "Create sprint plan": "Создать план спринта",
  "Release plans": "Планы релизов",
  "Analyze the requirement": "Анализ требования",
  "Read the candidate contract. Write expected behavior, unknowns and questions before testing.":
    "Изучите контракт кандидата. До тестирования запишите ожидаемое поведение, неизвестные условия и вопросы.",
  "Design test cases": "Проектирование тест-кейсов",
  "Apply boundaries, equivalence classes, state transitions or decision tables. Link cases to the selected requirement.":
    "Примените границы, классы эквивалентности, переходы состояний или таблицы решений. Свяжите кейсы с выбранным требованием.",
  "Linked cases": "Связанные кейсы",
  "Run tests and record facts": "Выполнение тестов и фиксация фактов",
  "Create a manual test run for the selected release. Compare status, response and expected behavior; record evidence and Request ID.":
    "Создайте ручной прогон для выбранного релиза. Сравните статус, ответ и ожидаемое поведение; зафиксируйте доказательства и Request ID.",
  "Manual runs": "Ручные прогоны",
  "Recorded results with evidence": "Результаты с доказательствами",
  "Report and retest defects": "Баг-репорты и ретест",
  "If observed behavior differs, report the defect with reproducible steps. Retest on the next candidate only after a fix; reopen if still failing.":
    "При расхождении оформите дефект с воспроизводимыми шагами. После исправления выполните ретест на следующем кандидате; переоткройте, если ошибка осталась.",
  "Documented failures": "Оформленные расхождения",
  "Verified retests": "Подтверждённые ретесты",
  "Automate and compare releases": "Автоматизация и сравнение релизов",
  "Use an agent to design a bounded scenario, execute it, inspect evidence and import it to a linked case. Compare release readiness and gaps; imported JSON is supplied evidence.":
    "С агентом спроектируйте ограниченный сценарий, выполните его, изучите доказательства и импортируйте в связанный кейс. Сравните готовность релизов и пробелы; импорт JSON — предоставленные результаты.",
  "Linked imported results": "Связанные импортированные результаты",
  "Backend tools · separate practical exercise":
    "Backend-инструменты · отдельное практическое упражнение",
  "Import the starter collection, sign in with a synthetic account, compare actual responses. The default target is a local lab; explicitly choose QA only for your own training account. Send individual requests.":
    "Импортируйте стартовую коллекцию, войдите с учебной учёткой, сравните фактические ответы. По умолчанию используется локальный тренажёр; для QA явно выберите свой учебный аккаунт. Отправляйте запросы по одному.",
  "Download Postman collection": "Скачать коллекцию Postman",
  "Create a synthetic transfer, read the ledger and outbox in SQL Lab, then inspect the exact Request ID in trace. The hosted outbox uses PostgreSQL, not Kafka.":
    "Создайте учебный перевод, проверьте проводки и outbox в SQL Lab, найдите точный Request ID в трассировке. Облачный outbox использует PostgreSQL, не Kafka.",
  "Run the actual local suites separately, inspect Kafka topic, partition and offset or Kibana Discover by Request ID. Their disposable fixtures and IDs are different from the hosted bank. Import the real JSON into this release if you want to track completion.":
    "Запустите настоящие локальные наборы отдельно, изучите topic, partition и offset Kafka или Kibana Discover по Request ID. Их одноразовые данные и идентификаторы отличаются от облачного банка. Импортируйте реальный JSON в этот релиз для учёта прогресса.",
  "Supplied suite reports for selected release":
    "Предоставленные отчёты для выбранного релиза",
  "Full sprint walkthrough": "Полная инструкция спринта",
  "Ready to test?": "Готовы тестировать?",
  "Start a practical QA sprint with clear tasks and links to tools.":
    "Начните учебный QA-спринт с понятными задачами и ссылками на инструменты.",

  "Security QA lab": "Тестирование безопасности API",
  "Practice access control using disposable synthetic learners. The hosted site is a report viewer, not a security scanner.":
    "Проверяйте доступ на одноразовых учебных аккаунтах. Сайт отображает отчёт, но не сканирует облачное API.",
  "Authentication: compare anonymous, valid, expired and signed-out sessions.":
    "Аутентификация: сравните анонимную, действующую, истёкшую и завершённую сессии.",
  "Authorization: compare own resources, another synthetic learner and mentor assignments.":
    "Авторизация: сравните свои ресурсы, ресурсы другого учебного аккаунта и назначения наставника.",
  "Evidence: compare HTTP status, Request ID and unchanged bank or QA state.":
    "Доказательства: сравните HTTP-статусы, Request ID и неизменность банка или QA Workspace.",
  "Security lab setup and manual exercises":
    "Настройка и ручные упражнения по безопасности",
  "Load local security JSON report":
    "Загрузить локальный JSON-отчёт безопасности",
  "Invalid or incomplete security report.":
    "Некорректный или неполный отчёт безопасности.",
  "These Request IDs belong only to the disposable local run, not the hosted trace explorer. No credentials or hidden candidate answers are included.":
    "Request ID относятся только к одноразовому локальному прогону, не к облачной трассировке. Учётные данные и ответы скрытых дефектов не включены.",

  "Performance lab · k6": "Нагрузочное тестирование · k6",
  "Run real bounded HTTP load locally against a fresh disposable bank. This website never sends load to the cloud API.":
    "Реальная ограниченная HTTP-нагрузка на новый одноразовый локальный банк. Сайт не отправляет нагрузку на облачный API.",
  "Install official k6 locally and project dependencies. Smoke: 1 VU × 5 iterations; load: 5 VUs × 10 iterations; two reads per iteration.":
    "Установи официальный k6 и зависимости проекта. Smoke: 1 виртуальный пользователь × 5 итераций; Load: 5 × 10; два запроса чтения на итерацию.",
  "Performance setup and exercises": "Настройка k6 и упражнения",
  "Load local k6 JSON report": "Открыть локальный JSON-отчёт k6",
  "Invalid or incomplete performance report.":
    "Некорректный или неполный отчёт нагрузочного тестирования.",
  "Supplied report · not independently verified":
    "Предоставленный отчёт · независимо не подтверждён",
  "Expected requests": "ожидаемых запросов",
  "HTTP requests": "HTTP-запросы",
  "HTTP error rate": "Доля HTTP-ошибок",
  "Check success rate": "Доля успешных проверок",
  "Import report into QA workspace": "Импортировать отчёт в QA Workspace",
  "Local PGlite measurements are practice results, not production capacity or service-level guarantees.":
    "Измерения локальной PGlite — учебные результаты, а не пропускная способность production или гарантии SLA.",

  "Contract passed": "Контракт соблюдён",
  "Contract failed": "Контракт нарушен",
  "Contract partly checked": "Контракт проверен частично",
  "Contract not checked": "Контракт не проверен",
  "OpenAPI contract check": "Проверка контракта OpenAPI",
  "Operation is not documented.": "Операция не описана в контракте.",
  "HTTP status is not documented.": "HTTP-код не описан в контракте.",
  "Response body schema is not documented; status alone is not a pass.":
    "Схема тела не описана; один HTTP-код не означает успешную проверку.",
  "Response content type differs from the contract.":
    "Тип содержимого ответа отличается от контракта.",
  "Response exceeds the local validation limit.":
    "Ответ превышает лимит локальной проверки.",
  "Response is not valid JSON.": "Ответ не является корректным JSON.",
  "Body does not match the JSON Schema.": "Тело не соответствует JSON Schema.",
  "Contract schema could not be compiled or loaded.":
    "Не удалось загрузить или скомпилировать схему контракта.",
  "A documented error response can pass its contract. This is not a business-logic or release verdict.":
    "Документированный ответ с ошибкой может соответствовать контракту. Это не проверка бизнес-логики или готовности релиза.",
  "Download contract report": "Скачать отчёт о контракте",

  "Baseline release (optional)": "Базовый релиз (необязательно)",
  "Baseline release": "Базовый релиз",
  "Regression comparison": "Сравнение регрессии",
  "Recorded regression": "Зафиксированная регрессия",
  "Lost execution coverage": "Потеря покрытия выполнением",
  "New pass": "Новый успешный результат",
  "Unchanged outcome": "Исход без изменений",
  "Other outcome change": "Другие изменения исхода",
  "Target non-passing cases": "Кейсы без успешного результата в целевом релизе",
  "Comparison filter": "Фильтр сравнения",
  "All compared cases": "Все сравниваемые кейсы",
  "No cases match this comparison filter.": "Нет кейсов по выбранному фильтру.",
  "Baseline result": "Результат базового релиза",
  "Target result": "Результат целевого релиза",
  "Evidence recorded": "Доказательства записаны",
  "No evidence recorded": "Доказательства не записаны",
  "Both releases use the same current requirement scope and declared environment. Outcomes are recorded results, not proof of a code regression or historical scope.":
    "Оба релиза сравниваются по текущим выбранным требованиям и одной заявленной среде. Записанные результаты не доказывают дефект кода или исторический состав требований.",

  "Attach automation evidence": "Связать доказательства автотеста",
  "Attach the completed server-recorded report to an existing test case. Its result is calculated from the assertions, not entered manually. Partial results are blocked.":
    "Свяжите завершённый серверный отчёт с тест-кейсом. Результат вычисляется по проверкам, а не вводится вручную. Частичные прогоны блокируются.",
  "Evidence attached": "Доказательства привязаны",
  "Open QA run": "Открыть QA-прогон",
  "Automation test case": "Тест-кейс автопроверки",
  "Automation release": "Релиз автопроверки",
  "Attach report": "Привязать отчёт",
  "Create a test case first": "Сначала создайте тест-кейс",
  "Agent custom automation workflow": "Работа агента с автотестами",
  "An authorized agent can read public requirements, create a bounded plan, execute steps, inspect actual assertions, and attach completed evidence to a test case. No model API is needed for the tools themselves.":
    "Авторизованный агент может прочитать требования, составить ограниченный сценарий, выполнить шаги, изучить результаты и связать отчёт с тест-кейсом. Для самих инструментов не требуется API модели.",
  "Remote MCP returns candidate-equivalent statuses, not separate network HTTP responses. UI checks require local Playwright. The personal AI client is not connected automatically.":
    "Удалённый MCP возвращает эквивалент статуса кандидата, а не отдельные сетевые HTTP-ответы. UI-проверки требуют локального Playwright. Личный AI-клиент не подключается автоматически.",
  AUTOMATION_RETEST_EVIDENCE_REQUIRED:
    "Для подтверждения нужен завершённый успешный повтор того же сценария в новой версии после Fixed.",
  AUTOMATION_RUN_INCOMPLETE: "Сначала завершите прогон.",
  USE_SERVER_AUTOMATION_IMPORT:
    "Для серверного отчёта используйте привязку автотеста.",
  AUTOMATION_ENVIRONMENT_UNKNOWN: "Не удалось подтвердить среду выполнения.",
  "Select case": "Выберите тест-кейс",
  "No release": "Без релиза",
  Release: "Релиз",

  "Custom automation": "Свои автотесты",
  "Create your own checks, run real HTTP steps in an isolated fixture, and compare versions. The runner never changes your practice bank or reveals the answer key.":
    "Создавайте свои проверки, запускайте реальные HTTP-шаги в изолированной среде и сравнивайте версии. Автотесты не изменяют ваш учебный банк и не раскрывают ответы.",
  "Test scenario": "Сценарий автотеста",
  "Scenario name": "Название сценария",
  "Each run starts from a fresh synthetic fixture. Assertions use exact JSON types: write strings in quotes, numbers without quotes, true/false or null. UI assertions are skipped online and executed by the local Playwright runner.":
    "Каждый прогон начинает с чистых учебных данных. Значения сверяются точно: строки в кавычках, числа без кавычек, true/false или null. UI-проверки выполняются локальным Playwright; на сайте они отмечены SKIPPED.",
  Step: "Шаг",
  "Remove step": "Удалить шаг",
  "Operation template": "Шаблон операции",
  "Choose operation": "Выберите операцию",
  Assertions: "Проверки",
  "Property path": "Путь к полю",
  Operator: "Условие",
  "Expected JSON value": "Ожидаемое значение JSON",
  "Remove assertion": "Удалить проверку",
  "Add assertion": "Добавить проверку",
  "Add step": "Добавить шаг",
  "Run scenario": "Запустить сценарий",
  "Run on both versions": "Запустить на обеих версиях",
  "Download plan": "Скачать сценарий",
  "Import plan": "Импорт сценария",
  "Plan JSON": "JSON сценария",
  "Load plan": "Загрузить сценарий",
  "Automation is running…": "Автотесты выполняются…",
  "Version comparison": "Сравнение версий",
  "Open report": "Открыть отчёт",
  "Automation report": "Отчёт автотестов",
  "Resume run": "Продолжить прогон",
  "Reuse plan": "Повторить сценарий",
  "Download report": "Скачать отчёт",
  "Run history": "История прогонов",
  "Runs remaining:": "Осталось прогонов:",
  "For full real-browser checks, download the plan and run the local Playwright command in the project.":
    "Для проверок в настоящем браузере скачайте сценарий и запустите команду Playwright локально в проекте.",
  INVALID_AUTOMATION_PLAN: "Некорректный сценарий автоматизации",
  AUTOMATION_BUILD_CHANGED:
    "Сборка изменилась после запуска. Создайте новый прогон.",
  AUTOMATION_RUN_LIMIT: "Лимит прогонов исчерпан.",
  AUTOMATION_STEP_ORDER:
    "Шаг уже выполнен или выбрана неправильная последовательность. Обновите отчёт.",
  AUTOMATION_TRANSPORT_MISMATCH:
    "Не удалось подтвердить HTTP-ответ. Откройте историю и продолжите прогон.",

  "Candidate revision": "Версия релиз-кандидата",
  "Both revisions run on this stand but have separate data and evidence. Your request stays in the editor when switching versions. No fix list is disclosed.":
    "Обе версии запущены на этом стенде, но данные и доказательства разделены. При переключении версий запрос остаётся в редакторе. Список исправлений не раскрывается.",
  "Actual environment:": "Фактическая среда:",
  "Deployment:": "Тип развёртывания:",
  "Actual build:": "Фактическая сборка:",
  "Not reported": "Не указано",
  "For a candidate bug marked Fixed, retest the same steps on the newer revision. Record a manual result with its new Request ID. Verify only if the actual result matches the requirement; otherwise reopen the bug.":
    "После перевода дефекта в Fixed повторите те же шаги в новой версии. Запишите ручной результат с новым Request ID. Подтверждайте исправление только при совпадении с требованиями, иначе переоткройте дефект.",
  "Build at request:": "Сборка на момент запроса:",
  CANDIDATE_RETEST_EVIDENCE_REQUIRED:
    "Для подтверждения исправления нужен новый Request ID из следующей версии: тот же запрос, выполненный после перевода дефекта в Fixed.",

  "Candidate bank summary": "Сводка учебного банка",
  "EUR balance": "Баланс EUR",
  "USD balance": "Баланс USD",
  "Recipient balance": "Баланс получателя",
  "Card status": "Статус карты",
  "Daily spending": "Расход за день",
  Active: "Активна",

  "Release candidate lab": "Тестирование релиз-кандидата",
  "Explore a separate fictional bank release. Compare actual behavior with the requirements, collect evidence and report defects in QA Workspace. No solutions are provided in the learner view.":
    "Исследуйте отдельную учебную версию банка. Сравнивайте фактическое поведение с требованиями, собирайте доказательства и оформляйте дефекты в QA Workspace. Ответы ученику не показываются.",
  "Requests remaining:": "Осталось запросов:",
  "Reset candidate": "Сбросить релиз-кандидат",
  "Reset only the fictional candidate state? Historical evidence and your banking and QA records remain.":
    "Сбросить только состояние учебного релиз-кандидата? История запросов, банк и QA-документация сохранятся.",
  "Confirm candidate reset": "Подтвердить сброс",
  "Candidate request": "Запрос к релиз-кандидату",
  "Edit the JSON payload and send a real HTTP request.":
    "Измените JSON и отправьте настоящий HTTP-запрос.",
  Operation: "Операция",
  "Request JSON": "JSON запроса",
  "Current candidate state": "Текущее состояние релиз-кандидата",
  "Last 40 requests are shown here; use the request ID in QA results and audit trace.":
    "Здесь последние 40 запросов. Используйте Request ID в результатах тестирования и трассировке.",
  "Mentor answer key": "Закрытый каталог наставника",
  "Spoiler warning: this restricted catalog contains the exact known defects and reproduction steps.":
    "Внимание: в закрытом каталоге указаны известные дефекты и точные шаги воспроизведения.",
  "Hide answer key": "Скрыть ответы",
  "Reveal answer key": "Показать ответы",
  "known defects": "известных дефектов",
  "Start from a reset candidate. Execute each request in order.":
    "Начните со сброшенного релиз-кандидата. Выполните запросы последовательно.",
  "Invalid JSON": "Некорректный JSON",
  Transfer: "Перевод",
  "Card state": "Состояние карты",
  Payment: "Платёж",
  History: "История",
  "Consume event": "Обработать событие",
  "Redrive event": "Перезапустить событие",
  "Read demo record": "Прочитать учебную запись",
  "Update demo record": "Изменить учебную запись",
  Transfers: "Переводы",
  "Cards and payments": "Карты и платежи",
  "Demo permissions": "Права учебных ролей",
  "EUR amount > 0, at most 500.00, two decimal places. New valid request: 201; identical key and amount: 200 without another movement; changed amount with same key: 409. Accepted transfers debit and credit the same amount and create two ledger entries. Insufficient funds: 409.":
    "Сумма EUR больше нуля, не более 500,00, до двух знаков после запятой. Новый корректный запрос: 201; повтор ключа и суммы: 200 без повторного движения денег; изменение суммы с тем же ключом: 409. Перевод списывает и зачисляет одинаковую сумму, создаёт две проводки. Недостаток средств: 409.",
  "Frozen cards reject all payments. Daily limit is 100.00 EUR inclusive, accumulated across all payments; rejected requests must not change state. New accepted payment: 201, one debit and ledger entry; same key and amount: 200 without another debit. Invalid amount: 400; eligibility failures: 409.":
    "Замороженная карта отклоняет все платежи. Дневной лимит 100,00 EUR включительно, учитывается сумма всех платежей; отклонение не меняет состояние. Новый платёж: 201, одно списание и проводка; повтор ключа и суммы: 200 без списания. Некорректная сумма: 400; нарушение условий: 409.",
  "Rate EUR→USD 1.10, fee 1% rounded half up to cents. Received amount = (amount − rounded fee) × rate, rounded half up to cents. Valid positive amount debits precisely; 201 on creation, identical replay 200 without new movements. Insufficient funds: 409.":
    "Курс EUR→USD 1,10; комиссия 1% с округлением до центов (половина вверх). Зачисление = (сумма − округлённая комиссия) × курс, округление по тому же правилу. Корректная сумма списывается точно; создание: 201; повтор: 200 без движений. Недостаток средств: 409.",
  "History returns ledger entries in chronological order ASC (oldest first) or DESC (newest first), filtered by currency ALL/EUR/USD. Pages start at 1, size 1–20, no duplicates between pages. Total is the count after filtering, before pagination.":
    "История возвращает проводки в порядке ASC (от старых к новым) или DESC (от новых к старым), с фильтром ALL/EUR/USD. Страницы с 1, размер 1–20, без повторов между страницами. Total — число записей после фильтрации до пагинации.",
  "The fixture starts WAITING. Failed attempts enter RETRY until the third failure (DEAD). Success enters PROCESSED and creates exactly one notification. Repeated success is idempotent. Redrive from DEAD restores WAITING and resets attempts to zero.":
    "Начальное состояние WAITING. Ошибочные попытки переводят в RETRY до третьей ошибки (DEAD). Успех переводит в PROCESSED и создаёт одно уведомление. Повторная успешная обработка идемпотентна. Redrive из DEAD возвращает WAITING и сбрасывает попытки до нуля.",
  "The fixed fictional editor can read/update its own demo record. The fictional viewer may read but never update (403). The other fixture record is inaccessible (404). These identities are not actual users; actual platform authorization always remains enforced.":
    "Учебный editor может читать и изменять свою запись. Учебный viewer может читать, но не изменять (403). Чужая учебная запись недоступна (404). Это вымышленные роли, не реальные пользователи; настоящие права доступа всегда соблюдаются.",

  "Loading page": "Загрузка страницы",
  "Loading workspace…": "Загрузка рабочего пространства…",
  "Something went wrong": "Что-то пошло не так",
  "FinTest recovered the application shell. Retry the current view before refreshing the entire page.":
    "FinTest восстановил интерфейс. Попробуйте открыть раздел ещё раз перед обновлением всей страницы.",
  "Reload application": "Перезагрузить приложение",
  "Access denied.": "Доступ запрещён.",
  "QA banking lab": "Учебный QA-банк",
  "QA training workspace": "Рабочее пространство QA",
  "Close navigation": "Закрыть меню",
  "Digital bank": "Цифровой банк",
  "QA workspace": "Рабочее пространство QA",
  Team: "Команда",
  "Sign out": "Выйти",
  "Close navigation overlay": "Закрыть меню навигации",
  "Open navigation": "Открыть меню",
  "Search accounts, tests, bugs…": "Поиск счетов, тестов, дефектов…",
  "Global search": "Глобальный поиск",
  "Training environment": "Учебная среда",
  Notifications: "Уведомления",
  "Collapse sidebar": "Свернуть боковую панель",
  "Banking built for quality": "Банк для практики тестирования",
  "One workspace.": "Одно рабочее пространство.",
  "Every quality signal.": "Все показатели качества.",
  "Experience a complete digital bank and the QA workspace that keeps every requirement, test, defect, and release connected.":
    "Работайте с цифровым банком и QA-пространством, где требования, тесты, дефекты и релизы связаны между собой.",
  "Secure synthetic environment · No real funds":
    "Безопасная учебная среда · Без реальных денег",
  "Sign in": "Войти",
  "Create account": "Создать аккаунт",
  "Welcome back": "С возвращением",
  "Start exploring": "Начните практику",
  "Sign in to FinTest": "Войти в FinTest",
  "Create your workspace": "Создайте рабочее пространство",
  "Use your synthetic .test email and a practice password.":
    "Используйте вымышленный адрес .test и учебный пароль.",
  "Your safe, synthetic banking environment is ready in seconds.":
    "Ваш безопасный учебный банк будет готов за несколько секунд.",
  "Full name": "Имя",
  "Practice email (.test)": "Учебный email (.test)",
  Password: "Пароль",
  "Practice password": "Учебный пароль",
  "Invitation code (required on hosted QA)":
    "Код приглашения (обязателен на облачном QA)",
  "One-time invitation": "Одноразовое приглашение",
  "Use fictional details only. Never enter your real email or password.":
    "Используйте только вымышленные данные. Не вводите реальные email и пароль.",
  "Enter workspace": "Войти в рабочее пространство",
  "Secure login": "Безопасный вход",
  "Demo ready": "Учебный стенд готов",
  "Real HTTP": "Реальный HTTP",
  "Synthetic data": "Учебные данные",
  "Practice workspace": "Рабочая среда",
  "Developer tools": "Инструменты разработчика",
  "API playground": "Песочница API",
  "Send real HTTP requests to the training API, inspect status, timing, body and request ID.":
    "Отправляйте реальные HTTP-запросы к учебному API, проверяйте статус, время, тело и ID запроса.",
  "OpenAPI specification ↗": "Спецификация OpenAPI ↗",
  Method: "Метод",
  Endpoint: "Эндпоинт",
  "JSON body": "Тело JSON",
  "Sending…": "Отправка…",
  "Send request": "Отправить запрос",
  "Reset training bank": "Сброс учебного банка",
  "Start with a new EUR 100000 account and empty recipient balance. Cards, payments, transfers, exchange history, and active scenarios are cleared. Your login, requirements, test cases, runs, bugs, releases and audit evidence are preserved. Previous account and card IDs stop working.":
    "Начните с нового счёта на 100 000 EUR и нулевого баланса получателя. Карты, платежи, переводы, история обмена и активные сценарии очищаются. Вход, требования, тест-кейсы, прогоны, дефекты, релизы и аудит сохраняются. Старые ID счетов и карт перестают работать.",
  "Reset bank data": "Сбросить банковские данные",
  "Type RESET to confirm": "Введите RESET для подтверждения",
  "Resetting…": "Сброс…",
  "Confirm bank reset": "Подтвердить сброс банка",
  Cancel: "Отмена",
  ". Retry the same reset to verify its outcome.":
    ". Повторите тот же запрос сброса, чтобы проверить результат.",
  "Previous reset confirmed.": "Предыдущий сброс подтверждён.",
  "Training bank reset.": "Учебный банк сброшен.",
  "QA documentation preserved.": "QA-документация сохранена.",
  Refresh: "Обновить",
  "Live training bank": "Учебный банк",
  Overview: "Обзор",
  Accounts: "Счета",
  "Your private synthetic accounts. Balances are read from PostgreSQL.":
    "Ваши личные учебные счета. Балансы получены из PostgreSQL.",
  "Send money": "Перевести деньги",
  "Loading accounts…": "Загрузка счетов…",
  "Training account": "Учебный счёт",
  "Available:": "Доступно:",
  "No accounts found.": "Счета не найдены.",
  "Secure synthetic transfer": "Безопасный учебный перевод",
  "Transfers are persisted atomically; retries reuse the same idempotency key.":
    "Переводы сохраняются атомарно; повтор использует тот же ключ идемпотентности.",
  "From account": "Со счёта",
  available: "доступно",
  Recipient: "Получатель",
  "Amount (EUR)": "Сумма (EUR)",
  Reference: "Назначение",
  "Idempotency key": "Ключ идемпотентности",
  "Replay same request": "Повторить тот же запрос",
  "Send transfer": "Отправить перевод",
  "New transfer": "Новый перевод",
  "(replayed, no second debit)": "(повтор без второго списания)",
  "Recent activity": "Последние операции",
  Transactions: "Транзакции",
  "Ledger rows returned by the backend for your accounts only.":
    "Проводки, возвращённые бэкендом только для ваших счетов.",
  "Loading transactions…": "Загрузка транзакций…",
  Date: "Дата",
  Type: "Тип",
  Amount: "Сумма",
  "Balance after": "Баланс после",
  "No transactions yet.": "Транзакций пока нет.",
  "Backend QA": "Тестирование бэкенда",
  "Audit logs": "Журналы аудита",
  "Match the X-Request-ID from a successful transfer with the stored audit event.":
    "Сопоставьте X-Request-ID успешного перевода с сохранённой записью аудита.",
  "Request or source correlation ID": "ID запроса или исходной корреляции",
  "Exact action": "Точное действие",
  "Filter logs": "Фильтровать логи",
  "Clear filter": "Сбросить фильтр",
  "Loading logs…": "Загрузка логов…",
  "No audit events yet.": "Записей аудита пока нет.",
  "Async events lab": "Лаборатория асинхронных событий",
  "Backend QA · transactional outbox": "Бэкенд QA · транзакционный outbox",
  "Real PostgreSQL event records and a manual consumer. Practice publish, retry, dead-letter and redrive without running Kafka or using paid services. A successful bank operation is independent of notification processing.":
    "Реальные записи событий в PostgreSQL и ручной обработчик. Практикуйте публикацию, повтор, dead-letter и возврат в очередь без Kafka и платных сервисов. Успешная банковская операция не зависит от доставки уведомления.",
  "Refresh queue": "Обновить очередь",
  "Event queue · latest 100": "Очередь событий · последние 100",
  "Event status": "Статус события",
  "· attempts": "· попыток",
  "· replay, no duplicate effect": "· повтор без дублирования",
  "No events yet. Make a synthetic transfer, payment or exchange first.":
    "Событий пока нет. Выполните учебный перевод, платёж или обмен.",
  "Event ID:": "ID события:",
  "Correlation / source request ID:": "Корреляция / ID исходного запроса:",
  "Process event": "Обработать событие",
  "Simulate failure": "Сымитировать сбой",
  "Redrive dead letter": "Вернуть из dead-letter",
  "Replay delivery": "Повторить доставку",
  "Consumer attempts · latest 100": "Попытки обработчика · последние 100",
  attempts: "попыток",
  "Request ID:": "ID запроса:",
  "· event:": "· событие:",
  "Delivered notifications": "Доставленные уведомления",
  "No notifications delivered.": "Уведомлений пока нет.",
  "No comments yet.": "Комментариев пока нет.",
  "Mentor feedback": "Отзывы наставника",
  "Comments on your own QA artifacts. Your mentor cannot edit or delete your work.":
    "Комментарии к вашим QA-артефактам. Наставник не может редактировать или удалять вашу работу.",
  "Mentor workspace": "Рабочее пространство наставника",
  "Assigned learners only": "Только назначенные ученики",
  "Review QA work and leave comments. The learner's bank, login and edit controls are intentionally unavailable.":
    "Проверяйте QA-работу и оставляйте комментарии. Банк, вход и редактирование данных ученика недоступны.",
  "Refresh assignments": "Обновить назначения",
  "Assigned learner": "Назначенный ученик",
  "Select learner…": "Выбрать ученика…",
  "No learner assigned.": "Ученики не назначены.",
  "Leave QA feedback": "Оставить обратную связь",
  "QA artifact": "QA-артефакт",
  "Select artifact…": "Выбрать артефакт…",
  Comment: "Комментарий",
  "Post comment": "Отправить комментарий",
  "Feedback history": "История комментариев",
  "Virtual cards": "Виртуальные карты",
  "Issue a synthetic card, change its daily spending limit, freeze and unfreeze it. No real payment network.":
    "Выпускайте учебную карту, меняйте дневной лимит, блокируйте и разблокируйте её. Без реальной платёжной сети.",
  Account: "Счёт",
  "Card account": "Счёт карты",
  "Daily spending limit": "Дневной лимит расходов",
  "Create virtual card": "Создать виртуальную карту",
  "Virtual ••••": "Виртуальная ••••",
  "Spent today (UTC):": "Потрачено сегодня (UTC):",
  "Daily limit:": "Дневной лимит:",
  Freeze: "Заблокировать",
  Unfreeze: "Разблокировать",
  "Set limit to": "Установить лимит",
  "No cards yet. Create your first virtual card.":
    "Карт пока нет. Создайте первую виртуальную карту.",
  Payments: "Платежи",
  "Test daily limits, frozen cards, balances and repeated submissions with the same idempotency key.":
    "Проверяйте дневные лимиты, заблокированные карты, балансы и повторные запросы с тем же ключом идемпотентности.",
  Card: "Карта",
  "Payment card": "Карта оплаты",
  Merchant: "Получатель платежа",
  "Payment amount": "Сумма платежа",
  "Key:": "Ключ:",
  "Retry same payment": "Повторить тот же платёж",
  "Make payment": "Выполнить платёж",
  "New payment": "Новый платёж",
  "Create a card first in Cards.": "Сначала создайте карту в разделе «Карты».",
  "(replay: no second debit)": "(повтор без второго списания)",
  "Payment history (actual records)": "История платежей (реальные записи)",
  "Exchange EUR → USD": "Обмен EUR → USD",
  "Deterministic training rate, 1% fee rounded in EUR, then USD credited to your own account. Actual backend calculation.":
    "Фиксированный учебный курс, комиссия 1% с округлением в EUR, затем USD зачисляются на ваш счёт. Реальный расчёт бэкенда.",
  "Rate:": "Курс:",
  "USD per EUR · Fee:": "USD за EUR · Комиссия:",
  "EUR available:": "Доступно EUR:",
  "Amount in EUR": "Сумма в EUR",
  "Exchange amount": "Сумма обмена",
  "Exchanging…": "Обмен…",
  "Replay exchange": "Повторить обмен",
  Exchange: "Обмен валют",
  "New exchange": "Новый обмен",
  Received: "Получено",
  "· fee": "· комиссия",
  "(replayed)": "(повтор)",
  "Exchange history": "История обмена",
  "Agent-ready QA": "QA для работы с агентами",
  "Automation & agents": "Автоматизация и агенты",
  "External agent acceptance": "Приёмка внешнего QA-агента",
  "Practice a complete QA cycle: consent, test design, actual regression, linked evidence, candidate defect and access revocation.":
    "Полный QA-цикл: согласие, тест-дизайн, реальный регресс, связанные доказательства, дефект кандидата и отзыв доступа.",
  "Runs on a disposable local database with the official MCP SDK; no AI model or paid API is invoked. A passing control test does not fix the deliberately broken candidate.":
    "Одноразовая локальная БД и официальный MCP SDK. Без AI-модели и платного API. Успешная проверка контрольной версии не означает исправление учебного дефекта.",
  "External agent exercise and connection guide":
    "Практическое задание и подключение внешнего агента",
  "Run repeatable HTTP and database checks with an agent in a local checkout. This page does not execute arbitrary code or contact a paid AI provider.":
    "Запускайте повторяемые HTTP- и SQL-проверки с агентом в локальной копии проекта. Эта страница не выполняет произвольный код и не обращается к платным ИИ.",
  "Discover capabilities": "Посмотреть возможности",
  "Machine-readable catalog of supported suites and evidence.":
    "Машиночитаемый каталог наборов тестов и доказательств.",
  "Run automated regression": "Запустить автоматический регресс",
  "Fresh disposable database, real HTTP requests, JSON result, nonzero exit on failure.":
    "Новая одноразовая база, реальные HTTP-запросы, результат JSON, ненулевой код завершения при ошибке.",
  "Controlled incident: lost payment response":
    "Контролируемый инцидент: потеря ответа платежа",
  "Arm once, make a payment, inspect its 503 and request ID, then retry the same key. Compare ledger, balance and audit log.":
    "Активируйте один сбой, выполните платёж, проверьте 503 и ID запроса. Повторите с тем же ключом. Сопоставьте проводки, баланс и аудит.",
  "Mode:": "Режим:",
  "Arm once": "Активировать один раз",
  Disarm: "Отключить",
  "Checking availability…": "Проверка доступности…",
  "Fault injection is available only in the local lab. It is disabled in hosted environments.":
    "Внедрение сбоев доступно только локально. В облаке отключено.",
  "Elasticsearch & Kibana: local log practice":
    "Elasticsearch и Kibana: локальная практика логов",
  "Investigate a real synthetic HTTP 503, distinguish it from a committed payment, find the retry and trace the consumer by Request ID in Kibana Discover.":
    "Исследуйте реальный учебный HTTP 503, отличите его от проведённого платежа, найдите повтор и работу обработчика по Request ID в Kibana Discover.",
  "Requires a dedicated local Elastic Basic stack. Only synthetic allowlisted logs are indexed; the cloud website does not run Kibana.":
    "Нужен отдельный локальный Elastic Basic. Индексируются только разрешённые синтетические логи; облачный сайт не запускает Kibana.",
  "Kibana setup and log exercises": "Настройка Kibana и задания по логам",
  "Apache Kafka: local practice": "Apache Kafka: локальная практика",
  "Use a real local Kafka broker to test event delivery, duplicate processing, retries, dead-letter topics, redrive and committed offsets. The cloud bank still uses PostgreSQL outbox.":
    "Используйте настоящий локальный брокер Kafka для проверки доставки событий, дублей, повторных попыток, DLQ, возврата в обработку и фиксации offsets. Облачный банк по-прежнему использует PostgreSQL outbox.",
  "Requires a local Apache Kafka broker. The report contains actual topic and partition offsets and request IDs. No broker is started by the website.":
    "Нужен локальный брокер Apache Kafka. Отчёт содержит реальные offsets топиков и разделов, а также ID запросов. Сайт не запускает брокер.",
  "Kafka lab setup and exercises": "Настройка Kafka и практические задания",
  "Connect an AI agent (MCP)": "Подключить ИИ-агента (MCP)",
  "Verified remote resource metadata:":
    "Проверенные метаданные удалённого ресурса:",
  "Copy MCP URL": "Копировать URL MCP",
  "Remote connection is not configured on this origin. Local MCP remains available.":
    "Удалённое подключение для этого адреса не настроено. Локальный MCP доступен.",
  "Revoke all my remote agent access":
    "Отозвать доступ всех моих удалённых агентов",
  "Start pnpm lab:workspace to retain your synthetic data. Add the stdio MCP server to a compatible AI client using node and the absolute path to scripts/qa-mcp.mjs. Sign in with the same fictional .test learner as the web UI.":
    "Запустите pnpm lab:workspace, чтобы сохранять учебные данные. Подключите stdio MCP-сервер к совместимому ИИ-клиенту через node и абсолютный путь scripts/qa-mcp.mjs. Используйте тот же вымышленный аккаунт .test, что и в веб-интерфейсе.",
  "This endpoint is available for connection, not yet connected to your AI client. Use OAuth, log in with your practice account and approve only the scopes you need.":
    "Адрес доступен для подключения, но это не означает, что ИИ-клиент уже подключён. Выберите OAuth, войдите в учебный аккаунт и разрешите только необходимые права.",
  "For ChatGPT, add a custom MCP server in Plugins if your account supports it. Confirm the exact callback with the administrator.":
    "В ChatGPT добавьте пользовательский MCP-сервер в разделе Plugins, если функция доступна на вашем аккаунте. Уточните точный callback у администратора.",
  "Official ChatGPT connection guide":
    "Официальная инструкция по подключению ChatGPT",
  "Revoke all remote agent access tokens for your own workspace?":
    "Отозвать все токены удалённых агентов для вашего рабочего пространства?",
  "MCP URL copied": "URL MCP скопирован",
  "Copy the URL manually": "Скопируйте URL вручную",
  "Local MCP runs disposable automated suites. Remote MCP supports scoped consistency checks, trace evidence and isolated practice tasks; full regression runs locally or in CI. No model API is called by FinTest.":
    "Локальный MCP запускает автотесты в одноразовой среде. Удалённый MCP поддерживает проверки своих данных, трассировку и изолированные учебные задачи; полный регресс запускается локально или в CI. FinTest не обращается к API языковых моделей.",
  "Agent workflow": "Рабочий процесс агента",
  "Read the OpenAPI contract and requirements.":
    "Изучить контракт OpenAPI и требования.",
  "Design cases with boundary, negative and ownership checks.":
    "Спроектировать граничные, негативные проверки и проверки прав доступа.",
  "Run deterministic regression and collect exact evidence. Use pnpm --silent qa:agent run browser after building and installing Chromium.":
    "Запустить регресс и собрать точные доказательства. После сборки и установки Chromium выполните pnpm --silent qa:agent run browser.",
  "Propose a bug report or test patch. Human review before merge or deployment.":
    "Предложить баг-репорт или исправление теста. Перед слиянием или деплоем нужна проверка человеком.",
  "Hands-on QA": "Практическое тестирование",
  "Practice backlog": "Бэклог практики",
  "Choose a ticket, investigate the contract, run actual checks, and submit linked QA evidence. Sandbox release candidates are deliberately isolated from your bank.":
    "Выберите задачу, изучите контракт, выполните проверки и приложите QA-доказательства. Релиз-кандидаты песочницы отделены от банка.",
  "Loading practice…": "Загрузка практики…",
  "Tickets ·": "Задачи ·",
  submitted: "отправлено",
  "Isolated release candidate": "Изолированный релиз-кандидат",
  "Bank workspace": "Банковская среда",
  "Acceptance criteria": "Критерии приёмки",
  "Deliverable:": "Результат:",
  "Start ticket": "Начать задачу",
  "Open test area": "Открыть область тестирования",
  "Test cases": "Тест-кейсы",
  "Test runs": "Тестовые прогоны",
  Bugs: "Дефекты",
  "Release candidate sandbox": "Песочница релиз-кандидата",
  "These are real server-side practice requests with separate persistent balances; no change to your banking account. Observe behavior and compare it with the acceptance criteria.":
    "Это реальные серверные учебные запросы с отдельными сохраняемыми балансами. Банковский счёт не меняется. Сравните поведение с критериями приёмки.",
  Generation: "Поколение",
  "Sandbox amount": "Сумма в песочнице",
  "Sandbox idempotency key": "Ключ идемпотентности песочницы",
  "Send candidate request": "Отправить запрос кандидату",
  "Reset sandbox": "Сбросить песочницу",
  "Request evidence · newest first": "Доказательства запросов · сначала новые",
  "Use the request ID in a manual failed test result. Older generations remain visible.":
    "Укажите ID запроса в ручном результате FAILED. Предыдущие поколения сохраняются.",
  "No requests yet.": "Запросов пока нет.",
  "· Gen": "· поколение",
  "Submit evidence": "Приложить доказательства",
  "Link an existing completed manual result. For incident tickets, link the failed result and its bug. Submission does not mean approved or passed.":
    "Свяжите готовый ручной результат. Для инцидента приложите неуспешный результат и дефект. Отправка не означает одобрение или прохождение теста.",
  "Submitted · result": "Отправлено · результат",
  "· bug": "· дефект",
  "Test result": "Результат теста",
  "Practice result": "Результат задания",
  "Select result": "Выбрать результат",
  "Linked bug": "Связанный дефект",
  "Practice bug": "Дефект задания",
  "Select bug": "Выбрать дефект",
  "(optional)": "(необязательно)",
  "Submit ticket": "Отправить задачу",
  None: "Не выбрано",
  "Select…": "Выбрать…",
  "Requirement coverage": "Покрытие требований",
  "Release readiness and coverage": "Готовность релиза и покрытие",
  "Select a release, declared test environment and requirements. All their linked cases enter the scope. This read-only report is never deployment approval.":
    "Выберите релиз, указанную тестовую среду и требования. Все связанные с ними кейсы попадут в отчёт. Это отчёт для анализа, а не разрешение на деплой.",
  "Release plan": "План релиза",
  "Test environment": "Тестовая среда",
  "Requirements in scope": "Требования в области проверки",
  "Select all requirements": "Выбрать все требования",
  "Clear selection": "Очистить выбор",
  "Generate release report": "Сформировать отчёт о релизе",
  "A selected requirement is not READY.":
    "Выбранное требование ещё не готово (READY).",
  "A selected requirement has no test cases.":
    "Для выбранного требования нет тест-кейсов.",
  "A scoped case failed, was blocked, skipped or not run.":
    "Кейс не пройден, заблокирован, пропущен или не выполнен.",
  "An unresolved HIGH or CRITICAL defect affects the scope.":
    "В области проверки есть незакрытый дефект HIGH или CRITICAL.",
  "An unlinked non-passing result needs investigation.":
    "Есть невыполненная или неуспешная проверка без связи с тест-кейсом.",
  "At least one latest pass is imported, not independently verified.":
    "Есть успешно импортированные результаты без независимого подтверждения.",
  "At least one manual pass has no evidence or Request ID.":
    "Есть ручной результат PASSED без доказательств или Request ID.",
  "An unresolved lower-severity defect needs review.":
    "Есть незакрытый дефект меньшей критичности.",
  "Release blocked": "Релиз заблокирован",
  "Evidence review required": "Нужно проверить доказательства",
  "Ready for human review": "Готов к рассмотрению человеком",
  PASSED: "Пройдено",
  FAILED: "Не пройдено",
  BLOCKED: "Заблокировано",
  SKIPPED: "Пропущено",
  "Not run": "Не выполнено",
  "Unlinked results": "Несвязанные результаты",
  "Outside-scope results": "Результаты вне области проверки",
  "The environment is declared by the tester. Results and evidence are not independently signed release approval.":
    "Среду указывает тестировщик. Результаты и доказательства не являются независимо подтверждённым разрешением на выпуск.",
  "Requirement traceability matrix": "Матрица трассировки требований",
  "No linked test cases.": "Нет связанных тест-кейсов.",
  "Unresolved scoped defects": "Незакрытые дефекты в области проверки",
  "Unlinked non-passing results": "Несвязанные неуспешные проверки",
  "Requirements with at least one linked case":
    "Требования хотя бы с одним связанным кейсом",
  Results: "Результаты",
  "passed ·": "успешно ·",
  failed: "неуспешно",
  "Open defects": "Открытые дефекты",
  "Not verified": "Не верифицировано",
  Runs: "Прогоны",
  "Manual and imported evidence": "Ручные и импортированные доказательства",
  "Private QA workspace": "Личное рабочее пространство QA",
  "Actual persisted records for this learner; no generated scores or fake execution results.":
    "Реальные сохранённые записи ученика, без выдуманных оценок и результатов тестов.",
  "Traceability workflow": "Рабочий процесс трассировки",
  "Create a requirement → linked case → release plan / manual run → actual result → defect → retest. Automated JSON evidence links by exact automation reference.":
    "Создайте требование → связанный кейс → план релиза / ручной прогон → фактический результат → дефект → ретест. JSON-доказательства связываются по точному имени автотеста.",
  "Create requirement": "Создать требование",
  "Requirement title": "Название требования",
  Specification: "Спецификация",
  "Mark draft": "В черновик",
  "Mark ready": "Отметить готовым",
  "Create test case": "Создать тест-кейс",
  Requirement: "Требование",
  "Case title": "Название кейса",
  "Preconditions (optional)": "Предусловия (необязательно)",
  Steps: "Шаги",
  "Expected result": "Ожидаемый результат",
  "Postconditions (only if state changed; restore initial value)":
    "Постусловия (если состояние изменилось, восстановить исходное)",
  Priority: "Приоритет",
  "Exact automated test name (optional)":
    "Точное имя автотеста (необязательно)",
  "Create release plan": "Создать план релиза",
  "Version or release name": "Версия или название релиза",
  "Scope / notes": "Область / заметки",
  "linked runs": "связанных прогонов",
  "Create manual run": "Создать ручной прогон",
  "Run title": "Название прогона",
  "Environment (manual declaration)": "Окружение (указывается вручную)",
  "Release plan (optional)": "План релиза (необязательно)",
  "Record manual result": "Записать ручной результат",
  "Manual run": "Ручной прогон",
  "Test case": "Тест-кейс",
  "Actual outcome": "Фактический итог",
  "Observed evidence (required except skipped)":
    "Фактические доказательства (обязательны, кроме SKIPPED)",
  "Request ID (optional)": "ID запроса (необязательно)",
  "Import actual automated report (JSON)":
    "Импорт фактического отчёта автотестов (JSON)",
  "Run an approved local suite, then select its JSON report. Imported evidence is supplied by the user/agent and labelled accordingly.":
    "Запустите разрешённый локальный набор тестов и выберите его JSON-отчёт. Импортированные доказательства предоставлены пользователем или агентом и помечаются соответственно.",
  "Report file": "Файл отчёта",
  "Import report": "Импортировать отчёт",
  ms: "мс",
  "No recorded results yet.": "Результатов пока нет.",
  "Create defect from failed result":
    "Создать дефект по неуспешному результату",
  "Failed result": "Неуспешный результат",
  "Defect title": "Название дефекта",
  "Reproduction steps": "Шаги воспроизведения",
  Expected: "Ожидаемый результат",
  Actual: "Фактический результат",
  Severity: "Серьёзность",
  "Next status": "Следующий статус",
  "Later passed retest (required to verify)":
    "Более поздний успешный ретест (обязателен для верификации)",
  "Update status": "Обновить статус",
  "Recorded execution outcomes": "Записанные результаты выполнения",
  "Counts reflect stored manual and imported results only; they are not release confidence.":
    "Счётчики отражают сохранённые ручные и импортированные результаты, а не готовность релиза.",
  "Requirement traceability": "Трассировка требований",
  cases: "кейсов",
  "No requirements yet.": "Требований пока нет.",
  "LOCAL · disposable PGlite": "LOCAL · одноразовая PGlite",
  "Run pnpm lab:local. Data is discarded when the server stops; all transactions are synthetic. Agent runner creates fresh data per run.":
    "Запустите pnpm lab:local. Данные удаляются после остановки сервера; все операции учебные. Агент создаёт новую базу для каждого запуска.",
  "LOCAL · persistent workspace": "LOCAL · постоянное рабочее пространство",
  "Your synthetic accounts and QA items survive restart in a local database. Automation still runs against separate disposable data; reports are imported into your workspace.":
    "Учебные счета и QA-артефакты сохраняются при перезапуске локальной базы. Автотесты работают с отдельными одноразовыми данными, отчёты импортируются в вашу среду.",
  "Manual runs can record environment declarations; no fabricated deployment or environment checks.":
    "В ручных прогонах можно указать окружение; выдуманных деплоев и проверок окружений нет.",
  "SQL Lab": "Лаборатория SQL",
  "Run real PostgreSQL SELECT queries in a private, in-memory browser database. Your own training balances, ledger, events and candidate evidence are captured from FinTest; SQL never reaches the cloud database.":
    "Выполняйте реальные SELECT-запросы PostgreSQL в личной временной базе браузера. Ваши учебные балансы, проводки, события и доказательства загружаются из FinTest; SQL не отправляется в облачную БД.",
  "Refresh snapshot": "Обновить снимок данных",
  "Load snapshot": "Загрузить снимок данных",
  "Snapshot ready": "Снимок готов",
  "Loading PostgreSQL": "Загрузка PostgreSQL",
  "Running SQL": "Выполнение SQL",
  "No snapshot loaded": "Снимок не загружен",
  "Read-only · local browser": "Только чтение · локально в браузере",
  Captured: "Получено",
  "The snapshot is not a live DB connection. Refresh after a bank operation. Up to 100 newest records per table; credentials and other workspaces are excluded. Queries are limited to one SELECT / WITH statement and 200 displayed rows.":
    "Снимок не является прямым подключением к БД. Обновляйте его после банковской операции. До 100 последних записей на таблицу; учётные данные и чужие пространства исключены. Один SELECT / WITH, до 200 строк результата.",
  "Partial data:": "Неполные данные:",
  ". Do not treat totals as complete history.":
    ". Не считайте итоговые суммы полной историей.",
  "Teaching schema": "Учебная схема",
  "Select a table to see its fields.":
    "Выберите таблицу, чтобы посмотреть её поля.",
  rows: "строк",
  "Query editor": "Редактор запроса",
  "SQL query": "SQL-запрос",
  "Run query": "Выполнить запрос",
  "Query result": "Результат запроса",
  "Results will appear here.": "Здесь появятся результаты.",
  "row(s)": "строк",
  "· first 200 only": "· только первые 200",
  "SQL result": "Результат SQL",
  "Team administration": "Управление командой",
  "Owner only": "Только владелец",
  "Manage invitations, team access and mentor assignments. Student QA and bank data are not exposed here.":
    "Управляйте приглашениями, доступом команды и назначениями наставников. QA-данные и банковские данные учеников здесь недоступны.",
  "Create invitation": "Создать приглашение",
  "Practice email": "Учебный email",
  Role: "Роль",
  Learner: "Ученик",
  Mentor: "Наставник",
  "Create invite": "Создать код",
  "Invitation code (shown once)": "Код приглашения (показывается один раз)",
  "· expires": "· действует до",
  "Send only to the intended person; no real email or password required.":
    "Отправьте только адресату; настоящий email и пароль не требуются.",
  "Hide code": "Скрыть код",
  Members: "Участники",
  "Loading team…": "Загрузка команды…",
  Block: "Заблокировать",
  Unblock: "Разблокировать",
  "Mentor assignments": "Назначения наставников",
  "Select mentor…": "Выбрать наставника…",
  "Assign mentor": "Назначить наставника",
  "Remove assignment": "Удалить назначение",
  Invitations: "Приглашения",
  Revoke: "Отозвать",
  "Transfer money": "Перевод денег",
  Cards: "Карты",
  "QA overview": "Обзор QA",
  Requirements: "Требования",
  Releases: "Релизы",
  "Async events": "Асинхронные события",
  Environments: "Окружения",
  Reports: "Отчёты",
  Defects: "Дефекты",
  "Not started": "Не начато",
  "In progress": "В работе",
  Submitted: "Отправлено",
  "Balances by currency": "Балансы по валютам",
  "Reconcile transfer ledger": "Сверка проводок перевода",
  "Event correlation": "Корреляция событий",
  "Candidate HTTP evidence": "HTTP-доказательства кандидата",
  "Request failed": "Запрос не выполнен",
  "Unknown error": "Неизвестная ошибка",
  "Reset failed": "Сброс не выполнен",
  "Authentication failed": "Ошибка авторизации",
  "Sign out failed": "Не удалось выйти",
  Ready: "Готово",
  "Response will appear here.": "Здесь появится ответ.",
  "Saved to your QA workspace.": "Сохранено в вашем рабочем пространстве QA.",
  "SQL worker timed out. Refresh the snapshot to continue.":
    "Истекло время выполнения SQL. Обновите снимок, чтобы продолжить.",
  "Could not initialize SQL worker. Try refreshing the snapshot.":
    "Не удалось запустить SQL-движок. Попробуйте обновить снимок.",
  "Enter one SELECT or WITH query (up to 4000 characters).":
    "Введите один SELECT или WITH-запрос (до 4000 символов).",
  "Load a snapshot first.": "Сначала загрузите снимок.",
  "Limit result to 40 columns.": "Ограничьте результат 40 столбцами.",
  "Submitted for review. This is not an automatic pass.":
    "Отправлено на проверку. Это не означает автоматическое прохождение.",
  "Fresh sandbox generation. Earlier evidence remains.":
    "Новое поколение песочницы. Прежние доказательства сохранены.",
  "Practice started.": "Практика начата.",
  "Release test plans": "Планы тестирования релиза",
  "QA reports": "QA-отчёты",
  "Test environments": "Тестовые окружения",
  Preconditions: "Предусловия",
  Postconditions: "Постусловия",
  Notes: "Заметки",
  "Observed evidence": "Фактические доказательства",
  "Request ID": "ID запроса",
  "Retest result": "Результат ретеста",
  "Requirement:": "Требование:",
  "Not linked": "Нет связи",
}
Object.assign(ruUi, {
  Settings: "Настройки",
  "Personal workspace": "Личный кабинет",
  "Expand sidebar": "Развернуть меню",
  "Navigation sidebar": "Боковое меню",
  "Search results": "Результаты поиска",
  "Search workspace": "Поиск в кабинете",
  "Close search": "Закрыть поиск",
  "Loading search records…": "Загрузка записей для поиска…",
  "Some workspace records could not be loaded.":
    "Часть записей рабочего пространства не удалось загрузить.",
  "No matches.": "Совпадений нет.",
  "Close notifications": "Закрыть уведомления",
  "Loading notifications…": "Загрузка уведомлений…",
  "Open async events": "Открыть асинхронные события",
  "Your current profile and working preferences. Changes never affect bank or QA data.":
    "Ваш профиль и рабочие настройки. Изменения не затрагивают данные банка и QA.",
  Profile: "Профиль",
  "Interface language": "Язык интерфейса",
  "Your choice is saved in this browser and applied to the interface after sign-in or reload.":
    "Выбор сохраняется в этом браузере и применяется после входа или обновления.",
  "Environment health": "Состояние окружения",
  "Run a real API and database health check. No simulated green indicators.":
    "Запустите реальную проверку API и базы данных. Без декоративных зелёных индикаторов.",
  "Check connection": "Проверить подключение",
  "API and database available": "API и база данных доступны",
  "Health check failed": "Проверка доступности не прошла",
})

Object.assign(ruUi, {
  "Show password": "Показать пароль",
  "Hide password": "Скрыть пароль",
})

Object.assign(ruUi, {
  "Open request trace": "Открыть трассировку запроса",
  "Request trace": "Трассировка запросов",
  "Find persisted bank, event, audit, candidate and QA evidence by the same request ID. Consumer requests resolve to their original bank request.":
    "Найдите сохранённые банковские операции, события, аудит, запросы кандидата и QA-доказательства по одному ID запроса. Запросы обработчика связываются с исходным банковским запросом.",
  "Download evidence JSON": "Скачать доказательства JSON",
  "Searching evidence…": "Поиск доказательств…",
  "Find trace": "Найти трассировку",
  "Use the X-Request-ID from DevTools, API playground, Audit logs or Async events. No request body, password or token is collected by this tool.":
    "Используйте X-Request-ID из DevTools, песочницы API, аудита или асинхронных событий. Инструмент не собирает тело запроса, пароль или токен.",
  "Persisted system evidence found": "Найдены системные доказательства",
  "Only declared QA evidence": "Только заявленные QA-доказательства",
  "No owned evidence found": "Доказательства в вашем пространстве не найдены",
  "Requested ID": "Запрошенный ID",
  "Source request ID": "ID исходного запроса",
  "A missing trace is not proof that a request failed. HTTP errors and replays without persisted evidence must be verified in Network. QA records are learner-declared, not automatically verified results.":
    "Отсутствие трассировки не доказывает ошибку запроса. HTTP-ошибки и повторы без сохранённых доказательств проверяйте в Network. QA-записи заявлены учеником, а не автоматически подтверждены.",
  "Historical audit refers to an operation that is no longer present, for example after bank reset. No missing ledger is reconstructed.":
    "Исторический аудит связан с операцией, которой больше нет, например после сброса банка. Удалённые проводки не восстанавливаются из предположений.",
  "Partial evidence:": "Неполные доказательства:",
  "Bank operations": "Банковские операции",
  "Ledger evidence": "Проводки",
  "Outbox events": "События outbox",
  "Consumer attempts": "Попытки обработчика",
  "Notification evidence": "Уведомления",
  "Audit evidence": "Записи аудита",
  "Candidate requests": "Запросы релиз-кандидата",
  "Linked QA records": "Связанные QA-записи",
  "No matching records.": "Нет соответствующих записей.",
})

Object.assign(ruUi, {
  "Bank consistency checks": "Проверки согласованности данных банка",
  "Run read-only SQL assertions against your own current bank data. No transactions are created. Missing operations are skipped; this is not a full regression.":
    "Проверка SQL-условий на ваших текущих банковских данных без изменений. Если операций нет, проверка пропускается. Это не полный регресс.",
  "Checking bank data…": "Проверяем данные банка…",
  "Run consistency checks": "Запустить проверки согласованности",
  PASSED_WITH_SKIPS: "Пройдено с пропусками",
  NO_DATA: "Нет данных",
  checks: "проверок",
  "Maximum rows per check:": "Максимум строк на проверку:",
  "Records checked:": "Проверено записей:",
  "Issues:": "Нарушений:",
  "Partial sample: more records exist.":
    "Частичная выборка: есть дополнительные записи.",
})

Object.assign(ruUi, {
  "Balance and available balance equal the sum of completed credits minus debits.":
    "Баланс и доступный остаток равны сумме завершённых зачислений за вычетом списаний.",
  "Each completed transfer has exactly one matching debit and credit.":
    "У каждого завершённого перевода ровно одно списание и одно зачисление с нужной суммой.",
  "Each completed payment has one exact debit.":
    "Для каждого завершённого платежа есть ровно одно соответствующее списание.",
  "Fixed exchange rate, fee, received amount and both ledger entries agree.":
    "Фиксированный курс, комиссия, полученная сумма и обе проводки согласованы.",
  "Events have a correlated source audit; processed events have an owned notification.":
    "События связаны с исходным аудитом, а обработанные — с уведомлением владельца.",
})

Object.assign(ruUi, {
  "Regression suites": "Регрессионные наборы",
  "Hide suites": "Скрыть наборы",
  "Open suites": "Открыть наборы",
  "Save up to five completed scenarios as a reusable suite. Every replay starts independent fixtures on the selected revision. Results are stored even if the browser closes.":
    "Сохрани до пяти завершённых сценариев в набор. Каждый запуск использует независимые тестовые данные выбранной версии. Результаты сохраняются даже после закрытия браузера.",
  "Suite name": "Название набора",
  "Save suite": "Сохранить набор",
  "Suites remaining:": "Осталось наборов:",
  "Suite revision": "Версия для набора",
  "If start was interrupted, retry the same suite to recover the original batch without consuming new runs.":
    "Если запуск прервался, повтори запуск того же набора, чтобы восстановить исходный прогон без расхода лимита.",
  "Run suite": "Запустить набор",
  "Suite report": "Отчёт набора",
  "Run ID:": "ID прогона:",
  "Batch ID:": "ID набора прогонов:",
  "Download suite report": "Скачать отчёт набора",
  "Resume suite": "Продолжить набор",
  "Suite history": "История запусков наборов",
  "Open suite report": "Открыть отчёт набора",
  INVALID_SUITE_ID: "Некорректный идентификатор набора",
  INVALID_SUITE_INPUT: "Некорректные параметры набора",
  DUPLICATE_SUITE_SOURCE: "Повторяющийся сценарий",
  SUITE_LIMIT: "Лимит сохранённых наборов исчерпан",
  SUITE_SOURCE_INCOMPLETE: "Исходный сценарий ещё не завершён",
  SUITE_EXECUTION_CONFLICT:
    "Ключ запуска уже использован для другого набора или версии",
  SUITE_NOT_FOUND: "Набор не найден",
  SUITE_BATCH_NOT_FOUND: "Прогон набора не найден",
})

Object.assign(ruUi, {
  "Test design lab": "Тренажёр тест-дизайна",
  "Boundary value analysis": "Анализ граничных значений",
  "Equivalence partitioning": "Классы эквивалентности",
  "Decision table": "Таблица решений",
  "State transition testing": "Переходы состояний",
  "Pairwise testing": "Попарное тестирование (pairwise)",
  "Turn your own requirement into test data. The generator does not inspect the bank, diagnose bugs or supply expected results.":
    "Преврати своё требование в тестовые данные. Конструктор не проверяет банк, не раскрывает баги и не подсказывает ожидаемый результат.",
  "Test design technique": "Техника тест-дизайна",
  "Use an inclusive numeric range. Check both limits and their adjacent discrete values. Duplicates are removed.":
    "Укажи числовой диапазон с включёнными границами. Конструктор проверяет обе границы и соседние значения. Повторы удаляются.",
  "Use a representative of each numeric partition: below, within and above an inclusive range. Other formats and classes need separate tests.":
    "По одному представителю каждого класса: ниже, внутри и выше диапазона. Другие форматы и классы проверяй отдельно.",
  "Input field": "Проверяемое поле",
  "Lower inclusive bound": "Нижняя граница включительно",
  "Upper inclusive bound": "Верхняя граница включительно",
  "Input precision": "Точность значения",
  "Whole numbers (step 1)": "Целые числа (шаг 1)",
  "Two decimals (step 0.01)": "Два знака после точки (шаг 0,01)",
  "Provide two to four independent Boolean conditions. Every true/false combination is listed; you must determine the expected action and exclude impossible combinations yourself.":
    "Укажи от двух до четырёх логических условий. Получишь все сочетания true/false. Ожидаемое действие и невозможные сочетания определяй самостоятельно.",
  "Conditions separated by commas": "Условия через запятую",
  "Provide states and events. The worksheet lists every state/event combination. Determine the next state or rejection from the requirement.":
    "Укажи состояния и события. Получишь все пары состояние/событие. Определи следующее состояние или отказ по требованиям.",
  "States separated by commas": "Состояния через запятую",
  "Events separated by commas": "События через запятую",
  "Enter two to four parameters, each with two to four values. Use one line per parameter. Pairwise covers every pair of values across parameters, not all combinations; constraints are not applied.":
    "Укажи 2–4 параметра с 2–4 значениями каждый, по одному параметру на строку. Pairwise покрывает все пары значений разных параметров, но не все сочетания. Ограничения не учитываются.",
  "Factors and values": "Параметры и значения",
  "Generate test data": "Сформировать тестовые данные",
  "Design worksheet": "Таблица тестовых данных",
  "Generated rows:": "Строк:",
  "Download worksheet": "Скачать таблицу",
  "Covered pairs:": "Покрыто пар:",
  "Full combinations:": "Всего сочетаний:",
  "These are data combinations, not executed tests. Choose a row to create a real test case with your own steps and expected result.":
    "Это наборы данных, а не результаты тестирования. Выбери строку, чтобы создать тест-кейс со своими шагами и ожидаемым результатом.",
  "Numeric partition": "Класс значения",
  "Below range": "Ниже диапазона",
  "Within range": "В диапазоне",
  "Above range": "Выше диапазона",
  "Use row": "Выбрать строку",
  "Create a test case from row": "Создать тест-кейс по строке",
  "Create a requirement first": "Сначала создай требование",
  "Test case saved — open it": "Тест-кейс сохранён — открыть",
  "Test design data": "Тестовые данные",
  "For a read-only test, leave postconditions empty. For a state-changing test, describe how the initial state is restored or use a disposable fixture.":
    "Для проверки чтения оставь постусловия пустыми. Для проверки с изменением состояния опиши восстановление исходного состояния или используй одноразовые тестовые данные.",
  "Save designed test case": "Сохранить тест-кейс",
  State: "Состояние",
  Event: "Событие",
  DESIGN_INVALID_INPUT: "Проверь число полей, длину и формат значений",
  DESIGN_DUPLICATE_LABEL: "Имена и значения не должны повторяться",
  DESIGN_INVALID_NUMBER: "Введи число с допустимой точностью через точку",
  DESIGN_RANGE_REVERSED: "Нижняя граница должна быть не больше верхней",
  DESIGN_PAIRWISE_UNCOVERED: "Не удалось покрыть все пары",
  DESIGN_CASE_REQUIRED:
    "Заполни название, требование, шаги и ожидаемый результат",
})
