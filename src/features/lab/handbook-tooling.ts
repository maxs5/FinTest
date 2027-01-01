import type { Exercise } from "./handbook-types.ts"

export const toolingExercises: Exercise[] = [
  {
    id: "local-setup",
    chapter: "local",
    pages: ["environments", "agent-qa"],
    title: [
      "Install and open a local FinTest",
      "Установка и запуск локального FinTest",
    ],
    preparation: [
      "Windows PowerShell or Linux/WSL terminal, Git, Node 22+ and Corepack installed. No Vercel or Neon credentials needed.",
      "Windows PowerShell или Linux/WSL, Git, Node 22+ и Corepack установлены. Реквизиты Vercel/Neon не нужны.",
    ],
    actions: [
      [
        "Open a terminal, run node --version, git --version and corepack --version. Install missing tools from official sites before continuing.",
        "Открой терминал, проверь node --version, git --version и corepack --version. Недостающие инструменты установи с официальных сайтов.",
      ],
      [
        "Use the exact branch command below in an empty parent folder. Wait for install and build to succeed. Use corepack enable only if your system permits it; otherwise corepack pnpm commands work without enabling shims.",
        "В пустой родительской папке выполни команды ниже. Дождись install и build. corepack enable только если система разрешает; иначе используй corepack pnpm.",
      ],
      [
        "Run the persistent workspace; visit http://127.0.0.1:4173 and register a fictional .test learner. Stop with Ctrl+C, restart, verify own data persists.",
        "Запусти сохраняемый workspace; открой http://127.0.0.1:4173 и создай вымышленного ученика .test. Ctrl+C, перезапуск, проверь сохранение данных.",
      ],
      [
        "Stop it and run the disposable workspace on 4174 for automation. Do not point test scripts at hosted QA or a production DB.",
        "Останови его и запусти одноразовую среду на 4174 для автотестов. Не направляй тестовые скрипты на облачный QA или реальную БД.",
      ],
    ],
    expected: [
      "Local health 200 and separate local PGlite. Persistent workspace remembers data; disposable tests do not touch it.",
      "Local health 200 и отдельная PGlite. Сохраняемый workspace помнит данные; одноразовые тесты его не затрагивают.",
    ],
    evidence: [
      "Terminal status, localhost health, branch/commit and screenshot. Redact password and private files.",
      "Статус терминала, localhost health, ветка/коммит и скрин. Скрывай пароль и частные файлы.",
    ],
    snippet: {
      label: [
        "Terminal commands – run sequentially",
        "Команды терминала — выполняй по очереди",
      ],
      language: "shell",
      code: "git clone --branch feat/fin-test-expanded-handbook --single-branch https://github.com/maxs5/FinTest.git\ncd FinTest\ncorepack pnpm install --frozen-lockfile --ignore-scripts\ncorepack pnpm build\ncorepack pnpm lab:workspace\n# Stop with Ctrl+C before starting another local service: \ncorepack pnpm lab:local",
    },
  },
  {
    id: "local-debug",
    chapter: "local",
    pages: ["environments", "settings"],
    title: [
      "Diagnose a broken local environment",
      "Диагностика локального окружения",
    ],
    preparation: [
      "Local command has stopped or health is not 200.",
      "Локальная команда не запускается или health не 200.",
    ],
    actions: [
      [
        "Read the first actual error in the terminal, not just the exit code. Verify you are in the project folder and correct branch using git status.",
        "Прочитай первую фактическую ошибку терминала, не только exit code. Проверь папку и ветку через git status.",
      ],
      [
        "If port already in use, identify/stop only your own previous FinTest process. Do not kill unrelated services. If dependencies missing, use frozen lockfile install.",
        "Если порт занят, найди/останови только свой предыдущий FinTest. Не завершай чужие сервисы. При отсутствии зависимостей — frozen lockfile install.",
      ],
      [
        "Verify localhost /api/health and /api/db-health. If workspace lock exists, confirm process is stopped before any lock removal; do not delete local data.",
        "Проверь localhost /api/health и /api/db-health. При lock-файле убедись, что процесс остановлен, не удаляй БД.",
      ],
    ],
    expected: [
      "Environment explicitly identified and healthy or clear reproducible blocker. No unnecessary data reset.",
      "Окружение определено, health в норме либо установлен воспроизводимый блокер. Лишний сброс данных исключён.",
    ],
    evidence: [
      "Actual error line, command, Node version, correct branch and expected vs actual port.",
      "Точная ошибка, команда, версия Node, ветка и ожидаемый/фактический порт.",
    ],
  },
  {
    id: "kafka-run",
    chapter: "kafka",
    pages: ["agent-qa", "events"],
    title: [
      "Real Kafka setup and topic investigation",
      "Запуск реального Kafka и исследование топиков",
    ],
    preparation: [
      "Linux/WSL with sufficient memory and disk; installed pinned Kafka 4.4.0 + Java 21, Elasticsearch and Kibana 9.6.0 Basic. Follow linked installation docs; keep services loopback only.",
      "Linux/WSL с достаточной RAM/диском; установлены Kafka 4.4.0, Java 21, Elasticsearch/Kibana 9.6.0 Basic. Используй инструкции по установке; только loopback.",
    ],
    actions: [
      [
        "In the local checkout replace the three /path placeholders and launch the keep-open correlation script below. It creates a disposable bank, broker, topics and a local Elastic stack.",
        "В локальном checkout замени три /path и запусти скрипт keep-open ниже. Он создаёт одноразовый банк, брокер, топики и локальный Elastic.",
      ],
      [
        "Use the report's exact topic and group names; in a second terminal use Kafka CLI commands below (replace placeholders). Read actual partition, offset, key and headers.",
        "Возьми точные имена topic/group из отчёта; во втором терминале выполни Kafka CLI ниже (замени плейсхолдеры). Изучи partition, offset, key, headers.",
      ],
      [
        "Compare sourceRequestId in headers; inspect consumer-group committed offset versus actual consumed messages. Distinguish published, consumed, retry and dead-letter messages.",
        "Сопоставь sourceRequestId в headers; проверь committed offset группы по реально потреблённым сообщениям. Различай published, consumed, retry и dead-letter.",
      ],
      [
        "Do not use hosted request IDs in this isolated lab. Stop reading messages with Ctrl+C in its terminal; keep main stack running for Kibana.",
        "Не используй облачные Request ID в изолированной лаборатории. Останови чтение Ctrl+C во втором терминале; основной стек оставь для Kibana.",
      ],
    ],
    expected: [
      "Actual broker records from the same local run, not reconstructed events. Consumer semantics and offsets are observable; reports identify their exact sources.",
      "Фактические записи брокера того же локального прогона, не поддельные события. Видны offsets и семантика consumer; отчёт идентифицирует источник.",
    ],
    evidence: [
      "Topic/group, partition/offset, source Request ID and actual JSON report. Never save broker credentials (not needed here).",
      "Topic/group, partition/offset, source Request ID и фактический JSON. Не сохраняй учётные данные брокера.",
    ],
    cleanup: [
      "When finished, Ctrl+C in the main stack terminal cleans its own processes. Do not delete another installation's topics.",
      "После завершения Ctrl+C в основном терминале остановит собственные процессы. Не удаляй чужие топики.",
    ],
    snippet: {
      label: [
        "WSL commands (replace exact paths and topic/group)",
        "WSL-команды (подставь точные пути и topic/group)",
      ],
      language: "shell",
      code: "KAFKA_HOME=/path/to/kafka_2.13-4.4.0 ELASTIC_HOME=/path/to/elasticsearch-9.6.0 KIBANA_HOME=/path/to/kibana-9.6.0 bash scripts/kafka/run-local.sh --correlate-keep-open\n# Second terminal, from the Kafka directory:\nbin/kafka-topics.sh --bootstrap-server 127.0.0.1:19092 --list\nbin/kafka-consumer-groups.sh --bootstrap-server 127.0.0.1:19092 --describe --group <group>\nbin/kafka-console-consumer.sh --bootstrap-server 127.0.0.1:19092 --topic <topic> --from-beginning --property print.key=true --property print.headers=true --property print.offset=true",
    },
  },
  {
    id: "kibana",
    chapter: "kafka",
    pages: ["agent-qa", "logs", "trace"],
    title: [
      "Kibana Discover and evidence report",
      "Kibana Discover и отчёт по логам",
    ],
    preparation: [
      "The local keep-open correlation stack is running and its report contains sourceRequestId, workerRequestId and Data View.",
      "Локальный keep-open стек запущен; отчёт содержит sourceRequestId, workerRequestId и Data View.",
    ],
    actions: [
      [
        "Open http://127.0.0.1:15601/app/discover. Select the Data View named in that report. Set date range to include the run, then Refresh.",
        "Открой http://127.0.0.1:15601/app/discover. Выбери Data View из отчёта. Установи период, включающий прогон, и Refresh.",
      ],
      [
        "In the KQL search bar use the first expression below, replacing sourceRequestId. Add available columns for sourceRequestId, requestId, kind, event metadata, topic/partition/offset if present.",
        "В KQL введи первое выражение ниже с фактическим sourceRequestId. Добавь доступные колонки sourceRequestId, requestId, kind, event metadata, topic/partition/offset при наличии.",
      ],
      [
        "Find HTTP, audit/consumer and Kafka observations for that source. Switch to the second expression using workerRequestId; compare to consumer attempt and consumed message.",
        "Найди наблюдения HTTP, audit/consumer и Kafka. Переключись на второе выражение с workerRequestId; сверяй попытку consumer и потреблённое сообщение.",
      ],
      [
        "If no hits, check Data View, time range and exact local report ID. In FinTest Automation & agents load the correlation JSON viewer; upload the report to Test runs only if linking evidence to your own case.",
        "Если 0 результатов, проверь Data View, время и точный локальный ID. В FinTest Automation & agents загрузи JSON в просмотрщик корреляции; импортируй в Test runs для своего ТК.",
      ],
    ],
    expected: [
      "The same local source can be traced through the actual indexed observations. Source and worker IDs need not be identical. An imported report does not host live Kibana.",
      "Один локальный source прослеживается по фактически индексированным наблюдениям. Source и worker ID не обязаны совпадать. Импорт отчёта не запускает Kibana в облаке.",
    ],
    evidence: [
      "Actual KQL, data view, date range, documents, matching Kafka metadata and JSON. CI artifact is useful if your computer cannot run the stack.",
      "Фактические KQL, Data View, время, документы, совпадающие метаданные Kafka и JSON. При слабом ПК можно использовать CI-артефакт.",
    ],
    snippet: {
      label: ["KQL – one query at a time", "KQL — по одному запросу"],
      language: "kql",
      code: 'sourceRequestId : "<actual sourceRequestId>"\n\nrequestId : "<actual workerRequestId>"',
    },
  },
  {
    id: "automation-http",
    chapter: "automation",
    pages: ["custom-automation", "agent-qa", "test-runs"],
    title: [
      "Author an HTTP automation plan",
      "Создание собственного HTTP-автотеста",
    ],
    preparation: [
      "Read the public candidate contract and select an allowed operation. No hidden defect specifications.",
      "Прочитай публичный контракт кандидата и выбери доступную операцию. Без скрытого списка дефектов.",
    ],
    actions: [
      [
        "Custom automation → Scenario name, Candidate revision, Operation template. Use the provided default JSON and change one input according to your test case.",
        "Custom automation → Scenario name, Candidate revision, Operation template. Возьми предложенный JSON и измени один вход по своему ТК.",
      ],
      [
        "Add an assertion: Property path status, Operator eq, Expected JSON value 201 for an accepted transfer (if the chosen contract specifies it). Add data properties based on the public response shape.",
        "Добавь assertion: Property path status, Operator eq, Expected JSON value 201 для допустимого перевода (если контракт выбранной операции это определяет). Добавь data-поля по схеме.",
      ],
      [
        'Run scenario. Inspect actual status, Request ID and each assertion\'s expected/actual. A string "201" is not number 201; missing is not null.',
        'Run scenario. Изучи фактический код, Request ID и expected/actual каждого assertion. Строка "201" не число 201; отсутствующее поле — не null.',
      ],
      [
        "Run on both versions and compare the observable results. Download plan and report; open report and link it to a test case/run where offered.",
        "Run on both versions, сравни наблюдаемые результаты. Download plan и report; открой отчёт и привяжи к ТК/прогону при доступном действии.",
      ],
    ],
    expected: [
      "Actual HTTP executed in a fresh fictional fixture. Failed assertions stay failed; UI-only checks may be skipped in web runner, not passed.",
      "Реальный HTTP выполнен в новой изолированной песочнице. Ошибочные assertions остаются FAILED; проверки UI в web runner могут быть SKIPPED, не PASSED.",
    ],
    evidence: [
      "Plan JSON, report, actual build, per-step Request IDs, linked case and aggregate status.",
      "JSON плана и отчёта, фактическая сборка, Request ID шагов, связанный ТК и итоговый статус.",
    ],
  },
  {
    id: "automation-local",
    chapter: "automation",
    pages: ["custom-automation", "agent-qa", "test-runs", "reports"],
    title: [
      "Local Playwright, regression and CI",
      "Локальный Playwright, регрессия и CI",
    ],
    preparation: [
      "Working local checkout built. Export your own custom automation plan to fintest-automation-plan.json.",
      "Локальный checkout собран. Экспортируй свой план в fintest-automation-plan.json.",
    ],
    actions: [
      [
        "Run the browser installation and local plan command below. The runner opens a disposable bank, executes the real UI and observes network/DOM.",
        "Выполни установку браузера и локальный план ниже. Раннер открывает одноразовый банк, выполняет реальный UI и наблюдает сеть/DOM.",
      ],
      [
        "Run built-in regression and browser agent suites separately. Keep JSON output; inspect actual pass/fail and exact test names before importing.",
        "Запусти регрессию и browser agent suites отдельно. Сохрани JSON, проверь реальные pass/fail и точные имена тестов перед импортом.",
      ],
      [
        "In Custom automation → Regression suites create a suite with 1–5 completed own plans; select revision and execute; resume only unfinished plans if interrupted on the same build.",
        "Custom automation → Regression suites: создай набор из 1–5 своих завершённых планов; выбери версию, запусти; при прерывании возобновляй незавершённые только на той же сборке.",
      ],
      [
        "GitHub Actions → select exact branch/commit; inspect applicable job statuses, logs and artifacts. Do not treat skipped integration jobs as successful executions. Test runs can import supplied JSON for evidence review.",
        "GitHub Actions → точная ветка/коммит; изучи статусы нужных jobs, лог и artifacts. SKIPPED не означает выполненную проверку. Test runs импортирует JSON как предоставленное evidence.",
      ],
    ],
    expected: [
      "Actual local browser/UI evidence, scoped regression reports and CI status; test artifacts are distinguished from deploy and release approval.",
      "Фактическое локальное UI evidence, scoped регрессия и статус CI; артефакты тестов отличаются от деплоя и разрешения релиза.",
    ],
    evidence: [
      "Plan, test names, exit code, report, build/commit and run URL. Investigate failures rather than weakening assertions.",
      "План, тесты, exit code, отчёт, сборка/коммит, ссылка на run. Исследуй падения, не ослабляй assertions.",
    ],
    snippet: {
      label: ["Local terminal commands", "Локальные команды"],
      language: "shell",
      code: "corepack pnpm exec playwright install chromium\ncorepack pnpm --silent qa:custom:ui ./fintest-automation-plan.json\ncorepack pnpm --silent qa:agent run regression > qa-regression.json\ncorepack pnpm --silent qa:agent run browser > qa-browser.json",
    },
  },
  {
    id: "nonfunctional",
    chapter: "automation",
    pages: ["agent-qa", "api", "reports"],
    title: [
      "Contract, security and performance labs",
      "Контрактные, security и performance лаборатории",
    ],
    preparation: [
      "Built local checkout and official free k6 for performance. These are bounded disposable tests only.",
      "Собран локальный checkout, официальный бесплатный k6 для нагрузки. Только ограниченные одноразовые тесты.",
    ],
    actions: [
      [
        "API Playground: observe actual status/media type/body and schema validation. Compare required fields and types to OpenAPI; distinguish business assertions from schema assertions.",
        "API Playground: изучи код/media type/body и валидацию схемы. Сверь обязательные поля/типы с OpenAPI; отделяй бизнес-значения от структуры.",
      ],
      [
        "Run the approved security agent suite below. Examine statuses for anonymous/own/foreign synthetic users, origin, roles and session revocation. Never target another site.",
        "Запусти ограниченный security suite ниже. Изучи коды anonymous/own/foreign вымышленных пользователей, origin, роли и отзыв сессии. Не проверяй другой сайт.",
      ],
      [
        "With k6 installed following the performance lab docs, execute its fixed local run and save JSON. Inspect request count, error rate, p95/p99 and RPS; no SLA inference from local hardware.",
        "С установленным по документации k6 запусти фиксированный локальный прогон, сохрани JSON. Изучи число запросов, error rate, p95/p99 и RPS; это не SLA облака.",
      ],
      [
        "Automation & agents — import/view matching JSON; link supplied evidence in Test runs. Read all failures and skips. Never claim certification or a full security audit.",
        "Automation & agents — открой соответствующий JSON; свяжи evidence в Test runs. Изучи все FAILED и SKIPPED. Это не сертификация и не полный security-аудит.",
      ],
    ],
    expected: [
      "Actual schema result, bounded security checks, and measured local latency/error metrics. Missing tool or incomplete execution is not Pass.",
      "Фактическая схема, ограниченные security-проверки и локальные метрики задержек/ошибок. Отсутствие инструмента или неполный прогон не Pass.",
    ],
    evidence: [
      "Report JSON, tool/version, scope, actual thresholds and failed assertions. Never record real secrets.",
      "JSON, инструмент/версия, scope, фактические пороги и failed assertions. Без секретов.",
    ],
    snippet: {
      label: ["Local suites only", "Только локальные наборы"],
      language: "shell",
      code: "corepack pnpm --silent qa:agent run security > qa-security.json\ncorepack pnpm --silent qa:agent run performance > qa-performance.json",
    },
  },
  {
    id: "agent-local",
    chapter: "agents",
    pages: ["agent-qa", "custom-automation", "test-runs"],
    title: [
      "Local provider-neutral MCP workflow",
      "Локальный MCP и агентский цикл",
    ],
    preparation: [
      "Local persistent bank running at 127.0.0.1:4173, compatible local stdio MCP client; no personal GPT or paid model required for app tests.",
      "Сохраняемый локальный банк запущен на 127.0.0.1:4173, совместимый stdio MCP-клиент. Личный GPT или платная модель для тестов приложения не нужны.",
    ],
    actions: [
      [
        "Configure the client using the documented command node and absolute path scripts/qa-mcp.mjs, FINTEST_QA_PORT=4173. Read the client documentation; never expose localhost directly to the internet.",
        "Настрой совместимый клиент: node, абсолютный путь scripts/qa-mcp.mjs и FINTEST_QA_PORT=4173. Проверь документацию клиента; не открывай localhost в интернет.",
      ],
      [
        "Discover tools; read qa_capabilities and qa_read_contract. Sign in with synthetic learner using qa_sign_in. Start with read-only inspection of own workspace/trace.",
        "Discover tools; прочитай qa_capabilities и qa_read_contract. Войди вымышленным учеником через qa_sign_in. Начни с чтения своего workspace/trace.",
      ],
      [
        "Give the agent a task from public requirements: propose cases first, then create approved test artifacts and execute a bounded regression. Read the actual report via qa_run_automated, not model-generated outcomes.",
        "Дай агенту задачу по публичным требованиям: сначала предложить ТК, затем создать согласованные артефакты и выполнить ограниченную регрессию. Читай реальный отчёт qa_run_automated, а не придуманные результаты.",
      ],
      [
        "Compare the agent's results in Test runs against actual request IDs and case linkages. File a bug only on proven mismatch; retain human review.",
        "Сверь результаты в Test runs с Request ID и связью с ТК. Заводи баг только по доказанному расхождению, оставь ручное ревью.",
      ],
    ],
    expected: [
      "The agent reads the real contract, operates through the allowed scoped tools, and stores actual evidence. It cannot claim unexecuted tests pass.",
      "Агент читает реальный контракт, работает через разрешённые scoped tools и хранит фактическое evidence. Невыполненные тесты — не PASSED.",
    ],
    evidence: [
      "Tool name, actual result/report, case and run ID, exact observed build. Do not copy login secrets.",
      "Имя tool, фактический результат/отчёт, ID ТК и прогона, реальная сборка. Не копируй секреты входа.",
    ],
    snippet: {
      label: [
        "Example local MCP config (replace path)",
        "Пример настройки MCP (замени путь)",
      ],
      language: "json",
      code: JSON.stringify(
        {
          mcpServers: {
            "fintest-qa": {
              command: "node",
              args: ["C:/absolute/path/FinTest/scripts/qa-mcp.mjs"],
              env: { FINTEST_QA_PORT: "4173" },
            },
          },
        },
        null,
        2,
      ),
    },
  },
  {
    id: "agent-remote",
    chapter: "agents",
    pages: ["agent-qa", "settings", "test-runs", "mentor-feedback"],
    title: [
      "Remote MCP consent and safe delegation",
      "Удалённый MCP: разрешения и делегирование",
    ],
    preparation: [
      "Hosted QA MCP availability and a supported client are separately verified; personal GPT was optional, do not purchase an API.",
      "Отдельно проверь доступность hosted QA MCP и совместимость клиента; личный GPT опционален, не покупай API.",
    ],
    actions: [
      [
        "Automation & agents → Connect an AI agent. Copy the displayed server/metadata only. For a compatible client use https://fin-test-qa.vercel.app/mcp and its actual OAuth callback.",
        "Automation & agents → Connect an AI agent. Копируй только отображённый server/metadata. Для совместимого клиента используй https://fin-test-qa.vercel.app/mcp и его фактический OAuth callback.",
      ],
      [
        "Authorize only read scope first. Check that agent can read the public contract and own workspace. Separately choose write scope only to create approved QA records.",
        "Сначала разреши только чтение. Проверь чтение публичного контракта и своего workspace. Запись разрешай отдельно только для согласованных QA-записей.",
      ],
      [
        "Send task below. Review proposed cases and approve only desired changes; after execution confirm trace and result in UI. Remote client cannot start local Kafka, k6 or browser.",
        "Отправь задачу ниже. Проверь предложенные ТК, согласуй нужные изменения; после выполнения сверяй trace и результат через UI. Remote-клиент не запускает локальные Kafka, k6 или браузер.",
      ],
      [
        "When done, use the Revoke agent access action on the agent page. Verify access is withdrawn; never share OAuth tokens or bypass callback rules.",
        "После работы используй действие отзыва доступа агентов на их странице. Проверь отзыв; не делись OAuth-токенами и не обходи callback.",
      ],
    ],
    expected: [
      "Only approved scope and learner records available; no hidden answers, uncontrolled commands, payment or cross-account data. Client-specific connection may require separate setup.",
      "Доступен только согласованный scope и данные ученика; без ответов, произвольных команд, платежей и чужих записей. Конкретному клиенту может понадобиться настройка.",
    ],
    evidence: [
      "Server metadata, permission consent (no secrets), actual tool response and linked QA evidence; mark untested client honestly.",
      "Метаданные сервера, consent без секретов, реальный ответ tool и QA evidence; непроверенный клиент обозначай честно.",
    ],
    snippet: {
      label: ["Task for an agent", "Задача для ИИ-агента"],
      language: "text",
      code: "Read the public contract of the ordinary training bank. Propose test conditions, prerequisites and expected results without exposing hidden defect answers. Do not modify anything until approved. After approval, execute allowed checks only, record actual results and Request IDs, file a defect only on proven discrepancies, and list BLOCKED and SKIPPED separately.",
      codeRu:
        "Прочитай публичный контракт обычного учебного банка. Предложи тестовые условия, предусловия и ожидаемые результаты, не раскрывая ответы скрытых дефектов. Не вноси изменений до согласования. После согласования выполни только разрешённые проверки, зафиксируй фактические результаты и Request ID, создай баг только при доказанном расхождении; отдельно перечисли BLOCKED и SKIPPED.",
    },
  },
  {
    id: "release-review",
    chapter: "review",
    pages: ["reports", "releases", "qa-dashboard", "environments"],
    title: [
      "Coverage and release readiness decision",
      "Покрытие и решение о готовности релиза",
    ],
    preparation: [
      "Same learner, selected requirement scope, baseline/target records and exact environment.",
      "Один ученик, выбранный scope требований, baseline/target и точное окружение.",
    ],
    actions: [
      [
        "Reports → select release, environment and requirement scope. Check total in-scope cases, tested, failed, blocked, unexecuted and linked defects.",
        "Reports → выбери релиз, окружение и scope требований. Проверь число ТК в scope, выполненные, FAILED, BLOCKED, непроверенные и связанные баги.",
      ],
      [
        "Compare release versions in the same scope. A missing target result is a gap, not a regression pass. Evaluate open blockers and evidence needing review.",
        "Сравни версии в одном scope. Отсутствие результата target — пробел, не успешная регрессия. Проверь открытые блокеры и evidence, требующее ревью.",
      ],
      [
        "Export JSON if offered and summarize: tested scope, out-of-scope, unresolved risks, blocking defects, verification status, recommendation and who decides.",
        "Экспортируй JSON при доступности и составь сводку: scope, out-of-scope, риски, блокеры, статус ретестов, рекомендация и кто принимает решение.",
      ],
    ],
    expected: [
      "Release readiness is a recommendation based on known evidence, not automatic Go. Untested/blocked work is clearly represented.",
      "Готовность — рекомендация по известным доказательствам, не автоматический Go. Непроверенное/заблокированное обозначено.",
    ],
    evidence: [
      "Actual report, selected release/env and requirement IDs; link blockers and test evidence.",
      "Фактический отчёт, выбранный релиз/окружение и ID требований; ссылки на блокеры и evidence.",
    ],
  },
  {
    id: "team",
    chapter: "review",
    pages: ["team-admin", "mentor", "mentor-feedback"],
    title: [
      "Team roles, mentor feedback and isolation",
      "Роли команды и комментарии наставника",
    ],
    preparation: [
      "Administrator or mentor uses only their authorized role and assigned synthetic learners.",
      "Администратор или наставник использует только разрешённую роль и назначенных учебных пользователей.",
    ],
    actions: [
      [
        "Administrator: Team administration → Create invitation. Specify fictional learner email and intended role; share only with intended participant; one-time invitation.",
        "Администратор: Team administration → Create invitation. Укажи учебный email и нужную роль; передай только участнику, приглашение одноразовое.",
      ],
      [
        "After participant signs up, assign mentor/learner in Mentor assignments. Mentor workspace: select an assigned learner, review case/run/bug and leave QA feedback.",
        "После регистрации назначь mentor/learner в Mentor assignments. Mentor workspace: выбери назначенного ученика, изучи ТК/прогон/баг и оставь QA-комментарий.",
      ],
      [
        "Learner: Mentor feedback, read comment on own artifact. Check mentor cannot edit learner bank or QA entries; do not use privileged answer keys to find defects.",
        "Ученик: Mentor feedback, прочитай комментарий к своему артефакту. Наставник не меняет банк или QA-записи ученика; не открывай привилегированные ответы для поиска багов.",
      ],
      [
        "Administrator may revoke an obsolete invitation or remove training assignment after explicit team agreement. Do not block a real member for practice.",
        "Администратор может отозвать ненужное приглашение или удалить назначение по договорённости команды. Не блокируй действующего участника ради теста.",
      ],
    ],
    expected: [
      "Role-scoped access and visible feedback; no unrelated learner records or allowlisting privileges to ordinary users.",
      "Доступ ограничен ролью; обратная связь видна. Чужие записи и привилегии недоступны обычным ученикам.",
    ],
    evidence: [
      "Role, assignment and feedback identifiers; redact invite token/email if not fictional.",
      "Роль, ID назначения и комментария; скрывай invite token/email, если он не вымышленный.",
    ],
  },
  {
    id: "reset",
    chapter: "review",
    pages: ["overview", "accounts", "settings", "reports"],
    title: [
      "Safely replenish the training bank using reset",
      "Безопасное восстановление учебного банка",
    ],
    preparation: [
      "Use only your own bank. Before reset, preserve any financial history/evidence that needs to stay available; QA artifacts persist but operations do not.",
      "Только свой банк. Перед сбросом сохрани нужные финансовые данные/evidence; QA-артефакты сохраняются, операции — нет.",
    ],
    actions: [
      [
        "Overview → Reset bank data. Read the warning: cards, payments, transfers, exchange, active scenarios and events are cleared. Existing identifiers become invalid.",
        "Обзор → Reset bank data. Прочитай предупреждение: карты, платежи, переводы, обмен, активные сценарии и события очищаются. Старые ID недействительны.",
      ],
      [
        "Confirm only if ready to clear the ordinary bank. Refresh Accounts and Transactions. Observe the new account id, recipient and opening deposit.",
        "Подтверди, только если готов очистить обычный банк. Обнови Accounts и Transactions. Проверь новый id счёта, получателя и начальный депозит.",
      ],
      [
        "Open Requirements/Test cases/Test runs/Bugs and compare your previously saved artifact IDs. Open audit for BANK_RESET. Check another learner remains untouched only using authorized separate synthetic fixture.",
        "Открой Requirements/Test cases/Test runs/Bugs, сравни прежние ID. В аудите найди BANK_RESET. Другого ученика проверяй только на отдельном разрешённом вымышленном аккаунте.",
      ],
    ],
    expected: [
      "New ordinary balance EUR 100000.00, recipient zero and one initial deposit; old operations removed, login/QA records/audit preserved. Candidate and practice state remain separate.",
      "Новый обычный баланс EUR 100000.00, получатель 0, один начальный депозит; прежние операции удалены, авторизация/QA-записи/аудит сохраняются. Кандидат и задания отдельны.",
    ],
    evidence: [
      "Before/after balances, reset receipt, BANK_RESET Request ID, existing QA record IDs; do not reset other users.",
      "Баланс до/после, результат reset, Request ID BANK_RESET, прежние ID QA-записей; чужие аккаунты не сбрасывай.",
    ],
  },
]
