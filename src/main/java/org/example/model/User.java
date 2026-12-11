package org.example.model;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

public class User {
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-z0-9_]{3,32}$");

    private final UUID id;
    private final String username;
    private final String email;
    private final Instant createdAt;
    private String displayName;

    public User(UUID id, String username, String email, String displayName, Instant createdAt) {
        this.id = Objects.requireNonNull(id, "id");
        this.username = validateUsername(username);
        this.email = validateEmail(email);
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt");
        setDisplayName(displayName);
    }

    private static String validateUsername(String username) {
        if (username == null || !USERNAME_PATTERN.matcher(username).matches()) {
            throw new IllegalArgumentException(
                    "Имя пользователя должно содержать от 3 до 32 символов: a-z, 0-9, _");
        }
        return username;
    }

    private static String validateEmail(String email) {
        if (email == null || email.isBlank() || email.length() > 255) {
            throw new IllegalArgumentException("Некорректный email");
        }
        String trimmed = email.trim().toLowerCase();
        if (!trimmed.contains("@") || trimmed.startsWith("@") || trimmed.endsWith("@")) {
            throw new IllegalArgumentException("Некорректный email");
        }
        return trimmed;
    }

    public UUID getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }

    public String getEmail() {
        return email;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank()) {
            throw new IllegalArgumentException("Имя пользователя не может быть пустым");
        }
        if (displayName.trim().length() > 64) {
            throw new IllegalArgumentException("Имя пользователя не может быть длиннее 64 символов");
        }
        this.displayName = displayName.trim();
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof User user)) {
            return false;
        }
        return id.equals(user.id);
    }

    @Override
    public int hashCode() {
        return id.hashCode();
    }

    @Override
    public String toString() {
        return displayName;
    }
}
