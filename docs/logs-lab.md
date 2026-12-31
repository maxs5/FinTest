# FinTest — практика логов в Elasticsearch и Kibana

Это отдельный **локальный** стенд на бесплатной бессрочной лицензии Elastic Basic. Не использовать Elastic Cloud, trial, платный API или рабочую базу FinTest. Все операции выполняются настоящими API FinTest в одноразовой PGlite; индекс содержит ограниченный набор синтетических HTTP/audit/consumer метаданных, не реальные данные и не произвольные файлы.

## 1. Установка

Понадобятся Node.js 22+, pnpm, около 6–8 ГБ свободной RAM и 7–10 ГБ диска для локального стека. Рекомендуется отдельный компьютер/WSL, не запускать на слабом ноутбуке одновременно с тяжёлыми программами.

- [Elasticsearch 9.6.0](https://www.elastic.co/downloads/elasticsearch)
- [Kibana 9.6.0](https://www.elastic.co/downloads/kibana)
- Скачайте архивы **одинаковой версии** и сверьте SHA512 из официальных источников. Лицензия [Basic](https://www.elastic.co/docs/deploy-manage/license/manage-your-license-in-self-managed-cluster) бесплатна и не истекает.
- В checkout ветки: `pnpm install --frozen-lockfile --ignore-scripts`.

### Linux/macOS (или WSL для разработки)

```sh
ELASTIC_HOME=/path/to/elasticsearch-9.6.0 KIBANA_HOME=/path/to/kibana-9.6.0 bash scripts/observability/run-local.sh --keep-open
```

Создаётся отдельный временный кластер `fintest-qa-logs`, Elasticsearch на `127.0.0.1:19200`, Kibana на `127.0.0.1:15601`; порт transport 19300. Порты должны быть свободны. Скрипт создаёт синтетические операции, индекс и Data View, выводит JSON и оставляет сервисы доступными до Ctrl+C. Затем останавливает только созданные процессы и удаляет временные данные.

Без `--keep-open` выполняется полный агентный прогон и MCP integration, данные очищаются автоматически.

### Windows (без WSL)

Распакуйте ZIP-версии Elasticsearch и Kibana в отдельные каталоги. Укажите в **отдельном** конфиге Elasticsearch:

```yaml
cluster.name: fintest-qa-logs
node.name: fintest-local
network.host: 127.0.0.1
http.port: 19200
transport.port: 19300
discovery.type: single-node
path.data: C:/fintest-logs-sandbox/es-data
path.logs: C:/fintest-logs-sandbox/es-logs
node.store.allow_mmap: false
xpack.security.enabled: false
xpack.license.self_generated.type: basic
xpack.ml.enabled: false
```

Kibana:

```yaml
server.host: "127.0.0.1"
server.port: 15601
elasticsearch.hosts: ["http://127.0.0.1:19200"]
path.data: "C:/fintest-logs-sandbox/kibana-data"
telemetry.enabled: false
status.allowAnonymous: true
xpack.fleet.isAirGapped: true
```

Запустите `bin\elasticsearch.bat`, затем `bin\kibana.bat` из соответствующих каталогов. В терминале FinTest:

```powershell
$env:FINTEST_ELASTIC_URL = 'http://127.0.0.1:19200'
$env:FINTEST_KIBANA_URL = 'http://127.0.0.1:15601'
pnpm --silent lab:logs --keep-index
```

**Важно:** отключённая security допустима исключительно для этого одноразового loopback-стенда с синтетическими данными. Не открывать порты наружу, не использовать на рабочем сервере. Полный статус Kibana разрешён анонимно только в этом loopback-стенде: в 9.6 иначе скрывается версия и статус компонентов. Для постоянного кластера нужна отдельная защищённая конфигурация; не меняйте настройки уже существующего Elasticsearch.

## 2. Практика в Kibana

1. Откройте [Discover](http://127.0.0.1:15601/app/discover), выберите classic/KQL и Data View `FinTest logs <runId>` из JSON-отчёта. Если пусто, расширьте интервал времени (например Last 1 hour).
2. Найдите ошибку: `component : "http" and httpStatus >= 500`.
3. Откройте запись HTTP 503. Скопируйте `requestId`. Ошибка ответа **не доказывает**, что транзакция откатилась.
4. Найдите точный запрос: `requestId : "<requestId>"`. Проверьте запись аудита PAYMENT_COMPLETED, признак responseLost и исходный HTTP 503. Это данные реальной синтетической операции.
5. Расширьте поиск: `sourceRequestId : "<sourceRequestId>"`. Найдите HTTP 200 replay и consumer RETRY → PROCESSED с разными request IDs.
6. Сравните с unrelatedRequestId из отчёта: второй перевод не должен попасть в выборку. Определите, какие поля отвечают за связь запросов, состояние и причину.
7. Составьте ТК: lost response → replay → баланс → audit → событие. В отчёт включите наблюдаемые идентификаторы и статусы. Не выдавайте управляемый инцидент за случайный production-баг.

| Поле | Что означает |
|---|---|
| @timestamp | наблюдаемый timestamp HTTP или сохранённая дата аудита |
| requestId | конкретный запрос |
| sourceRequestId | исходный запрос, связывает worker/replay только по проверенной связи |
| component | http, audit, consumer |
| httpStatus | фактический HTTP-код, отсутствует у audit и consumer |
| resultStatus | фактический статус обработчика |
| responseLost | подтверждённое аудиторское поле |
| level | учебная нормализация INFO/WARN/ERROR, не исходная системная severity |

## 3. Автотесты и агенты

- `pnpm --silent qa:agent run logs` запускает 12 проверок: реальный Basic stack, 503 + committed payment, HTTP/worker correlation, bulk, idempotent indexing, точный запрос, фильтр 5xx, отсутствие credentials, Data View.
- Локальный MCP `qa_run_automated(suite=logs)` запускает настоящий suite и импортирует результаты в свой QA workspace. Удалённый MCP может импортировать отчёт, но не запускать локальные Elastic сервисы.
- Если сервис недоступен, запуск не выдаёт фиктивные Passed. Код завершения ненулевой, отчёт показывает причину.
- По умолчанию удаляются только индекс/data view, созданные текущим запуском. В режиме `--keep-index` они остаются для изучения; удаляйте через Kibana/Elasticsearch только точный созданный объект, не общий wildcard.
- Этот сценарий индексирует реальный HTTP/audit/consumer evidence из одноразового банка; не подключает Kafka к Elasticsearch постоянно и не подменяет production logging pipeline. Kafka работает в отдельной [лаборатории](kafka-lab.md).

Ссылки: [Discover](https://www.elastic.co/docs/explore-analyze/discover), [KQL](https://www.elastic.co/docs/explore-analyze/query-filter/languages/kql), [Data View API](https://www.elastic.co/docs/api/kibana/operation/operation-createdataviewdefaultw), [self-managed license](https://www.elastic.co/docs/deploy-manage/license/manage-your-license-in-self-managed-cluster).
