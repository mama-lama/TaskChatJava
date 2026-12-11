# TaskChatJava

Учебный проект веб-чата: регистрация/авторизация, личные, групповые чаты и публичные комнаты.

## Требования

- JDK 21 (`JAVA_HOME` должен указывать на 21, иначе `java -jar` не запустится)
- Docker Desktop

## Запуск

```bash
docker compose up -d
./gradlew bootRun
```

Приложение: http://localhost:8080
Проверка: `GET /api/health` → `{"status":"Good"}`

База: PostgreSQL 18 на `localhost:5433`, БД `task_chat`, пользователь `chat_app`.
Схема создаётся автоматически при старте из `src/main/resources/schema.sql`.

## Сброс базы

```bash
docker compose down -v
docker compose up -d
./gradlew bootRun
```

## Тесты

```bash
./gradlew test
```

Интеграционные тесты поднимают PostgreSQL 18 через Testcontainers, поэтому нужен запущенный Docker.
Внешняя база из `docker-compose` для тестов не используется.

## Структура

- `model` — домен: пользователи, три вида чатов, участники, сообщения
- `repository` — интерфейсы и JDBC-реализации (`JdbcClient`), проекции для списков
- `service` — бизнес-логика и проверка прав
- `controller` — REST (появится на следующем этапе)

## Переменные окружения

| Переменная | По умолчанию |
|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5433/task_chat` |
| `DB_USER` | `chat_app` |
| `DB_PASSWORD` | `chat_dev_123` |
