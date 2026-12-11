package org.example.model;

import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public abstract class Chat {
    private long id;
    private Instant createdAt;
    private final UUID ownerId;
    private final Map<UUID, ChatMember> members = new LinkedHashMap<>();
    private final Set<UUID> bannedUserIds = new HashSet<>();

    protected Chat(long id, UUID ownerId, Instant createdAt) {
        this.id = id;
        this.ownerId = Objects.requireNonNull(ownerId, "ownerId");
        this.createdAt = createdAt == null ? Instant.now() : createdAt;
    }

    public long getId() {
        return id;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public UUID getOwnerId() {
        return ownerId;
    }

    public void assignIdentity(long id, Instant createdAt) {
        this.id = id;
        this.createdAt = createdAt;
    }

    public List<ChatMember> getMembers() {
        return List.copyOf(members.values());
    }

    public List<User> getUsers() {
        return members.values().stream().map(ChatMember::user).toList();
    }

    public Optional<ChatMember> findMember(UUID userId) {
        return Optional.ofNullable(members.get(userId));
    }

    public boolean containsUser(UUID userId) {
        return members.containsKey(userId);
    }

    public boolean isOwner(UUID userId) {
        return ownerId.equals(userId);
    }

    public void addMember(User user, ChatRole role) {
        addMember(user, role, Instant.now());
    }

    public void addMember(User user, ChatRole role, Instant joinedAt) {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(role, "role");
        Objects.requireNonNull(joinedAt, "joinedAt");
        if (containsUser(user.getId())) {
            throw new IllegalArgumentException("Пользователь уже состоит в чате");
        }
        if (members.size() >= getMaxUsers()) {
            throw new IllegalStateException("В чате уже максимальное число участников");
        }
        if (role == ChatRole.OWNER && !user.getId().equals(ownerId)) {
            throw new IllegalArgumentException("Владельцем чата может быть только его создатель");
        }
        if (role == ChatRole.OWNER && members.values().stream().anyMatch(member -> member.role() == ChatRole.OWNER)) {
            throw new IllegalStateException("В чате уже есть владелец");
        }
        members.put(user.getId(), new ChatMember(user, role, joinedAt));
    }

    public void removeMember(UUID userId) {
        if (!containsUser(userId)) {
            throw new IllegalArgumentException("Пользователь не состоит в чате");
        }
        if (isOwner(userId)) {
            throw new IllegalStateException("Владелец не может покинуть чат, чат можно только удалить");
        }
        if (members.size() - 1 < getMinUsers()) {
            throw new IllegalStateException(
                    "Нельзя удалить участника: в чате должно остаться минимум " + getMinUsers());
        }
        members.remove(userId);
        bannedUserIds.remove(userId);
    }

    public Set<UUID> getBannedUserIds() {
        return Set.copyOf(bannedUserIds);
    }

    public void banUser(UUID userId) {
        if (!containsUser(userId)) {
            throw new IllegalArgumentException("Пользователь не состоит в чате");
        }
        if (isOwner(userId)) {
            throw new IllegalStateException("Нельзя забанить владельца чата");
        }
        if (!bannedUserIds.add(userId)) {
            throw new IllegalStateException("Пользователь уже забанен в этом чате");
        }
    }

    public void unbanUser(UUID userId) {
        if (!bannedUserIds.remove(userId)) {
            throw new IllegalStateException("Пользователь не забанен в этом чате");
        }
    }

    public boolean isBanned(UUID userId) {
        return bannedUserIds.contains(userId);
    }

    public abstract ChatType getType();

    public abstract String getTitle();

    public abstract String getDescription();

    public abstract int getMinUsers();

    public abstract int getMaxUsers();
}
