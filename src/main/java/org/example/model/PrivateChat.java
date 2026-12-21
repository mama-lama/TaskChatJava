package org.example.model;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

public class PrivateChat extends Chat {

    public PrivateChat(long id, UUID ownerId, Instant createdAt) {
        super(id, ownerId, createdAt);
    }

    @Override
    public boolean isOwner(UUID userId) {
        return false;
    }

    @Override
    public void addMember(User user, ChatRole role, Instant joinedAt) {
        super.addMember(user, role == ChatRole.OWNER ? ChatRole.MEMBER : role, joinedAt);
    }

    public static String keyFor(UUID firstUserId, UUID secondUserId) {
        Objects.requireNonNull(firstUserId, "firstUserId");
        Objects.requireNonNull(secondUserId, "secondUserId");
        if (firstUserId.equals(secondUserId)) {
            throw new IllegalArgumentException("Нельзя создать личный чат с самим собой");
        }
        return firstUserId.compareTo(secondUserId) < 0
                ? firstUserId + ":" + secondUserId
                : secondUserId + ":" + firstUserId;
    }

    public String privateKey() {
        List<UUID> userIds = getUsers().stream().map(User::getId).toList();
        if (userIds.size() != 2) {
            throw new IllegalStateException("Личный чат должен содержать ровно двух участников");
        }
        return keyFor(userIds.get(0), userIds.get(1));
    }

    @Override
    public ChatType getType() {
        return ChatType.PRIVATE;
    }

    @Override
    public String getTitle() {
        return getUsers().stream()
                .map(User::getDisplayName)
                .collect(Collectors.joining(" — "));
    }

    @Override
    public String getDescription() {
        return null;
    }

    @Override
    public int getMinUsers() {
        return 2;
    }

    @Override
    public int getMaxUsers() {
        return 2;
    }
}
