# TaskChatJava

Учебный проект веб-чата: регистрация/авторизация, личные, групповые чаты и публичные комнаты.

Онлайн-версия: https://chat.dichekrad.online

## Требования

- JDK 21 (`JAVA_HOME` должен указывать на 21, иначе `java -jar` не запустится)
- Docker Desktop
- Node.js + npm — только если собираете фронтенд из `frontend/` (для Java-only сборки есть `-PskipFrontend`)

## Запуск

### Всё вместе через Docker (фронтенд уже внутри jar)

```bash
docker compose up -d --build
```

Приложение: http://localhost:8080
Проверка: `GET /api/health` → `{"status":"Good"}`

`docker-compose.yaml` содержит сервисы `db` (PostgreSQL 18) и `app` (multi-stage `Dockerfile`: node → gradle → JRE 21). Если нужна только база для локальной разработки:

```bash
docker compose up -d db
./gradlew bootRun
```

### Фронтенд и SPA

Если в проекте есть каталог `frontend/` с `package.json`, Gradle-задача `buildFrontend` выполняет `npm ci && npm run build` в `frontend/`, задача `copyFrontend` собирает результат Vite (`frontend/dist`) в `build/frontend-static`, а `processResources` кладёт его в `static` внутри jar (поверх заглушки `src/main/resources/static/index.html`). Поэтому `./gradlew bootRun`, `./gradlew bootJar` и Docker-сборка сразу включают актуальную статику.

Быстрая Java-only сборка без фронтенда:

```bash
./gradlew bootRun -PskipFrontend
./gradlew test -PskipFrontend
```

Если `frontend/` ещё нет, отдаётся минимальная заглушка `src/main/resources/static/index.html`; после появления фронтенда она перезаписывается результатом сборки.

SPA fallback: GET-запросы на клиентские маршруты (`/login`, `/register`, `/chats`, `/chats/123`, `/rooms`, ...) отдают `index.html`. `/api/**`, `/ws/**`, `/ws-native/**` не перехватываются; неизвестный `/api/...` возвращает JSON `ProblemDetail` с 404. Для `index.html` выставляется `Cache-Control: no-cache`, для `/assets/**` — долгий кэш.

### Фронтенд (`frontend/`)

SPA на React 19 + TypeScript + Vite, без тяжёлого UI-кита: собственные компоненты и CSS-переменные, три темы оформления (светлая, тёмная, розовая «Пикми»). Роутинг через React Router (`/login`, `/register`, `/chats`, `/chats/:id`, `/rooms`), серверное состояние — TanStack Query, realtime — `@stomp/stompjs` + SockJS на `/ws`.

Страницы и возможности:

- регистрация и вход (после регистрации нужно войти ещё раз) с inline-валидацией и toast-уведомлениями;
- сайдбар: комнаты пользователя сверху, ниже личные чаты и группы, поиск по чатам, счётчики непрочитанных;
- чат: история с подгрузкой вверх (`beforeId`), группировка сообщений по дням и отправителям, локальное время, оптимистичная отправка с повтором при ошибке, отметка прочитанного, индикатор «печатает…», онлайн-статусы;
- создание личного чата (поиск пользователей), группы и комнаты; каталог комнат с поиском и пагинацией;
- окно информации о чате: переименование/описание (владелец), участники, добавление/удаление, бан/разбан, выход, удаление (для приватного чата — любым участником);
- профиль: смена `displayName`, выбор темы, выход;
- обработка обрыва WebSocket: баннер, авто-реконнект с backoff, догон пропущенных сообщений через `afterId` и polling, пока соединения нет;
- обработка истечения сессии: `401` → редирект на `/login?next=...` с уведомлением. Время жизни сессии — 8 часов (`server.servlet.session.timeout: 8h`).

Разработка (Vite-прокси на `/api` и `/ws` → `http://localhost:8080`):

```bash
docker compose up -d db
./gradlew bootRun -PskipFrontend   # бэкенд на :8080
cd frontend
npm install
npm run dev                        # фронтенд на http://localhost:5173
```

Проверка фронтенда:

```bash
cd frontend
npm test                           # Vitest + Testing Library
npx playwright install chromium    # один раз
npm run e2e                        # smoke-сценарий против запущенного приложения (http://localhost:8080)
```

`E2E_BASE_URL` можно переопределить, если приложение запущено на другом адресе. Структура: `src/lib` — API-клиент (CSRF, разбор `ProblemDetail`), форматирование, валидация, логика сообщений и кэша чатов; `src/context` — авторизация, темы, toast, WebSocket; `src/components`, `src/pages` — UI; `src/styles` — токены тем и стили.

## Аутентификация

Авторизация сессионная: после логина клиент получает cookie `JSESSIONID`, её нужно отправлять в защищённые запросы.

| Метод | Endpoint | Тело |
|---|---|---|
| POST | `/api/auth/register` | `{"username","email","displayName","password"}` |
| POST | `/api/auth/login` | `{"username","password"}` |
| POST | `/api/auth/logout` | — |
| GET | `/api/auth/me` | — |

Пароль при регистрации хешируется BCrypt. В Postman cookie сохраняется автоматически; в `curl` используйте `-c cookies.txt -b cookies.txt`.

## CSRF для браузерного SPA

Включена CSRF-защита по схеме double-submit cookie:

- Cookie: `XSRF-TOKEN` (доступна JS, `HttpOnly=false`, `Path=/`, `SameSite=Lax`).
- Заголовок запроса: `X-XSRF-TOKEN` со значением cookie.
- Нужен для всех `POST`, `PATCH`, `PUT`, `DELETE`, включая `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`.
- Для `GET`/`HEAD` заголовок не нужен.
- Cookie выставляется на любой ответ, в том числе на `GET /api/health` и `401` от `GET /api/auth/me`, поэтому фронт может получить токен до первого POST.
- `/ws/**` и `/ws-native/**` исключены из CSRF: SockJS использует POST для XHR-транспорта без кастомных заголовков.
- Используется SPA-обработчик Spring Security (`csrf.spa()`): XOR для токена в HTML-атрибутах и обычное сравнение для заголовка, защита от BREACH.

Пример для фронтенда:

```js
function readCookie(name) {
  return document.cookie
    .split('; ')
    .find((row) => row.startsWith(name + '='))
    ?.split('=')[1];
}

await fetch('/api/chats/1/messages', {
  method: 'POST',
  credentials: 'include',
  headers: {
    'Content-Type': 'application/json',
    'X-XSRF-TOKEN': decodeURIComponent(readCookie('XSRF-TOKEN') ?? ''),
  },
  body: JSON.stringify({ text: 'hello' }),
});
```

В Postman: выполните любой GET (например `/api/health` или `/api/auth/me`), возьмите значение cookie `XSRF-TOKEN` и передайте его в заголовке `X-XSRF-TOKEN` у изменяющих запросов.

## Формат ошибок

Ошибки API и Spring Security (`401`, `403`, CSRF, валидация, `404`, `409`, `500`) возвращаются в формате `ProblemDetail` (`Content-Type: application/problem+json`):

```json
{
  "type": "about:blank",
  "title": "Unauthorized",
  "status": 401,
  "detail": "Требуется авторизация",
  "instance": "/api/auth/me"
}
```

У ошибок валидации дополнительно есть поле `errors` (массив строк).

## REST API

Все эндпоинты ниже требуют cookie авторизации, кроме `/api/health` и `/api/auth/*`.

### Пользователи

| Метод | Endpoint | Описание |
|---|---|---|
| GET | `/api/users?q=&limit=20` | Поиск пользователей |
| GET | `/api/users/{id}` | Профиль пользователя |
| PATCH | `/api/users/me` | Обновить своё `displayName`, тело `{"displayName":"..."}` |

### Чаты

`GET /api/chats` возвращает приватные чаты, группы и комнаты, в которых состоит пользователь. Элемент `ChatSummary`: `id`, `type`, `title`, `description`, `ownerId` (`null` для приватного), `createdAt`, `memberCount`, `unreadCount`, `lastMessage`, `peer` (только для приватного чата, для комнат/групп `null`). Сортировка — по последней активности.

Приватный чат не имеет владельца: оба участника получают роль `MEMBER`, `ownerId=null`, `owner=false`; удалить приватный чат может любой из двух участников (чат исчезает у обоих).

| Метод | Endpoint | Описание |
|---|---|---|
| GET | `/api/chats` | Мои приватные чаты, группы и комнаты |
| POST | `/api/chats/private` | Приватный чат, тело `{"otherUserId":"..."}` |
| POST | `/api/chats/group` | Группа, тело `{"title":"Team","maxUsers":10}` |
| GET | `/api/chats/{id}` | Детали чата и участники (`ChatMemberResponse` содержит `banned`) |
| PATCH | `/api/chats/{id}` | `{"title":"...","description":"..."}` |
| DELETE | `/api/chats/{id}` | Удалить чат: приватный — любой участник; группа/комната — только владелец |
| GET | `/api/chats/{id}/members` | Участники, у каждого флаг `banned` |
| POST | `/api/chats/{id}/members` | `{"userId":"..."}` — добавить в группу/комнату (владелец) |
| DELETE | `/api/chats/{id}/members/{userId}` | Удалить из группы/комнаты (владелец) |
| POST | `/api/chats/{id}/leave` | Выйти из группы/комнаты (не владелец) |
| GET | `/api/chats/{id}/bans` | Список забаненных: `[{id, username, displayName}]` по `banned_at`; только владелец группы/комнаты; для приватного — 400 |
| POST | `/api/chats/{id}/bans` | `{"userId":"..."}` — забанить (владелец группы/комнаты) |
| DELETE | `/api/chats/{id}/bans/{userId}` | Разбанить (владелец группы/комнаты) |
| GET | `/api/chats/{id}/presence` | Массив UUID онлайн-участников чата (только для участника) |

### Комнаты

`GET /api/rooms` остаётся каталогом для поиска и вступления (флаг `member` показывает, состоит ли пользователь в комнате).

| Метод | Endpoint | Описание |
|---|---|---|
| GET | `/api/rooms?search=&page=0&size=20` | Публичный список комнат |
| POST | `/api/rooms` | Создать комнату, тело `{"title":"...","description":"..."}` |
| POST | `/api/rooms/{id}/join` | Вступить в комнату |

### Сообщения

| Метод | Endpoint | Описание |
|---|---|---|
| GET | `/api/chats/{id}/messages?beforeId=&afterId=&limit=50` | История сообщений |
| POST | `/api/chats/{id}/messages` | Отправить сообщение, тело `{"text":"..."}` |
| POST | `/api/chats/{id}/read` | `{"messageId":123}` — отметить прочитанным |

## WebSocket

- SockJS endpoint для браузера: `/ws`.
- Обычный WebSocket для Postman/websocat: `/ws-native`.
- STOMP-брокер: `/topic`, application destination prefix: `/app`.
- Авторизация — та же сессия: при handshake нужно передать cookie `JSESSIONID`.

### Подписки

| Топик | Назначение |
|---|---|
| `/topic/chats/{chatId}` | Новые сообщения в открытом чате — raw `MessageResponse` (оставлено для совместимости). Только для участника чата. |
| `/topic/chats/{chatId}/presence` | `{"userId":"uuid","online":true}` при входе/выходе участника (онлайн — есть хотя бы одна STOMP-сессия). Только участник. |
| `/topic/chats/{chatId}/typing` | `{"userId":"uuid","displayName":"...","typing":true}`. Только участник. |
| `/topic/users/{myUserId}` | Пользовательские события текущего пользователя; подписка на чужой топик запрещена (ERROR). |

Формат сообщения в `/topic/chats/{chatId}` — тот же `MessageResponse`, что возвращает REST:

```json
{
  "id": 10,
  "chatId": 1,
  "sender": {"id": "...", "username": "alice", "displayName": "Alice"},
  "text": "hello",
  "createdAt": "2026-12-20T10:00:00Z",
  "editedAt": null,
  "deletedAt": null
}
```

### Пользовательские события `/topic/users/{userId}`

Конверт: `{"type":"...","payload":...}`. Отправка выполняется после успешного коммита транзакции.

| type | payload | Кому |
|---|---|---|
| `MESSAGE_CREATED` | `MessageResponse` | Всем участникам чата, кроме отправителя (его REST-ответ уже содержит сообщение) |
| `CHAT_UPDATED` | `ChatSummary` (персональный для получателя) | Создан приватный чат — второму участнику; добавление в группу/комнату, переименование/описание, удаление участника, бан/разбан — участникам |
| `CHAT_DELETED` | `{"chatId":123,"reason":"DELETED"\|"KICKED"\|"LEFT"}` | Второму участнику при удалении приватного; удалённому — `KICKED`; вышедшему — `LEFT`; всем участникам при удалении группы/комнаты |
| `USER_UPDATED` | `{"id":"...","username":"...","displayName":"..."}` | Своим другим вкладкам и пользователям, состоящим с ним в общих чатах |

### Presence и typing

- При подключении/отключении STOMP-сессии сервер обновляет онлайн-статус и рассылает `presence` во все чаты пользователя. Начальное состояние при открытии чата — `GET /api/chats/{id}/presence`.
- Отправка «печатает…»: STOMP `SEND` на `/app/chats/{chatId}/typing` с телом `{"typing":true}`. Сервер проверяет, что пользователь — участник и не забанен; иначе возвращает STOMP `ERROR`. Событие уходит в `/topic/chats/{chatId}/typing`. TTL (4–5 сек) и повторные `typing:true` обрабатывает клиент.
- `StompAuthInterceptor` требует аутентификацию для `CONNECT`, `SUBSCRIBE`, `SEND`; запрещает прямую отправку в `/topic`, проверяет членство при подписке на чат, доступ к `/app/chats/{id}/typing` и владение `/topic/users/{uuid}`.

Известное ограничение: членство проверяется в момент `SUBSCRIBE`/`SEND`; уже открытая подписка на `/topic/chats/{id}` после удаления/бана пользователя не отключается принудительно (сообщения в неё продолжают приходить до переподключения). Для учебного проекта это задокументировано; при необходимости закрывается проверкой на outbound-канале или разрывом сессий.

### Проверка в Postman

1. Выполнить `GET /api/health` (или любой GET) и сохранить cookie `XSRF-TOKEN` и `JSESSIONID`.
2. Выполнить `POST /api/auth/login` с заголовком `X-XSRF-TOKEN` из cookie `XSRF-TOKEN`.
3. Открыть WebSocket-запрос на `ws://localhost:8080/ws-native` и добавить заголовок `Cookie: JSESSIONID=...`.
4. Отправить STOMP-фрейм `CONNECT`:

```text
CONNECT
accept-version:1.2
host:localhost

\0
```

5. Подписаться на чат и/или пользовательский топик:

```text
SUBSCRIBE
id:sub-0
destination:/topic/chats/1

\0
```

6. Отправить сообщение через `POST /api/chats/1/messages` с `JSESSIONID` и `X-XSRF-TOKEN` — в WebSocket придёт JSON сообщения.

В браузерном клиенте используется SockJS + STOMP-клиент на endpoint `/ws`.

База: PostgreSQL 18 на `localhost:5433` (для локального запуска), БД `task_chat`, пользователь `chat_app`.
Схема создаётся/обновляется автоматически при старте из `src/main/resources/schema.sql` (включая идемпотентный перевод ролей старых приватных чатов в `MEMBER`).

## Сброс базы

```bash
docker compose down -v
docker compose up -d db
./gradlew bootRun
```

## Тестирование

```bash
./gradlew test
```

Интеграционные тесты поднимают PostgreSQL 18 через Testcontainers, поэтому нужен запущенный Docker.
Внешняя база из `docker-compose` для тестов не используется. Тесты покрывают CSRF (cookie+header, 403 без токена, `/ws/info`), комнаты в `/api/chats`, баны, приватные чаты без владельца, SPA fallback, presence/typing и события `/topic/users/{id}`.

## Структура

- `model` — домен: пользователи, три вида чатов, участники, сообщения
- `repository` — интерфейсы и JDBC-реализации (`JdbcClient`), проекции для списков
- `service` — бизнес-логика и проверка прав
- `messaging` — события после коммита, presence, typing
- `security` — `UserDetails`, загрузка пользователя, Spring Security, STOMP-интерцептор
- `dto` — тела запросов и ответов REST API
- `exception` — исключения домена и единый обработчик ошибок
- `controller` — REST-контроллеры, SPA fallback, WebSocket-контроллер typing
- `config` — Security (CSRF/SPA), WebSocket/STOMP, кэширование статики

## Переменные окружения

Все переменные и значения по умолчанию описаны в `.env.example`:

```bash
cp .env.example .env
# отредактируйте .env — обязательно смените DB_PASSWORD
```

`.env` читается:
- при `./gradlew bootRun` и `java -jar` — через `spring.config.import: optional:file:.env[.properties]` (файл ищется в рабочем каталоге);
- при `docker compose` — для подстановки значений в `docker-compose.yaml` (в контейнер передаются только переменные из секции `environment`).

`.env` исключён из git (`.gitignore`) и из Docker-контекста (`.dockerignore`), в образ не попадает.

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `DB_NAME` | `task_chat` | Имя базы в PostgreSQL (Docker Compose) |
| `DB_URL` | `jdbc:postgresql://localhost:5433/task_chat` | JDBC URL для локального запуска без Docker |
| `DB_USER` | `chat_app` | Пользователь БД |
| `DB_PASSWORD` | `chat_dev_123` | Пароль БД — **смените перед деплоем** |
| `APP_PORT` | `8080` | Внешний порт приложения (Docker Compose) |
| `DB_PORT` | `5433` | Порт PostgreSQL на `127.0.0.1` (Docker Compose) |
| `SERVER_PORT` | `8080` | Порт приложения без Docker |
| `SESSION_COOKIE_SECURE` | `false` | `true` при работе за HTTPS |
| `FORWARD_HEADERS_STRATEGY` | `native` | Доверять `X-Forwarded-*` от reverse proxy |
| `ALLOWED_ORIGIN_PATTERNS` | `*` | Origin-паттерны WebSocket/SockJS через запятую |
| `SESSION_TIMEOUT` | `8h` | Время жизни сессии |
| `JAVA_OPTS` | `-XX:MaxRAMPercentage=75` | Параметры JVM в контейнере |
| `DB_POOL_SIZE` | `10` | Размер пула HikariCP |

## Деплой в Docker Compose

1. Скопируйте `.env.example` в `.env` и заполните:
   - `DB_PASSWORD` — длинный случайный пароль (например, `openssl rand -base64 32`);
   - `APP_PORT` — внешний порт, если `8080` занят;
   - за HTTPS-прокси: `SESSION_COOKIE_SECURE=true`, `FORWARD_HEADERS_STRATEGY=native`;
   - `ALLOWED_ORIGIN_PATTERNS=https://ваш-домен` — сузьте WebSocket до своего домена.
2. Соберите и запустите:

```bash
docker compose up -d --build
docker compose ps          # оба сервиса должны быть healthy
docker compose logs -f app
```

3. Проверка: `curl http://localhost:8080/api/health` → `{"status":"Good"}`.

Что учтено в деплое:
- образ собирается multi-stage (`node → gradle → JRE 21`), фронтенд уже внутри jar;
- контейнер `app` работает от непривилегированного пользователя, имеет `HEALTHCHECK` на `/api/health`;
- `db` и `app` имеют `restart: unless-stopped`; приложение стартует только после `healthy` базы;
- порт PostgreSQL проброшен только на `127.0.0.1`, данные лежат в volume `chat_postgres_data`.

> Если меняете `DB_PASSWORD` уже после первого запуска, пароль в существующем volume не обновится: пересоздайте базу (`docker compose down -v`) или смените пароль вручную в PostgreSQL.

### HTTPS и reverse proxy

Поставьте перед приложением nginx/Caddy/Traefik и проксируйте на `http://127.0.0.1:8080` с поддержкой WebSocket Upgrade для `/ws` и `/ws-native`, передавая `Host`, `X-Forwarded-Proto` и `X-Forwarded-For`. В `.env`:

```env
SESSION_COOKIE_SECURE=true
FORWARD_HEADERS_STRATEGY=native
ALLOWED_ORIGIN_PATTERNS=https://ваш-домен
```

Пример для nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

### Бэкап и обновление

```bash
# дамп БД
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backup.sql

# обновление после изменения кода
docker compose up -d --build
```

Без Docker: `./gradlew bootJar` → `java -jar build/libs/app.jar` (переменные из `.env` в рабочем каталоге или из systemd `EnvironmentFile`).
