# 1. Сборка фронтенда (Vite)
FROM node:22-alpine AS frontend-builder
WORKDIR /build
COPY . .
RUN if [ -f frontend/package.json ]; then \
        cd frontend && npm ci && npm run build; \
    else \
        mkdir -p frontend/dist; \
    fi

# 2. Сборка Spring Boot приложения вместе со статикой
FROM gradle:8.14-jdk21 AS backend-builder
WORKDIR /build
COPY --chown=gradle:gradle . .
COPY --from=frontend-builder --chown=gradle:gradle /build/frontend/dist ./frontend/dist
RUN if [ -d frontend/dist ] && [ -n "$(ls -A frontend/dist)" ]; then \
        mkdir -p src/main/resources/static && cp -r frontend/dist/. src/main/resources/static/; \
    fi \
    && gradle bootJar -PskipFrontend --no-daemon

# 3. Runtime
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend-builder /build/build/libs/app.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
