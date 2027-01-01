import { exercises } from "./handbook-exercises.ts"
import type { PageId } from "../../components/AppShell"
import type { Language } from "../../i18n/Language"

type Pair = readonly [string, string]
type GuideSection = {
  id: string
  title: Pair
  steps: Pair[]
  pages: readonly [PageId, string][]
  docs?: readonly [string, string][]
}

export const guideSections: GuideSection[] = [
  {
    id: "start",
    title: ["Getting started", "Начало работы"],
    steps: [
      [
        "Open https://fin-test-qa.vercel.app/ and use your invited synthetic account. New learners need a one-time invitation from the administrator. Never enter real banking credentials.",
        "Открой https://fin-test-qa.vercel.app/ и войди в учебный аккаунт. Новому ученику нужно одноразовое приглашение администратора. Не вводи реальные банковские данные.",
      ],
      [
        "Inside the cabinet, switch RU/EN in the header. In Settings check API/database health. Use search (Ctrl+K) and notifications to find your records. The Environments section identifies the stand and its build.",
        "В кабинете переключи RU/EN в шапке. В настройках проверь доступность API и БД. Поиск Ctrl+K и уведомления помогают найти записи. В разделе «Окружения» проверь стенд и сборку.",
      ],
      [
        "This is a separate QA bank with fictional money. The old fin-test-three site is not the training release. Local, hosted QA and candidate data are different.",
        "Это отдельный QA-банк с вымышленными деньгами. Старый сайт fin-test-three не является актуальным стендом. Локальная среда, облачная QA и релиз-кандидат содержат разные данные.",
      ],
    ],
    pages: [
      ["overview", "Overview"],
      ["settings", "Settings"],
      ["environments", "Environments"],
    ],
  },
  {
    id: "transfer",
    title: ["Accounts, transfers and history", "Счета, переводы и история"],
    steps: [
      [
        "Registration and voluntary bank reset start with EUR 100000. Deploying this version does not overwrite existing account balances or history. Reset only when you want to clear your own bank. Open Accounts and record the available EUR balance. Open Transfer money, choose source and synthetic recipient, enter a small amount and submit. Check the confirmation and Request ID.",
        "При регистрации и добровольном сбросе начальный баланс 100 000 EUR. Обновление версии не перезаписывает существующие остатки и историю. Сбрасывай банк только если хочешь очистить свои операции. Открой «Счета», запиши доступный EUR-баланс. В «Переводе» выбери счёт и учебного получателя, введи небольшую сумму и отправь. Проверь подтверждение и Request ID.",
      ],
      [
        "Read Transactions and the new balance. Compare the money debited to the amount and verify ledger in SQL Lab. Try valid/invalid amounts and insufficient funds on your own training data; compare to the contract, not guesses.",
        "Открой историю операций и новый баланс. Сверь списание с суммой и проводками в SQL Lab. Проверь допустимые/недопустимые суммы и недостаток средств на своих учебных данных, опираясь на контракт.",
      ],
      [
        "For repeat requests use the same idempotency key and payload; for a new business operation use a new key. Record evidence before resetting. Overview → Reset bank data restores the original bank fixture and clears bank operations but preserves QA records and audit; it is not an undo button for one payment.",
        "Для повтора запроса используй прежний ключ идемпотентности и тело; для новой операции — новый ключ. Сохрани evidence до сброса. «Обзор» → «Сброс банковских данных» возвращает исходный учебный банк, очищает операции, сохраняет QA-записи и аудит. Это не отмена отдельного платежа.",
      ],
    ],
    pages: [
      ["accounts", "Accounts"],
      ["transfer", "Transfer money"],
      ["activity", "Transactions"],
      ["overview", "Overview"],
    ],
  },
  {
    id: "cards",
    title: ["Cards, payments and exchange", "Карты, платежи и обмен валют"],
    steps: [
      [
        "Cards: select your account, create a virtual card, change its daily limit, freeze and unfreeze. Compare the status and limit before and after.",
        "Карты: выбери свой счёт, создай виртуальную карту, измени дневной лимит, заморозь и разморозь её. Сверь статус и лимит до и после.",
      ],
      [
        "Payments: choose the card, use a fictional merchant and amount, submit. Compare the receipt, transactions, available balance and audit. Test limits, status, repeats and invalid amounts without real card numbers.",
        "Платежи: выбери карту, введи вымышленного продавца и сумму, отправь. Сверь чек, историю, баланс и аудит. Проверь лимиты, статус, повторы и некорректные суммы без реальных реквизитов.",
      ],
      [
        "Exchange: choose EUR source, enter amount and submit EUR → USD. Compare rate, 1% fee, credited amount, resulting balances and ledger. Restore changed reversible settings; use disposable data for irreversible exercises.",
        "Обмен: выбери EUR-счёт, введи сумму и выполни EUR → USD. Сверь курс, комиссию 1%, начисление, балансы и проводки. Верни изменённые обратимые настройки; необратимые сценарии выполняй на одноразовых данных.",
      ],
    ],
    pages: [
      ["cards", "Cards"],
      ["payments", "Payments"],
      ["exchange", "Exchange"],
      ["activity", "Transactions"],
    ],
  },
  {
    id: "manual",
    title: [
      "Manual QA: from task to release",
      "Ручное QA: от задачи до релиза",
    ],
    steps: [
      [
        "Open Guided QA sprint and read the task. Choose a release plan and requirement. If the requirement is unclear, record a question for the mentor instead of inventing an expected result.",
        "Открой практический QA-спринт и прочитай задачу. Выбери план релиза и требование. Если требование неясно, запиши вопрос наставнику вместо выдуманного ожидаемого результата.",
      ],
      [
        "In Requirements save the requirement; in Test cases link a case with conditions, steps and expected result. In Test design lab use equivalence, boundaries, decision tables, transitions or pairwise. Add cleanup only when a test changes state.",
        "В «Требованиях» сохрани требование; в «Тест-кейсах» свяжи ТК с условиями, шагами и ожидаемым результатом. В лаборатории тест-дизайна используй классы эквивалентности, границы, таблицы решений, переходы или pairwise. Постусловие нужно при изменении состояния.",
      ],
      [
        "Create a manual run in Test runs, select release/environment, execute the case and save actual result, status, build and evidence. A read-only case does not need cleanup.",
        "Создай ручной прогон в «Тестовых прогонах», выбери релиз/окружение, выполни ТК и сохрани фактический результат, статус, версию и evidence. Для read-only проверки постусловие не нужно.",
      ],
    ],
    pages: [
      ["guided-sprint", "Guided QA sprint"],
      ["requirements", "Requirements"],
      ["test-design", "Test design lab"],
      ["test-cases", "Test cases"],
      ["test-runs", "Test runs"],
    ],
    docs: [
      ["guided-sprint.md", "Guided sprint"],
      ["test-design.md", "Test design"],
    ],
  },
  {
    id: "candidate",
    title: ["Find hidden bugs and retest", "Поиск скрытых багов и ретест"],
    steps: [
      [
        "Open Release candidate lab, choose v1 and read public requirements. Use the request form, inspect status/body/current state and Request ID. Do not open mentor answer keys or search source code for solutions.",
        "Открой «Тестирование релиз-кандидата», выбери v1 и прочитай публичные требования. Отправляй запросы, изучай статус, тело, состояние и Request ID. Не открывай ключи ответов наставника и не ищи решения в коде.",
      ],
      [
        "When actual behavior differs from the expected contract, record FAILED in the relevant run, create a defect from that result in Bugs: title, reproducible steps, actual/expected, environment, evidence and severity. Do not file a guessed defect.",
        "При расхождении с контрактом запиши FAILED в нужном прогоне, затем создай баг из результата: заголовок, шаги, фактический/ожидаемый результат, окружение, evidence и серьёзность. Не заводи выдуманные баги.",
      ],
      [
        "After FIXED, perform a fresh retest in the appropriate newer candidate version, capture a new Request ID and link the new result to the same case. Mark VERIFIED only with valid retest evidence; reopen if still failing. Candidate state and its opening balance are separate from the normal bank.",
        "После FIXED выполни новый ретест в подходящей более новой версии кандидата, сохрани новый Request ID и привяжи результат к тому же ТК. VERIFIED только с подтверждённым ретестом; при повторном сбое переоткрой. Состояние кандидата и его начальный баланс отдельно от обычного банка.",
      ],
    ],
    pages: [
      ["candidate", "Release candidate lab"],
      ["test-runs", "Test runs"],
      ["bugs", "Bugs"],
    ],
  },
  {
    id: "api",
    title: [
      "API, Swagger, Postman and DevTools",
      "API, Swagger, Postman и DevTools",
    ],
    steps: [
      [
        "Open API playground and read OpenAPI. In browser DevTools (F12 → Network) clear filters, execute an action, inspect method, URL, payload, HTTP status, response body and X-Request-ID. Do not share cookies or passwords.",
        "Открой API Playground и изучи OpenAPI. В DevTools (F12 → Network) очисти фильтры, выполни действие, проверь метод, URL, payload, HTTP-код, тело и X-Request-ID. Не делись cookie и паролями.",
      ],
      [
        "Download FinTest-QA.postman_collection.json and import into Postman. The default baseUrl is local http://127.0.0.1:4174, not the hosted site. For your own QA account explicitly set https://fin-test-qa.vercel.app.",
        "Скачай FinTest-QA.postman_collection.json и импортируй в Postman. baseUrl по умолчанию локальный http://127.0.0.1:4174, не облако. Для своего QA-аккаунта явно установи https://fin-test-qa.vercel.app.",
      ],
      [
        "Run Health, Sign in with only local synthetic credentials, Current session, Accounts. Keep the cookie jar enabled. Fill the Transfer body using actual account IDs, amount and a new idempotencyKey, Send manually; set requestId from X-Request-ID and read Transactions, Trace, Events, Audit logs. Do not run the whole collection blindly.",
        "Выполни Health, Sign in (только учебные данные локально), Current session, Accounts. Включи cookie jar. Заполни Transfer реальными ID учебных счетов, суммой и новым idempotencyKey, нажми Send вручную; вставь X-Request-ID в requestId и проверь Transactions, Trace, Events, Audit logs. Не запускай коллекцию вслепую.",
      ],
    ],
    pages: [
      ["api", "API playground"],
      ["guided-sprint", "Guided QA sprint"],
      ["trace", "Request trace"],
    ],
    docs: [["guided-sprint.md", "Postman"]],
  },
  {
    id: "sql",
    title: ["SQL and database consistency", "SQL и целостность данных"],
    steps: [
      [
        "Perform one normal bank operation, then open SQL Lab and refresh your snapshot. Read its schema and use SELECT to inspect the account, operation and ledger rows by actual reference. Compare the total debit/credit and balance to API/UI.",
        "Выполни обычную банковскую операцию. Открой SQL Lab и обнови снимок. Изучи схему и SELECT-запросами найди счёт, операцию и проводки по фактическому reference. Сверь дебет/кредит и баланс с API/UI.",
      ],
      [
        "The SQL engine is real PostgreSQL-compatible PGlite in the browser on a read-only snapshot. It is not direct access to Neon, and snapshots are limited. Refresh after changes and note truncation warnings.",
        "SQL выполняется реальным PostgreSQL-совместимым PGlite в браузере на read-only снимке. Это не прямой доступ к Neon; снимки ограничены. Обновляй после изменений и учитывай предупреждение об усечении.",
      ],
    ],
    pages: [
      ["sql-lab", "SQL Lab"],
      ["trace", "Request trace"],
    ],
  },
  {
    id: "events",
    title: [
      "Logs, outbox and asynchronous events",
      "Логи, outbox и асинхронные события",
    ],
    steps: [
      [
        "After a bank operation, copy its X-Request-ID. Find the event in Async events, inspect its state and run the offered consumer action. Observe retry/redrive and notifications in the training queue.",
        "После операции скопируй X-Request-ID. Найди событие в «Асинхронных событиях», проверь его состояние и запусти доступное действие consumer. Наблюдай retry/redrive и уведомления в учебной очереди.",
      ],
      [
        "Open Request trace, paste the real ID and inspect connected audit, ledger, event and consumer attempts; download JSON evidence. Audit logs can be filtered. Check whether a repeat delivery changes balance unexpectedly.",
        "Открой «Трассировку запросов», вставь реальный ID, изучи связанные аудит, проводки, событие и попытки consumer; скачай JSON evidence. Аудит можно фильтровать. Проверь, меняет ли повторная доставка баланс.",
      ],
      [
        "Hosted QA shows the real PostgreSQL outbox, not a live Kafka broker. To inspect broker offsets and Kibana, use the separate local exercise.",
        "Облачный QA показывает реальный PostgreSQL outbox, а не работающий Kafka-брокер. Для offset брокера и Kibana используй отдельную локальную лабораторию.",
      ],
    ],
    pages: [
      ["events", "Async events"],
      ["logs", "Audit logs"],
      ["trace", "Request trace"],
    ],
  },
  {
    id: "local",
    title: ["Set up a free local workspace", "Бесплатный локальный стенд"],
    steps: [
      [
        "Install Node 22+ and pnpm through Corepack. Clone the exact training branch (link below), then run pnpm install --frozen-lockfile --ignore-scripts and pnpm build in the repository.",
        "Установи Node 22+ и pnpm через Corepack. Склонируй точную учебную ветку (ссылка ниже), в папке проекта выполни pnpm install --frozen-lockfile --ignore-scripts и pnpm build.",
      ],
      [
        "pnpm lab:workspace opens http://127.0.0.1:4173 with persisted local data; pnpm lab:local uses disposable data on port 4174. Register a fictional .test learner. Do not configure Neon credentials for either. Stop with Ctrl+C.",
        "pnpm lab:workspace запускает http://127.0.0.1:4173 с сохраняемой локальной БД; pnpm lab:local использует одноразовую БД на порту 4174. Зарегистрируй вымышленного .test ученика. Не добавляй реквизиты Neon. Остановка Ctrl+C.",
      ],
    ],
    pages: [
      ["agent-qa", "Automation & agents"],
      ["environments", "Environments"],
    ],
    docs: [["qa-mcp.md", "Local setup"]],
  },
  {
    id: "kafka",
    title: [
      "Actual Kafka and Kibana on your computer",
      "Настоящие Kafka и Kibana на компьютере",
    ],
    steps: [
      [
        "Use Linux/WSL; install Java 21, Apache Kafka 4.4.0 and Elasticsearch/Kibana 9.6.0 Basic using the linked instructions. Do not use paid cloud products; ports 19092, 19200 and 15601 must be free.",
        "Используй Linux/WSL; установи Java 21, Apache Kafka 4.4.0 и Elasticsearch/Kibana 9.6.0 Basic по инструкциям ниже. Не подключай платное облако; порты 19092, 19200 и 15601 должны быть свободны.",
      ],
      [
        "From the repository run KAFKA_HOME=/path/to/kafka ELASTIC_HOME=/path/to/elasticsearch KIBANA_HOME=/path/to/kibana bash scripts/kafka/run-local.sh --correlate-keep-open (replace all paths). This is a disposable loopback stack; follow the report output.",
        "В папке проекта выполни KAFKA_HOME=/path/to/kafka ELASTIC_HOME=/path/to/elasticsearch KIBANA_HOME=/path/to/kibana bash scripts/kafka/run-local.sh --correlate-keep-open (замени все пути). Это одноразовый локальный стек; следуй выводу отчёта.",
      ],
      [
        'Use actual topic/partition/offset and headers from the report. Open http://127.0.0.1:15601/app/discover while the stack is running, choose its Data View, search KQL sourceRequestId : "<sourceRequestId>" and then requestId : "<workerRequestId>". Use the observed IDs, not a hosted QA ID.',
        'Возьми topic/partition/offset и headers из отчёта. Пока стек работает, открой http://127.0.0.1:15601/app/discover, выбери его Data View, выполни KQL sourceRequestId : "<sourceRequestId>" и затем requestId : "<workerRequestId>". Подставь фактические ID, а не ID облачного QA.',
      ],
      [
        "In Automation & agents upload the correlation JSON to its report viewer. Import to Test runs if needed. When finished stop the stack with Ctrl+C. If the machine is too weak, use the CI artifact qa-correlation-report instead of running heavy services; it is not a live Kibana session.",
        "В «Автоматизация и агенты» загрузи JSON корреляции в отчёт. При необходимости импортируй в тестовый прогон. Заверши стек Ctrl+C. Если ПК слабый, используй CI-артефакт qa-correlation-report вместо тяжёлых сервисов; это не живая сессия Kibana.",
      ],
    ],
    pages: [
      ["agent-qa", "Automation & agents"],
      ["test-runs", "Test runs"],
    ],
    docs: [
      ["kafka-lab.md", "Kafka"],
      ["logs-lab.md", "Kibana"],
      ["kafka-kibana-correlation.md", "Correlation"],
    ],
  },
  {
    id: "automation",
    title: ["Automation, regression and CI/CD", "Автотесты, регрессия и CI/CD"],
    steps: [
      [
        "In Custom automation create a scenario, select candidate version, add operations and JSON assertions. Run it, inspect real HTTP/evidence and compare versions. Save completed scenarios into a regression suite; rerun against a clean fixture.",
        "В «Свои автотесты» создай сценарий, выбери версию кандидата, добавь операции и JSON-проверки. Запусти, изучи HTTP/evidence и сравни версии. Сохрани завершённые сценарии в регрессионный набор и повтори на чистых данных.",
      ],
      [
        "For UI automation export the plan, then run pnpm exec playwright install chromium and pnpm --silent qa:custom:ui ./fintest-automation-plan.json locally after build. Browser-only checks are SKIPPED in the hosted HTTP runner, not automatically Passed.",
        "Для UI-автотестов экспортируй план, затем после сборки локально выполни pnpm exec playwright install chromium и pnpm --silent qa:custom:ui ./fintest-automation-plan.json. Проверки UI в облачном HTTP-раннере имеют статус SKIPPED, не Passed.",
      ],
      [
        "Open GitHub Actions for the exact commit; inspect build, test job, logs and artifact. For local regression run pnpm --silent qa:agent run regression. For browser tests run pnpm test:e2e after building and installing Chromium. Import actual reports into Test runs, never invent a passing result.",
        "Открой GitHub Actions нужного коммита; изучи сборку, тесты, логи и артефакты. Локальная регрессия: pnpm --silent qa:agent run regression. Браузерные тесты: pnpm test:e2e после сборки и установки Chromium. Импортируй только реальные отчёты, не выдумывай Passed.",
      ],
      [
        "Contract, security and performance labs are available in Automation & agents. Run the fixed local suites on disposable data and review schema, access control, latency and failures. Never run a load/security test against hosted QA or another website.",
        "Контрактные, security и performance-лаборатории находятся в «Автоматизация и агенты». Запускай ограниченные локальные проверки на одноразовых данных и изучай схему, доступ, задержки и ошибки. Не запускай нагрузку/сканирование облачного QA или чужих сайтов.",
      ],
    ],
    pages: [
      ["custom-automation", "Custom automation"],
      ["agent-qa", "Automation & agents"],
      ["test-runs", "Test runs"],
      ["reports", "Reports"],
    ],
    docs: [
      ["custom-automation.md", "Automation"],
      ["api-contract.md", "Contract"],
      ["security-lab.md", "Security"],
      ["performance-lab.md", "Performance"],
    ],
  },
  {
    id: "agents",
    title: ["AI agents and MCP", "ИИ-агенты и MCP"],
    steps: [
      [
        "No paid API or personal GPT connection is required for the training stand. The local MCP server uses pnpm qa:mcp; start your local workspace first and configure a compatible stdio client's command and path using the linked guide.",
        "Для стенда не нужен платный API или подключение личного GPT. Локальный MCP запускается pnpm qa:mcp; сначала запусти локальный workspace и настрой в совместимом stdio-клиенте команду и путь по инструкции.",
      ],
      [
        "Remote: Automation & agents → Connect an AI agent. Follow the OAuth and exact callback requirements of a supported client. Give read-only access first; approve write separately if needed and revoke when done. Availability of a specific AI client must be verified separately.",
        "Удалённо: «Автоматизация и агенты» → подключение ИИ. Соблюдай OAuth и точный callback поддерживаемого клиента. Сначала дай только чтение; запись разрешай отдельно при необходимости и отзови доступ после работы. Возможность подключения конкретного клиента проверяется отдельно.",
      ],
      [
        "Ask the agent to read the public contract, propose cases, execute approved checks, record real evidence and file only proven defects. Never grant arbitrary commands, SQL writes or access to hidden answers. Remote agents can import local evidence but cannot start local Kafka/Elastic or browser processes.",
        "Попроси агента прочитать публичный контракт, предложить ТК, выполнить разрешённые проверки, записать реальные доказательства и оформить только подтверждённые баги. Не давай произвольные команды, запись SQL или доступ к скрытым ответам. Удалённый агент может импортировать отчёт, но не запускает локальный Kafka/Elastic или браузер.",
      ],
    ],
    pages: [
      ["agent-qa", "Automation & agents"],
      ["test-runs", "Test runs"],
      ["bugs", "Bugs"],
    ],
    docs: [
      ["qa-mcp.md", "MCP"],
      ["agent-acceptance.md", "Agent acceptance"],
    ],
  },
  {
    id: "review",
    title: [
      "Release decision, team and recovery",
      "Решение по релизу, команда и восстановление",
    ],
    steps: [
      [
        "In Reports select the exact release and environment; inspect requirement coverage, latest results, blockers and open defects. Compare baseline/target only in the same scope. An imported report is supplied evidence, not autonomous release approval.",
        "В «Отчётах» выбери точный релиз и окружение; проверь покрытие, последние результаты, блокеры и открытые дефекты. Сравни baseline/target только в одном scope. Импортированный отчёт — предоставленное evidence, не автоматическое разрешение на релиз.",
      ],
      [
        "An administrator creates email-bound invitations and assigns mentors. A mentor views assigned QA artifacts and leaves feedback; learners see only their own workspace and feedback. Keep accounts separate and never access a hidden answer key during blind practice.",
        "Администратор создаёт приглашения по email и назначает наставников. Наставник просматривает назначенные QA-артефакты и оставляет комментарии; ученик видит свои данные и обратную связь. Не смешивай аккаунты и не открывай ответы при слепом тестировании.",
      ],
      [
        "If something fails, check the correct QA URL, health and build; reproduce with a new Request ID and preserve evidence. Reset only your own bank after understanding what will be cleared. Preserve QA documentation. Work on code in a new branch; never edit main.",
        "При ошибке проверь URL QA, health и сборку; воспроизведи с новым Request ID и сохрани evidence. Сбрасывай только собственный банк, понимая, что будет очищено. QA-документация сохраняется. Код меняй в новой ветке, main не трогай.",
      ],
    ],
    pages: [
      ["reports", "Reports"],
      ["releases", "Releases"],
      ["environments", "Environments"],
      ["settings", "Settings"],
    ],
    docs: [["release-readiness.md", "Release readiness"]],
  },
]

export const guideText = (pair: Pair, language: Language) =>
  pair[language === "ru" ? 1 : 0]

export const guideSource =
  "https://github.com/maxs5/FinTest/tree/feat/fin-test-expanded-handbook"

function exerciseMarkdown(language: Language, chapter: string) {
  const ru = language === "ru"
  const text = (pair: Pair) => guideText(pair, language)
  return exercises
    .filter((item) => item.chapter === chapter)
    .map((item) =>
      [
        "### " + text(item.title),
        "**" +
          (ru ? "Перед началом" : "Before you start") +
          "**: " +
          text(item.preparation),
        item.actions
          .map((step, index) => index + 1 + ". " + text(step))
          .join("\n"),
        ...(item.snippet
          ? [
              "**" +
                text(item.snippet.label) +
                "**\n\n```" +
                item.snippet.language +
                "\n" +
                ((ru ? item.snippet.codeRu : undefined) ?? item.snippet.code) +
                "\n```",
            ]
          : []),
        "**" +
          (ru
            ? "Ожидаемый результат по контракту"
            : "Expected result from the contract") +
          "**: " +
          text(item.expected),
        "**" +
          (ru ? "Что сохранить как evidence" : "Evidence to collect") +
          "**: " +
          text(item.evidence),
        ...(item.cleanup
          ? [
              "**" +
                (ru
                  ? "Постусловие / восстановление"
                  : "Postcondition / cleanup") +
                "**: " +
                text(item.cleanup),
            ]
          : []),
      ].join("\n\n"),
    )
    .join("\n\n")
}

export function guideMarkdown(language: Language) {
  const title = guideText(
    ["FinTest user guide", "Инструкция FinTest"],
    language,
  )
  return (
    "# " +
    title +
    "\n\n" +
    guideSections
      .map(
        (section) =>
          "## " +
          guideText(section.title, language) +
          "\n\n" +
          section.steps
            .map((step, index) => index + 1 + ". " + guideText(step, language))
            .join("\n") +
          "\n\n" +
          exerciseMarkdown(language, section.id) +
          "\n\n" +
          section.pages
            .map(
              ([page, label]) =>
                "- [" +
                label +
                "](https://fin-test-qa.vercel.app/#/" +
                page +
                ")",
            )
            .join("\n") +
          (section.docs
            ? "\n" +
              section.docs
                .map(
                  ([file, label]) =>
                    "- [" + label + "](" + guideSource + "/docs/" + file + ")",
                )
                .join("\n")
            : ""),
      )
      .join("\n\n") +
    "\n\n" +
    guideSource +
    "\n"
  )
}
