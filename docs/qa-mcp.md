# FinTest: подключение агента к реальному QA-стенду

## 1. Запуск без платных сервисов

В checkout ветки:
```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm lab:workspace
```

Открой http://127.0.0.1:4173. Зарегистрируйся с **вымышленным** почтовым адресом вида learner@example.test и учебным паролем. Данные хранятся в отдельной локальной PGlite БД `.fintest-local-data`, игнорируемой Git. Обычный перезапуск сохраняет записи; применённые миграции проверяются по SHA-256, повторно не исполняются. Запускай только один процесс workspace. Если после аварии остался lock-файл, не удаляй его до проверки, что процесс действительно остановлен.

Для одноразового стенда используй `pnpm lab:local`. Автотесты всегда работают на отдельной свежей БД, браузерные на порту 4174. Ни один тест не должен трогать workspace или Neon.

## 2. MCP

Реализован официальный MCP SDK, stdio. Для запуска из checkout: `pnpm qa:mcp`. В клиенте, который поддерживает локальные MCP stdio серверы и такую конфигурацию, укажи:

```json
{
  "mcpServers": {
    "fintest-qa": {
      "command": "node",
      "args": ["C:/absolute/path/FinTest/scripts/qa-mcp.mjs"],
      "env": {"FINTEST_QA_PORT": "4173"}
    }
  }
}
```

Путь замени на свой. Node 22+, зависимости проекта должны быть установлены. Сервер не принимает произвольный URL и проверяет, что loopback HTTP endpoint — локальный учебный FinTest. Не передавай настоящие пароли. Инициализация MCP, discovery и tool calls проверяются интеграционным тестом на SDK client. Это не удалённый URL-коннектор ChatGPT; он требует отдельной защищённой QA среды и OAuth. Внешняя AI-модель не запущена автоматически.

## 3. Что может делать агент

| Инструмент | Результат |
|---|---|
| qa_capabilities, qa_read_contract | Каталог инструментов, OpenAPI |
| qa_sign_in | Вход / регистрация вымышленного learner; cookie остаётся внутри MCP |
| qa_workspace | Связанные записи именно этого learner |
| qa_create_requirement, qa_set_requirement_status | ТЗ и его статус |
| qa_create_case | ТК с привязкой к ТЗ и optional automationRef |
| qa_create_release, qa_create_run | План релиза и ручной тестовый прогон |
| qa_record_result | Ручной результат с evidence / request ID |
| qa_create_bug, qa_update_bug_status | Дефект из FAILED результата, triage, retest |
| qa_run_automated | Реальный regression или browser suite, импорт JSON-результатов |

Тесты запускаются только в одноразовой песочнице; отчёт импортируется в текущий learner. Точная строка имени автотеста в поле automationRef связывает результат с ТК. Повторный импорт одного runId идемпотентен; конфликтующий отчёт запрещён. Ручные результаты и импортированные evidence не являются независимо подписанными результатами CI. Не считать их доказательством release readiness без проверки. В этой версии ограничения учебного workspace: до 60 записей каждого вида и 800 результатов; дальнейшее расширение через пагинацию и хранение артефактов.

## 4. Практическое задание
1. Агент считывает контракт и создаёт требование «Идемпотентность платежа».
2. Создаёт ТК с automationRef: `PAY-02: replay, conflict, foreign card and decimal boundaries`.
3. Запускает qa_run_automated с suite=regression.
4. Открывает Test runs в браузере: результат связан с caseId, количество checked/passed/failed реально вычисляется из записей.
5. Для ручного упражнения создаёт прогон, фиксирует FAILED с фактическим evidence, создаёт баг, переводит в IN_PROGRESS → FIXED.
6. Выполняет новый прогон, записывает PASSED **после** FIXED по тому же кейсу, затем переводит баг в VERIFIED с retestResultId. Нельзя закрывать баг без подтверждённого повторного прогона.
7. Ревьюер проверяет связь ТЗ → ТК → результаты → баг и отчёт; человек решает merge/deploy.

Для изменения кода не ослаблять assertions и не считать непроверенное успешным. Все изменения — только отдельная ветка.

## 5. Проверки
```bash
pnpm --silent qa:agent run regression
pnpm test:mcp
pnpm test:persistence
pnpm exec playwright install chromium
pnpm --silent qa:agent run browser
```

Локальный инструмент qa_read_trace(requestId) — read-only scoped evidence, тот же backend, что и Request trace. Клиент не получает чужие записи и не выдаёт заявленный QA результат за независимую проверку. Облачный Remote MCP включён; протокол проверен тестовым SDK-клиентом. Пользовательское AI-подключение требует согласия.

### Агент выполняет практическую задачу
После подключения к локальному стенду: `qa_list_practice` → `qa_start_ticket` → `qa_candidate_request` (если SANDBOX) → `qa_read_trace` → `qa_create_requirement`, `qa_create_case`, `qa_create_run`, `qa_record_result`, `qa_create_bug` → `qa_submit_ticket`. Использовать фактические request ID, HTTP статус и тело; передача не означает автоматический зачёт. Запросы ограничены учебным изолированным кандидатом. `qa_run_consistency` выполняет реальные SQL-проверки своих банковских данных без изменений. Локальный MCP не требует платного API; запуск внешней модели зависит от выбранного клиентского приложения. Hosted remote MCP проверен отдельным SDK-тестом. Для Kafka см. [локальную практику](kafka-lab.md): qa_run_automated с suite=kafka запускается только в локальной среде с настоящим брокером.


## 6. Remote MCP: внешний клиент без отдельного платного API

На QA cloud удалённый MCP можно включить только по правилам [cloud-qa.md](cloud-qa.md). Адрес `https://fin-test-qa.vercel.app/mcp` не равен подтверждённому подключению. Заранее сверить реальный ресурс и issuer из discovery. Поддержан публичный DCR + PKCE S256; сервер не выдаёт client secret. Не подключать реальный production, не публиковать plugin.

- **ChatGPT:** в [Plugins](https://chatgpt.com/plugins) → Add custom MCP server (если этот пункт доступен аккаунту) вставить URL, выбрать OAuth с DCR, если клиент предлагает этот режим. По [официальной документации](https://developers.openai.com/plugins/build/auth) при корректном RFC 9207 issuer identification ожидается callback `https://chatgpt.com/connector_platform_oauth_redirect`; сверить точное значение в настройке клиента. Никаких wildcard. Войти под своим учебным .test аккаунтом; на странице FinTest выбрать Read only или Authorize read and write. MCP discovery предлагает доступные scopes, но сервер выдаёт только явно подтверждённые; для смены прав переподключить клиента.
- **CLI:** для клиента с фиксированным локальным callback разрешать только его точный URL, например `http://localhost:53180/oauth/callback` (не произвольный порт). [Gemini CLI MCP](https://geminicli.com/docs/tools/mcp-server/) описывает `redirectUri`; тариф/квоты модели проверять отдельно, не включать платный API. Не считать клиент протестированным лишь по наличию настройки.
- Удалённый агент с qa:read читает workspace, trace, practice и запускает read-only SQL consistency checks. С qa:write также создаёт QA-артефакты, запускает учебный candidate и оформляет/сдаёт результат, но не может менять реальный банковский баланс, управлять командой или запускать произвольный код/SQL. Полный автотест-раннер остаётся в локальной песочнице/CI.
- Контрольные проверки: без токена 401, отказ consent, exact redirect, PKCE, чтение чужих записей, запрет записи с qa:read, повтор кода, ротация refresh, отзыв доступа. OAuth SDK тест выполняет discovery и registration самостоятельно, без заранее выданного access token; инструменты реально воспроизводят учебный дефект, сохраняют trace и bug. Это протокольная проверка, не доказательство подключения пользовательского ChatGPT.

Локальная лаборатория логов: [Elasticsearch/Kibana](logs-lab.md). Инструмент qa_run_automated с suite=logs работает только на отдельном loopback Basic стеке; remote может импортировать предоставленный отчёт. Реальные HTTP/audit/consumer события и Request ID; без доступа к сервисам прогон не объявляет успех.

Новый сквозной сценарий внешнего SDK и готовое задание пользовательскому AI-клиенту: [приёмка агента](agent-acceptance.md). `pnpm --silent qa:acceptance` не требует подключения аккаунта модели.

`qa_release_readiness` — read-only отчёт по явно выбранным требованиям, релизу и среде. [Правила готовности релиза](release-readiness.md).
