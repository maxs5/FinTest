# FinTest: стратегия агентного QA

## Цель
Ручной тестировщик, автотесты и AI-агенты работают с одним контрактом и одним тестовым стендом. Не подменяем реальные проверки ответами модели. Никаких платных API для обязательной регрессии.

## Роли (провайдер-независимые)
| Роль | Вход | Результат |
|---|---|---|
| QA Analyst | ТЗ, OpenAPI, diff | Риски, вопросы, тестовые условия |
| Test Designer | Условия, требования | Позитивные/негативные кейсы, границы, BOLA, идемпотентность |
| Automation Engineer | Согласованные кейсы | Исполняемые проверки API, SQL, UI; PR |
| Test Executor | Код, каталог suite | Реальный прогон на одноразовой БД; JSON и CI artifacts |
| Defect Triage | Ошибки, запрос ID, лог, ledger | Баг-репорт с фактами, воспроизведение, retest |
| Reviewer | Diff, отчёт, контракт | Сверка покрытия, ложных проходов, безопасность; человек принимает merge |

Агенты могут быть ChatGPT/Codex, Claude Code, Gemini CLI или другой инструмент с доступом к checkout. В этом этапе реализован каталог и исполнитель, а не подключение внешней модели или автономный оркестратор.

## Реальные команды агента

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm --silent qa:agent list
pnpm --silent qa:agent run regression
pnpm build
pnpm exec playwright install chromium
pnpm --silent qa:agent run browser
pnpm lab:local
```

JSON: runId, suite, environment, timestamps, status, exitCode, checks (имя/статус/время/ошибка), summary. Нет произвольных команд, SQL, target URL или секретов. Каждый регрессионный и браузерный прогон создаёт PGlite в памяти; уничтожение стенда — teardown. Не разрешать агентам изменять production, отключать тесты, мержить или деплоить без человека. Результаты не считать Passed до фактического выполнения.

## Требования и трассировка
- AUTH/ACC/TR: сессия, принадлежность ресурсов, точный баланс, идемпотентность, rollback.
- CARD-01: виртуальная карта принадлежит владельцу, лимит положительный; максимум пять, никакого PAN/CVV. CARD-02: freeze блокирует покупки, unfreeze восстанавливает.
- PAY-01: оплата 201, списание, debit ledger и audit request ID. PAY-02: replay 200 без повторного списания, иной payload 409, чужая карта 404, невалидная сумма 400.
- PAY-03: UTC-дневной лимит, границы, атомарный rollback при недостатке средств.
- FX-01: EUR→USD, комиссия round(amount*0.01,2), credit round((amount-fee)*1.10,2), обе проводки. FX-02: повтор/конфликт/rollback, изоляция.
- TRACE-01–03: источник/consumer correlation, scoped реальные операции/ledger/notification, sandbox generation/key, связанные QA evidence и исторический audit после reset. Статус DECLARED_ONLY означает собственный заявленный результат без системного подтверждения; NOT_FOUND не доказывает HTTP failure. Скачать JSON в Request trace или вызвать локальный qa_read_trace.
- SQL-01–02: scoped read-only snapshot, две проводки перевода, изоляция пользователей, запрет серверного произвольного SQL, явное усечение. UI-05 выполняет PostgreSQL в браузере: SELECT и JOIN, запрет DML, обновление снимка после операции.
- PRACTICE-01–04: реальный backlog и сохранение прогресса; синтетические release candidates выполняются только в отдельных таблицах; приёмка требует собственный ручной результат и, для инцидента, реальный request ID с связанным багом. Не считать SUBMITTED автоматической оценкой.
- EVENT-01–04: атомарный outbox, задержка consumer, retry, dead-letter, redrive, обработка без дублей, correlation ID source + consumer, SQL и логи с изоляцией. Ручной consumer PostgreSQL, эмуляция отказа явно помечена; не настоящий Kafka.
- TEAM-01–03, MENTOR-01–02: приватные приглашения, роль от сервера, права владельца, scope назначения, запрет изменения чужого QA, комментарии, отзыв доступа и сессий. Только disposable fixtures.
- RESET-01–04: POST /api/reset с явным подтверждением и ключом, только личный синтетический банк. Новые идентификаторы, 100000/0 EUR, одна стартовая проводка, прежняя QA-документация и audit сохранены; повтор не очищает новые операции, ошибка откатывает всё, неверный получатель не затрагивает чужие данные. Выполнять на одноразовом fixture.
- FAULT-01: только локальный пользовательский one-shot инцидент: 503 после успешного коммита платежа. Изучить audit по X-Request-ID и повторить с тем же ключом. FAULT-02: размещённый обработчик запрещает инъекцию.
- Источник истины: публичный OpenAPI + код и миграции. Не допускается использовать реальные деньги и реальные email/пароли.

## Пример задания агенту
«Прочитай изменения и docs/qa-agent-workflow.md, найди риски; сопоставь их с контрактом public/openapi.json. Выполни pnpm --silent qa:agent run regression. Для каждого нового риска предложи проверку и критерий, напиши тест в отдельной ветке, запусти повторно. В отчёте укажи ожидаемое/фактическое, команду, статус, ссылку или request ID, где доступно. Не выдумывай evidence. При проблеме исследуй первопричину, не ослабляй assertions. Оставь merge/deploy человеку».

## CI/CD
GitHub Actions запускает quality build, исполняемый регресс и браузерную проверку; публикует qa-regression-report и browser-test-results (JSON + trace на ошибках). Обе команды дают ненулевой exit code при ошибке или пропущенном тесте.

## Последующие этапы
1. Расширить покрытие Playwright (первый E2E UI-01 включён), contract и CI отчёты; стабильные fixture, seed и teardown.
2. Отдельные QA/STAGE среды и DB, защита prod, раздельные профили ошибок.
3. Реальный QA Workspace (требования → кейсы → прогоны → баги → релиз), импорт JSON-отчётов.
4. MCP/REST tools для безопасного доступа внешних агентов, типизированные capabilities и scope; ручное утверждение изменений.
5. Агентный цикл анализа диффа, генерации тестов, исполнения и triage; внешние модели только по выбору владельца, без ложных «AI работает».

## Stage 3 update
The SQL workspace and local MCP stdio are implemented. Use `pnpm lab:workspace` to retain learner items, and `pnpm qa:mcp` from a compatible MCP client. Tool discovery, actual scoped API writes, regression and import are integration-tested; see [qa-mcp.md](qa-mcp.md). Remote OAuth/MCP code is implemented locally but live remote client connection and external LLM orchestration remain unverified.

### Проверки текущих данных
В Automation & agents кнопка запускает GET /api/qa-checks, пять SQL assertions в read-only транзакции: баланс/ledger, перевод, платёж, FX, outbox. Проверяются максимум 100 последних операций каждой категории (усечение раскрыто); пустые категории SKIPPED, нарушения с ID собственной операции. JSON можно скачать, это не полный regression и не автоматическая оценка ученика. Локальные агенты получают тот же отчёт через qa_run_consistency и могут выполнять учебные задачи через qa_list_practice, qa_start_ticket, qa_candidate_request, qa_read_trace, qa_submit_ticket.

### Security QA Lab
`pnpm --silent qa:agent run security`: восемь проверок с disposable PGlite, ожидаемыми/фактическими статусами, Request ID и сверкой неизменности состояния. Не запускается на облачном адресе. [Практика](security-lab.md).
