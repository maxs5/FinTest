# Сквозная трассировка HTTP → Kafka → Elasticsearch → Kibana

Один настоящий локальный учебный прогон: FinTest HTTP и PostgreSQL-compatible PGlite создают банковские операции и outbox, настоящий Apache Kafka доставляет сообщения (дубликат, retry, DLQ, redrive), Elasticsearch индексирует наблюдаемые HTTP/audit/consumer/Kafka-метаданные **из этого же прогона**, Kibana создаёт Data View. Нет фонового облачного брокера, платных API, реальных денег, общей БД или реконструкции записей. Отдельные лаборатории Kafka и Kibana также остаются доступными.

## Запуск
Используйте [Kafka lab](kafka-lab.md) и [log lab](logs-lab.md) для установки Apache Kafka 4.4.0, Java 21, Elasticsearch/Kibana 9.6.0 (Basic). Рекомендуется Linux/WSL с достаточной RAM и диском; не меняйте настройки существующей инсталляции.
```sh
KAFKA_HOME=/path/to/kafka_2.13-4.4.0 ELASTIC_HOME=/path/to/elasticsearch-9.6.0 KIBANA_HOME=/path/to/kibana-9.6.0 bash scripts/kafka/run-local.sh --correlate
```
Скрипт создаёт выделенные loopback-процессы и временные данные, проверяет порт, версии и Basic, запускает CLI и локальный MCP, затем очищает только собственные ресурсы. Для ручного исследования оставьте именно этот стек открытым:
```sh
KAFKA_HOME=/path/to/kafka_2.13-4.4.0 ELASTIC_HOME=/path/to/elasticsearch-9.6.0 KIBANA_HOME=/path/to/kibana-9.6.0 bash scripts/kafka/run-local.sh --correlate-keep-open
```
Режим keep-open выводит совместимый с QA Workspace JSON и сохраняет созданные topic/index/Data View до завершения локального стека. Ctrl+C останавливает собственные процессы. Для Windows с отдельно запущенными loopback-сервисами (см. инструкции выше) выполните `pnpm --silent qa:agent run correlation --keep > qa-correlation-report.json`. Для стандартного JSON агента: `pnpm --silent qa:agent run correlation > qa-correlation-report.json`; этот прогон очищает созданные ресурсы и сохраняет evidence, а не оставляет работающий индекс. Без брокера или Elasticsearch/Kibana нет успешного результата.
Безопасные переменные: только точный loopback FINTEST_KAFKA_BROKER, FINTEST_ELASTIC_URL, FINTEST_KIBANA_URL; облачная БД запрещена. Порты по умолчанию 19092, 19200, 15601.

## Упражнение
1. В отчёте общего прогона найдите `sourceRequestId`, `workerRequestId`, Kafka topic/partition/offset и точное имя Data View.
2. В Kafka CLI найдите сообщения в topic из отчёта, выведите headers, key и offset. Сравните sourceRequestId; убедитесь, что повтор, retry и dead-letter действительно наблюдались, а не были придуманы по HTTP-коду.
3. В работающем локальном Kibana Discover (http://127.0.0.1:15601/app/discover) выберите созданный Data View. Расширьте окно времени при необходимости. KQL: `sourceRequestId : "<sourceRequestId>"`. Проверьте HTTP, audit, consumer и Kafka. Переключите `requestId : "<workerRequestId>"`: эта запись должна коррелировать HTTP обработчика, запись попытки и реально потреблённое сообщение.
4. В Automation & agents → HTTP → Kafka → Kibana загрузите JSON агента для просмотра фактов. Сопоставьте partition/offset из отчёта с результатом запроса. Импортируйте в Test runs; это предоставленный отчёт, не независимая аттестация. Локальный MCP `qa_run_automated(suite=correlation)` может выполнить и импортировать такой же реальный прогон при работающих сервисах. Удалённый MCP может импортировать, но не запускать брокер/Elastic.
5. Не ищите Request ID из локального fixture в облачном FinTest: это разные данные. Инструмент не выдаёт ответы скрытых багов.

В индекс попадают только allowlisted метаданные. Событие producer не получает выдуманный worker Request ID; сохраняются фактически наблюдаемый source, topic, partition, offset, attempt и время наблюдения. Индексирование после завершения сценария — учебный batch, не production-пайплайн потокового сбора логов. CI отдельной ветки публикует `qa-correlation-report`.
