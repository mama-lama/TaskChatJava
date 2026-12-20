package org.example.service;

import org.example.messaging.ChatEventPublisher;
import org.example.model.User;
import org.example.repository.UserRepository;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.example.exception.ConflictException;
import org.example.exception.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;

@Service
public class UserService {
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-z0-9_]{3,32}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final UserRepository userRepository;
    private final ChatEventPublisher eventPublisher;

    public UserService(UserRepository userRepository,
                       ChatEventPublisher eventPublisher) {
        this.userRepository = userRepository;
        this.eventPublisher = eventPublisher;
    }

    public User createUser(String username, String email, String displayName, String passwordHash) {
        String normalizedUsername = normalizeUsername(username);
        String normalizedEmail = normalizeEmail(email);
        String normalizedDisplayName = displayName == null || displayName.isBlank()
                ? normalizedUsername
                : displayName.trim();
        if (passwordHash == null || passwordHash.isBlank()) {
            throw new IllegalArgumentException("Хеш пароля не может быть пустым");
        }
        if (userRepository.existsByUsername(normalizedUsername)) {
            throw new ConflictException("Имя пользователя уже занято");
        }
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ConflictException("Email уже используется");
        }

        User user = new User(
                UUID.randomUUID(),
                normalizedUsername,
                normalizedEmail,
                normalizedDisplayName,
                Instant.now()
        );
        return userRepository.create(user, passwordHash);
    }

    public User getUser(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Пользователь не найден"));
    }

    public List<User> search(String query, int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 50));
        return userRepository.search(query, safeLimit);
    }

    @Transactional
    public User updateDisplayName(UUID id, String displayName) {
        User user = getUser(id);
        user.setDisplayName(displayName);
        userRepository.updateDisplayName(id, user.getDisplayName());
        eventPublisher.userUpdated(user);
        return user;
    }

    private String normalizeUsername(String username) {
        String normalized = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
        if (!USERNAME_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException(
                    "Имя пользователя должно содержать от 3 до 32 символов: a-z, 0-9, _");
        }
        return normalized;
    }

    private String normalizeEmail(String email) {
        String normalized = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        if (!EMAIL_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("Некорректный email");
        }
        return normalized;
    }
}
