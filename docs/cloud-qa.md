# FinTest: закрытая облачная QA-среда и Remote MCP

**Решение:** учебный стенд для владельца и нескольких коллег/учеников. Каждый learner имеет собственные искусственные банковские данные, требования, кейсы, прогоны и дефекты. Нет открытой регистрации, общий доступ наставника к чужим записям не включён. Никаких реальных денег или реального email/пароля. Нет общей доски; роль наставника на этапе team реализуется через явные назначения и read/comment права, владелец управляет доступом. Не подключать платные сервисы.

## Разделение сред
- LOCAL: `pnpm lab:workspace` для учёбы, `pnpm lab:local` для одноразовой практики.
- AUTOTEST: свежая PGlite БД и отдельный браузерный порт, никогда не workspace/Neon.
- QA: отдельный Vercel-проект и отдельная пустая Neon БД. Не использовать ветку Neon с копией production-данных и не переносить существующий FinTest.
- STAGE/PROD: не настроены этим этапом. Production URL/БД не изменять.

## Порядок установки

**Текущее состояние:** отдельный проект [fin-test-qa](https://vercel.com/test11-ce81/fin-test-qa) уже создан в test11, Постоянный QA-домен успешно развёрнут на `feat/fin-test-team-admin-mentor`, commit 083e340; подтверждены health/db API, два изолированных learner, перевод, replay, ledger и logout. Новые cumulative ветки подключать только к QA-проекту после проверок; исходный fin-test не менять. Не создавать второй Vercel-проект. Neon Free `fintest-qa-db` (отдельный проект `fancy-brook-97721193`) создана и подключена с префиксом `FINTEST_QA` только к Production новой QA среды; SQL-проверка перед bootstrap показала `neondb`, 0 public tables. Bootstrap был выполнен через SQL Editor в одной транзакции, затем read-only проверка: 27 таблиц, 6 миграций, все SHA-256 совпадают, идентификатор QA соответствует настройкам, 0 пользователей на момент проверки. Старые базы не подключать.
1. Проверить именно отдельный QA проект Neon/пустую БД. Vercel Marketplace создаёт `neondb` по умолчанию; имя проверяется фактическим запросом. Не использовать или копировать существующий DATABASE_URL.
2. Проверить уже созданный отдельный проект fin-test-qa, связь с этим GitHub репозиторием и согласованной QA веткой. Не создавать дубль и не менять production branch старого проекта.
3. В настройках **только нового проекта** задать значения из .env.example. Native Neon: установить проверенный `FINTEST_QA_EXPECTED_NEON_PROJECT_ID`; проверка требует совпадения с `FINTEST_QA_NEON_PROJECT_ID` и сверяет URL с `FINTEST_QA_PGHOST`/`FINTEST_QA_PGDATABASE`. Manual mode требует независимых `FINTEST_QA_DB_HOST`/`FINTEST_QA_DB_NAME`. `FINTEST_QA_INSTANCE_ID` — новый UUID, `FINTEST_QA_ORIGIN` — точный HTTPS origin стабильного QA домена (без завершающей /). `FINTEST_ENABLE_REMOTE_MCP=false` до окончания проверок.
4. Из защищённого окружения администратора с QA env: `pnpm db:qa:bootstrap --confirm-empty-qa`. Этот код отказывается работать с не QA env, совпадающим старым DATABASE_URL, другим host/db, непустой неинициализированной БД, чужим instance ID или несовпадающим checksum. Все миграции применяются под advisory lock в транзакции. Если секреты недоступны локально, можно получить SQL командой `pnpm --silent db:qa:bootstrap-sql --confirm-empty-qa neondb <instance-id>` и выполнить весь DO-блок в SQL Editor **точно этого нового ресурса** после проверки отсутствия таблиц. Блок отказывается работать с другой или непустой БД и применяет исходные миграции с SHA-256. Он одноразовый, не выполнять повторно.
5. Выполнить `pnpm qa:invite learner@example.test`. Это выдаёт одноразовый 48-часовой код, привязанный к этому вымышленному email. Передать код лично ученику; код не в Git, не в чат с агентом. Веб-форма принимает его при регистрации. Не включать публичную регистрацию. Вход имеет ограничение попыток.
6. В `FINTEST_OAUTH_REDIRECT_URIS` указать **точные разрешённые HTTPS callback URL (для локального CLI также фиксированный HTTP loopback callback с явным портом)** выбранных AI-клиентов (через их официальную настройку). Не разрешать wildcard и неизвестные callback. Для совместимых клиентов используется public DCR + PKCE S256, без client secret; внешняя совместимость проверяется после деплоя.
7. После успешных CI и проверок identity, health и приглашений включить `FINTEST_ENABLE_REMOTE_MCP=true` только на новом QA проекте. Убедиться, что /api/db-health показывает qa, а /mcp без токена даёт 401 с OAuth resource metadata. На странице Automation & agents появится URL, только если manifest найден и совпадает с origin.
8. Подключить конкретный AI-клиент по `https://<qa-domain>/mcp` и пройти авторизацию/явное согласие. Проверить tools/list и реальные чтение/запись на отдельном synthetic learner, проверить чужой ID, read-only scope, revocation. Не объявлять внешнее подключение успешным до этой проверки.

Сброс учебного банка (новая ветка): подтверждение в Overview или POST /api/reset. Пользователи/сессии и QA документация не удаляются. Сохраняется журнал аудита с BANK_RESET, меняются банковские ID, все изменения атомарны; не выполнять reset в рабочем workspace чужого ученика.

Для новой миграции 0007 автоматически сгенерировать строго guarded SQL: `pnpm --silent db:qa:upgrade-sql --confirm-existing-qa neondb <instance-id> 6`. Проверяет identity и все шесть записей checksum, отказывает при неполной или чужой истории. После успешной миграции проверить 30 таблиц и 7 checksum. Owner создаётся только доверенной командой `pnpm qa:invite owner@fintest.test --bootstrap-owner` либо эквивалентным защищённым SQL на подтверждённой QA базе. ADMIN приглашает только LEARNER и MENTOR, не читает чужой QA/банк; наставник получает просмотр и комментарии только назначенному ученику. Не выдавать владельца второй раз, пароль пользователь выбирает сам.

Новая миграция 0008: `pnpm --silent db:qa:upgrade-sql --confirm-existing-qa neondb <instance-id> 7`; запустить только после проверки identity и семи SHA-256. После — 32 таблицы, 8 миграций. Добавляется outbox и попытки обработки; операций со старыми данными нет. Async events lab — ручная очередь PostgreSQL, а не реальный Kafka/Kibana.

Защита: OAuth SDK authorization code + PKCE, approval screen с точным redirect и scopes, одноразовый CSRF/consent/code, hashed tokens, access 1h, refresh 7d с ротацией и отзывом grant при повторе старого refresh, resource binding, exact Origin/host, active learner check. Scope qa:read обязателен; qa:write только при consent. Ученик может отозвать все свои remote токены в Automation & agents. OAuth клиент ограничен разрешёнными callback; зарегистрированный клиент имеет срок 30 дней. Это закрытая учебная среда, не готовый публичный identity-provider; для большого числа пользователей потребуется отдельный аудит, внешние rate limits/retention и выбранная identity платформа.

Remote MCP не исполняет произвольные команды, SQL, сетевые запросы или тяжёлые браузерные тесты в Vercel. Агент читает контракт, workspace, trace, practice и запускает ограниченные read-only consistency checks; при qa:write создаёт scoped QA items, выполняет изолированные candidate requests и импортирует предоставленный JSON отчёт. `qa_run_automated` доступен в локальном stdio: настоящий disposable runner. Безопасный отдельный cloud runner/queue с ограничениями — следующий этап; remote отчёты не выдаются за подтверждённые CI результаты.

## Что проверяется
```bash
pnpm build
pnpm --silent qa:agent run regression
pnpm test:persistence
pnpm test:mcp
pnpm test:remote
pnpm --silent qa:agent run browser
```
Gateway сводит банковские/OAuth/MCP маршруты в одну Vercel function, сохраняя публичные API пути; health endpoints остаются отдельными. Это снижает число serverless functions. Причина предыдущей ошибки Vercel без логов неизвестна. Автоматически не деплоить production.

Справка: [MCP authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [OpenAI MCP authentication](https://developers.openai.com/plugins/build/auth). Проверена локальная реализация HTTP OAuth и MCP SDK-клиент; публичный HTTPS endpoint, Vercel rewrites/runtime, Neon и подключение конкретного ChatGPT/Claude клиента пока не подтверждены.

Миграция 0009 добавляет две таблицы для Practice backlog и отдельного sandbox. При переходе с 0008: guarded SQL с префиксом 8. Сверить идентификатор отдельной QA DB, 8 checksum и число записей до и после. После применения ожидается 34 таблицы и 9 миграций; старые записи неизменны.
