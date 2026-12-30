# FinTest — QA Banking Lab

Бесплатный учебный тренажёр цифрового банка и QA-команды: UI, REST/API, PostgreSQL, аудит, ручные тесты, автотесты и MCP. Все банковские данные синтетические.

- **[PROJECT.md](PROJECT.md)** — единственный актуальный обзор приложения: архитектура, модули, функции, логика, запуск и проверенный статус.
- **[AGENTS.md](AGENTS.md)** — обязательные правила разработки.
- **[TECHNICAL_ROADMAP.md](TECHNICAL_ROADMAP.md)** — следующие этапы.
- [Облачный QA](docs/cloud-qa.md) · [Локальный MCP](docs/qa-mcp.md) · [Контракт API](public/openapi.json).

Быстрый локальный запуск (Node 22+, pnpm 10.34.3):
```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm lab:workspace
```
Открой http://127.0.0.1:4173. Для одноразового стенда используй `pnpm lab:local`. Не вводи реальные учётные данные и не подключай старую production БД.

Разработка только в новой ветке; main запрещено менять. Только бесплатные сервисы/APIs.
