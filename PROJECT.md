# FinTest — единое описание проекта

## Цель
Бесплатный закрытый тренажёр цифрового банка и работы QA-команды для владельца и небольшой группы учеников/коллег. Синтетические данные, без реальных денег. Основная задача — практика ручного тестирования, API, SQL, UI, логов, безопасности, CI/CD, автотестов и AI-агентов.

## Язык интерфейса
RU / EN: переключатель только внутри личного кабинета в верхней панели; экран авторизации использует сохранённый язык, но не показывает переключатель, выбор хранится в localStorage. Все активные разделы и каталог QA-заданий получают русские подписи из единого слоя i18n; API-коды, HTTP-методы, SQL, идентификаторы и пользовательская документация не переводятся и не изменяются. Язык документа обновляется, переключение не перезагружает приложение.

## Навигация и настройки
Рабочая шапка: поиск по доступным разделам и собственным счетам/QA-артефактам (Ctrl+K, переход к найденной записи), уведомления из фактического API событий по открытию панели, настройки профиля, язык, реальная проверка доступности API/БД, переход к окружениям, сворачивание бокового меню. Неиспользуемый переключатель пространства заменён статичной подписью; значок выхода отделён от настроек, пароль на входе можно показать/скрыть. Заглушки старых неиспользуемых макетов не участвуют в маршрутизации.

## Как устроена система
Модульный монолит: React 19 + TypeScript + Vite + Tailwind → REST/MCP → сервисы Node.js/TypeScript → PostgreSQL (локально PGlite, облако — отдельная Neon QA DB). GitHub хранит код, Vercel выполняет сборку и размещает QA-стенд. Не использовать платные тарифы или API.

| Модуль | Функции и ключевая логика |
|---|---|
| Авторизация и счета | Синтетический .test learner, session cookie, отдельный EUR-счёт и получатель, ограничение доступа к чужим ресурсам. В hosted QA — одноразовое приглашение, привязанное к email. |
| Переводы | Проверка суммы и доступного баланса, атомарные дебет/кредит и две записи ledger, повтор по idempotency key без второго списания. |
| Карты и платежи | Виртуальная карта, freeze/unfreeze, UTC-дневной лимит, атомарное списание, repeat/conflict, сверка с ledger и audit. |
| Сброс банка | POST /api/reset: явное подтверждение, собственный learner, атомарный reset с новым EUR-счётом/получателем, 1000/0 EUR, удаление банковских операций и карт; старые ID недействительны. QA Workspace, авторизация и аудит остаются, запись BANK_RESET служит evidence и ключом идемпотентности. Только REST/UI, удалённый MCP не получает reset tool. |
| Обмен валют | Учебный фиксированный EUR→USD, комиссия 1%, точные SQL-расчёты, два счета и две проводки, обработка повторов. |
| Асинхронные события | Миграция 0008: банковская транзакция и outbox событие атомарны, ручной consumer отдельно доставляет уведомление; WAITING/RETRY/DEAD/PROCESSED, 3 попытки, redrive, идемпотентный replay, correlation ID, собственная область learner. Реальный PostgreSQL, не настоящий Kafka; исторические банковские операции не переиздаются. Сброс банка очищает очередь и уведомления, сохраняет QA и аудит. |
| SQL Lab | GET /api/sql-snapshot: согласованный read-only снимок собственных учебных данных (включая назначенного синтетического получателя), 6 учебных таблиц, максимум 100 строк на таблицу и явное предупреждение об усечении. Подлинный PostgreSQL (PGlite WASM) в отдельном Web Worker браузера, SELECT/WITH и read-only transaction, ограничение времени/результата, вручную обновляемый снимок; произвольный SQL не попадает в Neon. |
| Трассировка запросов | GET /api/trace?requestId=UUID: read-only, поиск собственных сохранённых операций, обеих проводок, outbox, попыток consumer, уведомлений, аудита, sandbox-запросов и заявленных QA-связей. Worker ID ведёт к исходному request ID; записи песочницы связываются только по своему task/generation/key. Скачиваемое JSON evidence; отсутствие записей не означает ошибку запроса. После reset сохраняются исторические audit/QA без реконструкции удалённых операций. MCP qa_read_trace (локальный и удалённый с qa:read). |
| API и логи | Реальные HTTP запросы, статусы, тело, время, X-Request-ID; OpenAPI для Postman/Swagger; scoped журнал аудита и транзакций; фильтр /api/logs по точному requestId (включая sourceRequestId) и action полезен для тренировки correlation в логах. |
| Инцидент | Однократная потеря ответа после коммита платежа (503) в **локальном** стенде: анализ записи и повтор ключа. Hosted инъекция выключена. |
| Команда и наставник | Один owner ADMIN через одноразовое bootstrap-приглашение; MENTOR и LEARNER через роль приглашения. ADMIN управляет приглашениями, статусами, назначениями; не читает чужие QA/банк. MENTOR читает QA только назначенных активных LEARNER и оставляет комментарии на конкретных артефактах, не редактирует их. Ученик видит свои комментарии; отзыв назначения сразу закрывает доступ, исторические комментарии сохраняются. Роли, приглашения, назначения и комментарии в миграции 0007, проверка на сервере в каждом запросе; ни админские, ни наставнические операции не добавлены в MCP. |
| Practice backlog | 7 QA-задач с критериями приёмки, постоянными статусами IN_PROGRESS/SUBMITTED, собственным результатом/багом. Два изолированных серверных release candidate (ошибки повторной оплаты и округления) используют отдельные балансы и историю запросов; 5 поколений по 60 запросов, reset сохраняет evidence. Передача задачи на проверку не означает Passed. В обычный банк дефекты не внедряются. |
| Blind candidate lab | Отдельный release candidate v1 с 25 намеренными учебными дефектами (23 backend, 2 UI); требования без ответов, реальные HTTP-запросы, синтетические балансы и проводки, история, события, учебные роли. Состояние независимо от банка, воспроизводится из собственного ограниченного (300 запросов) PostgreSQL audit stream; reset сохраняет evidence и QA. Каталог MENTOR/ADMIN с явным раскрытием и серверной проверкой роли, не входит в learner bundle или MCP. [Инструкция](docs/blind-candidate.md). |
| QA Workspace | Требование → ТК → план релиза/прогон → результат → баг → ретест. Баг VERIFIED только после FIXED и более позднего PASSED по тому же ТК. Сведения привязаны к learner; нет публичной доски, доступ наставника только по назначению. |
| Проверки согласованности | GET /api/qa-checks: read-only согласованный SQL-снимок собственных счетов, переводов, платежей, обмена и событий. Пять фактических проверок, до 100 записей на категорию, пустые категории SKIPPED, явное усечение. Отчёт JSON, без создания операций. Не заменяет полный regression. |
| Автотесты и агенты | Реальные API/SQL, Playwright, MCP, persistence, OAuth checks; JSON evidence с фактическими результатами, импорт и связь по точному имени автотеста. Локальные MCP tools запускают одноразовые suites, читают QA-задачи, выполняют изолированные candidate requests, оформляют доказательства и отправляют задачу на проверку. Remote MCP в коде поддерживает OAuth 2.1 (authorization code/PKCE), consent, scopes read/write, отзыв/ротацию; Удалённый MCP переиспользует сервисы трассировки, read-only SQL checks и practice sandbox; изменения только с qa:write, реальные банковские операции и произвольный код недоступны. SDK OAuth discovery/DCR/PKCE и полный цикл candidate → evidence → дефект проверены локально; облачное подключение конкретного клиента отдельно. |

## Приёмка внешнего QA-агента
`pnpm --silent qa:acceptance` — сквозная интеграция независимого официального MCP SDK: OAuth/DCR/PKCE с явным выбором read-only или write на экране согласия, раздельные кейсы контрольной и дефектной версии, фактический регресс, импорт и идемпотентность, Request ID → FAILED → OPEN bug, видимость через REST, изоляция и отзыв. Отчёт CI `qa-agent-acceptance`; одноразовая локальная PGlite, без модели, без облачных записей. Положительный контроль не означает исправление кандидата. [Инструкция и практический промпт](docs/agent-acceptance.md) доступны в Automation & agents.

## Приёмка релиза и матрица трассировки
Reports → Release readiness: явный scope из выбранных требований, релиза и заявленной среды. Сервер вычисляет покрытие и последние результаты без повторного подсчёта; неисполненные кейсы, черновики, незакрытые HIGH/CRITICAL и несвязанные non-pass блокируют результат. Импортированный pass требует проверки, а ручной pass с evidence без блокеров даёт только READY_FOR_REVIEW. Ссылки на кейс, прогон, дефект и Request ID; скачиваемый JSON. Один расчёт через GET /api/qa (report=release-readiness) и qa_release_readiness (локальный/удалённый MCP), scoped read-only, без миграций и платных API. [Правила и практика](docs/release-readiness.md).

## Структура
- `src/App.tsx`, `src/components/` — оболочка, навигация, переиспользуемые UI-компоненты.
- `src/features/lab/` — живые банковские страницы, API клиент, QA Workspace и Agent QA. Старые `src/pages/Banking.tsx`, `Quality.tsx`, `Dashboard.tsx` — наследие исходного макета, не считать источником данных или активной логикой.
- `api/gateway.ts`, `vercel.json` — один gateway для банковских REST и OAuth/MCP путей, отдельные health endpoints.
- `server/lab-service.ts`, `bank-fixture.ts`, `bank-reset-service.ts`, `payment-service.ts`, `qa-service.ts`, `team-access.ts`, `team-admin-service.ts`, `team-mentor-service.ts` — бизнес-логика; `http.ts` — HTTP валидация и маршрутизация; `database.ts`, `qa-config.ts` — проверка целевой QA БД; `oauth-provider.ts`, `remote-gateway.ts` — OAuth и удалённые MCP tools.
- `database/migrations/` — SQL 0001–0009; применённые checksum не изменяем.
- `scripts/` — локальный стенд, миграции, QA runner, MCP stdio, выдача приглашений, guarded SQL для однократной установки схемы в пустой QA БД через dashboard.
- `tests/` — фактические проверки; `public/openapi.json` — контракт API; `.github/workflows/qa.yml` — CI; `docs/` — подробные инструкции.

## Окружения и безопасность
- LOCAL persistent: `pnpm lab:workspace` — сохраняет только учебную PGlite БД локально, порт 4173.
- LOCAL disposable: `pnpm lab:local` — одноразовое окружение, автотесты используют независимые fixtures (Playwright порт 4174).
- QA cloud: [fin-test-qa](https://vercel.com/test11-ce81/fin-test-qa) (создан; отдельная Neon Free БД `fintest-qa-db` подключена только к Production **нового** QA-проекта с префиксом `FINTEST_QA`; `neondb` до bootstrap была пустой. 6 миграций применены, 27 таблиц, 6 SHA-256 совпали и идентификатор QA подтверждён SQL-запросом. Параметры окружения сохранены. Vercel deployment 93017c1 готов; /api/health — 200, банковский gateway и db-health — 500 (runtime ERR_MODULE_NOT_FOUND из-за .ts-суффиксов в скомпилированном JS). Исправление: TypeScript rewriteRelativeImportExtensions и проверка загрузки эмитированных JS-модулей в build. Исправленная сборка 7f73e01 проверена на стабильном QA-домене: health и DB health 200; регистрация без приглашения 403, с приглашением 201, перевод 201/replay 200, отдельные балансы, две проводки, request ID в аудите, изоляция QA workspace, logout. Два smoke-аккаунта заблокированы после проверки. Main не изменён. Удалённый MCP выключен; CI ожидал запуска. Новый сброс локально проверен всего 45 тестов: 30 API/SQL (4 RESET), 2 Playwright UI, 7 remote/OAuth, 2 MCP, 1 persistence, 2 standards и 1 тест загрузки скомпилированного JS; сборка успешна. Сброс на af09103 развернут и подтверждён live API/SQL: EUR 1000, один BANK_RESET, replay не стирает новый перевод, QA сохранена, сессии закрыты.
- Старый [fin-test](https://vercel.com/test11-ce81/fin-test) связан с main; не менять. STAGE/PROD-SIM для новой архитектуры не настроены.
- `FINTEST_ENABLE_REMOTE_MCP=true` только на отдельном QA; live OAuth SDK проверен, actual AI client требует пользовательского подключения. Legacy `db:migrate` отключён; только явный guarded QA bootstrap, не использовать production DATABASE_URL. Не хранить секреты в Git.

## Запуск и проверки
Требования: Node 22+, pnpm 10.34.3.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm lab:workspace
pnpm --silent qa:agent list
pnpm --silent qa:agent run regression
pnpm test:mcp
pnpm test:persistence
pnpm test:remote
pnpm exec playwright install chromium
pnpm --silent qa:agent run browser
```

`pnpm check` выполняет лимит 1500 строк, typecheck, formatting, lint. `pnpm qa:mcp` — локальное подключение совместимого AI-клиента. Отчёты автоматизации публикуются в CI, импортированные отчёты помечаются как предоставленные evidence. Автономная оркестрация моделей и облачный runner ещё не реализованы.

## Проверенный статус
Log lab (новая ветка): отдельная синтетическая лаборатория Elasticsearch/Kibana 9.6.0 Basic, HTTP 503 при выполненном платеже, retry/replay и поиск по Request ID; [инструкция](docs/logs-lab.md). Реальные HTTP/audit/consumer projection и локальные guard tests пройдены. Запуск Elastic в облачном контейнере блокируется отсутствующим /proc/self/coredump_filter; GitHub Actions #22 запустил реальный Basic Elasticsearch/Kibana и выполнил все 12 основных assertions, включая Data View; выявлена ошибка обработки пустого DELETE при cleanup, исправлена и повторно проверяется.
Облачный MCP (ветка remote-agent-readiness, 4e2b4a9) включён после 2FA: Vercel Ready, PostgreSQL QA 200, metadata 200, anonymous 401; реальный SDK DCR/PKCE/consent/scopes, запись связанного дефекта, trace, отзыв и logout прошли. Синтетический learner заблокирован, токены/сессии отозваны. Пользовательское подключение конкретного AI-клиента отдельно.
Kafka lab: настоящий Apache Kafka 4.4.0 на loopback с одноразовым FinTest HTTP/PGlite; SHA512 дистрибутива подтверждён, 11 реальных проверок брокера, 2 guard и 1 MCP integration прошли. Отдельные topics outbox/retry/dead, дубль, retry/redrive, offsets, trace и неизменность баланса; CLI/локальный MCP и импорт результатов. Инструкции: [Kafka lab](docs/kafka-lab.md). Cloud DB и банковский outbox не заменяются.
Ветка remote agent readiness: remote MCP теперь поддерживает безопасный practice lifecycle, трассировку и проверки согласованности через существующие сервисы; 11 локальных OAuth/guard/remote тестов, включая настоящий SDK discovery + DCR + PKCE + consent и полный remote workflow, прошли. Точный HTTPS или фиксированный loopback callback, RFC 9207 issuer metadata. Новых зависимостей/миграций нет. Статус облачного включения проверяется отдельно.
Ветка vercel types: диагностика сборки OAuth/Express воспроизведена локально при preserveSymlinks; точечный pnpm public hoist типов и отдельная строгая проверка API/server с preserveSymlinks. Новых зависимостей нет; отдельная проверка API/server и обычный typecheck прошли, повторно 76 локальных тестов и build успешны. Cloud rollout и отсутствие cloud diagnostics проверяются отдельно.
Ветка agent workflow: проверки согласованности и локальный MCP-процесс по practice backlog. 76 локальных проверок прошли (49 API/SQL, 9 Playwright, 8 remote/migration, 4 MCP, 1 persistence, 4 standards, 1 runtime); сборка успешна, максимум 913 строк в исходнике; миграций нет. Cloud rollout отдельно.
Ветка trace evidence: реализована сквозная трассировка и исправлено несоответствие text/UUID в SQL-примере Event correlation; подтверждено на PGlite 42883 до исправления. 73 локальные проверки прошли (48 API/SQL, 8 Playwright, 8 remote/migration, 3 MCP, 1 persistence, 4 standards, 1 runtime). Сборка успешна, миграций нет. CI #15 passed, на QA stable deployed 36fab8d, /api/db-health 200, anonymous trace 401. Remote MCP остаётся выключенным; Vercel function compiler сообщил TypeScript diagnostics в OAuth-модуле несмотря на Ready и пройденный локальный typecheck. Не считать облачный MCP проверенным.
Ветка workspace controls: 68 локальных проверок (45 API/SQL, 7 Playwright, 8 remote/migration, 2 MCP, 1 persistence, 4 standards/i18n/UI controls, 1 runtime), сборка успешна. Вход не содержит переключателя языка; все кнопки и ссылки активных маршрутов проверяются статически, реальные действия шапки подтверждены Playwright. CI #14 прошёл; cloud rollout отдельно.
Ветка i18n: локализация RU/EN, переключение и сохранение выбора. 66 локальных проверок прошли (45 API/SQL, 6 Playwright, 8 remote/migration, 2 MCP, 1 persistence, 3 standards/i18n, 1 runtime), сборка успешна. Миграции не требуются. Cloud rollout f17b448 и CI #13 подтверждены, переключение и сохранение языка проверены на сайте.
Ветка SQL Lab: read-only snapshot и браузерный SQL движок, без новой миграции. 64 локальные проверки прошли (45 API/SQL, 5 Playwright, 8 remote/migration, 2 MCP, 1 persistence, 2 standards, 1 runtime), сборка успешна; SQL Lab deployed 13ade33, CI #12, live API и браузерные WASM-ресурсы подтверждены.
Ветка practice lab: реализованы каталог, изолированные учебные дефекты и привязка evidence. Миграция 0009 добавляет 2 таблицы без изменения банковских данных. 61 локальная проверка прошла (43 API/SQL, 4 Playwright, 8 remote/migration, 2 MCP, 1 persistence, 2 standards, 1 runtime); сборка успешна. Cloud rollout ac712a0: 9 миграций, 34 таблицы, существующие данные и ADMIN сохранены; live smoke и CI #11 прошли.
Новая ветка async events: 56 локальных проверок зелёные (39 API/SQL, 3 Playwright, 8 remote/migration/OAuth, 2 MCP, 1 persistence, 2 standards, 1 emitted runtime); сборка зелёная. Миграция 0008 добавляет 2 таблицы, не изменяет прежние checksum. Live rollout проверяется отдельно.
Новая командная ветка: 52 локальных теста (35 API/SQL, 3 Playwright, 8 remote/migration/OAuth, 2 MCP, 1 persistence, 2 standards, 1 emitted runtime); сборка зелёная. Миграция 0007 проверена на копии схемы 0001–0006 с сохранением данных, неверные identity/checksum блокируются; Cloud rollout 083e340 подтверждён: 7 миграций, 30 таблиц, прежние записи сохранены, live invite/роль/mentor assignment/comment/unassign/block; четыре smoke-аккаунта заблокированы и temporary ADMIN отозван. Первый owner invite требует подтверждения.

На исходном коммите этапа 4 `7696a07` реально пройдены локально 36 тестов: 26 API/SQL, 2 Playwright, 2 MCP, 1 persistence, 5 remote OAuth. Сборка локально и Vercel Preview этапа 4 успешны; GitHub Actions при последней проверке ещё queued. Это не подтверждение live QA. На ветке облачной настройки успешно выполнены 7 локальных тестов remote/guard (включая 2 новых), 2 теста стандарта и сборка. Cloud SQL bootstrap верифицирован отдельно. Новую функциональность проверять повторно на соответствующем коммите; не переносить результаты на непроверенную ветку.

## Правила обновления
[AGENTS.md](AGENTS.md) обязательно для каждого изменения; новая ветка, без main, платных услуг, дублей и исходников >1500 строк. Этот файл — единый актуальный обзор: при новой фиче добавить/обновить строку модуля, структуру, поведение и проверенный статус. [TECHNICAL_ROADMAP.md](TECHNICAL_ROADMAP.md) содержит только приоритеты и этапы, не дублируя систему.

Подробности: [рабочий процесс агента](docs/qa-agent-workflow.md) · [локальный MCP](docs/qa-mcp.md) · [облачный QA](docs/cloud-qa.md) · [API](public/openapi.json).
