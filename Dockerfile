# 1. Сборка фронтенда (Vite)
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2. Сборка Spring Boot приложения вместе со статикой
FROM gradle:8.14-jdk21 AS backend-builder
WORKDIR /build
COPY --chown=gradle:gradle build.gradle settings.gradle gradle.properties ./
COPY --chown=gradle:gradle src ./src
COPY --from=frontend-builder --chown=gradle:gradle /build/frontend/dist ./frontend/dist
RUN mkdir -p src/main/resources/static \
    && cp -r frontend/dist/. src/main/resources/static/ \
    && gradle bootJar -PskipFrontend --no-daemon

# 3. Runtime (непривилегированный пользователь)
FROM eclipse-temurin:21-jre
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system app \
    && useradd --system --gid app --no-create-home --shell /usr/sbin/nologin app

COPY --from=backend-builder --chown=app:app /build/build/libs/app.jar app.jar

USER app

ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD curl -fsS http://localhost:8080/api/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
